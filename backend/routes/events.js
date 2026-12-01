const express = require('express');
const router = express.Router();
const db = require('../db');
const realtime = require('../realtime');
const { authenticateToken } = require('../middleware/auth');

// GET /api/events/stream - Server-Sent Events stream for real-time alerts & replies
router.get('/stream', authenticateToken, async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  const userMeta = { ...req.user };
  if (userMeta.role === 'Patient' && !userMeta.patient_id) {
    try {
      const rows = await db.query('SELECT patient_id FROM Patient WHERE user_id = ?', [userMeta.user_id]);
      if (rows.length > 0) userMeta.patient_id = rows[0].patient_id;
    } catch {}
  }

  const clientId = realtime.addClient(res, userMeta);
  const initPayload = {
    connected: true,
    role: userMeta.role,
    patient_id: userMeta.patient_id || null,
    replies: userMeta.role === 'Patient' && userMeta.patient_id ? realtime.getReplies(userMeta.patient_id) : []
  };
  res.write(`event: connected\ndata: ${JSON.stringify(initPayload)}\n\n`);

  req.on('close', () => {
    realtime.removeClient(clientId);
  });
});

module.exports = router;
