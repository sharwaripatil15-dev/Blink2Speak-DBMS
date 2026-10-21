const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

// GET /api/analytics/dashboard - Combined clinical & DBMS metrics
// RESTRICTED TO DOCTOR AND ADMIN ONLY
router.get('/dashboard', authenticateToken, authorizeRoles('Doctor', 'Admin'), async (req, res) => {
  try {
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
        kpi: kpiSummary[0],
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

module.exports = router;
