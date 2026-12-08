const mongoose = require('mongoose');
const { SLOTS, VISIT_TYPES } = require('../utils/constants');

/**
 * Parses a date input into a UTC midnight Date object so same-day bookings
 * compare consistently regardless of server or client timezone.
 */
function parseUtcMidnightDate(dateInput) {
  if (typeof dateInput !== 'string' || !dateInput.trim()) {
    return null;
  }

  const trimmed = dateInput.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = new Date(`${trimmed}T00:00:00.000Z`);
    // Reject impossible calendar dates like 2026-02-31 that JS would otherwise roll over
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
      return null;
    }
    return parsed;
  }

  if (!/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(trimmed)) {
    return null;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
}

/**
 * Validates booking payload fields BEFORE hitting MongoDB.
 * Rejects invalid doctorId, past/invalid dates, invalid time slots, and invalid visit types with 400.
 */
const validateAppointment = (req, res, next) => {
  const { doctorId, date, timeSlot, visitType } = req.body || {};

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

  // Compare against today at midnight UTC so today's date is allowed
  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (normalizedDate < todayUtc) {
    return res.status(400).json({
      success: false,
      message: 'Appointment date cannot be in the past',
    });
  }

  if (!SLOTS.includes(timeSlot)) {
    return res.status(400).json({
      success: false,
      message: `Invalid timeSlot. Allowed slots: ${SLOTS.join(', ')}`,
    });
  }

  if (!VISIT_TYPES.includes(visitType)) {
    return res.status(400).json({
      success: false,
      message: `Invalid visitType. Allowed types: ${VISIT_TYPES.join(', ')}`,
    });
  }

  // Attach normalized midnight UTC date for the controller
  req.normalizedDate = normalizedDate;
  return next();
};

validateAppointment.parseUtcMidnightDate = parseUtcMidnightDate;
module.exports = validateAppointment;
