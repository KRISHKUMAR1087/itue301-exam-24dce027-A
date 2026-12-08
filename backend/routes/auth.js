const express = require('express');
const authGuard = require('../middleware/authGuard');
const {
  register,
  registerDoctor,
  login,
  getMe,
  updateMe,
  changePassword,
} = require('../controllers/authController');

const router = express.Router();

router.post('/register', register);
router.post('/register-doctor', registerDoctor);
router.post('/login', login);
router.get('/me', authGuard, getMe);
router.patch('/me', authGuard, updateMe);
router.patch('/password', authGuard, changePassword);

module.exports = router;
