/**
 * In-memory Server-Sent Events (SSE) hub & two-way caregiver reply store
 */

const clients = new Map();
const patientReplies = new Map(); // patient_id -> Array<{ id, patient_id, sender_name, sender_role, message, created_at }>
const caretakerNotifyPrefs = new Map(); // user_id -> boolean (defaults to true)
const caretakerSpeechLogs = new Map(); // user_id -> Array<LogEntry>
const initializedCaretakerLogs = new Set(); // user_id set once seeded or cleared
let nextClientId = 1;
let nextReplyId = 1;
let nextCaretakerLogId = 1;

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
  if (eventType === 'caretaker_log_entry') {
    if (!payload || !payload.target_user_id) return false;
    return Number(client.user_id) === Number(payload.target_user_id) && isNotifyEnabled(client.user_id);
  }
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
  const wirePayload = eventType === 'caretaker_log_entry' && payload && payload.entry
    ? payload.entry
    : (payload || {});
  const dataStr = JSON.stringify(wirePayload);
  for (const [id, client] of clients.entries()) {
    if (!shouldReceive(client, eventType, payload)) continue;
    try {
      client.res.write(`event: ${eventType}\ndata: ${dataStr}\n\n`);
    } catch {
      clients.delete(id);
    }
  }
}

function isNotifyEnabled(userId) {
  const uid = Number(userId);
  if (!uid) return false;
  if (!caretakerNotifyPrefs.has(uid)) {
    return true;
  }
  return caretakerNotifyPrefs.get(uid) === true;
}

function setNotifyEnabled(userId, enabled) {
  const uid = Number(userId);
  if (!uid) return false;
  const val = Boolean(enabled);
  caretakerNotifyPrefs.set(uid, val);
  return val;
}

function isLogInitialized(userId) {
  return initializedCaretakerLogs.has(Number(userId));
}

function seedCaretakerLog(userId, entries = []) {
  const uid = Number(userId);
  if (!uid || initializedCaretakerLogs.has(uid)) return;
  initializedCaretakerLogs.add(uid);
  const seeded = (entries || []).map((row) => ({
    log_id: nextCaretakerLogId++,
    attempt_id: null,
    history_id: row.history_id || null,
    patient_id: Number(row.patient_id),
    patient_name: row.patient_name || 'Patient',
    message_text: String(row.message_text || '').trim(),
    morse_pattern: null,
    method: row.method || 'morse',
    status: row.alert_id || row.alert_status ? 'alert' : 'spoken',
    alert_id: row.alert_id || null,
    alert_severity: row.alert_severity || null,
    timestamp: row.timestamp ? new Date(row.timestamp).toISOString() : new Date().toISOString()
  }));
  caretakerSpeechLogs.set(uid, seeded.slice(0, 200));
}

function getCaretakerLog(userId) {
  const uid = Number(userId);
  return caretakerSpeechLogs.get(uid) || [];
}

function clearCaretakerLog(userId) {
  const uid = Number(userId);
  initializedCaretakerLogs.add(uid);
  caretakerSpeechLogs.set(uid, []);
}

function recordPatientSpeechForCaretakers({
  patient_id,
  patient_name,
  message_text,
  morse_pattern = null,
  method = 'morse',
  status = 'spoken',
  attempt_id = null,
  history_id = null,
  alert_id = null,
  alert_severity = null,
  recipient_user_ids = []
}) {
  const pid = Number(patient_id);
  const cleanText = String(message_text || '').trim();
  const cleanMorse = morse_pattern ? String(morse_pattern).trim() : null;
  if (!pid || (!cleanText && !cleanMorse)) {
    return { loggedCount: 0, entries: [] };
  }

  const uniqueRecipients = [...new Set((recipient_user_ids || []).map(Number).filter(Boolean))];
  const recordedEntries = [];

  for (const uid of uniqueRecipients) {
    if (!isNotifyEnabled(uid)) continue;

    initializedCaretakerLogs.add(uid);
    if (!caretakerSpeechLogs.has(uid)) {
      caretakerSpeechLogs.set(uid, []);
    }
    const list = caretakerSpeechLogs.get(uid);
    const nowIso = new Date().toISOString();

    let savedEntry = null;
    if (attempt_id) {
      const idx = list.findIndex(
        (item) => item.attempt_id === attempt_id && Number(item.patient_id) === pid && item.status === 'trying'
      );
      if (idx !== -1) {
        const existing = list[idx];
        existing.message_text = cleanText || existing.message_text;
        existing.morse_pattern = cleanMorse || existing.morse_pattern;
        existing.method = method || existing.method;
        existing.status = status || existing.status;
        if (history_id) existing.history_id = history_id;
        if (alert_id) existing.alert_id = alert_id;
        if (alert_severity) existing.alert_severity = alert_severity;
        existing.timestamp = nowIso;
        list.splice(idx, 1);
        list.unshift(existing);
        savedEntry = existing;
      }
    }

    if (!savedEntry) {
      savedEntry = {
        log_id: nextCaretakerLogId++,
        attempt_id: attempt_id || null,
        history_id: history_id || null,
        patient_id: pid,
        patient_name: patient_name || 'Patient',
        message_text: cleanText || `Morse: ${cleanMorse}`,
        morse_pattern: cleanMorse,
        method: method || 'morse',
        status: status || 'spoken',
        alert_id: alert_id || null,
        alert_severity: alert_severity || null,
        timestamp: nowIso
      };
      list.unshift(savedEntry);
      if (list.length > 200) list.length = 200;
    }

    recordedEntries.push({ user_id: uid, entry: savedEntry });
    broadcastEvent('caretaker_log_entry', { target_user_id: uid, entry: savedEntry });
  }

  return { loggedCount: recordedEntries.length, entries: recordedEntries };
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

async function getAssignedCaretakerUserIds(db, patientId) {
  const pid = Number(patientId);
  const userIds = new Set();

  if (db && typeof db.isDbConnected === 'function' && db.isDbConnected()) {
    try {
      const assigned = await db.query(`
        SELECT DISTINCT c.user_id
        FROM Patient_Caregiver_Assignment pca
        JOIN Caregiver c ON pca.caregiver_id = c.caregiver_id
        WHERE pca.patient_id = ? AND (pca.end_date IS NULL OR pca.end_date >= CURDATE())
      `, [pid]);
      (assigned || []).forEach(r => { if (r.user_id) userIds.add(Number(r.user_id)); });

      const admins = await db.query("SELECT user_id FROM User_Account WHERE role = 'Admin' AND is_active = TRUE");
      (admins || []).forEach(r => { if (r.user_id) userIds.add(Number(r.user_id)); });
      return [...userIds];
    } catch {}
  }

  const mock = require('./mock_store');
  const activeAssignments = (mock.assignments || []).filter(
    a => Number(a.patient_id) === pid && !a.end_date
  );
  activeAssignments.forEach(a => {
    const cg = (mock.caregivers || []).find(c => Number(c.caregiver_id) === Number(a.caregiver_id));
    if (cg && cg.user_id) userIds.add(Number(cg.user_id));
  });
  (mock.users || []).forEach(u => {
    if (u.role === 'Admin' && u.is_active !== false) userIds.add(Number(u.user_id));
  });
  return [...userIds];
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
  getReplies,
  isNotifyEnabled,
  setNotifyEnabled,
  isLogInitialized,
  seedCaretakerLog,
  getCaretakerLog,
  clearCaretakerLog,
  recordPatientSpeechForCaretakers,
  getAssignedCaretakerUserIds
};
