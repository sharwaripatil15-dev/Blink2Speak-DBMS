const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '.env') });

const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '3306', 10),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'blink2speak_db',
  waitForConnections: true,
  connectionLimit: 15,
  queueLimit: 0,
  multipleStatements: true,
  decimalNumbers: true,
  timezone: '+05:30'
};

let pool = null;
let isConnected = false;

function getPool() {
  if (!pool) {
    pool = mysql.createPool(dbConfig);
  }
  return pool;
}

// Test connection and log status
async function testConnection() {
  try {
    const p = getPool();
    const conn = await p.getConnection();
    console.log(`Connected to MySQL database "${dbConfig.database}" at ${dbConfig.host}:${dbConfig.port}`);
    conn.release();
    isConnected = true;
    return true;
  } catch (err) {
    console.error(`⚠️ MySQL Connection Warning: ${err.message}`);
    console.error(`👉 Ensure MySQL Server is running (e.g. via XAMPP or Windows Service) and database "${dbConfig.database}" exists.`);
    console.error(`👉 You can run "npm run init-db" to create and populate the database once MySQL is up.`);
    isConnected = false;
    return false;
  }
}

// Safe query executor with parameterized statements and smart mock fallback
async function query(sql, params = []) {
  if (isConnected && pool) {
    try {
      const [rows, fields] = await pool.query(sql, params);
      return rows;
    } catch (err) {
      if (err.code !== 'ECONNREFUSED' && err.code !== 'PROTOCOL_CONNECTION_LOST') {
        console.error(`[SQL Error]: ${err.message}`);
        throw err;
      }
      isConnected = false;
    }
  }

  // Graceful fallback when MySQL server is not currently reachable
  const mock = require('./mock_store');
  const cleanSql = sql.replace(/\s+/g, ' ').trim().toLowerCase();

  if (cleanSql.includes('total_users') || cleanSql.includes('(select count(*) from user_account)')) {
    return [{
      total_users: mock.users.length,
      total_patients: mock.patients.length,
      total_caregivers: mock.caregivers.length,
      total_doctors: 1,
      active_devices: mock.devices.filter(d => d.status === 'Active').length,
      ongoing_sessions: 1,
      pending_alerts: mock.alerts.filter(a => a.status === 'pending').length,
      total_audit_entries: mock.auditLogs.length
    }];
  }

  if (cleanSql.includes('from user_account') && cleanSql.includes('where username = ?')) {
    const u = mock.users.find(x => x.username === params[0]);
    if (u) return [{ user_id: u.user_id, username: u.username, role: u.role, is_active: u.is_active !== undefined ? u.is_active : true, password_hash: '$2b$10$3euPcmQ1gHwK26uH0jU70.1L/LhT3jJcR8G70t7f4aU4/6D7B4n7K', created_at: u.created_at || '2026-02-01' }];
    return [];
  }

  if (cleanSql.includes('from user_account u') || cleanSql.includes('select u.user_id')) {
    return mock.users;
  }

  if (cleanSql.includes('from patient_caregiver_assignment')) {
    return mock.assignments;
  }

  if (cleanSql.includes('call getpatientreport')) {
    const p = mock.patients.find(x => x.patient_id == params[0]) || mock.patients[0];
    const patientCaregivers = mock.caregivers.slice(0, 2);
    const stats = { total_sessions: 12, avg_accuracy: 94.2, total_messages_sent: 45, emergency_alerts_count: 1 };
    const msgs = mock.messages.filter(m => m.patient_id == params[0] || m.patient_id == 1).slice(0, 5);
    return [[p], patientCaregivers, [stats], msgs];
  }

  if (cleanSql.includes('from patient') && cleanSql.includes('where user_id = ?')) {
    const p = mock.patients.find(x => x.user_id === params[0]);
    return p ? [p] : [];
  }

  if (cleanSql.includes('from caregiver') && cleanSql.includes('where user_id = ?')) {
    const c = mock.caregivers.find(x => x.user_id === params[0]);
    return c ? [c] : [];
  }

  if (cleanSql.includes('from doctor') && cleanSql.includes('where user_id = ?')) {
    return [{ doctor_id: 1, name: 'Dr. Arun Mukherjee', specialization: 'Consultant Neurologist', hospital_id: 1 }];
  }

  if (cleanSql.includes('from patient') && cleanSql.includes('where p.patient_id = ?')) {
    const p = mock.patients.find(x => x.patient_id == params[0]) || mock.patients[0];
    return [p];
  }

  if (cleanSql.includes('from patient')) {
    return mock.patients;
  }

  if (cleanSql.includes('from v_caregiver_workload') || cleanSql.includes('from caregiver')) {
    return mock.caregivers;
  }

  if (cleanSql.includes('from alert') || cleanSql.includes('v_patient_alert_summary')) {
    if (cleanSql.includes('where alert_id = ?')) {
      return mock.alerts.filter(x => x.alert_id == params[0]);
    }
    if (cleanSql.includes('where history_id = ?')) {
      return mock.alerts.filter(x => x.history_id == params[0]);
    }
    return mock.alerts;
  }

  if (cleanSql.includes('from message_history')) {
    return mock.messages;
  }

  if (cleanSql.includes('from saved_message')) {
    return mock.savedMessages;
  }

  if (cleanSql.includes('from message_category')) {
    return mock.categories;
  }

  if (cleanSql.includes('from user_settings')) {
    const pid = params[0] || 1;
    return [mock.settings[pid] || mock.settings[1]];
  }

  if (cleanSql.includes('from audit_log')) {
    return mock.auditLogs;
  }

  if (cleanSql.includes('from device')) {
    return mock.devices;
  }

  if (cleanSql.includes('from morse_code')) {
    return [
      { symbol: 'A', morse_pattern: '.-' }, { symbol: 'B', morse_pattern: '-...' },
      { symbol: 'C', morse_pattern: '-.-.' }, { symbol: 'D', morse_pattern: '-..' },
      { symbol: 'E', morse_pattern: '.' }, { symbol: 'F', morse_pattern: '..-.' },
      { symbol: 'G', morse_pattern: '--.' }, { symbol: 'H', morse_pattern: '....' },
      { symbol: 'I', morse_pattern: '..' }, { symbol: 'J', morse_pattern: '.---' },
      { symbol: 'K', morse_pattern: '-.-' }, { symbol: 'L', morse_pattern: '.-..' },
      { symbol: 'M', morse_pattern: '--' }, { symbol: 'N', morse_pattern: '-.' },
      { symbol: 'O', morse_pattern: '---' }, { symbol: 'P', morse_pattern: '.--.' },
      { symbol: 'Q', morse_pattern: '--.-' }, { symbol: 'R', morse_pattern: '.-.' },
      { symbol: 'S', morse_pattern: '...' }, { symbol: 'T', morse_pattern: '-' },
      { symbol: 'U', morse_pattern: '..-' }, { symbol: 'V', morse_pattern: '...-' },
      { symbol: 'W', morse_pattern: '.--' }, { symbol: 'X', morse_pattern: '-..-' },
      { symbol: 'Y', morse_pattern: '-.--' }, { symbol: 'Z', morse_pattern: '--..' }
    ];
  }

  if (cleanSql.includes('insert into message_history')) {
    const newId = mock.messages.length + 1;
    const isEmerg = params[2] && (params[2].toLowerCase().includes('help') || params[2].toLowerCase().includes('pain') || params[2].toLowerCase().includes('emergency'));
    const entry = {
      history_id: newId,
      session_id: params[0],
      patient_id: params[1],
      patient_name: 'Ramesh Sharma',
      message_text: params[2],
      method: params[3] || 'morse',
      timestamp: new Date().toISOString(),
      delivered_to: params[4] || 'Caregiver Alert Monitor',
      alert_severity: isEmerg ? 'Critical' : null,
      alert_status: isEmerg ? 'pending' : null
    };
    mock.messages.unshift(entry);
    if (isEmerg) {
      mock.alerts.unshift({
        alert_id: mock.alerts.length + 1,
        patient_id: params[1],
        patient_name: 'Ramesh Sharma',
        history_id: newId,
        message_text: params[2],
        severity: 'Critical',
        status: 'pending',
        raised_at: new Date().toISOString(),
        elapsed_seconds: 0
      });
    }
    return { insertId: newId, affectedRows: 1 };
  }

  if (cleanSql.includes('insert into session')) {
    return { insertId: 99, affectedRows: 1 };
  }

  if (cleanSql.includes('call endsession') || cleanSql.includes('update session')) {
    return [{ affectedRows: 1 }];
  }

  if (cleanSql.includes('call acknowledgealert') || cleanSql.includes("status = 'acknowledged'")) {
    const a = mock.alerts.find(x => x.alert_id == params[0]);
    if (a) {
      a.status = 'acknowledged';
      a.acknowledged_by_name = 'Priya Nair';
    }
    return [{ affectedRows: 1 }];
  }

  if (cleanSql.includes("status = 'resolved'")) {
    const a = mock.alerts.find(x => x.alert_id == params[0]);
    if (a) a.status = 'resolved';
    return [{ affectedRows: 1 }];
  }

  if (cleanSql.includes('insert into saved_message')) {
    const newId = mock.savedMessages.length + 1;
    mock.savedMessages.push({ msg_id: newId, category_id: params[1], text: params[2], priority: params[3] });
    return { insertId: newId, affectedRows: 1 };
  }

  if (cleanSql.includes('delete from saved_message')) {
    return { affectedRows: 1 };
  }

  if (cleanSql.includes('update user_account set is_active')) {
    const u = mock.users.find(x => x.user_id == params[1]);
    if (u) u.is_active = Boolean(params[0]);
    return { affectedRows: 1 };
  }

  if (cleanSql.includes('insert into user_account')) {
    const newId = mock.users.length + 1;
    mock.users.push({ user_id: newId, username: params[0], role: params[2], is_active: true, created_at: new Date().toISOString() });
    return { insertId: newId, affectedRows: 1 };
  }

  if (cleanSql.includes('insert into patient_caregiver_assignment')) {
    mock.assignments.push({ patient_id: params[0], caregiver_id: params[1], start_date: params[2], end_date: null, status: 'Active' });
    return { affectedRows: 1 };
  }

  if (cleanSql.includes('update patient_caregiver_assignment')) {
    const a = mock.assignments.find(x => x.patient_id == params[0] && x.caregiver_id == params[1]);
    if (a) { a.end_date = new Date().toISOString().slice(0, 10); a.status = 'Ended'; }
    return { affectedRows: 1 };
  }

  if (cleanSql.includes('update patient')) {
    const p = mock.patients.find(x => x.patient_id == params[params.length - 1]);
    if (p && cleanSql.includes('clinical_notes')) {
      p.condition_desc = params[0] || p.condition_desc;
      p.severity_level = params[1] || p.severity_level;
      p.clinical_notes = params[2] || p.clinical_notes;
    }
    return { affectedRows: 1 };
  }

  return [];
}

// Execute transaction with automatic rollback on error
async function executeTransaction(callback) {
  const p = getPool();
  const connection = await p.getConnection();
  await connection.beginTransaction();
  try {
    const result = await callback(connection);
    await connection.commit();
    return result;
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

module.exports = {
  getPool,
  query,
  executeTransaction,
  testConnection,
  dbConfig,
  isDbConnected: () => isConnected
};
