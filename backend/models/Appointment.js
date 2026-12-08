const mongoose = require('mongoose');
const { SLOTS, VISIT_TYPES, ALL_STATUSES } = require('../utils/constants');

const appointmentSchema = new mongoose.Schema(
  {
    appointmentNo: {
      type: String,
      required: [true, 'Appointment number is required'],
      unique: true,
    },
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Patient ID is required'],
    },
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doctor',
      required: [true, 'Doctor ID is required'],
    },
    date: {
      type: Date,
      required: [true, 'Appointment date is required'],
    },
    timeSlot: {
      type: String,
      enum: {
        values: SLOTS,
        message: 'Invalid time slot selected',
      },
      required: [true, 'Time slot is required'],
    },
    visitType: {
      type: String,
      enum: {
        values: VISIT_TYPES,
        message: 'Visit type must be in-person or video',
      },
      default: 'in-person',
    },
    fee: {
      type: Number,
      min: [0, 'Fee cannot be negative'],
    },
    status: {
      type: String,
      enum: {
        values: ALL_STATUSES,
        message: 'Invalid appointment status',
      },
      default: 'booked',
    },
  },
  { timestamps: true }
);

// Compound index 1: speeds up slot-clash lookups for (doctorId, date, timeSlot).
// SCALING BREAKPOINT (3 instances behind a load balancer):
// A plain index + findOne() clash check is a read-then-write race: two instances can
// both see the slot as free and both insert. At scale, replace this with a UNIQUE partial index:
// appointmentSchema.index(
//   { doctorId: 1, date: 1, timeSlot: 1 },
//   { unique: true, partialFilterExpression: { status: { $in: ['booked', 'checked-in', 'in-consultation', 'completed'] } } }
// );
// (Note: MongoDB partial indexes do not support $ne, so $in on the 4 active statuses is required.)
appointmentSchema.index({ doctorId: 1, date: 1, timeSlot: 1 });

// Compound index 2: speeds up listing a patient's appointments sorted newest-first
appointmentSchema.index({ patientId: 1, date: -1 });

// Model name 'Appointment' maps to MongoDB collection 'appointments'
module.exports = mongoose.model('Appointment', appointmentSchema);
