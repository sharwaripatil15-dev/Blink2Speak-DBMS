const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

// Per-patient custom quick-blink shortcuts (prescribed by Doctors/Admins or used by Patients)
const customShortcutsStore = new Map([
  [1, [
    { id: 1, patient_id: 1, pattern: '..', phrase: 'Please adjust pillow / posture', urgency: 'Medium' },
    { id: 2, patient_id: 1, pattern: '--', phrase: 'Severe pain — need medication', urgency: 'High' }
  ]],
  [2, [
    { id: 3, patient_id: 2, pattern: '..', phrase: 'Need suction / airway clear', urgency: 'Critical' },
    { id: 4, patient_id: 2, pattern: '--', phrase: 'Check breathing mask', urgency: 'Critical' }
  ]]
]);
let nextShortcutId = 5;

// GET /api/morse - Fetch all Morse code mappings
router.get('/', async (req, res) => {
  try {
    const rows = await db.query('SELECT symbol, morse_pattern FROM Morse_Code ORDER BY symbol');
    res.json({ success: true, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// GET /api/morse/shortcuts - Get custom blink shortcuts for a patient
router.get('/shortcuts', authenticateToken, async (req, res) => {
  try {
    let patientId = req.query.patient_id || req.user.patient_id;
    if (!patientId && req.user.role === 'Patient') {
      const p = await db.query('SELECT patient_id FROM Patient WHERE user_id = ?', [req.user.user_id]);
      if (p.length > 0) patientId = p[0].patient_id;
    }
    const pid = Number(patientId || 1);
    res.json({ success: true, data: customShortcutsStore.get(pid) || [] });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST /api/morse/shortcuts - Add custom blink shortcut (Doctor, Admin, Patient)
router.post('/shortcuts', authenticateToken, authorizeRoles('Doctor', 'Admin', 'Patient'), async (req, res) => {
  try {
    let patientId = req.body.patient_id || req.user.patient_id;
    if (!patientId && req.user.role === 'Patient') {
      const p = await db.query('SELECT patient_id FROM Patient WHERE user_id = ?', [req.user.user_id]);
      if (p.length > 0) patientId = p[0].patient_id;
    }
    const pid = Number(patientId || 1);
    const pattern = String(req.body.pattern || '').trim();
    const phrase = String(req.body.phrase || '').trim();
    const urgency = req.body.urgency || 'Medium';

    if (!/^[.-]{2,6}$/.test(pattern)) {
      return res.status(400).json({ success: false, message: 'Pattern must be 2–6 dots/dashes (e.g. ".." or "-.-").' });
    }
    if (!phrase) {
      return res.status(400).json({ success: false, message: 'Phrase is required.' });
    }

    const list = customShortcutsStore.get(pid) || [];
    const existingIdx = list.findIndex(s => s.pattern === pattern);
    const entry = { id: nextShortcutId++, patient_id: pid, pattern, phrase, urgency };
    if (existingIdx >= 0) {
      list[existingIdx] = { ...entry, id: list[existingIdx].id };
    } else {
      list.push(entry);
    }
    customShortcutsStore.set(pid, list);
    res.status(201).json({ success: true, data: entry });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// DELETE /api/morse/shortcuts/:id - Remove custom blink shortcut
router.delete('/shortcuts/:id', authenticateToken, authorizeRoles('Doctor', 'Admin', 'Patient'), (req, res) => {
  const id = Number(req.params.id);
  for (const [pid, list] of customShortcutsStore.entries()) {
    const filtered = list.filter(s => s.id !== id);
    if (filtered.length !== list.length) {
      customShortcutsStore.set(pid, filtered);
      return res.json({ success: true, message: 'Shortcut removed.' });
    }
  }
  res.status(404).json({ success: false, message: 'Shortcut not found.' });
});

module.exports = router;
