const express = require('express');
const router = express.Router();
const db = require('../db');
const realtime = require('../realtime');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

async function resolvePatientIdentity(req) {
  let patientId = req.body.patient_id || req.user.patient_id;
  let patientName = req.user.name || null;

  if (!patientId) {
    const p = await db.query('SELECT patient_id, name FROM Patient WHERE user_id = ?', [req.user.user_id]);
    if (p.length > 0) {
      patientId = p[0].patient_id;
      patientName = patientName || p[0].name;
    }
  } else if (!patientName) {
    try {
      const p = await db.query('SELECT name FROM Patient WHERE patient_id = ?', [patientId]);
      if (p.length > 0) patientName = p[0].name;
    } catch {}
  }

  return {
    patientId,
    patientName: patientName || req.user.username || 'Patient'
  };
}

// POST /api/messages - Log a spoken or decoded message into Message_History
// RESTRICTED TO PATIENT ONLY - Doctors, Caregivers, and Admins cannot send messages!
// (Database Trigger trg_auto_create_emergency_alert will automatically fire if emergency!)
router.post('/', authenticateToken, authorizeRoles('Patient'), async (req, res) => {
  try {
    const { patientId, patientName } = await resolvePatientIdentity(req);
    const { session_id, message_text, method, delivered_to, attempt_id, morse_pattern } = req.body;

    if (!patientId || !message_text) {
      return res.status(400).json({ success: false, message: 'patient_id and message_text are required.' });
    }

    const messageMethod = method || 'morse';
    const targetDesk = delivered_to || 'Caregiver Alert Monitor';

    let result;
    try {
      result = await db.query(`
        INSERT INTO Message_History (session_id, patient_id, message_text, method, timestamp, delivered_to)
        VALUES (?, ?, ?, ?, NOW(), ?);
      `, [session_id || null, patientId, message_text.trim(), messageMethod, targetDesk]);
    } catch (insertErr) {
      // Fallback if existing MySQL schema ENUM doesn't yet include 'tap'
      if (messageMethod === 'tap' && /truncated|data too long|enum/i.test(insertErr.message || '')) {
        result = await db.query(`
          INSERT INTO Message_History (session_id, patient_id, message_text, method, timestamp, delivered_to)
          VALUES (?, ?, ?, 'morse', NOW(), ?);
        `, [session_id || null, patientId, message_text.trim(), targetDesk]);
      } else {
        throw insertErr;
      }
    }

    const newHistoryId = result.insertId;

    // Check if the trigger auto-created an Alert
    const triggeredAlerts = await db.query(`
      SELECT alert_id, severity, status 
      FROM Alert 
      WHERE history_id = ?;
    `, [newHistoryId]);

    const hasAlert = triggeredAlerts.length > 0;

    realtime.broadcastEvent('message_sent', {
      history_id: newHistoryId,
      patient_id: Number(patientId),
      patient_name: patientName,
      message_text: message_text.trim(),
      method: messageMethod,
      timestamp: new Date().toISOString()
    });

    const recipientUserIds = await realtime.getAssignedCaretakerUserIds(db, patientId);
    realtime.recordPatientSpeechForCaretakers({
      patient_id: Number(patientId),
      patient_name: patientName,
      message_text: message_text.trim(),
      morse_pattern: morse_pattern || null,
      method: messageMethod,
      status: hasAlert ? 'alert' : 'spoken',
      attempt_id: attempt_id || null,
      history_id: newHistoryId,
      alert_id: hasAlert ? triggeredAlerts[0].alert_id : null,
      alert_severity: hasAlert ? triggeredAlerts[0].severity : null,
      recipient_user_ids: recipientUserIds
    });

    if (hasAlert) {
      realtime.broadcastEvent('alert_created', {
        alert_id: triggeredAlerts[0].alert_id,
        patient_id: Number(patientId),
        patient_name: patientName,
        message_text: message_text.trim(),
        severity: triggeredAlerts[0].severity || 'Critical',
        status: triggeredAlerts[0].status || 'pending',
        raised_at: new Date().toISOString()
      });
    }

    res.status(201).json({
      success: true,
      message: 'Message logged successfully to database.',
      history_id: newHistoryId,
      emergency_alert_triggered: hasAlert,
      alert: hasAlert ? triggeredAlerts[0] : null
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST /api/messages/attempt - Live/partial patient speech attempt (logged to Caretaker Log when Notify is ON)
router.post('/attempt', authenticateToken, authorizeRoles('Patient'), async (req, res) => {
  try {
    const { patientId, patientName } = await resolvePatientIdentity(req);
    const { attempt_id, message_text, morse_pattern, method } = req.body;

    const cleanText = String(message_text || '').trim();
    const cleanMorse = String(morse_pattern || '').trim();

    if (!patientId || (!cleanText && !cleanMorse)) {
      return res.status(400).json({ success: false, message: 'patient_id and message_text or morse_pattern are required.' });
    }

    const recipientUserIds = await realtime.getAssignedCaretakerUserIds(db, patientId);
    const recorded = realtime.recordPatientSpeechForCaretakers({
      patient_id: Number(patientId),
      patient_name: patientName,
      message_text: cleanText || `Trying Morse: ${cleanMorse}`,
      morse_pattern: cleanMorse || null,
      method: method || 'morse',
      status: 'trying',
      attempt_id: attempt_id || null,
      recipient_user_ids: recipientUserIds
    });

    res.status(201).json({
      success: true,
      logged_to_caretakers: recorded.loggedCount
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET /api/messages/history - Search and filter communication history (Role-scoped)
router.get('/history', authenticateToken, async (req, res) => {
  try {
    const { patient_id, method, search, startDate, endDate, limit } = req.query;

    let sql = `
      SELECT 
        mh.history_id,
        mh.session_id,
        mh.patient_id,
        p.name AS patient_name,
        mh.message_text,
        mh.method,
        mh.timestamp,
        mh.delivered_to,
        a.alert_id,
        a.severity AS alert_severity,
        a.status AS alert_status
      FROM Message_History mh
      JOIN Patient p ON mh.patient_id = p.patient_id
      LEFT JOIN Alert a ON mh.history_id = a.history_id
      WHERE 1=1
    `;
    const params = [];

    // Role-based scope filtering
    if (req.user.role === 'Patient') {
      let patientId = req.user.patient_id;
      if (!patientId) {
        const p = await db.query('SELECT patient_id FROM Patient WHERE user_id = ?', [req.user.user_id]);
        if (p.length > 0) patientId = p[0].patient_id;
      }
      sql += ' AND mh.patient_id = ?';
      params.push(patientId || 0);
    } else if (req.user.role === 'Caregiver') {
      let caregiverId = req.user.caregiver_id;
      if (!caregiverId) {
        const c = await db.query('SELECT caregiver_id FROM Caregiver WHERE user_id = ?', [req.user.user_id]);
        if (c.length > 0) caregiverId = c[0].caregiver_id;
      }
      sql += ` AND mh.patient_id IN (
        SELECT patient_id FROM Patient_Caregiver_Assignment 
        WHERE caregiver_id = ? AND (end_date IS NULL OR end_date >= CURDATE())
      )`;
      params.push(caregiverId || 0);

      if (patient_id) {
        sql += ' AND mh.patient_id = ?';
        params.push(patient_id);
      }
    } else if (req.user.role === 'Doctor') {
      let hospitalId = req.user.hospital_id;
      if (!hospitalId) {
        const d = await db.query('SELECT hospital_id FROM Doctor WHERE user_id = ?', [req.user.user_id]);
        if (d.length > 0) hospitalId = d[0].hospital_id;
      }
      sql += ' AND p.hospital_id = ?';
      params.push(hospitalId || 0);

      if (patient_id) {
        sql += ' AND mh.patient_id = ?';
        params.push(patient_id);
      }
    } else if (req.user.role === 'Admin') {
      if (patient_id) {
        sql += ' AND mh.patient_id = ?';
        params.push(patient_id);
      }
    }

    if (method && method !== 'all') {
      sql += ' AND mh.method = ?';
      params.push(method);
    }

    if (search && search.trim()) {
      sql += ' AND mh.message_text LIKE ?';
      params.push(`%${search.trim()}%`);
    }

    if (startDate) {
      sql += ' AND mh.timestamp >= ?';
      params.push(startDate + ' 00:00:00');
    }

    if (endDate) {
      sql += ' AND mh.timestamp <= ?';
      params.push(endDate + ' 23:59:59');
    }

    sql += ' ORDER BY mh.timestamp DESC';

    const maxRows = parseInt(limit || '100', 10);
    sql += ' LIMIT ?';
    params.push(maxRows);

    const history = await db.query(sql, params);
    res.json({ success: true, count: history.length, data: history });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET /api/messages/saved - Get predefined and custom saved messages
router.get('/saved', authenticateToken, async (req, res) => {
  try {
    let patientId = req.query.patient_id || (req.user ? req.user.patient_id : null);

    const categories = await db.query('SELECT * FROM Message_Category ORDER BY category_id');

    let sql = `
      SELECT 
        sm.msg_id,
        sm.patient_id,
        sm.category_id,
        mc.name AS category_name,
        sm.text,
        sm.priority
      FROM Saved_Message sm
      JOIN Message_Category mc ON sm.category_id = mc.category_id
      WHERE (sm.patient_id IS NULL OR sm.patient_id = ?)
      ORDER BY sm.category_id, sm.msg_id;
    `;

    const messages = await db.query(sql, [patientId || 0]);

    res.json({
      success: true,
      categories,
      data: messages
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST /api/messages/saved - Create a new saved phrase (Patient, Caregiver, Admin)
router.post('/saved', authenticateToken, authorizeRoles('Patient', 'Caregiver', 'Admin'), async (req, res) => {
  try {
    let patientId = req.body.patient_id || req.user.patient_id;
    const { category_id, text, priority } = req.body;

    if (!text || !category_id) {
      return res.status(400).json({ success: false, message: 'text and category_id are required' });
    }

    const result = await db.query(`
      INSERT INTO Saved_Message (patient_id, category_id, text, priority)
      VALUES (?, ?, ?, ?);
    `, [patientId || null, category_id, text.trim(), priority || 'Medium']);

    res.status(201).json({
      success: true,
      message: 'Phrase saved successfully.',
      msg_id: result.insertId
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// PUT /api/messages/saved/:id - Update phrase (Triggers audit log!)
router.put('/saved/:id', authenticateToken, authorizeRoles('Patient', 'Caregiver', 'Admin'), async (req, res) => {
  try {
    const msgId = req.params.id;
    const { text, priority, category_id } = req.body;

    await db.query(`
      UPDATE Saved_Message
      SET text = COALESCE(?, text),
          priority = COALESCE(?, priority),
          category_id = COALESCE(?, category_id)
      WHERE msg_id = ?;
    `, [text, priority, category_id, msgId]);

    res.json({ success: true, message: 'Saved phrase updated. Audit log captured change.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// DELETE /api/messages/saved/:id - Delete phrase (Triggers audit log!)
router.delete('/saved/:id', authenticateToken, authorizeRoles('Patient', 'Caregiver', 'Admin'), async (req, res) => {
  try {
    const msgId = req.params.id;
    await db.query('DELETE FROM Saved_Message WHERE msg_id = ?', [msgId]);
    res.json({ success: true, message: 'Saved phrase removed. Audit log captured deletion.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET /api/messages/suggestions - Personalized frequent words & phrases for predictive typing
router.get('/suggestions', authenticateToken, async (req, res) => {
  try {
    let patientId = req.query.patient_id || (req.user ? req.user.patient_id : null);
    if (!patientId && req.user && req.user.role === 'Patient') {
      const p = await db.query('SELECT patient_id FROM Patient WHERE user_id = ?', [req.user.user_id]);
      if (p.length > 0) patientId = p[0].patient_id;
    }

    const history = await db.query(
      'SELECT patient_id, message_text FROM Message_History WHERE patient_id = ? ORDER BY timestamp DESC LIMIT 50',
      [patientId || 0]
    );
    const saved = await db.query(
      'SELECT text FROM Saved_Message WHERE patient_id IS NULL OR patient_id = ? LIMIT 30',
      [patientId || 0]
    );

    const phraseFreq = new Map();
    const wordFreq = new Map();

    (history || []).forEach(row => {
      if (patientId && row.patient_id && Number(row.patient_id) !== Number(patientId)) return;
      const txt = String(row.message_text || '').trim();
      if (!txt) return;
      phraseFreq.set(txt, (phraseFreq.get(txt) || 0) + 2);
      txt.toUpperCase().split(/[^A-Z0-9']+/).forEach(w => {
        if (w.length >= 2) wordFreq.set(w, (wordFreq.get(w) || 0) + 2);
      });
    });

    (saved || []).forEach(row => {
      const txt = String(row.text || '').trim();
      if (!txt) return;
      phraseFreq.set(txt, (phraseFreq.get(txt) || 0) + 1);
      txt.toUpperCase().split(/[^A-Z0-9']+/).forEach(w => {
        if (w.length >= 2) wordFreq.set(w, (wordFreq.get(w) || 0) + 1);
      });
    });

    const topPhrases = [...phraseFreq.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(e => e[0]);

    const topWords = [...wordFreq.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 30)
      .map(e => e[0]);

    res.json({ success: true, phrases: topPhrases, words: topWords });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// DELETE /api/messages/history/clear - Clear history for a patient
router.delete('/history/clear', authenticateToken, authorizeRoles('Patient', 'Admin'), async (req, res) => {
  try {
    let patientId = req.query.patient_id || req.user.patient_id;
    if (req.user.role === 'Patient') {
      patientId = req.user.patient_id;
    }
    if (patientId) {
      await db.query('DELETE FROM Message_History WHERE patient_id = ?', [patientId]);
    }
    res.json({ success: true, message: 'History cleared successfully.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
