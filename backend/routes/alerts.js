const express = require('express');
const router = express.Router();
const db = require('../db');
const realtime = require('../realtime');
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

    let alertPatientId = null;
    try {
      const rows = await db.query('SELECT alert_id, patient_id, severity FROM Alert WHERE alert_id = ?', [alertId]);
      if (rows.length > 0) alertPatientId = rows[0].patient_id;
    } catch {}

    const senderName = req.user.name || req.user.username || 'Caregiver';
    realtime.broadcastEvent('alert_updated', {
      alert_id: alertId,
      patient_id: alertPatientId,
      status: 'acknowledged',
      caregiver_id: caregiverId,
      caregiver_name: senderName
    });

    if (alertPatientId) {
      realtime.addReply({
        patient_id: alertPatientId,
        sender_name: senderName,
        sender_role: req.user.role,
        alert_id: alertId,
        message: `${senderName} acknowledged your alert and is on the way.`
      });
    }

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

    let alertPatientId = null;
    try {
      const rows = await db.query('SELECT alert_id, patient_id FROM Alert WHERE alert_id = ?', [alertId]);
      if (rows.length > 0) alertPatientId = rows[0].patient_id;
    } catch {}

    realtime.broadcastEvent('alert_updated', {
      alert_id: alertId,
      patient_id: alertPatientId,
      status: 'resolved',
      caregiver_name: req.user.name || req.user.username || 'Caregiver'
    });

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

// GET /api/alerts/my-status - Patient checks their active/recent alert status & caregiver replies
router.get('/my-status', authenticateToken, authorizeRoles('Patient', 'Admin'), async (req, res) => {
  try {
    let patientId = req.query.patient_id || req.user.patient_id;
    if (!patientId) {
      const p = await db.query('SELECT patient_id FROM Patient WHERE user_id = ?', [req.user.user_id]);
      if (p.length > 0) patientId = p[0].patient_id;
    }
    if (!patientId) {
      return res.json({ success: true, alerts: [], replies: [] });
    }

    const rows = await db.query(`
      SELECT a.alert_id, a.patient_id, a.severity, a.status, a.raised_at, a.acknowledged_at,
             c.name AS acknowledged_by_name, mh.message_text
      FROM Alert a
      LEFT JOIN Caregiver c ON a.acknowledged_by = c.caregiver_id
      LEFT JOIN Message_History mh ON a.history_id = mh.history_id
      WHERE a.patient_id = ?
      ORDER BY a.raised_at DESC
      LIMIT 5;
    `, [patientId]);

    const patientAlerts = (rows || []).filter(a => Number(a.patient_id) === Number(patientId)).slice(0, 5);
    res.json({
      success: true,
      alerts: patientAlerts,
      replies: realtime.getReplies(patientId)
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST /api/alerts/reply - Caregiver/Doctor/Admin sends quick two-way reply to patient
router.post('/reply', authenticateToken, authorizeRoles('Caregiver', 'Doctor', 'Admin'), async (req, res) => {
  try {
    const { patient_id, message, alert_id } = req.body;
    if (!patient_id || !message || !String(message).trim()) {
      return res.status(400).json({ success: false, message: 'patient_id and message are required.' });
    }

    const reply = realtime.addReply({
      patient_id,
      sender_name: req.user.name || req.user.username || req.user.role,
      sender_role: req.user.role,
      message,
      alert_id: alert_id || null
    });

    res.status(201).json({ success: true, data: reply });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
