const express = require('express');
const router = express.Router();
const db = require('../db');

// GET /api/morse - Fetch all Morse code mappings
router.get('/', async (req, res) => {
  try {
    const rows = await db.query('SELECT symbol, morse_pattern FROM Morse_Code ORDER BY symbol');
    res.json({ success: true, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
