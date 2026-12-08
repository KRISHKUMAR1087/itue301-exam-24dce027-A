const mongoose = require('mongoose');
const { ROLES } = require('../utils/constants');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      // Excluded from queries by default so password hashes are never leaked accidentally.
      // Login explicitly opts in using .select('+password').
      select: false,
    },
    phone: {
      type: String,
      match: [/^\d{10}$/, 'Phone number must be exactly 10 digits'],
    },
    role: {
      type: String,
      enum: {
        values: ROLES,
        message: 'Role must be patient, doctor, or admin',
      },
      default: 'patient',
    },
  },
  { timestamps: true }
);

// Model name 'User' maps to MongoDB collection 'users'
module.exports = mongoose.model('User', userSchema);
