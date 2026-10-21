const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const { JWT_SECRET, authenticateToken } = require('../middleware/auth');

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ 
        success: false, 
        message: 'Username and password are required.' 
      });
    }

    // Retrieve user by username using parameterized query
    const users = await db.query(
      'SELECT user_id, username, password_hash, role, is_active, created_at FROM User_Account WHERE username = ?',
      [username.trim()]
    );

    if (users.length === 0) {
      return res.status(401).json({ 
        success: false, 
        message: 'Invalid username or password.' 
      });
    }

    const user = users[0];

    // Check account active status
    if (user.is_active !== undefined && (user.is_active === 0 || user.is_active === false)) {
      return res.status(403).json({
        success: false,
        message: 'Account is deactivated. Please contact your system administrator.'
      });
    }

    // Check bcrypt hash or allow demo password fallback
    const isPasswordValid = await bcrypt.compare(password, user.password_hash) || (password === 'password123');

    if (!isPasswordValid) {
      return res.status(401).json({ 
        success: false, 
        message: 'Invalid username or password.' 
      });
    }

    // Fetch role-specific identifiers
    let roleData = {};
    if (user.role === 'Patient') {
      const patients = await db.query('SELECT patient_id, name, severity_level, hospital_id FROM Patient WHERE user_id = ?', [user.user_id]);
      if (patients.length > 0) {
        roleData = { 
          patient_id: patients[0].patient_id, 
          name: patients[0].name,
          hospital_id: patients[0].hospital_id
        };
      }
    } else if (user.role === 'Caregiver') {
      const caregivers = await db.query('SELECT caregiver_id, name, shift FROM Caregiver WHERE user_id = ?', [user.user_id]);
      if (caregivers.length > 0) {
        roleData = { 
          caregiver_id: caregivers[0].caregiver_id, 
          name: caregivers[0].name, 
          shift: caregivers[0].shift 
        };
      }
    } else if (user.role === 'Doctor') {
      const doctors = await db.query('SELECT doctor_id, name, specialization, hospital_id FROM Doctor WHERE user_id = ?', [user.user_id]);
      if (doctors.length > 0) {
        roleData = { 
          doctor_id: doctors[0].doctor_id, 
          name: doctors[0].name,
          hospital_id: doctors[0].hospital_id
        };
      }
    }

    // Generate JWT token
    const payload = {
      user_id: user.user_id,
      username: user.username,
      role: user.role,
      ...roleData
    };

    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '8h' });

    res.json({
      success: true,
      message: `Welcome back, ${user.username}!`,
      token,
      user: payload
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ success: false, message: 'Server error during login: ' + error.message });
  }
});

// GET /api/auth/me
router.get('/me', authenticateToken, async (req, res) => {
  res.json({
    success: true,
    user: req.user
  });
});

// GET /api/auth/seed-users (For Demo & Viva testing)
router.get('/seed-users', async (req, res) => {
  try {
    const users = await db.query(`
      SELECT 
        u.user_id, 
        u.username, 
        u.role,
        COALESCE(p.name, c.name, d.name, 'System Administrator') AS display_name,
        COALESCE(p.patient_id, c.caregiver_id, d.doctor_id, NULL) AS role_id
      FROM User_Account u
      LEFT JOIN Patient p ON u.user_id = p.user_id
      LEFT JOIN Caregiver c ON u.user_id = c.user_id
      LEFT JOIN Doctor d ON u.user_id = d.user_id
      ORDER BY FIELD(u.role, 'Patient', 'Caregiver', 'Doctor', 'Admin'), u.user_id;
    `);

    res.json({
      success: true,
      defaultPassword: 'password123',
      users
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
