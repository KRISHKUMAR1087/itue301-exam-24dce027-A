// Shared domain constants (mirrored on the frontend)
const SLOTS = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '12:30'];

const VISIT_TYPES = ['in-person', 'video'];

// Forward-only clinical visit lifecycle (cancelled is handled separately)
const STATUS_FLOW = ['booked', 'checked-in', 'in-consultation', 'completed'];

const ALL_STATUSES = [...STATUS_FLOW, 'cancelled'];

const ROLES = ['patient', 'doctor', 'admin'];

module.exports = {
  SLOTS,
  VISIT_TYPES,
  STATUS_FLOW,
  ALL_STATUSES,
  ROLES,
};
