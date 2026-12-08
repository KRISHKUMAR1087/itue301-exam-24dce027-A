// Shared constants mirrored from backend/utils/constants.js
export const SLOTS = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '12:30'];

export const VISIT_TYPES = ['in-person', 'video'];

export const STATUS_FLOW = ['booked', 'checked-in', 'in-consultation', 'completed'];

export const ALL_STATUSES = [...STATUS_FLOW, 'cancelled'];

export const WEEK_DAYS = [
  { id: 0, short: 'Sun', label: 'Sunday' },
  { id: 1, short: 'Mon', label: 'Monday' },
  { id: 2, short: 'Tue', label: 'Tuesday' },
  { id: 3, short: 'Wed', label: 'Wednesday' },
  { id: 4, short: 'Thu', label: 'Thursday' },
  { id: 5, short: 'Fri', label: 'Friday' },
  { id: 6, short: 'Sat', label: 'Saturday' },
];

export const DEFAULT_AVAILABLE_DAYS = [1, 2, 3, 4, 5, 6];
