const Doctor = require('../models/Doctor');
const cache = require('../utils/cache');
const { SLOTS } = require('../utils/constants');

const DOCTORS_CACHE_KEY = 'doctors:all';

const DEFAULT_DAYS = [1, 2, 3, 4, 5, 6];

function normalizeDoctorDoc(doc) {
  return {
    ...doc,
    experience: typeof doc.experience === 'number' ? doc.experience : 5,
    availableSlots: Array.isArray(doc.availableSlots) ? doc.availableSlots : [...SLOTS],
    availableDays: Array.isArray(doc.availableDays) ? doc.availableDays : [...DEFAULT_DAYS],
    blockedDates: Array.isArray(doc.blockedDates) ? doc.blockedDates : [],
  };
}

/**
 * GET /api/v1/doctors
 * Public endpoint returning all doctors. Uses node-cache (60s TTL) under key 'doctors:all'
 * and attaches X-Cache: HIT or X-Cache: MISS to expose cache behavior.
 */
exports.getDoctors = async (req, res, next) => {
  try {
    const cachedDoctors = cache.get(DOCTORS_CACHE_KEY);
    if (cachedDoctors) {
      res.set('X-Cache', 'HIT');
      return res.status(200).json({
        success: true,
        data: cachedDoctors,
      });
    }

    // Use .lean() for plain JS objects that are lighter and safe to store in node-cache
    const rawDoctors = await Doctor.find().lean();
    const doctors = rawDoctors.map(normalizeDoctorDoc);
    cache.set(DOCTORS_CACHE_KEY, doctors);

    res.set('X-Cache', 'MISS');
    return res.status(200).json({
      success: true,
      data: doctors,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * PATCH /api/v1/doctors/:id
 * Doctor-only endpoint to update availability or configured slot timings and invalidate cache.
 */
exports.toggleAvailability = async (req, res, next) => {
  try {
    const doctor = await Doctor.findById(req.params.id);
    if (!doctor) {
      return res.status(404).json({
        success: false,
        message: 'Doctor not found',
      });
    }

    const {
      isAvailable,
      availableSlots,
      availableDays,
      blockedDates,
      specialization,
      experience,
      consultationFee,
    } = req.body || {};

    if (consultationFee !== undefined) {
      const feeNum = Number(consultationFee);
      if (!Number.isFinite(feeNum) || feeNum < 100 || feeNum > 5000) {
        return res.status(400).json({
          success: false,
          message: 'Consultation fee must be between ₹100 and ₹5000',
        });
      }
      doctor.consultationFee = Math.round(feeNum);
    }

    if (specialization !== undefined) {
      if (typeof specialization !== 'string' || !specialization.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Specialization cannot be empty',
        });
      }
      doctor.specialization = specialization.trim();
    }

    if (experience !== undefined) {
      const years = Number(experience);
      if (!Number.isFinite(years) || years < 0 || years > 60) {
        return res.status(400).json({
          success: false,
          message: 'Experience must be a number between 0 and 60',
        });
      }
      doctor.experience = years;
    }

    if (blockedDates !== undefined) {
      if (
        !Array.isArray(blockedDates) ||
        blockedDates.some((d) => typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d))
      ) {
        return res.status(400).json({
          success: false,
          message: 'Invalid blockedDates. Expected YYYY-MM-DD strings.',
        });
      }
      doctor.blockedDates = Array.from(new Set(blockedDates)).sort();
    }

    if (availableSlots !== undefined) {
      if (
        !Array.isArray(availableSlots) ||
        availableSlots.some((slot) => typeof slot !== 'string' || !SLOTS.includes(slot))
      ) {
        return res.status(400).json({
          success: false,
          message: `Invalid availableSlots. Allowed slots: ${SLOTS.join(', ')}`,
        });
      }
      // Deduplicate and preserve canonical morning slot order
      doctor.availableSlots = SLOTS.filter((slot) => availableSlots.includes(slot));
    }

    if (availableDays !== undefined) {
      if (
        !Array.isArray(availableDays) ||
        availableDays.some((day) => !Number.isInteger(day) || day < 0 || day > 6)
      ) {
        return res.status(400).json({
          success: false,
          message: 'Invalid availableDays. Use integers 0 (Sun) to 6 (Sat).',
        });
      }
      doctor.availableDays = [0, 1, 2, 3, 4, 5, 6].filter((day) => availableDays.includes(day));
    }

    if (typeof isAvailable === 'boolean') {
      doctor.isAvailable = isAvailable;
    } else if (
      availableSlots === undefined &&
      availableDays === undefined &&
      blockedDates === undefined &&
      specialization === undefined &&
      experience === undefined &&
      consultationFee === undefined
    ) {
      doctor.isAvailable = !doctor.isAvailable;
    }

    await doctor.save();

    // Invalidate cached doctor list so the next GET /doctors fetches fresh availability & slots
    // (Single-process only; see utils/cache.js for 3-instance Redis scaling note)
    cache.del(DOCTORS_CACHE_KEY);

    return res.status(200).json({
      success: true,
      data: doctor,
    });
  } catch (err) {
    return next(err);
  }
};
