/**
 * Generates a unique human-readable appointment number using a timestamp and 4 random digits.
 * Format example: MS17651812000004821
 */
function generateAppointmentNo() {
  const randomDigits = Math.floor(1000 + Math.random() * 9000);
  return `MS${Date.now()}${randomDigits}`;
}

module.exports = generateAppointmentNo;
