const express = require('express');
const cors = require('cors');

const requestLogger = require('./middleware/requestLogger');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');

const authRoutes = require('./routes/auth');
const doctorRoutes = require('./routes/doctors');
const appointmentRoutes = require('./routes/appointments');

const app = express();

// 1. Body parser & CORS (expose X-Cache header so clients can inspect cache hits/misses)
app.use(express.json());
app.use(cors({ exposedHeaders: ['X-Cache'] }));

// 2. Global request logger registered before routes so 404s and errors are also logged
app.use(requestLogger);

// 3. API v1 routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/doctors', doctorRoutes);
app.use('/api/v1/appointments', appointmentRoutes);

// 4. 404 handler and global error handler (must remain last)
app.use(notFound);
app.use(errorHandler);

module.exports = app;
