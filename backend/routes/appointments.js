const express = require('express');
const authGuard = require('../middleware/authGuard');
const authorize = require('../middleware/authorize');
const validateAppointment = require('../middleware/validateAppointment');
const {
  bookAppointment,
  getBookedSlots,
  getMyAppointments,
  getDoctorAppointments,
  cancelAppointment,
  rescheduleAppointment,
  rejectAppointment,
  updateAppointmentStatus,
} = require('../controllers/appointmentController');

const router = express.Router();

router.post('/', authGuard, authorize('patient'), validateAppointment, bookAppointment);
router.get('/booked-slots', authGuard, getBookedSlots);
router.get('/my', authGuard, authorize('patient'), getMyAppointments);
router.get('/doctor', authGuard, authorize('doctor'), getDoctorAppointments);
router.patch('/:id/cancel', authGuard, cancelAppointment);
router.patch('/:id/reschedule', authGuard, authorize('patient'), rescheduleAppointment);
router.patch('/:id/reject', authGuard, authorize('doctor'), rejectAppointment);
router.patch('/:id/status', authGuard, authorize('doctor'), updateAppointmentStatus);

module.exports = router;
