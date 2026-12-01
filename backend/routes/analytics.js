const express = require('express');
const router = express.Router();
const db = require('../db');
const mock = require('../mock_store');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

function buildMockAnalytics() {
  const today = new Date();
  const fmtDay = (offset) => {
    const d = new Date(today.getTime() - offset * 86400000);
    return d.toISOString().slice(0, 10);
  };
  return {
    kpi: {
      total_patients: mock.patients.length,
      total_caregivers: mock.caregivers.length,
      pending_alerts: mock.alerts.filter(a => a.status === 'pending').length,
      total_messages: mock.messages.length + 38,
      avg_accuracy: 91.4
    },
    rankedMessages: [
      { patient_id: 1, patient_name: 'Ramesh Sharma', message_text: 'WATER PLEASE', usage_count: 14, rank_in_patient: 1 },
      { patient_id: 1, patient_name: 'Ramesh Sharma', message_text: 'THANK YOU', usage_count: 9, rank_in_patient: 2 },
      { patient_id: 2, patient_name: 'Anita Desai', message_text: 'Call someone immediately', usage_count: 6, rank_in_patient: 1 },
      { patient_id: 3, patient_name: 'Vijay Kumar', message_text: 'Please adjust my bed position', usage_count: 11, rank_in_patient: 1 }
    ],
    caregiverResponse: mock.caregivers.map(c => ({
      caregiver_id: c.caregiver_id,
      caregiver_name: c.name,
      shift: c.shift,
      total_acknowledged_alerts: c.total_alerts_handled,
      avg_response_seconds: c.avg_ack_seconds,
      avg_response_minutes: Number((c.avg_ack_seconds / 60).toFixed(2))
    })),
    accuracyTrend: [
      { session_id: 1, patient_name: 'Ramesh Sharma', session_time: 'Day 1', accuracy: 82.5, duration_mins: 12 },
      { session_id: 2, patient_name: 'Ramesh Sharma', session_time: 'Day 2', accuracy: 86.0, duration_mins: 15 },
      { session_id: 3, patient_name: 'Anita Desai', session_time: 'Day 3', accuracy: 88.4, duration_mins: 10 },
      { session_id: 4, patient_name: 'Ramesh Sharma', session_time: 'Day 4', accuracy: 91.2, duration_mins: 18 },
      { session_id: 5, patient_name: 'Vijay Kumar', session_time: 'Day 5', accuracy: 93.8, duration_mins: 14 },
      { session_id: 6, patient_name: 'Ramesh Sharma', session_time: 'Day 6', accuracy: 95.1, duration_mins: 20 }
    ],
    dailyFrequency: [
      { comm_date: fmtDay(0), total_messages: 18, active_patients: 3 },
      { comm_date: fmtDay(1), total_messages: 22, active_patients: 3 },
      { comm_date: fmtDay(2), total_messages: 15, active_patients: 2 },
      { comm_date: fmtDay(3), total_messages: 19, active_patients: 3 },
      { comm_date: fmtDay(4), total_messages: 12, active_patients: 2 },
      { comm_date: fmtDay(5), total_messages: 14, active_patients: 2 },
      { comm_date: fmtDay(6), total_messages: 9, active_patients: 2 }
    ],
    emergencyPatients: [
      { patient_id: 2, patient_name: 'Anita Desai', severity_level: 'Critical', total_alerts: 4, critical_alerts: 3 },
      { patient_id: 1, patient_name: 'Ramesh Sharma', severity_level: 'Severe', total_alerts: 3, critical_alerts: 1 },
      { patient_id: 3, patient_name: 'Vijay Kumar', severity_level: 'Critical', total_alerts: 2, critical_alerts: 1 }
    ],
    calibrationTracking: [
      { patient_id: 1, patient_name: 'Ramesh Sharma', session_id: 6, date_str: fmtDay(0), current_accuracy: 95.1, prev_accuracy: 91.2, accuracy_change: 3.9, clinical_trend: 'Improving 📈' },
      { patient_id: 1, patient_name: 'Ramesh Sharma', session_id: 4, date_str: fmtDay(2), current_accuracy: 91.2, prev_accuracy: 86.0, accuracy_change: 5.2, clinical_trend: 'Improving 📈' },
      { patient_id: 2, patient_name: 'Anita Desai', session_id: 3, date_str: fmtDay(1), current_accuracy: 88.4, prev_accuracy: 90.0, accuracy_change: -1.6, clinical_trend: 'Declining 📉' },
      { patient_id: 3, patient_name: 'Vijay Kumar', session_id: 5, date_str: fmtDay(0), current_accuracy: 93.8, prev_accuracy: null, accuracy_change: null, clinical_trend: 'Baseline ➖' }
    ],
    methodBreakdown: [
      { method: 'morse', count: 24, percentage: 57.1 },
      { method: 'predefined', count: 13, percentage: 31.0 },
      { method: 'tap', count: 5, percentage: 11.9 }
    ]
  };
}

// GET /api/analytics/dashboard - Combined clinical & DBMS metrics
// RESTRICTED TO DOCTOR AND ADMIN ONLY
router.get('/dashboard', authenticateToken, authorizeRoles('Doctor', 'Admin'), async (req, res) => {
  try {
    if (!db.isDbConnected()) {
      return res.json({ success: true, data: buildMockAnalytics() });
    }
    let hospitalId = req.user.hospital_id;
    if (req.user.role === 'Doctor' && !hospitalId) {
      const d = await db.query('SELECT hospital_id FROM Doctor WHERE user_id = ?', [req.user.user_id]);
      if (d.length > 0) hospitalId = d[0].hospital_id;
    }

    const isDoctor = req.user.role === 'Doctor' && hospitalId;

    // 1. Most-used messages per patient (RANK Window Function)
    const rankedMessages = await db.query(`
      WITH RankedMessages AS (
        SELECT 
          p.patient_id,
          p.name AS patient_name,
          p.hospital_id,
          mh.message_text,
          COUNT(*) AS usage_count,
          DENSE_RANK() OVER (
            PARTITION BY p.patient_id 
            ORDER BY COUNT(*) DESC
          ) AS rank_in_patient
        FROM Message_History mh
        JOIN Patient p ON mh.patient_id = p.patient_id
        ${isDoctor ? 'WHERE p.hospital_id = ?' : ''}
        GROUP BY p.patient_id, p.name, p.hospital_id, mh.message_text
      )
      SELECT * FROM RankedMessages WHERE rank_in_patient <= 2 ORDER BY patient_id;
    `, isDoctor ? [hospitalId] : []);

    // 2. Average Caregiver Response Time
    const caregiverResponse = await db.query(`
      SELECT 
        c.caregiver_id,
        c.name AS caregiver_name,
        c.shift,
        COUNT(a.alert_id) AS total_acknowledged_alerts,
        ROUND(AVG(TIMESTAMPDIFF(SECOND, a.raised_at, a.acknowledged_at)), 1) AS avg_response_seconds,
        ROUND(AVG(TIMESTAMPDIFF(SECOND, a.raised_at, a.acknowledged_at)) / 60.0, 2) AS avg_response_minutes
      FROM Caregiver c
      JOIN Alert a ON c.caregiver_id = a.acknowledged_by
      WHERE a.acknowledged_at IS NOT NULL
      GROUP BY c.caregiver_id, c.name, c.shift
      ORDER BY avg_response_seconds ASC;
    `);

    // 3. Accuracy Trend per Session
    const accuracyTrend = await db.query(`
      SELECT 
        s.session_id,
        p.name AS patient_name,
        DATE_FORMAT(s.start_time, '%m-%d %H:%i') AS session_time,
        s.accuracy,
        TIMESTAMPDIFF(MINUTE, s.start_time, IFNULL(s.end_time, NOW())) AS duration_mins
      FROM Session s
      JOIN Patient p ON s.patient_id = p.patient_id
      ${isDoctor ? 'WHERE p.hospital_id = ?' : ''}
      ORDER BY s.start_time ASC
      LIMIT 20;
    `, isDoctor ? [hospitalId] : []);

    // 4. Daily Frequency
    const dailyFrequency = await db.query(`
      SELECT 
        DATE(mh.timestamp) AS comm_date,
        COUNT(mh.history_id) AS total_messages,
        COUNT(DISTINCT mh.patient_id) AS active_patients
      FROM Message_History mh
      JOIN Patient p ON mh.patient_id = p.patient_id
      ${isDoctor ? 'WHERE p.hospital_id = ?' : ''}
      GROUP BY DATE(mh.timestamp)
      ORDER BY comm_date DESC
      LIMIT 7;
    `, isDoctor ? [hospitalId] : []);

    // 5. Patients with Most Emergency Alerts
    const emergencyPatients = await db.query(`
      SELECT 
        p.patient_id,
        p.name AS patient_name,
        p.severity_level,
        COUNT(a.alert_id) AS total_alerts,
        SUM(CASE WHEN a.severity = 'Critical' THEN 1 ELSE 0 END) AS critical_alerts
      FROM Patient p
      JOIN Alert a ON p.patient_id = a.patient_id
      ${isDoctor ? 'WHERE p.hospital_id = ?' : ''}
      GROUP BY p.patient_id, p.name, p.severity_level
      ORDER BY critical_alerts DESC, total_alerts DESC
      LIMIT 5;
    `, isDoctor ? [hospitalId] : []);

    // 6. Calibration Tracking (LAG Window function)
    const calibrationTracking = await db.query(`
      SELECT 
        p.patient_id,
        p.name AS patient_name,
        s.session_id,
        DATE_FORMAT(s.start_time, '%Y-%m-%d') AS date_str,
        s.accuracy AS current_accuracy,
        LAG(s.accuracy, 1) OVER (PARTITION BY p.patient_id ORDER BY s.start_time) AS prev_accuracy,
        ROUND(s.accuracy - LAG(s.accuracy, 1) OVER (PARTITION BY p.patient_id ORDER BY s.start_time), 2) AS accuracy_change,
        CASE 
          WHEN s.accuracy > LAG(s.accuracy, 1) OVER (PARTITION BY p.patient_id ORDER BY s.start_time) THEN 'Improving 📈'
          WHEN s.accuracy < LAG(s.accuracy, 1) OVER (PARTITION BY p.patient_id ORDER BY s.start_time) THEN 'Declining 📉'
          ELSE 'Baseline ➖'
        END AS clinical_trend
      FROM Session s
      JOIN Patient p ON s.patient_id = p.patient_id
      ${isDoctor ? 'WHERE p.hospital_id = ?' : ''}
      ORDER BY p.patient_id, s.start_time DESC
      LIMIT 15;
    `, isDoctor ? [hospitalId] : []);

    // 7. Method Breakdown
    const methodBreakdown = await db.query(`
      SELECT 
        mh.method,
        COUNT(*) AS count,
        ROUND(COUNT(*) * 100.0 / (SELECT COUNT(*) FROM Message_History), 1) AS percentage
      FROM Message_History mh
      JOIN Patient p ON mh.patient_id = p.patient_id
      ${isDoctor ? 'WHERE p.hospital_id = ?' : ''}
      GROUP BY mh.method;
    `, isDoctor ? [hospitalId] : []);

    // 8. Overall KPI Cards
    const kpiSummary = await db.query(`
      SELECT 
        (SELECT COUNT(*) FROM Patient ${isDoctor ? 'WHERE hospital_id = ' + parseInt(hospitalId, 10) : ''}) AS total_patients,
        (SELECT COUNT(*) FROM Caregiver) AS total_caregivers,
        (SELECT COUNT(*) FROM Alert a JOIN Patient p ON a.patient_id = p.patient_id WHERE a.status = 'pending' ${isDoctor ? 'AND p.hospital_id = ' + parseInt(hospitalId, 10) : ''}) AS pending_alerts,
        (SELECT COUNT(*) FROM Message_History mh JOIN Patient p ON mh.patient_id = p.patient_id ${isDoctor ? 'WHERE p.hospital_id = ' + parseInt(hospitalId, 10) : ''}) AS total_messages,
        (SELECT ROUND(AVG(s.accuracy), 1) FROM Session s JOIN Patient p ON s.patient_id = p.patient_id ${isDoctor ? 'WHERE p.hospital_id = ' + parseInt(hospitalId, 10) : ''}) AS avg_accuracy;
    `);

    res.json({
      success: true,
      data: {
        kpi: kpiSummary[0] || buildMockAnalytics().kpi,
        rankedMessages,
        caregiverResponse,
        accuracyTrend,
        dailyFrequency,
        emergencyPatients,
        calibrationTracking,
        methodBreakdown
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET /api/analytics/patient/:patientId/trends - Longitudinal session accuracy & blink duration per patient
router.get('/patient/:patientId/trends', authenticateToken, authorizeRoles('Doctor', 'Admin'), async (req, res) => {
  try {
    const patientId = parseInt(req.params.patientId, 10);
    if (!db.isDbConnected()) {
      const seed = patientId === 2 ? 84 : (patientId === 3 ? 89 : 83);
      return res.json({
        success: true,
        sessions: [
          { label: 'S1', accuracy: seed, avg_blink_ms: 460 },
          { label: 'S2', accuracy: seed + 2.5, avg_blink_ms: 445 },
          { label: 'S3', accuracy: seed + 4.1, avg_blink_ms: 430 },
          { label: 'S4', accuracy: seed + 6.4, avg_blink_ms: 418 },
          { label: 'S5', accuracy: Math.min(98, seed + 8.2), avg_blink_ms: 405 }
        ]
      });
    }

    const rows = await db.query(`
      SELECT 
        s.session_id,
        DATE_FORMAT(s.start_time, '%m-%d') AS label,
        s.accuracy,
        COALESCE(ROUND(AVG(be.duration_ms)), 420) AS avg_blink_ms
      FROM Session s
      LEFT JOIN Blink_Event be ON s.session_id = be.session_id
      WHERE s.patient_id = ?
      GROUP BY s.session_id, s.start_time, s.accuracy
      ORDER BY s.start_time ASC
      LIMIT 12;
    `, [patientId]);

    res.json({ success: true, sessions: rows || [] });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
