const mongoose = require('mongoose');
const Appointment = require('../models/Appointment');
const Doctor = require('../models/Doctor');
const appointmentEvents = require('../events/appointmentEvents');
const calculateFee = require('../utils/fee');
const generateAppointmentNo = require('../utils/generateAppointmentNo');
const { SLOTS, STATUS_FLOW } = require('../utils/constants');
const { parseUtcMidnightDate } = require('../middleware/validateAppointment');

/**
 * GET /api/v1/appointments/booked-slots?doctorId=...&date=YYYY-MM-DD
 * Returns active (non-cancelled) booked slot strings for a given doctor and date
 * so the booking form marks occupied slots as booked per doctor.
 */
exports.getBookedSlots = async (req, res, next) => {
  try {
    const { doctorId, date } = req.query;

    if (!doctorId || !mongoose.isValidObjectId(doctorId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or missing doctorId',
      });
    }

    const normalizedDate = parseUtcMidnightDate(date);
    if (!normalizedDate) {
      return res.status(400).json({
        success: false,
        message: 'Invalid appointment date. Expected format YYYY-MM-DD',
      });
    }

    const activeBookings = await Appointment.find({
      doctorId,
      date: normalizedDate,
      status: { $ne: 'cancelled' },
    })
      .select('timeSlot -_id')
      .lean();

    return res.status(200).json({
      success: true,
      data: activeBookings.map((item) => item.timeSlot),
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/v1/appointments
 * Patient-only booking endpoint (runs after validateAppointment middleware).
 * Order of operations ensures invalid inputs fail fast before DB queries,
 * fees are always computed server-side, and reminder events run asynchronously.
 */
exports.bookAppointment = async (req, res, next) => {
  try {
    const { doctorId, date, timeSlot, visitType } = req.body;

    // (a) Find doctor -> 400 if missing or currently unavailable
    const doctor = await Doctor.findById(doctorId);
    if (!doctor) {
      return res.status(400).json({
        success: false,
        message: 'Selected doctor does not exist',
      });
    }
    if (!doctor.isAvailable) {
      return res.status(400).json({
        success: false,
        message: 'Selected doctor is currently unavailable',
      });
    }

    const doctorSlots = Array.isArray(doctor.availableSlots) ? doctor.availableSlots : SLOTS;
    if (!doctorSlots.includes(timeSlot)) {
      return res.status(400).json({
        success: false,
        message: `Selected time slot (${timeSlot}) is not offered by ${doctor.name}`,
      });
    }

    // (b) Normalize date to midnight UTC so same-day clash checks compare equal
    const appointmentDate = req.normalizedDate || new Date(`${date}T00:00:00.000Z`);

    // (c) Slot-clash check -> 409 if an active (non-cancelled) booking already exists.
    // SCALING BREAKPOINT (3 instances behind a load balancer):
    // This read-then-write check has a race window: two concurrent requests on different
    // instances can both see null and both insert. At scale, enforce uniqueness in MongoDB
    // via a unique partial index on { doctorId, date, timeSlot } with partialFilterExpression:
    // { status: { $in: ['booked', 'checked-in', 'in-consultation', 'completed'] } }
    // and let errorHandler map duplicate-key error code 11000 to HTTP 409.
    const existingClash = await Appointment.findOne({
      doctorId,
      date: appointmentDate,
      timeSlot,
      status: { $ne: 'cancelled' },
    });

    if (existingClash) {
      return res.status(409).json({
        success: false,
        message: 'This time slot is already booked for the selected doctor and date',
      });
    }

    // (d) Compute fee strictly on the server (ignore any req.body.fee from client)
    const fee = calculateFee(doctor.consultationFee, visitType);

    // (e) Derive patientId from verified JWT token, never from req.body
    const patientId = req.user.id;

    // (f) Generate unique appointment number
    const appointmentNo = generateAppointmentNo();

    // (g) Persist booking, emit async reminder event WITHOUT awaiting, and respond 201
    const appointment = await Appointment.create({
      appointmentNo,
      patientId,
      doctorId,
      date: appointmentDate,
      timeSlot,
      visitType,
      fee,
      status: 'booked',
    });

    appointmentEvents.emit('appointment-booked', {
      appointmentNo: appointment.appointmentNo,
      doctorName: doctor.name,
      date: appointment.date.toISOString(),
      timeSlot: appointment.timeSlot,
    });

    return res.status(201).json({
      success: true,
      data: appointment,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/v1/appointments/my
 * Lists the logged-in patient's appointments sorted newest-first with doctor info populated.
 */
exports.getMyAppointments = async (req, res, next) => {
  try {
    const appointments = await Appointment.find({ patientId: req.user.id })
      .sort({ date: -1, createdAt: -1 })
      .populate('doctorId', 'name specialization');

    return res.status(200).json({
      success: true,
      data: appointments,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * PATCH /api/v1/appointments/:id/cancel
 * Cancels an appointment if the caller owns it and status is still 'booked'.
 * Re-populates doctorId so the frontend can update its list in place without re-fetching.
 */
exports.cancelAppointment = async (req, res, next) => {
  try {
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found',
      });
    }

    // Owner check: 403 if a different user attempts to cancel
    if (appointment.patientId.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: you can only cancel your own appointments',
      });
    }

    if (appointment.status !== 'booked') {
      return res.status(400).json({
        success: false,
        message: 'Only booked appointments can be cancelled',
      });
    }

    appointment.status = 'cancelled';
    await appointment.save();
    await appointment.populate('doctorId', 'name specialization');

    return res.status(200).json({
      success: true,
      data: appointment,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/v1/appointments/doctor
 * Doctor-only endpoint returning clinic appointments sorted by date (newest first)
 * and time slot, with patient and doctor details populated for the Doctor Panel.
 */
exports.getDoctorAppointments = async (req, res, next) => {
  try {
    const appointments = await Appointment.find()
      .sort({ date: -1, timeSlot: 1, createdAt: -1 })
      .populate('patientId', 'name email phone')
      .populate('doctorId', 'name specialization');

    return res.status(200).json({
      success: true,
      data: appointments,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * PATCH /api/v1/appointments/:id/status
 * Doctor-only endpoint that advances status forward by exactly one step along STATUS_FLOW:
 * booked -> checked-in -> in-consultation -> completed.
 */
exports.updateAppointmentStatus = async (req, res, next) => {
  try {
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: 'Appointment not found',
      });
    }

    const currentIdx = STATUS_FLOW.indexOf(appointment.status);
    // Cancelled (index -1) or already completed (last index) cannot transition further
    if (currentIdx === -1 || currentIdx === STATUS_FLOW.length - 1) {
      return res.status(400).json({
        success: false,
        message: `Cannot change status from '${appointment.status}'`,
      });
    }

    // Prevent doctors from checking in, consulting, or completing before the scheduled date arrives
    const now = new Date();
    const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const apptDateUtc = new Date(
      Date.UTC(
        appointment.date.getUTCFullYear(),
        appointment.date.getUTCMonth(),
        appointment.date.getUTCDate()
      )
    );

    if (apptDateUtc > todayUtc) {
      return res.status(400).json({
        success: false,
        message: `Cannot update status before the scheduled appointment date (${apptDateUtc.toISOString().slice(0, 10)})`,
      });
    }

    const nextStatus = STATUS_FLOW[currentIdx + 1];

    // If caller provides a target status in the body, it must match the exact next step
    if (req.body && req.body.status !== undefined && req.body.status !== nextStatus) {
      return res.status(400).json({
        success: false,
        message: `Invalid status transition. Next allowed status is '${nextStatus}'`,
      });
    }

    appointment.status = nextStatus;
    await appointment.save();
    await appointment.populate([
      { path: 'doctorId', select: 'name specialization' },
      { path: 'patientId', select: 'name email phone' },
    ]);

    return res.status(200).json({
      success: true,
      data: appointment,
    });
  } catch (err) {
    return next(err);
  }
};
