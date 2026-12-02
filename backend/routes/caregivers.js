const express = require('express');
const router = express.Router();
const db = require('../db');
const realtime = require('../realtime');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

// GET /api/caregivers/notify-status - Get caregiver Notify toggle state
router.get('/notify-status', authenticateToken, authorizeRoles('Caregiver', 'Admin', 'Doctor'), (req, res) => {
  res.json({
    success: true,
    enabled: realtime.isNotifyEnabled(req.user.user_id)
  });
});

// PUT /api/caregivers/notify-status - Toggle caregiver Notify state ON/OFF
router.put('/notify-status', authenticateToken, authorizeRoles('Caregiver', 'Admin', 'Doctor'), (req, res) => {
  const enabled = Boolean(req.body && req.body.enabled);
  const updated = realtime.setNotifyEnabled(req.user.user_id, enabled);
  res.json({
    success: true,
    enabled: updated,
    message: updated ? 'Caretaker notifications turned ON.' : 'Caretaker notifications turned OFF.'
  });
});

// GET /api/caregivers/speech-log - Live & Notify-captured patient speech & attempts log
router.get('/speech-log', authenticateToken, authorizeRoles('Caregiver', 'Admin', 'Doctor'), async (req, res) => {
  try {
    const userId = req.user.user_id;

    if (!realtime.isLogInitialized(userId)) {
      let seedRows = [];
      if (req.user.role === 'Caregiver') {
        let caregiverId = req.user.caregiver_id;
        if (!caregiverId) {
          const cg = await db.query('SELECT caregiver_id FROM Caregiver WHERE user_id = ?', [userId]);
          if (cg.length > 0) caregiverId = cg[0].caregiver_id;
        }
        const rows = await db.query(`
          SELECT mh.history_id, mh.patient_id, p.name AS patient_name, mh.message_text, mh.method, mh.timestamp,
                 a.alert_id, a.severity AS alert_severity, a.status AS alert_status
          FROM Message_History mh
          JOIN Patient p ON mh.patient_id = p.patient_id
          LEFT JOIN Alert a ON mh.history_id = a.history_id
          WHERE mh.patient_id IN (
            SELECT patient_id FROM Patient_Caregiver_Assignment
            WHERE caregiver_id = ? AND (end_date IS NULL OR end_date >= CURDATE())
          )
          ORDER BY mh.timestamp DESC
          LIMIT 40
        `, [caregiverId || 0]);

        if (!db.isDbConnected()) {
          const mock = require('../mock_store');
          const assignedIds = new Set(
            (mock.assignments || [])
              .filter(a => Number(a.caregiver_id) === Number(caregiverId) && !a.end_date)
              .map(a => Number(a.patient_id))
          );
          seedRows = (rows || []).filter(r => assignedIds.has(Number(r.patient_id)));
        } else {
          seedRows = rows || [];
        }
      } else {
        seedRows = await db.query(`
          SELECT mh.history_id, mh.patient_id, p.name AS patient_name, mh.message_text, mh.method, mh.timestamp,
                 a.alert_id, a.severity AS alert_severity, a.status AS alert_status
          FROM Message_History mh
          JOIN Patient p ON mh.patient_id = p.patient_id
          LEFT JOIN Alert a ON mh.history_id = a.history_id
          ORDER BY mh.timestamp DESC
          LIMIT 40
        `);
      }
      realtime.seedCaretakerLog(userId, seedRows);
    }

    let entries = realtime.getCaretakerLog(userId);
    const { patient_id, status, search, limit } = req.query;

    if (patient_id) {
      entries = entries.filter(e => Number(e.patient_id) === Number(patient_id));
    }
    if (status && status !== 'all') {
      entries = entries.filter(e => e.status === status);
    }
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      entries = entries.filter(e =>
        (e.message_text && e.message_text.toLowerCase().includes(q)) ||
        (e.patient_name && e.patient_name.toLowerCase().includes(q))
      );
    }

    const maxRows = parseInt(limit || '100', 10);
    res.json({
      success: true,
      notify_enabled: realtime.isNotifyEnabled(userId),
      count: Math.min(entries.length, maxRows),
      data: entries.slice(0, maxRows)
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// DELETE /api/caregivers/speech-log - Clear caretaker speech log
router.delete('/speech-log', authenticateToken, authorizeRoles('Caregiver', 'Admin'), (req, res) => {
  realtime.clearCaretakerLog(req.user.user_id);
  res.json({ success: true, message: 'Caretaker speech log cleared.' });
});

// GET /api/caregivers/my-patients - Patients assigned to logged-in caregiver
router.get('/my-patients', authenticateToken, authorizeRoles('Caregiver', 'Admin', 'Doctor'), async (req, res) => {
  try {
    let caregiverId = req.user.caregiver_id;

    // If query specifies caregiver_id (e.g. for Admin/Doctor review)
    if (req.query.caregiver_id && (req.user.role === 'Admin' || req.user.role === 'Doctor')) {
      caregiverId = req.query.caregiver_id;
    }

    if (!caregiverId && req.user.role === 'Caregiver') {
      // Look up caregiver_id by user_id
      const rows = await db.query('SELECT caregiver_id FROM Caregiver WHERE user_id = ?', [req.user.user_id]);
      if (rows.length > 0) caregiverId = rows[0].caregiver_id;
    }

    let sql = `
      SELECT 
        p.patient_id,
        p.name AS patient_name,
        p.age,
        p.gender,
        p.condition_desc,
        p.severity_level,
        h.name AS hospital_name,
        pca.start_date AS assignment_start,
        d.camera_type,
        d.status AS device_status,
        (SELECT COUNT(*) FROM Alert a WHERE a.patient_id = p.patient_id AND a.status = 'pending') AS pending_alerts_count,
        (SELECT message_text FROM Message_History mh WHERE mh.patient_id = p.patient_id ORDER BY mh.timestamp DESC LIMIT 1) AS last_message,
        (SELECT timestamp FROM Message_History mh WHERE mh.patient_id = p.patient_id ORDER BY mh.timestamp DESC LIMIT 1) AS last_message_time
      FROM Patient_Caregiver_Assignment pca
      JOIN Patient p ON pca.patient_id = p.patient_id
      JOIN Hospital h ON p.hospital_id = h.hospital_id
      LEFT JOIN Device d ON p.patient_id = d.patient_id
      WHERE (pca.end_date IS NULL OR pca.end_date >= CURDATE())
    `;

    const params = [];
    if (caregiverId) {
      sql += ' AND pca.caregiver_id = ?';
      params.push(caregiverId);
    }
    sql += ' ORDER BY pending_alerts_count DESC, p.patient_id ASC';

    const patients = await db.query(sql, params);
    res.json({ success: true, count: patients.length, data: patients });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET /api/caregivers/handover - Shift handover digest for caregivers
router.get('/handover', authenticateToken, authorizeRoles('Caregiver', 'Doctor', 'Admin'), async (req, res) => {
  try {
    let caregiverId = req.user.caregiver_id;
    if (!caregiverId && req.user.role === 'Caregiver') {
      const rows = await db.query('SELECT caregiver_id FROM Caregiver WHERE user_id = ?', [req.user.user_id]);
      if (rows.length > 0) caregiverId = rows[0].caregiver_id;
    }

    const alerts = await db.query(`
      SELECT a.alert_id, a.patient_id, p.name AS patient_name, a.severity, a.status, a.raised_at, mh.message_text
      FROM Alert a
      JOIN Patient p ON a.patient_id = p.patient_id
      LEFT JOIN Message_History mh ON a.history_id = mh.history_id
      ORDER BY a.raised_at DESC
      LIMIT 25;
    `);

    const messages = await db.query(`
      SELECT mh.history_id, mh.patient_id, p.name AS patient_name, mh.message_text, mh.method, mh.timestamp
      FROM Message_History mh
      JOIN Patient p ON mh.patient_id = p.patient_id
      ORDER BY mh.timestamp DESC
      LIMIT 15;
    `);

    const devices = await db.query('SELECT device_id, camera_type, patient_id, status, last_calibrated FROM Device');

    const pending = (alerts || []).filter(a => a.status === 'pending');
    const acknowledged = (alerts || []).filter(a => a.status === 'acknowledged');
    const resolved = (alerts || []).filter(a => a.status === 'resolved');

    res.json({
      success: true,
      handover: {
        generated_at: new Date().toISOString(),
        caregiver_name: req.user.name || req.user.username,
        shift: req.user.shift || 'Current',
        summary: {
          pending_alerts: pending.length,
          acknowledged_alerts: acknowledged.length,
          resolved_alerts: resolved.length,
          recent_messages: (messages || []).length,
          active_devices: (devices || []).filter(d => d.status === 'Active').length
        },
        open_alerts: [...pending, ...acknowledged].slice(0, 10),
        recent_messages: (messages || []).slice(0, 8),
        devices: devices || []
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET /api/caregivers/workload - Workload stats from view v_caregiver_workload
router.get('/workload', authenticateToken, async (req, res) => {
  try {
    const workload = await db.query('SELECT * FROM v_caregiver_workload ORDER BY active_assigned_patients DESC');
    res.json({ success: true, data: workload });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET /api/caregivers - List all caregivers
router.get('/', authenticateToken, async (req, res) => {
  try {
    const caregivers = await db.query(`
      SELECT c.*, u.username 
      FROM Caregiver c 
      JOIN User_Account u ON c.user_id = u.user_id 
      ORDER BY c.caregiver_id;
    `);
    res.json({ success: true, data: caregivers });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
