const appointmentEvents = require('../events/appointmentEvents');

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Register background SMS/reminder listener once at server startup.
//
// SCALING BREAKPOINT (3 instances behind a load balancer):
// An in-process EventEmitter only notifies listeners inside the same Node.js process.
// If this instance crashes during the 2s delay, the reminder is lost forever with no retry.
// Replacement for stateless scaling: publish jobs to a durable queue (BullMQ/Redis or RabbitMQ).
appointmentEvents.on('appointment-booked', async ({ appointmentNo, doctorName, date, timeSlot }) => {
  try {
    console.log(`[REMINDER] start ${appointmentNo} at ${new Date().toISOString()}`);

    // Simulate asynchronous 2-second SMS/notification delivery without blocking the HTTP 201 response
    await delay(2000);

    console.log(
      `[REMINDER] done ${appointmentNo} at ${new Date().toISOString()} (${doctorName}, ${date.slice(0, 10)} ${timeSlot})`
    );
  } catch (err) {
    // Catch and log errors so background listener failures never crash the Express server
    console.error(`[REMINDER] failed ${appointmentNo}:`, err.message);
  }
});
