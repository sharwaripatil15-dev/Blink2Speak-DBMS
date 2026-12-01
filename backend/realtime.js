/**
 * In-memory Server-Sent Events (SSE) hub & two-way caregiver reply store
 */

const clients = new Map();
const patientReplies = new Map(); // patient_id -> Array<{ id, patient_id, sender_name, sender_role, message, created_at }>
let nextClientId = 1;
let nextReplyId = 1;

function addClient(res, user) {
  const id = nextClientId++;
  clients.set(id, {
    id,
    res,
    role: user.role,
    user_id: user.user_id,
    patient_id: user.patient_id || null,
    caregiver_id: user.caregiver_id || null,
    hospital_id: user.hospital_id || null
  });
  return id;
}

function removeClient(id) {
  clients.delete(id);
}

function shouldReceive(client, eventType, payload) {
  if (client.role === 'Admin') return true;
  if (client.role === 'Caregiver' || client.role === 'Doctor') {
    return true;
  }
  if (client.role === 'Patient') {
    if (!payload || !payload.patient_id) return false;
    return Number(client.patient_id) === Number(payload.patient_id);
  }
  return false;
}

function broadcastEvent(eventType, payload) {
  const dataStr = JSON.stringify(payload || {});
  for (const [id, client] of clients.entries()) {
    if (!shouldReceive(client, eventType, payload)) continue;
    try {
      client.res.write(`event: ${eventType}\ndata: ${dataStr}\n\n`);
    } catch {
      clients.delete(id);
    }
  }
}

function addReply({ patient_id, sender_name, sender_role, message, alert_id = null }) {
  const pid = Number(patient_id);
  const entry = {
    id: nextReplyId++,
    patient_id: pid,
    sender_name: sender_name || 'Caregiver',
    sender_role: sender_role || 'Caregiver',
    message: String(message || '').trim(),
    alert_id: alert_id || null,
    created_at: new Date().toISOString()
  };
  if (!patientReplies.has(pid)) {
    patientReplies.set(pid, []);
  }
  const list = patientReplies.get(pid);
  list.unshift(entry);
  if (list.length > 20) list.length = 20;

  broadcastEvent('caregiver_reply', entry);
  return entry;
}

function getReplies(patient_id) {
  const pid = Number(patient_id);
  return patientReplies.get(pid) || [];
}

// Keepalive ping for SSE connections
const heartbeatTimer = setInterval(() => {
  for (const [id, client] of clients.entries()) {
    try {
      client.res.write(': keepalive\n\n');
    } catch {
      clients.delete(id);
    }
  }
}, 25000);
if (heartbeatTimer.unref) heartbeatTimer.unref();

module.exports = {
  addClient,
  removeClient,
  broadcastEvent,
  addReply,
  getReplies
};
