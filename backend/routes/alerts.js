const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

// GET /api/alerts - List alerts (Caregiver = Assigned patients, Doctor = Hospital patients, Admin = All)
router.get('/', authenticateToken, authorizeRoles('Caregiver', 'Doctor', 'Admin'), async (req, res) => {
  try {
    const { status, patient_id } = req.query;

    let sql = `
      SELECT 
        a.alert_id,
        a.patient_id,
        p.name AS patient_name,
        p.condition_desc,
        p.severity_level,
        a.history_id,
        mh.message_text,
        a.severity,
        a.status,
        a.raised_at,
        TIMESTAMPDIFF(SECOND, a.raised_at, NOW()) AS elapsed_seconds,
        a.acknowledged_by,
        c.name AS acknowledged_by_name,
        a.acknowledged_at,
        TIMESTAMPDIFF(SECOND, a.raised_at, a.acknowledged_at) AS response_seconds
      FROM Alert a
      JOIN Patient p ON a.patient_id = p.patient_id
      LEFT JOIN Message_History mh ON a.history_id = mh.history_id
      LEFT JOIN Caregiver c ON a.acknowledged_by = c.caregiver_id
      WHERE 1=1
    `;
    const params = [];

    if (req.user.role === 'Caregiver') {
      let caregiverId = req.user.caregiver_id;
      if (!caregiverId) {
        const cg = await db.query('SELECT caregiver_id FROM Caregiver WHERE user_id = ?', [req.user.user_id]);
        if (cg.length > 0) caregiverId = cg[0].caregiver_id;
      }
      sql += ` AND a.patient_id IN (
        SELECT patient_id FROM Patient_Caregiver_Assignment 
        WHERE caregiver_id = ? AND (end_date IS NULL OR end_date >= CURDATE())
      )`;
      params.push(caregiverId || 0);
    } else if (req.user.role === 'Doctor') {
      let hospitalId = req.user.hospital_id;
      if (!hospitalId) {
        const d = await db.query('SELECT hospital_id FROM Doctor WHERE user_id = ?', [req.user.user_id]);
        if (d.length > 0) hospitalId = d[0].hospital_id;
      }
      sql += ' AND p.hospital_id = ?';
      params.push(hospitalId || 0);
    }

    if (status && status !== 'all') {
      sql += ' AND a.status = ?';
      params.push(status);
    }

    if (patient_id) {
      sql += ' AND a.patient_id = ?';
      params.push(patient_id);
    }

    sql += ' ORDER BY FIELD(a.status, "pending", "acknowledged", "resolved"), a.raised_at DESC';

    const alerts = await db.query(sql, params);
    res.json({ success: true, count: alerts.length, data: alerts });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST /api/alerts/:id/acknowledge - Acknowledge alert via stored procedure
router.post('/:id/acknowledge', authenticateToken, authorizeRoles('Caregiver', 'Doctor', 'Admin'), async (req, res) => {
  try {
    const alertId = parseInt(req.params.id, 10);
    let caregiverId = req.body.caregiver_id || req.user.caregiver_id;

    if (!caregiverId) {
      const c = await db.query('SELECT caregiver_id FROM Caregiver WHERE user_id = ?', [req.user.user_id]);
      if (c.length > 0) caregiverId = c[0].caregiver_id;
    }

    if (!caregiverId) {
      const c = await db.query('SELECT caregiver_id FROM Caregiver LIMIT 1');
      if (c.length > 0) caregiverId = c[0].caregiver_id;
    }

    // Call AcknowledgeAlert stored procedure
    await db.query('CALL AcknowledgeAlert(?, ?)', [alertId, caregiverId]);

    res.json({
      success: true,
      message: 'Alert acknowledged successfully.',
      alert_id: alertId,
      caregiver_id: caregiverId
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST /api/alerts/:id/resolve - Mark alert as resolved via ResolveAlert stored procedure
router.post('/:id/resolve', authenticateToken, authorizeRoles('Caregiver', 'Doctor', 'Admin'), async (req, res) => {
  try {
    const alertId = parseInt(req.params.id, 10);
    let caregiverId = req.body.caregiver_id || req.user.caregiver_id;

    if (!caregiverId) {
      const c = await db.query('SELECT caregiver_id FROM Caregiver WHERE user_id = ?', [req.user.user_id]);
      if (c.length > 0) caregiverId = c[0].caregiver_id;
    }

    if (!caregiverId) {
      caregiverId = 1;
    }

    try {
      await db.query('CALL ResolveAlert(?, ?)', [alertId, caregiverId]);
    } catch (procErr) {
      // Fallback direct update if procedure not compiled
      await db.query(`
        UPDATE Alert
        SET status = 'resolved'
        WHERE alert_id = ?;
      `, [alertId]);
    }

    res.json({ success: true, message: 'Alert resolved successfully.', alert_id: alertId });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET /api/alerts/active-count - Pending alerts badge count (Caregiver, Doctor, Admin)
router.get('/active-count', authenticateToken, authorizeRoles('Caregiver', 'Doctor', 'Admin'), async (req, res) => {
  try {
    let sql = 'SELECT COUNT(*) AS pending_count FROM Alert a JOIN Patient p ON a.patient_id = p.patient_id WHERE a.status = "pending"';
    const params = [];

    if (req.user.role === 'Caregiver') {
      let caregiverId = req.user.caregiver_id;
      if (!caregiverId) {
        const cg = await db.query('SELECT caregiver_id FROM Caregiver WHERE user_id = ?', [req.user.user_id]);
        if (cg.length > 0) caregiverId = cg[0].caregiver_id;
      }
      sql += ` AND a.patient_id IN (
        SELECT patient_id FROM Patient_Caregiver_Assignment 
        WHERE caregiver_id = ? AND (end_date IS NULL OR end_date >= CURDATE())
      )`;
      params.push(caregiverId || 0);
    } else if (req.user.role === 'Doctor') {
      let hospitalId = req.user.hospital_id;
      if (!hospitalId) {
        const d = await db.query('SELECT hospital_id FROM Doctor WHERE user_id = ?', [req.user.user_id]);
        if (d.length > 0) hospitalId = d[0].hospital_id;
      }
      sql += ' AND p.hospital_id = ?';
      params.push(hospitalId || 0);
    }

    const count = await db.query(sql, params);
    res.json({ success: true, pending_count: count[0].pending_count });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
