require('dotenv').config();

// Register event listeners once at startup before handling requests
require('./listeners/reminderListener');

const connectDB = require('./config/db');
const app = require('./app');

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    await connectDB();
    app.listen(PORT, () => {
      console.log(`[SERVER] MediSlot API running on http://localhost:${PORT}/api/v1`);
    });
  } catch (err) {
    console.error('[SERVER] Startup failed:', err.message);
    process.exit(1);
  }
}

startServer();
