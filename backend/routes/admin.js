const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const db = require('../db');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

// GET /api/admin/audit-logs - View audit logs with filtering
router.get('/audit-logs', authenticateToken, authorizeRoles('Admin', 'Doctor'), async (req, res) => {
  try {
    const logs = await db.query(`
      SELECT 
        al.log_id,
        al.user_id,
        u.username,
        u.role,
        al.table_name,
        al.action,
        al.old_value,
        al.new_value,
        al.changed_at
      FROM Audit_Log al
      LEFT JOIN User_Account u ON al.user_id = u.user_id
      ORDER BY al.changed_at DESC
      LIMIT 100;
    `);

    res.json({ success: true, count: logs.length, data: logs });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET /api/admin/devices - List devices
router.get('/devices', authenticateToken, authorizeRoles('Admin', 'Doctor'), async (req, res) => {
  try {
    const devices = await db.query(`
      SELECT 
        d.device_id,
        d.camera_type,
        d.patient_id,
        p.name AS patient_name,
        d.status,
        d.last_calibrated
      FROM Device d
      LEFT JOIN Patient p ON d.patient_id = p.patient_id
      ORDER BY d.device_id;
    `);
    res.json({ success: true, data: devices });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST /api/admin/devices - Register new device
router.post('/devices', authenticateToken, authorizeRoles('Admin'), async (req, res) => {
  try {
    const { camera_type, patient_id, status } = req.body;
    const result = await db.query(`
      INSERT INTO Device (camera_type, patient_id, status, last_calibrated)
      VALUES (?, ?, ?, NOW());
    `, [camera_type, patient_id || null, status || 'Active']);

    res.status(201).json({ success: true, message: 'Device registered', device_id: result.insertId });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// PUT /api/admin/devices/:id - Update device
router.put('/devices/:id', authenticateToken, authorizeRoles('Admin'), async (req, res) => {
  try {
    const deviceId = req.params.id;
    const { camera_type, patient_id, status } = req.body;

    await db.query(`
      UPDATE Device 
      SET camera_type = COALESCE(?, camera_type),
          patient_id = ?,
          status = COALESCE(?, status)
      WHERE device_id = ?;
    `, [camera_type, patient_id !== undefined ? patient_id : null, status, deviceId]);

    res.json({ success: true, message: 'Device updated' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET /api/admin/users - List users with active status
router.get('/users', authenticateToken, authorizeRoles('Admin'), async (req, res) => {
  try {
    const users = await db.query(`
      SELECT 
        u.user_id, 
        u.username, 
        u.role, 
        u.is_active, 
        u.created_at,
        COALESCE(p.name, c.name, d.name, 'Admin') AS full_name
      FROM User_Account u
      LEFT JOIN Patient p ON u.user_id = p.user_id
      LEFT JOIN Caregiver c ON u.user_id = c.user_id
      LEFT JOIN Doctor d ON u.user_id = d.user_id
      ORDER BY u.user_id;
    `);
    res.json({ success: true, data: users });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST /api/admin/users - Create a new user account
router.post('/users', authenticateToken, authorizeRoles('Admin'), async (req, res) => {
  try {
    const { username, password, role } = req.body;
    if (!username || !password || !role) {
      return res.status(400).json({ success: false, message: 'username, password and role are required' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = await db.query(`
      INSERT INTO User_Account (username, password_hash, role, is_active, created_at)
      VALUES (?, ?, ?, TRUE, NOW());
    `, [username.trim(), passwordHash, role]);

    res.status(201).json({
      success: true,
      message: 'User account created successfully.',
      user_id: result.insertId
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// PUT /api/admin/users/:id/status - Toggle or update active status
router.put('/users/:id/status', authenticateToken, authorizeRoles('Admin'), async (req, res) => {
  try {
    const userId = parseInt(req.params.id, 10);
    const { is_active } = req.body;

    if (is_active === undefined) {
      return res.status(400).json({ success: false, message: 'is_active (boolean) is required' });
    }

    await db.query('UPDATE User_Account SET is_active = ? WHERE user_id = ?', [Boolean(is_active), userId]);
    res.json({
      success: true,
      message: `User ${userId} status updated to ${is_active ? 'Active' : 'Inactive'}.`
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET /api/admin/assignments - List all patient-caregiver assignments
router.get('/assignments', authenticateToken, authorizeRoles('Admin'), async (req, res) => {
  try {
    const assignments = await db.query(`
      SELECT 
        pca.patient_id,
        p.name AS patient_name,
        p.severity_level,
        pca.caregiver_id,
        c.name AS caregiver_name,
        c.shift,
        pca.start_date,
        pca.end_date,
        CASE 
          WHEN pca.end_date IS NULL OR pca.end_date >= CURDATE() THEN 'Active'
          ELSE 'Ended'
        END AS status
      FROM Patient_Caregiver_Assignment pca
      JOIN Patient p ON pca.patient_id = p.patient_id
      JOIN Caregiver c ON pca.caregiver_id = c.caregiver_id
      ORDER BY pca.start_date DESC;
    `);

    res.json({ success: true, count: assignments.length, data: assignments });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST /api/admin/assignments - Create/renew assignment
router.post('/assignments', authenticateToken, authorizeRoles('Admin'), async (req, res) => {
  try {
    const { patient_id, caregiver_id, start_date } = req.body;
    if (!patient_id || !caregiver_id) {
      return res.status(400).json({ success: false, message: 'patient_id and caregiver_id are required' });
    }

    await db.query(`
      INSERT INTO Patient_Caregiver_Assignment (patient_id, caregiver_id, start_date, end_date)
      VALUES (?, ?, COALESCE(?, CURDATE()), NULL)
      ON DUPLICATE KEY UPDATE end_date = NULL;
    `, [patient_id, caregiver_id, start_date]);

    res.json({ success: true, message: 'Caregiver assigned to patient successfully.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// DELETE /api/admin/assignments/:patientId/:caregiverId - End assignment
router.delete('/assignments/:patientId/:caregiverId', authenticateToken, authorizeRoles('Admin'), async (req, res) => {
  try {
    const patientId = req.params.patientId;
    const caregiverId = req.params.caregiverId;

    await db.query(`
      UPDATE Patient_Caregiver_Assignment
      SET end_date = CURDATE()
      WHERE patient_id = ? AND caregiver_id = ?;
    `, [patientId, caregiverId]);

    res.json({ success: true, message: 'Caregiver assignment ended.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET /api/admin/system-stats - System health & DBMS stats
router.get('/system-stats', authenticateToken, authorizeRoles('Admin'), async (req, res) => {
  try {
    const stats = await db.query(`
      SELECT 
        (SELECT COUNT(*) FROM User_Account) AS total_users,
        (SELECT COUNT(*) FROM Patient) AS total_patients,
        (SELECT COUNT(*) FROM Caregiver) AS total_caregivers,
        (SELECT COUNT(*) FROM Doctor) AS total_doctors,
        (SELECT COUNT(*) FROM Device WHERE status = 'Active') AS active_devices,
        (SELECT COUNT(*) FROM Session WHERE end_time IS NULL) AS ongoing_sessions,
        (SELECT COUNT(*) FROM Alert WHERE status = 'pending') AS pending_alerts,
        (SELECT COUNT(*) FROM Audit_Log) AS total_audit_entries;
    `);

    res.json({ success: true, data: stats[0] });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
