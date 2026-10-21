const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

// GET /api/patients - List patients (Role-scoped: Doctor = Hospital, Caregiver = Assigned, Admin = All)
router.get('/', authenticateToken, authorizeRoles('Doctor', 'Caregiver', 'Admin'), async (req, res) => {
  try {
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
      WHERE 1=1
    `;
    const params = [];

    if (req.user.role === 'Doctor') {
      let hospitalId = req.user.hospital_id;
      if (!hospitalId) {
        const d = await db.query('SELECT hospital_id FROM Doctor WHERE user_id = ?', [req.user.user_id]);
        if (d.length > 0) hospitalId = d[0].hospital_id;
      }
      sql += ' AND p.hospital_id = ?';
      params.push(hospitalId || 0);
    } else if (req.user.role === 'Caregiver') {
      let caregiverId = req.user.caregiver_id;
      if (!caregiverId) {
        const c = await db.query('SELECT caregiver_id FROM Caregiver WHERE user_id = ?', [req.user.user_id]);
        if (c.length > 0) caregiverId = c[0].caregiver_id;
      }
      sql += ` AND p.patient_id IN (
        SELECT patient_id FROM Patient_Caregiver_Assignment 
        WHERE caregiver_id = ? AND (end_date IS NULL OR end_date >= CURDATE())
      )`;
      params.push(caregiverId || 0);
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

// GET /api/patients/:id - Patient details with current device, settings, clinical notes and caregivers
router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const patientId = parseInt(req.params.id, 10);

    // Enforce role-based access
    if (req.user.role === 'Patient') {
      let ownId = req.user.patient_id;
      if (!ownId) {
        const p = await db.query('SELECT patient_id FROM Patient WHERE user_id = ?', [req.user.user_id]);
        if (p.length > 0) ownId = p[0].patient_id;
      }
      if (ownId && ownId !== patientId) {
        return res.status(403).json({ success: false, message: 'Forbidden: You can only view your own patient profile.' });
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
        return res.status(403).json({ success: false, message: 'Forbidden: Patient is not assigned to you.' });
      }
    } else if (req.user.role === 'Doctor') {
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

    const patientRows = await db.query(`
      SELECT 
        p.*,
        h.name AS hospital_name,
        h.contact AS hospital_contact,
        s.blink_threshold,
        s.sensitivity,
        s.voice_type,
        s.speech_speed
      FROM Patient p
      JOIN Hospital h ON p.hospital_id = h.hospital_id
      LEFT JOIN User_Settings s ON p.patient_id = s.patient_id
      WHERE p.patient_id = ?;
    `, [patientId]);

    if (patientRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Patient not found' });
    }

    const caregivers = await db.query(`
      SELECT c.caregiver_id, c.name, c.phone, c.relation, c.shift, pca.start_date, pca.end_date
      FROM Patient_Caregiver_Assignment pca
      JOIN Caregiver c ON pca.caregiver_id = c.caregiver_id
      WHERE pca.patient_id = ?
      ORDER BY pca.start_date DESC;
    `, [patientId]);

    res.json({
      success: true,
      data: {
        ...patientRows[0],
        caregivers
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// PUT /api/patients/:id/clinical - Doctor updates clinical notes, condition and severity
router.put('/:id/clinical', authenticateToken, authorizeRoles('Doctor', 'Admin'), async (req, res) => {
  try {
    const patientId = parseInt(req.params.id, 10);
    const { condition_desc, severity_level, clinical_notes } = req.body;

    // If Doctor, verify hospital ownership
    if (req.user.role === 'Doctor') {
      let hospitalId = req.user.hospital_id;
      if (!hospitalId) {
        const d = await db.query('SELECT hospital_id FROM Doctor WHERE user_id = ?', [req.user.user_id]);
        if (d.length > 0) hospitalId = d[0].hospital_id;
      }
      const inHospital = await db.query('SELECT 1 FROM Patient WHERE patient_id = ? AND hospital_id = ?', [patientId, hospitalId]);
      if (inHospital.length === 0) {
        return res.status(403).json({ success: false, message: 'Forbidden: Cannot edit notes for patients outside your hospital.' });
      }
    }

    const result = await db.query(`
      UPDATE Patient
      SET condition_desc = COALESCE(?, condition_desc),
          severity_level = COALESCE(?, severity_level),
          clinical_notes = COALESCE(?, clinical_notes)
      WHERE patient_id = ?;
    `, [condition_desc, severity_level, clinical_notes, patientId]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Patient not found' });
    }

    res.json({
      success: true,
      message: 'Clinical notes and condition updated successfully. Trigger recorded audit entry.'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST /api/patients - Register patient via stored procedure (Admin, Doctor)
router.post('/', authenticateToken, authorizeRoles('Admin', 'Doctor'), async (req, res) => {
  try {
    const { username, password, name, age, gender, condition_desc, severity_level, hospital_id, clinical_notes } = req.body;

    let targetHospitalId = hospital_id;
    if (req.user.role === 'Doctor') {
      targetHospitalId = req.user.hospital_id;
      if (!targetHospitalId) {
        const d = await db.query('SELECT hospital_id FROM Doctor WHERE user_id = ?', [req.user.user_id]);
        if (d.length > 0) targetHospitalId = d[0].hospital_id;
      }
    }

    if (!username || !name || !age || !gender || !condition_desc || !severity_level || !targetHospitalId) {
      return res.status(400).json({ success: false, message: 'Missing required patient fields.' });
    }

    const bcrypt = require('bcryptjs');
    const passwordHash = await bcrypt.hash(password || 'password123', 10);

    // Call RegisterNewPatient stored procedure
    await db.query(`
      CALL RegisterNewPatient(?, ?, ?, ?, ?, ?, ?, ?, @new_patient_id);
    `, [username, passwordHash, name, age, gender, condition_desc, severity_level, targetHospitalId]);

    const result = await db.query('SELECT @new_patient_id AS new_patient_id;');
    const newPatientId = result[0].new_patient_id;

    if (clinical_notes && newPatientId) {
      await db.query('UPDATE Patient SET clinical_notes = ? WHERE patient_id = ?', [clinical_notes, newPatientId]);
    }

    res.status(201).json({
      success: true,
      message: 'Patient registered successfully with atomic transaction.',
      patient_id: newPatientId
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// PUT /api/patients/:id - General update of patient info
router.put('/:id', authenticateToken, authorizeRoles('Admin', 'Doctor'), async (req, res) => {
  try {
    const patientId = req.params.id;
    const { name, age, gender, condition_desc, severity_level, hospital_id, clinical_notes } = req.body;

    const result = await db.query(`
      UPDATE Patient 
      SET name = COALESCE(?, name),
          age = COALESCE(?, age),
          gender = COALESCE(?, gender),
          condition_desc = COALESCE(?, condition_desc),
          severity_level = COALESCE(?, severity_level),
          hospital_id = COALESCE(?, hospital_id),
          clinical_notes = COALESCE(?, clinical_notes)
      WHERE patient_id = ?;
    `, [name, age, gender, condition_desc, severity_level, hospital_id, clinical_notes, patientId]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Patient not found' });
    }

    res.json({
      success: true,
      message: 'Patient updated successfully. Audit log trigger captured this change.'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// DELETE /api/patients/:id - Delete patient (Admin only)
router.delete('/:id', authenticateToken, authorizeRoles('Admin'), async (req, res) => {
  try {
    const patientId = req.params.id;
    const result = await db.query('DELETE FROM Patient WHERE patient_id = ?', [patientId]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Patient not found' });
    }

    res.json({
      success: true,
      message: 'Patient deleted successfully. Audit log captured deletion.'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST /api/patients/:id/assign-caregiver - Assign a caregiver to a patient (Admin, Doctor)
router.post('/:id/assign-caregiver', authenticateToken, authorizeRoles('Admin', 'Doctor'), async (req, res) => {
  try {
    const patientId = req.params.id;
    const { caregiver_id, start_date } = req.body;

    await db.query(`
      INSERT INTO Patient_Caregiver_Assignment (patient_id, caregiver_id, start_date)
      VALUES (?, ?, COALESCE(?, CURDATE()))
      ON DUPLICATE KEY UPDATE end_date = NULL;
    `, [patientId, caregiver_id, start_date]);

    res.json({ success: true, message: 'Caregiver assigned successfully.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
