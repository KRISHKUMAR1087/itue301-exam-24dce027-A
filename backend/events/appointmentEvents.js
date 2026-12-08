const EventEmitter = require('events');

class AppointmentEvents extends EventEmitter {}

// Export ONE shared EventEmitter instance across the backend process
const appointmentEvents = new AppointmentEvents();

// Safety net: an unhandled 'error' event on an EventEmitter crashes Node.js
appointmentEvents.on('error', (err) => {
  console.error('[EVENTS] Error in appointmentEvents:', err.message);
});

module.exports = appointmentEvents;
