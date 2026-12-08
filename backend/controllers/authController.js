const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Doctor = require('../models/Doctor');
const { SLOTS } = require('../utils/constants');

/**
 * POST /api/v1/auth/register
 * Public registration endpoint. Forces role to 'patient' regardless of body input
 * and hashes the password with bcrypt (salt rounds = 10). Never returns password hash.
 */
exports.register = async (req, res, next) => {
  try {
    const { name, email, password, phone } = req.body || {};

    if (!password || typeof password !== 'string' || !password.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: ['Password is required'],
      });
    }

    if (
      (name !== undefined && typeof name !== 'string') ||
      (email !== undefined && typeof email !== 'string') ||
      (phone !== undefined && typeof phone !== 'string')
    ) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: ['Invalid field types in request body'],
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    // Ignore any role supplied in req.body — public signup is strictly for patients
    const user = await User.create({
      name,
      email,
      password: hashedPassword,
      ...(phone !== undefined && phone !== '' ? { phone } : {}),
      role: 'patient',
    });

    // Return explicit DTO so the hashed password is never leaked in the 201 response
    return res.status(201).json({
      success: true,
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
      },
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/v1/auth/login
 * Verifies credentials and issues a 1-hour JWT containing { id, role }.
 * Returns an identical generic error for both unknown email and wrong password.
 */
exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    if (
      !email ||
      !password ||
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !email.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required',
      });
    }

    // Explicitly include password because User schema sets select: false
    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    const token = jwt.sign(
      { id: user._id.toString(), role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    return res.status(200).json({
      success: true,
      data: {
        token,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
        },
      },
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/v1/auth/me
 * Protected endpoint returning the authenticated user's profile (plus matched
 * doctor metadata when role is 'doctor'). Never returns password hash.
 */
exports.getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).lean();
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    let doctorProfile = null;
    if (user.role === 'doctor') {
      const matchedDoctor = await Doctor.findOne({ name: user.name }).lean();
      if (matchedDoctor) {
        doctorProfile = {
          ...matchedDoctor,
          availableSlots: Array.isArray(matchedDoctor.availableSlots)
            ? matchedDoctor.availableSlots
            : [...SLOTS],
        };
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        createdAt: user.createdAt,
        ...(doctorProfile ? { doctorProfile } : {}),
      },
    });
  } catch (err) {
    return next(err);
  }
};
