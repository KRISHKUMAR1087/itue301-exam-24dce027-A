const mongoose = require('mongoose');
const { SLOTS } = require('../utils/constants');

const doctorSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Doctor name is required'],
      trim: true,
    },
    specialization: {
      type: String,
      required: [true, 'Specialization is required'],
      trim: true,
    },
    consultationFee: {
      type: Number,
      required: [true, 'Consultation fee is required'],
      min: [100, 'Consultation fee must be at least 100'],
      max: [5000, 'Consultation fee cannot exceed 5000'],
    },
    experience: {
      type: Number,
      min: [0, 'Experience cannot be negative'],
      max: [60, 'Experience cannot exceed 60 years'],
      default: 5,
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    blockedDates: {
      type: [String],
      validate: {
        validator: (arr) =>
          Array.isArray(arr) && arr.every((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)),
        message: 'blockedDates must be YYYY-MM-DD strings',
      },
      default: () => [],
    },
    availableSlots: {
      type: [String],
      enum: {
        values: SLOTS,
        message: 'Invalid time slot in availableSlots',
      },
      default: () => [...SLOTS],
    },
    // Days of week (0 = Sunday .. 6 = Saturday). Default Mon-Sat open, Sunday off.
    availableDays: {
      type: [Number],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.every((d) => Number.isInteger(d) && d >= 0 && d <= 6),
        message: 'availableDays must contain integers between 0 (Sun) and 6 (Sat)',
      },
      default: () => [1, 2, 3, 4, 5, 6],
    },
  },
  { timestamps: true }
);

// Model name 'Doctor' maps to MongoDB collection 'doctors'
module.exports = mongoose.model('Doctor', doctorSchema);
