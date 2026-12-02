const http = require('http');
const TEST_PORT = parseInt(process.env.TEST_PORT || '3000', 10);

function request(path, options = {}) {
  return new Promise((resolve, reject) => {
    const postData = options.body ? JSON.stringify(options.body) : null;
    const reqOptions = {
      hostname: '127.0.0.1',
      port: TEST_PORT,
      path: '/api' + path,
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    };

    if (postData) {
      reqOptions.headers['Content-Length'] = Buffer.byteLength(postData);
    }

    const req = http.request(reqOptions, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(body) });
        } catch (e) {
          resolve({ status: res.statusCode, raw: body });
        }
      });
    });

    req.on('error', reject);
    if (postData) req.write(postData);
    req.end();
  });
}

async function runTests() {
  console.log('=== STARTING BLINK2SPEAK AUDIT & RBAC VERIFICATION ===\n');
  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  ✅ PASS: ${message}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${message}`);
      failed++;
    }
  }

  try {
    // 1. Logins for all 4 roles
    console.log('[TEST 1] Logging in as all 4 roles...');
    const patientLogin = await request('/auth/login', { method: 'POST', body: { username: 'patient_ramesh', password: 'password123' } });
    assert(patientLogin.status === 200 && patientLogin.body.user.role === 'Patient', 'Patient Login (patient_ramesh)');

    const caregiverLogin = await request('/auth/login', { method: 'POST', body: { username: 'care_priya', password: 'password123' } });
    assert(caregiverLogin.status === 200 && caregiverLogin.body.user.role === 'Caregiver', 'Caregiver Login (care_priya)');

    const doctorLogin = await request('/auth/login', { method: 'POST', body: { username: 'dr_arun', password: 'password123' } });
    assert(doctorLogin.status === 200 && doctorLogin.body.user.role === 'Doctor', 'Doctor Login (dr_arun)');

    const adminLogin = await request('/auth/login', { method: 'POST', body: { username: 'admin', password: 'password123' } });
    assert(adminLogin.status === 200 && adminLogin.body.user.role === 'Admin', 'Admin Login (admin)');

    const patientToken = patientLogin.body.token;
    const caregiverToken = caregiverLogin.body.token;
    const doctorToken = doctorLogin.body.token;
    const adminToken = adminLogin.body.token;

    // 2. Communication tools lockout: Doctors, Caregivers, Admins CANNOT send messages or start sessions
    console.log('\n[TEST 2] Verifying non-patient communication lockout (403 Forbidden)...');
    const doctorMsg = await request('/messages', {
      method: 'POST',
      headers: { Authorization: `Bearer ${doctorToken}` },
      body: { message_text: 'Doctor trying to send message' }
    });
    assert(doctorMsg.status === 403, 'Doctor POST /messages returns 403 Forbidden');

    const caregiverMsg = await request('/messages', {
      method: 'POST',
      headers: { Authorization: `Bearer ${caregiverToken}` },
      body: { message_text: 'Caregiver trying to send message' }
    });
    assert(caregiverMsg.status === 403, 'Caregiver POST /messages returns 403 Forbidden');

    const doctorSession = await request('/sessions/start', {
      method: 'POST',
      headers: { Authorization: `Bearer ${doctorToken}` },
      body: { patient_id: 1 }
    });
    assert(doctorSession.status === 403, 'Doctor POST /sessions/start returns 403 Forbidden');

    // 3. Patient can send message and start session
    console.log('\n[TEST 3] Verifying Patient communication...');
    const patientStart = await request('/sessions/start', {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}` },
      body: { patient_id: 1 }
    });
    assert(patientStart.status === 201 && patientStart.body.success, 'Patient can start session (201 Created)');

    const patientMsg = await request('/messages', {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}` },
      body: { message_text: 'I NEED IMMEDIATE WATER', method: 'tap' }
    });
    assert(patientMsg.status === 201 && patientMsg.body.success, 'Patient can send message (201 Created)');

    // 4. Patient cannot access admin or analytics endpoints
    console.log('\n[TEST 4] Verifying Patient cannot access doctor/analytics/admin...');
    const patientToAdmin = await request('/admin/users', {
      headers: { Authorization: `Bearer ${patientToken}` }
    });
    assert(patientToAdmin.status === 403, 'Patient GET /admin/users returns 403 Forbidden');

    const patientToAnalytics = await request('/analytics/dashboard', {
      headers: { Authorization: `Bearer ${patientToken}` }
    });
    assert(patientToAnalytics.status === 403, 'Patient GET /analytics/dashboard returns 403 Forbidden');

    const patientToDoctors = await request('/doctors/patients', {
      headers: { Authorization: `Bearer ${patientToken}` }
    });
    assert(patientToDoctors.status === 403, 'Patient GET /doctors/patients returns 403 Forbidden');

    // 5. Doctor can access hospital patients and clinical reports
    console.log('\n[TEST 5] Verifying Doctor hospital ward & clinical report access...');
    const docPatients = await request('/doctors/patients', {
      headers: { Authorization: `Bearer ${doctorToken}` }
    });
    assert(docPatients.status === 200 && docPatients.body.count > 0, 'Doctor GET /doctors/patients returns hospital ward roster');

    const docReport = await request('/doctors/report/1', {
      headers: { Authorization: `Bearer ${doctorToken}` }
    });
    assert(docReport.status === 200 && docReport.body.report.patient.name === 'Ramesh Sharma', 'Doctor GET /doctors/report/1 returns GetPatientReport stored procedure data');

    const docClinicalUpdate = await request('/patients/1/clinical', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${doctorToken}` },
      body: {
        condition_desc: 'Amyotrophic Lateral Sclerosis (ALS) Stage 3',
        severity_level: 'Critical',
        clinical_notes: 'Automated test: Blink latency stable at 410ms. Prescribe nocturnal BiPAP check.'
      }
    });
    assert(docClinicalUpdate.status === 200 && docClinicalUpdate.body.success, 'Doctor PUT /patients/1/clinical updates assessment and triggers audit');

    // 6. Caregiver alert monitoring and stored procedure Acknowledge / Resolve
    console.log('\n[TEST 6] Verifying Caregiver alerts & procedures...');
    const cgAlerts = await request('/alerts?status=pending', {
      headers: { Authorization: `Bearer ${caregiverToken}` }
    });
    assert(cgAlerts.status === 200, 'Caregiver GET /alerts returns scoped patient alerts');

    const cgAck = await request('/alerts/1/acknowledge', {
      method: 'POST',
      headers: { Authorization: `Bearer ${caregiverToken}` },
      body: { caregiver_id: 1 }
    });
    assert(cgAck.status === 200 && cgAck.body.success, 'Caregiver POST /alerts/1/acknowledge calls AcknowledgeAlert stored procedure');

    const cgResolve = await request('/alerts/1/resolve', {
      method: 'POST',
      headers: { Authorization: `Bearer ${caregiverToken}` }
    });
    assert(cgResolve.status === 200 && cgResolve.body.success, 'Caregiver POST /alerts/1/resolve marks alert resolved');

    // 7. Admin user management and status toggle
    console.log('\n[TEST 7] Verifying Admin management...');
    const adminUsers = await request('/admin/users', {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert(adminUsers.status === 200 && adminUsers.body.data.length > 0, 'Admin GET /admin/users returns full account directory');

    const adminStats = await request('/admin/system-stats', {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert(adminStats.status === 200 && adminStats.body.data.total_users > 0, 'Admin GET /admin/system-stats returns DBMS health stats');

    // 8. New User-POV Feature Endpoints
    console.log('\n[TEST 8] Verifying new user-POV feature endpoints...');
    const replyRes = await request('/alerts/reply', {
      method: 'POST',
      headers: { Authorization: `Bearer ${caregiverToken}` },
      body: { patient_id: 1, message: 'On my way now' }
    });
    assert(replyRes.status === 201 && replyRes.body.success, 'Caregiver POST /alerts/reply sends two-way reply');

    const myStatusRes = await request('/alerts/my-status', {
      headers: { Authorization: `Bearer ${patientToken}` }
    });
    assert(myStatusRes.status === 200 && Array.isArray(myStatusRes.body.replies) && myStatusRes.body.replies.length > 0, 'Patient GET /alerts/my-status receives caregiver replies');

    const handoverRes = await request('/caregivers/handover', {
      headers: { Authorization: `Bearer ${caregiverToken}` }
    });
    assert(handoverRes.status === 200 && handoverRes.body.handover && handoverRes.body.handover.summary, 'Caregiver GET /caregivers/handover returns shift handover digest');

    const suggestionsRes = await request('/messages/suggestions', {
      headers: { Authorization: `Bearer ${patientToken}` }
    });
    assert(suggestionsRes.status === 200 && Array.isArray(suggestionsRes.body.words) && suggestionsRes.body.words.length > 0, 'Patient GET /messages/suggestions returns predictive words & phrases');

    const addShortcutRes = await request('/morse/shortcuts', {
      method: 'POST',
      headers: { Authorization: `Bearer ${doctorToken}` },
      body: { patient_id: 1, pattern: '.-.', phrase: 'Need suction check', urgency: 'High' }
    });
    assert(addShortcutRes.status === 201 && addShortcutRes.body.success, 'Doctor POST /morse/shortcuts creates custom patient shortcut');

    const getShortcutsRes = await request('/morse/shortcuts?patient_id=1', {
      headers: { Authorization: `Bearer ${patientToken}` }
    });
    assert(getShortcutsRes.status === 200 && getShortcutsRes.body.data.some(s => s.pattern === '.-.'), 'Patient GET /morse/shortcuts retrieves custom shortcuts');

    const analyticsDash = await request('/analytics/dashboard', {
      headers: { Authorization: `Bearer ${doctorToken}` }
    });
    assert(analyticsDash.status === 200 && analyticsDash.body.data && analyticsDash.body.data.kpi, 'Doctor GET /analytics/dashboard returns complete analytics & trend data');

    const patientTrends = await request('/analytics/patient/1/trends', {
      headers: { Authorization: `Bearer ${doctorToken}` }
    });
    assert(patientTrends.status === 200 && Array.isArray(patientTrends.body.sessions) && patientTrends.body.sessions.length > 0, 'Doctor GET /analytics/patient/1/trends returns longitudinal session trends');

    // SSE stream check
    const sseOk = await new Promise((resolve) => {
      const req = http.get(`http://127.0.0.1:${TEST_PORT}/api/events/stream?token=${encodeURIComponent(patientToken)}`, (res) => {
        if (res.statusCode !== 200) { resolve(false); return; }
        res.on('data', (chunk) => {
          if (chunk.toString().includes('event: connected')) {
            req.destroy();
            resolve(true);
          }
        });
      });
      req.on('error', () => resolve(false));
      setTimeout(() => { req.destroy(); resolve(false); }, 3000);
    });
    assert(sseOk, 'SSE GET /events/stream connects and emits initial connected event');

    // 9. Caretaker Notify Button & Patient Speech Attempt Log
    console.log('\n[TEST 9] Verifying Caretaker Notify toggle & Speech/Attempt Log...');
    const notifyOnRes = await request('/caregivers/notify-status', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${caregiverToken}` },
      body: { enabled: true }
    });
    assert(notifyOnRes.status === 200 && notifyOnRes.body.enabled === true, 'Caregiver PUT /caregivers/notify-status turns Notify ON');

    const attemptId = 'test_attempt_' + Date.now();
    const attempt1 = await request('/messages/attempt', {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}` },
      body: { attempt_id: attemptId, message_text: 'HEL', morse_pattern: '.... . .-..', method: 'morse' }
    });
    assert(attempt1.status === 201 && attempt1.body.logged_to_caretakers > 0, 'Patient POST /messages/attempt logs partial speech when Notify is ON');

    const attempt2 = await request('/messages/attempt', {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}` },
      body: { attempt_id: attemptId, message_text: 'HELLO', morse_pattern: '.... . .-.. .-.. ---', method: 'morse' }
    });
    assert(attempt2.status === 201, 'Patient POST /messages/attempt updates active attempt');

    const logWhenOn = await request('/caregivers/speech-log', {
      headers: { Authorization: `Bearer ${caregiverToken}` }
    });
    const matchingAttempts = (logWhenOn.body.data || []).filter(e => e.attempt_id === attemptId);
    assert(
      logWhenOn.status === 200 && matchingAttempts.length === 1 && matchingAttempts[0].message_text === 'HELLO' && matchingAttempts[0].status === 'trying',
      'Caregiver GET /caregivers/speech-log reflects updated live attempt without duplicate rows'
    );

    const spokenAttempt = await request('/messages', {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}` },
      body: { attempt_id: attemptId, message_text: 'HELLO NURSE', method: 'morse' }
    });
    assert(spokenAttempt.status === 201, 'Patient finalizes message with attempt_id');

    const logAfterSpoken = await request('/caregivers/speech-log', {
      headers: { Authorization: `Bearer ${caregiverToken}` }
    });
    const finalizedMatch = (logAfterSpoken.body.data || []).find(e => e.attempt_id === attemptId);
    assert(
      finalizedMatch && finalizedMatch.status === 'spoken' && finalizedMatch.message_text === 'HELLO NURSE',
      'Active attempt transitions cleanly to spoken in Caretaker Log'
    );

    // Turn Notify OFF -> new attempts/messages must NOT enter Caretaker Log
    const notifyOffRes = await request('/caregivers/notify-status', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${caregiverToken}` },
      body: { enabled: false }
    });
    assert(notifyOffRes.status === 200 && notifyOffRes.body.enabled === false, 'Caregiver PUT /caregivers/notify-status turns Notify OFF');

    const offAttemptId = 'test_off_' + Date.now();
    await request('/messages/attempt', {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}` },
      body: { attempt_id: offAttemptId, message_text: 'SHOULD NOT LOG', method: 'tap' }
    });
    await request('/messages', {
      method: 'POST',
      headers: { Authorization: `Bearer ${patientToken}` },
      body: { attempt_id: offAttemptId, message_text: 'HIDDEN WHEN NOTIFY OFF', method: 'tap' }
    });

    const logWhenOff = await request('/caregivers/speech-log', {
      headers: { Authorization: `Bearer ${caregiverToken}` }
    });
    const leakedEntry = (logWhenOff.body.data || []).find(
      e => e.attempt_id === offAttemptId || e.message_text === 'HIDDEN WHEN NOTIFY OFF' || e.message_text === 'SHOULD NOT LOG'
    );
    assert(!leakedEntry, 'Patient speech & attempts are NOT added to Caretaker Log when Notify is OFF');

    // Restore Notify ON
    await request('/caregivers/notify-status', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${caregiverToken}` },
      body: { enabled: true }
    });

    console.log(`\n========================================`);
    console.log(`TEST SUMMARY: ${passed} Passed, ${failed} Failed`);
    console.log(`========================================\n`);

    if (failed === 0) {
      process.exit(0);
    } else {
      process.exit(1);
    }
  } catch (err) {
    console.error('Fatal test error:', err);
    process.exit(1);
  }
}

runTests();
