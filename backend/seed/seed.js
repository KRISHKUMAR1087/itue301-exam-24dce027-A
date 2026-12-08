const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const connectDB = require('../config/db');
const User = require('../models/User');
const Doctor = require('../models/Doctor');
const Appointment = require('../models/Appointment');

async function seedDatabase() {
  try {
    await connectDB();

    // Clear existing data so re-running the seed script stays idempotent
    await Promise.all([
      Appointment.deleteMany({}),
      Doctor.deleteMany({}),
      User.deleteMany({}),
    ]);

    // Ensure indexes (including compound indexes on appointments) are built right away
    await Appointment.init();

    // 1. Seed 3 doctors (fees 500, 800, 1200; one unavailable)
    const doctors = await Doctor.insertMany([
      {
        name: 'Dr. Aarav Mehta',
        specialization: 'General Physician',
        experience: 8,
        consultationFee: 500,
        isAvailable: true,
      },
      {
        name: 'Dr. Priya Nair',
        specialization: 'Dermatologist',
        experience: 6,
        consultationFee: 800,
        isAvailable: true,
      },
      {
        name: 'Dr. Vikram Shah',
        specialization: 'Cardiologist',
        experience: 12,
        consultationFee: 1200,
        isAvailable: false,
      },
    ]);

    // 2. Seed one doctor-role user and one patient-role user with bcrypt-hashed passwords
    const demoPassword = process.env.SEED_DEFAULT_PASSWORD || 'MediSlot@123';
    const hashedPassword = await bcrypt.hash(demoPassword, 10);

    const doctorUser = await User.create({
      name: 'Dr. Aarav Mehta',
      email: 'doctor@medislot.com',
      password: hashedPassword,
      phone: '9876543210',
      role: 'doctor',
    });

    const patientUser = await User.create({
      name: 'Krishkumar Darji',
      email: 'patient@medislot.com',
      password: hashedPassword,
      phone: '9123456789',
      role: 'patient',
    });

    console.log('\n[SEED] MediSlot database seeded successfully!');
    console.log(`[SEED] Doctors inserted: ${doctors.length} (1 marked unavailable)`);
    console.log('[SEED] Test Accounts:');
    console.log(`  Patient -> email: ${patientUser.email} | password: ${demoPassword} | role: ${patientUser.role}`);
    console.log(`  Doctor  -> email: ${doctorUser.email}  | password: ${demoPassword} | role: ${doctorUser.role}\n`);
  } catch (error) {
    console.error('[SEED] Failed to seed database:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
  }
}

seedDatabase();
