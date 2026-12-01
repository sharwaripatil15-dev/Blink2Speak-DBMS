const express = require('express');
const cors = require('cors');
const path = require('path');
const dotenv = require('dotenv');
const db = require('./db');

dotenv.config({ path: path.join(__dirname, '.env') });

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logger
app.use((req, res, next) => {
  if (req.path.startsWith('/api')) {
    console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.path}`);
  }
  next();
});

// API Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/patients', require('./routes/patients'));
app.use('/api/caregivers', require('./routes/caregivers'));
app.use('/api/doctors', require('./routes/doctors'));
app.use('/api/sessions', require('./routes/sessions'));
app.use('/api/messages', require('./routes/messages'));
app.use('/api/alerts', require('./routes/alerts'));
app.use('/api/analytics', require('./routes/analytics'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/morse', require('./routes/morse'));
app.use('/api/events', require('./routes/events'));

// Health check & DB status
app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    appName: 'Blink2Speak DBMS API',
    version: '1.0.0',
    dbConnected: db.isDbConnected(),
    timestamp: new Date().toISOString()
  });
});

// Serve frontend static files
const frontendDir = path.join(__dirname, '..', 'frontend');
const rootDir = path.join(__dirname, '..');
app.use(express.static(frontendDir));
app.use(express.static(rootDir));

// Fallback route for root to index.html
app.get('/', (req, res) => {
  res.sendFile(path.join(frontendDir, 'index.html'));
});

// Start Express Server
app.listen(PORT, async () => {
  console.log('====================================================');
  console.log(`🚀 Blink2Speak DBMS Backend running at http://localhost:${PORT}`);
  console.log(`🌐 Frontend accessible at http://localhost:${PORT}`);
  console.log('====================================================');

  // Test DB connection
  await db.testConnection();
});
