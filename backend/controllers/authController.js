const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Doctor = require('../models/Doctor');
const cache = require('../utils/cache');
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
 * POST /api/v1/auth/register-doctor
 * Public doctor registration endpoint that provisions both a doctor-role User account
 * and the matching Doctor clinic profile while keeping /auth/register strictly patient-only.
 */
exports.registerDoctor = async (req, res, next) => {
  try {
    const {
      name,
      email,
      password,
      phone,
      specialization,
      consultationFee,
      experience,
    } = req.body || {};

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
      (phone !== undefined && typeof phone !== 'string') ||
      (specialization !== undefined && typeof specialization !== 'string')
    ) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: ['Invalid field types in request body'],
      });
    }

    const parsedFee =
      consultationFee === undefined || consultationFee === '' ? 500 : Number(consultationFee);
    const parsedExperience =
      experience === undefined || experience === '' ? 5 : Number(experience);

    const doctorDoc = new Doctor({
      name,
      specialization,
      consultationFee: parsedFee,
      experience: parsedExperience,
      isAvailable: true,
    });
    await doctorDoc.validate();

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
      name,
      email,
      password: hashedPassword,
      ...(phone !== undefined && phone !== '' ? { phone } : {}),
      role: 'doctor',
    });

    try {
      // Align Doctor.name with normalized User.name so /auth/me lookup always matches
      doctorDoc.name = user.name;
      await doctorDoc.save();
    } catch (saveErr) {
      await User.deleteOne({ _id: user._id });
      throw saveErr;
    }

    cache.del('doctors:all');

    return res.status(201).json({
      success: true,
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        doctorProfile: doctorDoc,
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
    const { email, identifier, password } = req.body || {};
    const rawLoginId = typeof email === 'string' && email.trim() ? email : identifier;

    if (
      !rawLoginId ||
      !password ||
      typeof rawLoginId !== 'string' ||
      typeof password !== 'string' ||
      !rawLoginId.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: 'Email or mobile and password are required',
      });
    }

    const normalizedId = rawLoginId.trim();
    const query = /^\d{10}$/.test(normalizedId)
      ? { phone: normalizedId }
      : { email: normalizedId.toLowerCase() };

    // Explicitly include password because User schema sets select: false
    const user = await User.findOne(query).select('+password');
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

const DEFAULT_DAYS = [1, 2, 3, 4, 5, 6];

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
          experience: typeof matchedDoctor.experience === 'number' ? matchedDoctor.experience : 5,
          availableSlots: Array.isArray(matchedDoctor.availableSlots)
            ? matchedDoctor.availableSlots
            : [...SLOTS],
          availableDays: Array.isArray(matchedDoctor.availableDays)
            ? matchedDoctor.availableDays
            : [...DEFAULT_DAYS],
          blockedDates: Array.isArray(matchedDoctor.blockedDates)
            ? matchedDoctor.blockedDates
            : [],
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

/**
 * PATCH /api/v1/auth/me
 * Allows the logged-in user (patient or doctor) to update their name and phone number.
 * Never allows role or password hash tampering through this endpoint.
 */
exports.updateMe = async (req, res, next) => {
  try {
    const { name, phone } = req.body || {};
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    const previousName = user.name;

    if (name !== undefined) {
      if (typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Validation failed',
          errors: ['Name is required'],
        });
      }
      user.name = name.trim();
    }

    if (phone !== undefined) {
      if (typeof phone !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'Validation failed',
          errors: ['Phone number must be a string'],
        });
      }
      user.phone = phone.trim() === '' ? undefined : phone.trim();
    }

    await user.save();

    if (user.role === 'doctor' && user.name !== previousName) {
      const updatedDoc = await Doctor.findOneAndUpdate(
        { name: previousName },
        { name: user.name },
        { new: true }
      );
      if (updatedDoc) {
        cache.del('doctors:all');
      }
    }

    let doctorProfile = null;
    if (user.role === 'doctor') {
      const matchedDoctor = await Doctor.findOne({ name: user.name }).lean();
      if (matchedDoctor) {
        doctorProfile = {
          ...matchedDoctor,
          experience: typeof matchedDoctor.experience === 'number' ? matchedDoctor.experience : 5,
          availableSlots: Array.isArray(matchedDoctor.availableSlots)
            ? matchedDoctor.availableSlots
            : [...SLOTS],
          availableDays: Array.isArray(matchedDoctor.availableDays)
            ? matchedDoctor.availableDays
            : [...DEFAULT_DAYS],
          blockedDates: Array.isArray(matchedDoctor.blockedDates)
            ? matchedDoctor.blockedDates
            : [],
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

/**
 * PATCH /api/v1/auth/password
 * Allows the authenticated user to change their password after verifying the current password.
 */
exports.changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {};

    if (
      !currentPassword ||
      !newPassword ||
      typeof currentPassword !== 'string' ||
      typeof newPassword !== 'string' ||
      newPassword.trim().length < 6
    ) {
      return res.status(400).json({
        success: false,
        message: 'Current password and a new password (at least 6 characters) are required',
      });
    }

    const user = await User.findById(req.user.id).select('+password');
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found',
      });
    }

    const matches = await bcrypt.compare(currentPassword, user.password);
    if (!matches) {
      return res.status(400).json({
        success: false,
        message: 'Current password is incorrect',
      });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Password updated successfully',
    });
  } catch (err) {
    return next(err);
  }
};
