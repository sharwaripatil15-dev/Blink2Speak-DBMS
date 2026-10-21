const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

// GET /api/doctors/patients - List all patients in the logged-in doctor's hospital
router.get('/patients', authenticateToken, authorizeRoles('Doctor', 'Admin'), async (req, res) => {
  try {
    let hospitalId = req.user.hospital_id;
    if (req.user.role === 'Doctor' && !hospitalId) {
      const d = await db.query('SELECT hospital_id FROM Doctor WHERE user_id = ?', [req.user.user_id]);
      if (d.length > 0) hospitalId = d[0].hospital_id;
    }

    let sql = `
      SELECT 
        p.patient_id,
        p.user_id,
        p.name,
        p.age,
        p.gender,
        p.condition_desc,
        p.severity_level,
        p.clinical_notes,
        p.hospital_id,
        p.admission_date,
        h.name AS hospital_name,
        COUNT(DISTINCT pca.caregiver_id) AS assigned_caregivers_count,
        d.device_id,
        d.camera_type AS active_camera
      FROM Patient p
      JOIN Hospital h ON p.hospital_id = h.hospital_id
      LEFT JOIN Patient_Caregiver_Assignment pca 
        ON p.patient_id = pca.patient_id 
        AND (pca.end_date IS NULL OR pca.end_date >= CURDATE())
      LEFT JOIN Device d ON p.patient_id = d.patient_id
    `;
    const params = [];

    if (req.user.role === 'Doctor') {
      sql += ' WHERE p.hospital_id = ?';
      params.push(hospitalId || 0);
    }

    sql += `
      GROUP BY p.patient_id, p.user_id, p.name, p.age, p.gender, p.condition_desc, 
               p.severity_level, p.clinical_notes, p.hospital_id, p.admission_date, h.name, d.device_id, d.camera_type
      ORDER BY p.patient_id;
    `;

    const patients = await db.query(sql, params);
    res.json({ success: true, count: patients.length, data: patients });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET /api/doctors/report/:patientId - Clinical patient report via stored procedure GetPatientReport
router.get('/report/:patientId', authenticateToken, authorizeRoles('Doctor', 'Admin'), async (req, res) => {
  try {
    const patientId = parseInt(req.params.patientId, 10);

    // Verify hospital scoping if Doctor
    if (req.user.role === 'Doctor') {
      let hospitalId = req.user.hospital_id;
      if (!hospitalId) {
        const d = await db.query('SELECT hospital_id FROM Doctor WHERE user_id = ?', [req.user.user_id]);
        if (d.length > 0) hospitalId = d[0].hospital_id;
      }
      const inHospital = await db.query('SELECT 1 FROM Patient WHERE patient_id = ? AND hospital_id = ?', [patientId, hospitalId]);
      if (inHospital.length === 0) {
        return res.status(403).json({ success: false, message: 'Forbidden: Patient belongs to another hospital.' });
      }
    }

    // Call stored procedure
    const resultSets = await db.query('CALL GetPatientReport(?)', [patientId]);

    // MySQL returns an array of result sets for multi-SELECT procedures
    const patientInfo = resultSets[0] && resultSets[0][0] ? resultSets[0][0] : null;
    const caregivers = resultSets[1] || [];
    const stats = resultSets[2] && resultSets[2][0] ? resultSets[2][0] : {};
    const recentMessages = resultSets[3] || [];

    if (!patientInfo) {
      return res.status(404).json({ success: false, message: 'Patient not found' });
    }

    res.json({
      success: true,
      report: {
        patient: patientInfo,
        caregivers,
        stats,
        recentMessages
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
