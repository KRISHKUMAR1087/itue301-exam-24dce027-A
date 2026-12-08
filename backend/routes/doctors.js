const express = require('express');
const authGuard = require('../middleware/authGuard');
const authorize = require('../middleware/authorize');
const { getDoctors, toggleAvailability } = require('../controllers/doctorController');

const router = express.Router();

router.get('/', getDoctors);
router.patch('/:id', authGuard, authorize('doctor'), toggleAvailability);

module.exports = router;
