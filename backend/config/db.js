const mongoose = require('mongoose');

/**
 * Establishes the MongoDB connection using MONGO_URI from environment variables.
 * Database "medislot" is created automatically by MongoDB on the first write.
 */
async function connectDB() {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error('MONGO_URI is not defined in environment variables.');
  }

  const conn = await mongoose.connect(mongoUri);
  console.log(`[DB] Connected to MongoDB: ${conn.connection.host}/${conn.connection.name}`);
  return conn;
}

module.exports = connectDB;
