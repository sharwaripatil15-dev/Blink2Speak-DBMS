const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticateToken } = require('../middleware/auth');

// GET /api/settings - Retrieve patient settings
router.get('/', authenticateToken, async (req, res) => {
  try {
    let patientId = req.query.patient_id || req.user.patient_id;

    if (!patientId) {
      const p = await db.query('SELECT patient_id FROM Patient WHERE user_id = ?', [req.user.user_id]);
      if (p.length > 0) patientId = p[0].patient_id;
    }

    if (!patientId) {
      // Return defaults if not logged in as a specific patient
      return res.json({
        success: true,
        data: {
          patient_id: null,
          blink_threshold: 0.20,
          sensitivity: 5,
          voice_type: 'calm',
          language: 'en-IN',
          speech_speed: 0.90
        }
      });
    }

    const rows = await db.query('SELECT * FROM User_Settings WHERE patient_id = ?', [patientId]);

    if (rows.length === 0) {
      // Create defaults
      await db.query(`
        INSERT INTO User_Settings (patient_id, blink_threshold, sensitivity, voice_type, language, speech_speed)
        VALUES (?, 0.20, 5, 'calm', 'en-IN', 0.90)
        ON DUPLICATE KEY UPDATE patient_id = patient_id;
      `, [patientId]);
      return res.json({
        success: true,
        data: { patient_id: patientId, blink_threshold: 0.20, sensitivity: 5, voice_type: 'calm', language: 'en-IN', speech_speed: 0.90 }
      });
    }

    res.json({ success: true, data: rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// PUT /api/settings - Save patient calibration
// (Database trigger trg_update_device_calibration automatically updates Device.last_calibrated!)
router.put('/', authenticateToken, async (req, res) => {
  try {
    let patientId = req.body.patient_id || req.user.patient_id;
    const { blink_threshold, sensitivity, voice_type, language, speech_speed } = req.body;

    if (!patientId) {
      const p = await db.query('SELECT patient_id FROM Patient WHERE user_id = ?', [req.user.user_id]);
      if (p.length > 0) patientId = p[0].patient_id;
    }

    if (!patientId) {
      return res.status(400).json({ success: false, message: 'patient_id required' });
    }

    await db.query(`
      INSERT INTO User_Settings (patient_id, blink_threshold, sensitivity, voice_type, language, speech_speed)
      VALUES (?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE 
        blink_threshold = VALUES(blink_threshold),
        sensitivity = VALUES(sensitivity),
        voice_type = VALUES(voice_type),
        language = VALUES(language),
        speech_speed = VALUES(speech_speed);
    `, [
      patientId,
      blink_threshold || 0.20,
      sensitivity || 5,
      voice_type || 'calm',
      language || 'en-IN',
      speech_speed || 0.90
    ]);

    // Check device calibration updated by trigger
    const devices = await db.query('SELECT device_id, camera_type, last_calibrated FROM Device WHERE patient_id = ?', [patientId]);

    res.json({
      success: true,
      message: 'Settings saved in DBMS. Device calibration updated via trigger.',
      device: devices.length > 0 ? devices[0] : null
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
