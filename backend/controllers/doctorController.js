const Doctor = require('../models/Doctor');
const cache = require('../utils/cache');

const DOCTORS_CACHE_KEY = 'doctors:all';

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
    const doctors = await Doctor.find().lean();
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
 * Doctor-only endpoint to toggle a doctor's availability and invalidate the cache.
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

    doctor.isAvailable =
      typeof req.body?.isAvailable === 'boolean' ? req.body.isAvailable : !doctor.isAvailable;

    await doctor.save();

    // Invalidate cached doctor list so the next GET /doctors fetches fresh availability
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
