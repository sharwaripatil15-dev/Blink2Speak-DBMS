const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

// POST /api/sessions/start - Begin a communication session (Patient only)
router.post('/start', authenticateToken, authorizeRoles('Patient'), async (req, res) => {
  try {
    let patientId = req.body.patient_id || req.user.patient_id;
    let deviceId = req.body.device_id || null;

    if (!patientId) {
      const p = await db.query('SELECT patient_id FROM Patient WHERE user_id = ?', [req.user.user_id]);
      if (p.length > 0) patientId = p[0].patient_id;
    }

    if (!patientId) {
      return res.status(400).json({ success: false, message: 'patient_id is required' });
    }

    // If device not specified, look up patient's active device
    if (!deviceId) {
      const d = await db.query('SELECT device_id FROM Device WHERE patient_id = ? LIMIT 1', [patientId]);
      if (d.length > 0) deviceId = d[0].device_id;
    }

    const result = await db.query(`
      INSERT INTO Session (patient_id, device_id, start_time, accuracy)
      VALUES (?, ?, NOW(), 0.00);
    `, [patientId, deviceId]);

    const sessionId = result.insertId;

    // Set device status to Active
    if (deviceId) {
      await db.query("UPDATE Device SET status = 'Active' WHERE device_id = ?", [deviceId]);
    }

    res.status(201).json({
      success: true,
      message: 'Session started successfully.',
      session_id: sessionId,
      patient_id: patientId,
      device_id: deviceId
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST /api/sessions/end - End session via ACID Stored Procedure (Patient only)
router.post('/end', authenticateToken, authorizeRoles('Patient'), async (req, res) => {
  try {
    const { session_id, accuracy } = req.body;

    if (!session_id) {
      return res.status(400).json({ success: false, message: 'session_id is required' });
    }

    const calculatedAccuracy = accuracy !== undefined ? Math.min(100, Math.max(0, parseFloat(accuracy))) : 90.00;

    // Call EndSession stored procedure
    await db.query('CALL EndSession(?, ?)', [session_id, calculatedAccuracy]);

    res.json({
      success: true,
      message: 'Session closed atomically via stored procedure EndSession.',
      session_id,
      accuracy: calculatedAccuracy
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST /api/sessions/:id/blink - Log an eye-blink event (Patient only)
router.post('/:id/blink', authenticateToken, authorizeRoles('Patient'), async (req, res) => {
  try {
    const sessionId = req.params.id;
    const { duration_ms, type } = req.body;

    if (!duration_ms || !type) {
      return res.status(400).json({ success: false, message: 'duration_ms and type (short/long/double) are required' });
    }

    const result = await db.query(`
      INSERT INTO Blink_Event (session_id, timestamp, duration_ms, type)
      VALUES (?, NOW(), ?, ?);
    `, [sessionId, duration_ms, type]);

    res.status(201).json({
      success: true,
      event_id: result.insertId,
      type
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET /api/sessions/patient/:patientId - Session history for a patient (Scoped to role)
router.get('/patient/:patientId', authenticateToken, async (req, res) => {
  try {
    const patientId = parseInt(req.params.patientId, 10);

    // Role-based scope checking
    if (req.user.role === 'Patient') {
      let ownPatientId = req.user.patient_id;
      if (!ownPatientId) {
        const p = await db.query('SELECT patient_id FROM Patient WHERE user_id = ?', [req.user.user_id]);
        if (p.length > 0) ownPatientId = p[0].patient_id;
      }
      if (ownPatientId && ownPatientId !== patientId) {
        return res.status(403).json({ success: false, message: 'Forbidden: You can only view your own sessions.' });
      }
    } else if (req.user.role === 'Caregiver') {
      let caregiverId = req.user.caregiver_id;
      if (!caregiverId) {
        const c = await db.query('SELECT caregiver_id FROM Caregiver WHERE user_id = ?', [req.user.user_id]);
        if (c.length > 0) caregiverId = c[0].caregiver_id;
      }
      const assigned = await db.query(`
        SELECT 1 FROM Patient_Caregiver_Assignment 
        WHERE caregiver_id = ? AND patient_id = ? AND (end_date IS NULL OR end_date >= CURDATE())
      `, [caregiverId, patientId]);
      if (assigned.length === 0) {
        return res.status(403).json({ success: false, message: 'Forbidden: Patient is not assigned to your active care schedule.' });
      }
    } else if (req.user.role === 'Doctor') {
      let hospitalId = req.user.hospital_id;
      if (!hospitalId) {
        const d = await db.query('SELECT hospital_id FROM Doctor WHERE user_id = ?', [req.user.user_id]);
        if (d.length > 0) hospitalId = d[0].hospital_id;
      }
      const inHospital = await db.query('SELECT 1 FROM Patient WHERE patient_id = ? AND hospital_id = ?', [patientId, hospitalId]);
      if (inHospital.length === 0) {
        return res.status(403).json({ success: false, message: 'Forbidden: Patient does not belong to your hospital.' });
      }
    }

    const sessions = await db.query(`
      SELECT 
        s.*,
        TIMESTAMPDIFF(MINUTE, s.start_time, IFNULL(s.end_time, NOW())) AS duration_minutes,
        COUNT(b.event_id) AS blinks_count
      FROM Session s
      LEFT JOIN Blink_Event b ON s.session_id = b.session_id
      WHERE s.patient_id = ?
      GROUP BY s.session_id
      ORDER BY s.start_time DESC;
    `, [patientId]);

    res.json({ success: true, count: sessions.length, data: sessions });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
