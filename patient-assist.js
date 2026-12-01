/**
 * Blink2Speak - Patient Quick Guide Overlay & Inactivity Watchdog
 * Patient-only assistive module (does nothing for Caregiver, Doctor, or Admin).
 */
(function () {
  'use strict';

  const currentScriptEl = typeof document !== 'undefined' ? document.currentScript : null;

  const SETTINGS_STORAGE_KEY = 'b2s_inactivity_settings';
  const DEFAULT_SETTINGS = {
    enabled: true,
    idleMinutes: 5,
    graceSeconds: 60
  };

  const MORSE_CHART = [
    ['A', '.-'], ['B', '-...'], ['C', '-.-.'], ['D', '-..'], ['E', '.'],
    ['F', '..-.'], ['G', '--.'], ['H', '....'], ['I', '..'], ['J', '.---'],
    ['K', '-.-'], ['L', '.-..'], ['M', '--'], ['N', '-.'], ['O', '---'],
    ['P', '.--.'], ['Q', '--.-'], ['R', '.-.'], ['S', '...'], ['T', '-'],
    ['U', '..-'], ['V', '...-'], ['W', '.--'], ['X', '-..-'], ['Y', '-.--'],
    ['Z', '--..'],
    ['0', '-----'], ['1', '.----'], ['2', '..---'], ['3', '...--'], ['4', '....-'],
    ['5', '.....'], ['6', '-....'], ['7', '--...'], ['8', '---..'], ['9', '----.']
  ];

  const PAGE_TIPS = {
    'asepcaminput.html': 'Position your face in good front lighting at eye level. Short blink (< 500 ms) = dot (.), long blink (500–2000 ms) = dash (-). Pause 1.5 s to finish a letter and 4 s to finish a word.',
    'pressconvert.html': 'Tap the Morse button or press Spacebar: quick press (< 300 ms) = dot (.), longer hold = dash (-). Pause briefly to confirm each character, then click Speak & Save.',
    'patient.html': 'Use the Quick Alert buttons at the top to speak and alert your caregiver in one tap, or open Blink-to-Speak or Tap-to-Speak to compose custom messages.',
    'asepsavedmsg.html': 'Tap any saved phrase card to speak it aloud and log it to your history immediately. Use "+ Add Phrase" to save your own frequent needs.',
    'asephistory.html': 'Filter your communication log by search text, input method, or date. Tap any message row to have Blink2Speak speak it aloud again.',
    'asepsettingin.html': 'Tune Blink Sensitivity if blinks are missed or double-counted, adjust Minimum Dash Duration (ms), and preview your speech voice and volume.',
    'learnmorsecode.html': 'Tap any Morse card to hear its dot-dash audio pattern, try decoding in Practice mode, or test yourself with the Morse Quiz.'
  };

  function getPatientUser() {
    if (typeof Auth === 'undefined' || typeof Auth.getUser !== 'function') {
      return null;
    }
    const user = Auth.getUser();
    if (!user || user.role !== 'Patient') {
      return null;
    }
    return user;
  }

  function clampNumber(val, min, max, fallback) {
    const num = Number(val);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, Math.round(num)));
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw);
      return {
        enabled: parsed.enabled !== undefined ? Boolean(parsed.enabled) : DEFAULT_SETTINGS.enabled,
        idleMinutes: clampNumber(parsed.idleMinutes, 1, 30, DEFAULT_SETTINGS.idleMinutes),
        graceSeconds: clampNumber(parsed.graceSeconds, 30, 120, DEFAULT_SETTINGS.graceSeconds)
      };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function saveSettings(nextSettings) {
    const normalized = {
      enabled: Boolean(nextSettings.enabled),
      idleMinutes: clampNumber(nextSettings.idleMinutes, 1, 30, DEFAULT_SETTINGS.idleMinutes),
      graceSeconds: clampNumber(nextSettings.graceSeconds, 30, 120, DEFAULT_SETTINGS.graceSeconds)
    };
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
    } catch {}
    return normalized;
  }

  function getDemoOverrides() {
    try {
      const params = new URLSearchParams(window.location.search || '');
      const idleRaw = params.get('idle');
      const graceRaw = params.get('grace');
      const idleSec = idleRaw !== null && idleRaw !== '' ? Number(idleRaw) : null;
      const graceSec = graceRaw !== null && graceRaw !== '' ? Number(graceRaw) : null;
      return {
        idleSeconds: idleSec !== null && Number.isFinite(idleSec) && idleSec > 0 ? idleSec : null,
        graceSeconds: graceSec !== null && Number.isFinite(graceSec) && graceSec > 0 ? graceSec : null
      };
    } catch {
      return { idleSeconds: null, graceSeconds: null };
    }
  }

  function getCurrentPageName() {
    const path = (window.location && window.location.pathname) || '';
    const file = path.split('/').pop() || 'patient.html';
    return file.toLowerCase();
  }

  function isInactivityEnabledPage() {
    if (currentScriptEl && currentScriptEl.getAttribute('data-inactivity') === 'true') {
      return true;
    }
    const scriptTag = document.querySelector('script[src*="patient-assist.js"][data-inactivity="true"]');
    return Boolean(scriptTag);
  }

  function isTypingTarget(target) {
    if (!target || !target.tagName) return false;
    const tag = target.tagName.toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (target.isContentEditable) return true;
    return false;
  }

  function injectStyles() {
    if (document.getElementById('b2s-assist-styles')) return;
    const style = document.createElement('style');
    style.id = 'b2s-assist-styles';
    style.textContent = `
      #b2s-assist-guide-btn {
        position: fixed;
        bottom: 20px;
        left: 20px;
        z-index: 9990;
        display: inline-flex;
        align-items: center;
        gap: 10px;
        min-height: 52px;
        padding: 12px 22px;
        border-radius: 999px;
        border: 3px solid #78350f;
        background: #f59e0b;
        color: #1c1917;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        font-size: 18px;
        font-weight: 800;
        letter-spacing: 0.01em;
        cursor: pointer;
        box-shadow: 0 10px 26px rgba(0, 0, 0, 0.28);
        transition: transform 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
      }
      #b2s-assist-guide-btn:hover {
        background: #fbbf24;
        transform: translateY(-2px);
      }
      #b2s-assist-guide-btn:focus-visible,
      #b2s-assist-guide-dialog button:focus-visible,
      #b2s-assist-guide-dialog a:focus-visible,
      #b2s-assist-guide-dialog input:focus-visible,
      #b2s-assist-idle-overlay button:focus-visible {
        outline: 4px solid #facc15;
        outline-offset: 3px;
      }

      #b2s-assist-guide-backdrop[hidden],
      #b2s-assist-idle-overlay[hidden],
      #b2s-assist-guide-status[hidden],
      #b2s-assist-idle-ok-btn[hidden] {
        display: none !important;
      }

      #b2s-assist-guide-backdrop {
        position: fixed;
        inset: 0;
        z-index: 10000;
        background: rgba(2, 6, 23, 0.78);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
      }

      #b2s-assist-guide-dialog {
        width: min(920px, 100%);
        max-height: 90vh;
        overflow-y: auto;
        background: #fffdf9;
        color: #1c1917;
        border: 3px solid #1c1917;
        border-radius: 20px;
        padding: 24px;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        font-size: 17px;
        line-height: 1.55;
      }
      body.dark #b2s-assist-guide-dialog {
        background: #181b21;
        color: #f5f2eb;
        border-color: #a8a29e;
      }

      .b2s-assist-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        padding-bottom: 16px;
        border-bottom: 2px solid #e5dfd3;
        margin-bottom: 18px;
      }
      body.dark .b2s-assist-header {
        border-bottom-color: #2b303a;
      }

      #b2s-assist-guide-title {
        margin: 0;
        font-size: 26px;
        font-weight: 800;
      }

      #b2s-assist-guide-close {
        min-height: 48px;
        min-width: 112px;
        padding: 10px 18px;
        border-radius: 12px;
        border: 2px solid #1c1917;
        background: #f2ede4;
        color: #1c1917;
        font-size: 17px;
        font-weight: 700;
        cursor: pointer;
      }
      body.dark #b2s-assist-guide-close {
        background: #1f242c;
        color: #f5f2eb;
        border-color: #a8a29e;
      }

      .b2s-assist-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        margin-bottom: 18px;
      }

      #b2s-assist-call-caregiver {
        min-height: 52px;
        padding: 12px 22px;
        border-radius: 12px;
        border: 2px solid #7f1d1d;
        background: #dc2626;
        color: #ffffff;
        font-size: 18px;
        font-weight: 800;
        cursor: pointer;
      }
      #b2s-assist-call-caregiver:hover {
        background: #b91c1c;
      }

      .b2s-assist-nav-link {
        display: inline-flex;
        align-items: center;
        min-height: 52px;
        padding: 10px 18px;
        border-radius: 12px;
        border: 2px solid #57534e;
        background: #f2ede4;
        color: #1c1917;
        text-decoration: none;
        font-size: 17px;
        font-weight: 700;
      }
      body.dark .b2s-assist-nav-link {
        background: #1f242c;
        color: #f5f2eb;
        border-color: #57534e;
      }

      #b2s-assist-guide-status {
        margin-bottom: 16px;
        padding: 12px 16px;
        border-radius: 12px;
        font-weight: 700;
        font-size: 17px;
        background: #dcfce7;
        color: #14532d;
        border: 2px solid #16a34a;
      }
      #b2s-assist-guide-status.b2s-assist-error {
        background: #fee2e2;
        color: #7f1d1d;
        border-color: #dc2626;
      }

      .b2s-assist-section {
        margin-bottom: 18px;
        padding: 16px 18px;
        border-radius: 14px;
        border: 2px solid #e5dfd3;
        background: #f7f4ef;
      }
      body.dark .b2s-assist-section {
        background: #14171c;
        border-color: #2b303a;
      }
      .b2s-assist-section h3 {
        margin: 0 0 10px 0;
        font-size: 20px;
        font-weight: 800;
      }
      .b2s-assist-section ul {
        margin: 0;
        padding-left: 22px;
      }
      .b2s-assist-section li {
        margin-bottom: 6px;
      }

      .b2s-assist-morse-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
        gap: 8px;
      }
      .b2s-assist-morse-cell {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 8px 6px;
        border-radius: 10px;
        border: 2px solid #d6cfc2;
        background: #fffdf9;
        color: #1c1917;
      }
      body.dark .b2s-assist-morse-cell {
        background: #111317;
        color: #f5f2eb;
        border-color: #2b303a;
      }
      .b2s-assist-morse-sym {
        font-size: 20px;
        font-weight: 800;
      }
      .b2s-assist-morse-pat {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 16px;
        font-weight: 700;
        letter-spacing: 2px;
        color: #b45309;
      }
      body.dark .b2s-assist-morse-pat {
        color: #fbbf24;
      }

      .b2s-assist-settings-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 14px;
        margin-top: 10px;
      }
      .b2s-assist-field {
        display: flex;
        flex-direction: column;
        gap: 6px;
        font-weight: 700;
      }
      .b2s-assist-field input[type="number"] {
        min-height: 44px;
        padding: 8px 12px;
        border-radius: 10px;
        border: 2px solid #57534e;
        font-size: 18px;
        font-weight: 700;
        background: #fffdf9;
        color: #1c1917;
      }
      body.dark .b2s-assist-field input[type="number"] {
        background: #111317;
        color: #f5f2eb;
        border-color: #a8a29e;
      }
      .b2s-assist-checkbox-row {
        display: flex;
        align-items: center;
        gap: 12px;
        min-height: 44px;
        font-weight: 700;
        cursor: pointer;
      }
      .b2s-assist-checkbox-row input[type="checkbox"] {
        width: 24px;
        height: 24px;
        accent-color: #d97706;
      }

      /* Full-screen Inactivity Prompt */
      #b2s-assist-idle-overlay {
        position: fixed;
        inset: 0;
        z-index: 10010;
        background: rgba(15, 23, 42, 0.94);
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      }
      #b2s-assist-idle-overlay.b2s-assist-escalated {
        background: rgba(127, 29, 29, 0.96);
      }

      #b2s-assist-idle-card {
        width: min(680px, 100%);
        background: #0f172a;
        border: 4px solid #facc15;
        border-radius: 24px;
        padding: 36px 28px;
        text-align: center;
        box-shadow: 0 24px 70px rgba(0, 0, 0, 0.6);
      }
      #b2s-assist-idle-overlay.b2s-assist-escalated #b2s-assist-idle-card {
        background: #7f1d1d;
        border-color: #fecaca;
      }

      #b2s-assist-idle-title {
        margin: 0 0 14px 0;
        font-size: 36px;
        font-weight: 900;
        color: #ffffff;
      }
      #b2s-assist-idle-desc {
        margin: 0 0 24px 0;
        font-size: 20px;
        line-height: 1.5;
        color: #f8fafc;
      }
      #b2s-assist-idle-countdown {
        font-size: 68px;
        font-weight: 900;
        line-height: 1.1;
        margin: 10px 0 28px 0;
        color: #facc15;
      }
      #b2s-assist-idle-overlay.b2s-assist-escalated #b2s-assist-idle-countdown {
        font-size: 36px;
        color: #ffffff;
        background: #991b1b;
        padding: 12px 20px;
        border-radius: 14px;
        display: inline-block;
        border: 2px solid #fecaca;
      }

      .b2s-assist-idle-actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 16px;
      }

      #b2s-assist-idle-call-now {
        min-height: 58px;
        padding: 14px 28px;
        border-radius: 14px;
        border: 3px solid #fecaca;
        background: #dc2626;
        color: #ffffff;
        font-size: 21px;
        font-weight: 800;
        cursor: pointer;
      }
      #b2s-assist-idle-call-now:disabled {
        opacity: 0.85;
        cursor: default;
      }

      #b2s-assist-idle-ok-btn {
        min-height: 58px;
        padding: 14px 28px;
        border-radius: 14px;
        border: 3px solid #bbf7d0;
        background: #16a34a;
        color: #ffffff;
        font-size: 21px;
        font-weight: 800;
        cursor: pointer;
      }
    `;
    document.head.appendChild(style);
  }

  function init() {
    if (!getPatientUser()) {
      return;
    }

    if (window.__B2S_ASSIST_INITIALIZED__) {
      return;
    }
    window.__B2S_ASSIST_INITIALIZED__ = true;

    injectStyles();

    const isInactivityPage = isInactivityEnabledPage();
    const demoOverrides = getDemoOverrides();
    let settings = loadSettings();

    // Watchdog states: 'IDLE_MONITORING' | 'PAUSED_FOR_GUIDE' | 'PROMPTING' | 'ESCALATED'
    let watchdogState = 'IDLE_MONITORING';
    let idleTimerId = null;
    let graceIntervalId = null;
    let beepIntervalId = null;
    let audioCtx = null;
    let graceRemaining = 0;
    let escalationSentForCurrentEpisode = false;
    let recoverySentForCurrentEpisode = false;
    let isGuideOpen = false;
    let lastFocusedBeforeGuide = null;

    // ---------- Messaging Helper ----------
    async function sendPatientMessage(messageText, method) {
      const sessionId = typeof window.B2S_SESSION_ID !== 'undefined' ? window.B2S_SESSION_ID : null;
      const payload = {
        session_id: sessionId,
        message_text: messageText,
        method: method || 'predefined',
        delivered_to: 'Caregiver Alert Monitor'
      };

      if (typeof apiRequest === 'function') {
        return await apiRequest('/messages', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
      }

      const token = (typeof Auth !== 'undefined' && typeof Auth.getToken === 'function')
        ? Auth.getToken()
        : localStorage.getItem('eyev_token');
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch('/api/messages', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      return res.json();
    }

    async function notifyCaregiver(customMessage) {
      const text = (customMessage && String(customMessage).trim())
        ? String(customMessage).trim()
        : 'Urgent: patient needs immediate caregiver help.';

      try {
        const res = await sendPatientMessage(text, 'predefined');
        if (typeof showToast === 'function') {
          showToast('Urgent message sent to caregiver!', false);
        }
        return res;
      } catch (err) {
        if (typeof showToast === 'function') {
          showToast('Failed to send caregiver alert: ' + err.message, true);
        }
        throw err;
      }
    }

    // ---------- Build Guide DOM ----------
    const guideBtn = document.createElement('button');
    guideBtn.id = 'b2s-assist-guide-btn';
    guideBtn.type = 'button';
    guideBtn.setAttribute('aria-label', 'Open Patient Quick Guide (? or F1)');
    guideBtn.setAttribute('aria-haspopup', 'dialog');
    guideBtn.setAttribute('aria-expanded', 'false');
    guideBtn.setAttribute('aria-controls', 'b2s-assist-guide-dialog');
    guideBtn.textContent = '❓ Guide';

    const backdrop = document.createElement('div');
    backdrop.id = 'b2s-assist-guide-backdrop';
    backdrop.hidden = true;

    const dialog = document.createElement('div');
    dialog.id = 'b2s-assist-guide-dialog';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'b2s-assist-guide-title');
    dialog.tabIndex = -1;

    const pageName = getCurrentPageName();
    const pageTipText = PAGE_TIPS[pageName] || 'Use the navigation menu to switch between communication modes, saved phrases, and settings. Press ? or F1 anytime to open this guide.';

    const morseCellsHtml = MORSE_CHART.map(([sym, pat]) => `
      <div class="b2s-assist-morse-cell">
        <span class="b2s-assist-morse-sym">${sym}</span>
        <span class="b2s-assist-morse-pat">${pat}</span>
      </div>
    `).join('');

    const demoNoticeHtml = (demoOverrides.idleSeconds !== null || demoOverrides.graceSeconds !== null)
      ? `<p id="b2s-assist-demo-note" style="margin-top:8px;font-weight:700;color:#b45309;">Demo mode URL override active (idle=${demoOverrides.idleSeconds ?? (settings.idleMinutes * 60)}s, grace=${demoOverrides.graceSeconds ?? settings.graceSeconds}s).</p>`
      : '';

    dialog.innerHTML = `
      <div class="b2s-assist-header">
        <h2 id="b2s-assist-guide-title">Patient Quick Guide</h2>
        <button id="b2s-assist-guide-close" type="button" aria-label="Close Quick Guide">✕ Close</button>
      </div>

      <div class="b2s-assist-actions">
        <button id="b2s-assist-call-caregiver" type="button">🚨 Call caregiver</button>
        <a id="b2s-assist-link-morse" class="b2s-assist-nav-link" href="learnmorsecode.html">📖 Learn Morse Code</a>
        <a id="b2s-assist-link-info" class="b2s-assist-nav-link" href="asepinfo.html">ℹ️ Clinical Guide &amp; Info</a>
      </div>

      <div id="b2s-assist-guide-status" role="status" aria-live="polite" hidden></div>

      <section class="b2s-assist-section">
        <h3>Tip for this page</h3>
        <p id="b2s-assist-page-tip">${pageTipText}</p>
        <p style="margin-top:8px;font-size:15px;">Shortcuts: <strong>?</strong>, <strong>F1</strong>, or <strong>Alt+H</strong> toggle this guide; <strong>Esc</strong> closes it.</p>
      </section>

      <section class="b2s-assist-section">
        <h3>Blink Meanings &amp; Pauses</h3>
        <ul>
          <li><strong>Short blink (&lt; 500 ms):</strong> Dot (<code>.</code>)</li>
          <li><strong>Long blink (500–2000 ms):</strong> Dash (<code>-</code>)</li>
          <li><strong>1.5 s pause (eyes open):</strong> Letter / character end</li>
          <li><strong>4.0 s pause (eyes open):</strong> Word end (speaks &amp; logs word)</li>
          <li><strong>6.0 s+ pause after sentence:</strong> Repeats full sentence aloud</li>
        </ul>
      </section>

      <section class="b2s-assist-section">
        <h3>Eye Gestures</h3>
        <ul>
          <li><strong>Single wink (left or right eye, 300–800 ms):</strong> Erase one character</li>
          <li><strong>L-R-L-R alternating winks (within 2 s):</strong> Clear all text</li>
          <li><strong>2-second close (both eyes):</strong> Erase current or last word</li>
          <li><strong>8-second close (both eyes):</strong> Pause / resume blink detection</li>
        </ul>
      </section>

      <section class="b2s-assist-section">
        <h3>Morse Code Chart (A–Z, 0–9)</h3>
        <div class="b2s-assist-morse-grid">
          ${morseCellsHtml}
        </div>
      </section>

      <section class="b2s-assist-section">
        <h3>Detection Troubleshooting</h3>
        <ul>
          <li>Keep your face well-lit from the front and avoid bright windows behind you.</li>
          <li>Position the camera near eye level and keep head movement steady.</li>
          <li>Tilt slightly or reduce screen glare if eyeglasses reflect light onto your eyes.</li>
          <li>Wait a full 1.5 seconds between letters so dots and dashes do not merge.</li>
          <li>If natural blinks trigger inputs or deliberate blinks are missed, adjust Sensitivity and Min Duration in <a href="asepsettingin.html">Settings</a>.</li>
        </ul>
      </section>

      <section class="b2s-assist-section">
        <h3>Inactivity Watchdog Settings</h3>
        <p style="margin-bottom:8px;">Active on Blink-to-Speak and Tap-to-Speak pages. Checks on you if no deliberate activity occurs.</p>
        <label class="b2s-assist-checkbox-row" for="b2s-assist-set-enabled">
          <input id="b2s-assist-set-enabled" type="checkbox" ${settings.enabled ? 'checked' : ''} />
          <span>Enable Inactivity Watchdog</span>
        </label>
        <div class="b2s-assist-settings-grid">
          <label class="b2s-assist-field" for="b2s-assist-set-idle">
            <span>Idle time (1–30 min)</span>
            <input id="b2s-assist-set-idle" type="number" min="1" max="30" value="${settings.idleMinutes}" />
          </label>
          <label class="b2s-assist-field" for="b2s-assist-set-grace">
            <span>Countdown grace (30–120 s)</span>
            <input id="b2s-assist-set-grace" type="number" min="30" max="120" value="${settings.graceSeconds}" />
          </label>
        </div>
        ${demoNoticeHtml}
      </section>
    `;

    backdrop.appendChild(dialog);
    document.body.appendChild(guideBtn);
    document.body.appendChild(backdrop);

    const closeBtn = document.getElementById('b2s-assist-guide-close');
    const callCaregiverBtn = document.getElementById('b2s-assist-call-caregiver');
    const guideStatusEl = document.getElementById('b2s-assist-guide-status');
    const enabledInput = document.getElementById('b2s-assist-set-enabled');
    const idleInput = document.getElementById('b2s-assist-set-idle');
    const graceInput = document.getElementById('b2s-assist-set-grace');

    function setGuideStatus(msg, isError) {
      guideStatusEl.textContent = msg;
      guideStatusEl.className = isError ? 'b2s-assist-error' : '';
      guideStatusEl.hidden = false;
    }

    callCaregiverBtn.addEventListener('click', async () => {
      callCaregiverBtn.disabled = true;
      try {
        await notifyCaregiver('Urgent: patient needs immediate help (requested via Quick Guide).');
        setGuideStatus('Urgent caregiver alert sent.', false);
      } catch (err) {
        setGuideStatus('Could not send alert: ' + (err.message || 'Unknown error'), true);
      } finally {
        callCaregiverBtn.disabled = false;
      }
    });

    function handleSettingsChange() {
      settings = saveSettings({
        enabled: enabledInput.checked,
        idleMinutes: idleInput.value,
        graceSeconds: graceInput.value
      });
      enabledInput.checked = settings.enabled;
      idleInput.value = String(settings.idleMinutes);
      graceInput.value = String(settings.graceSeconds);
      if (isInactivityPage && !isGuideOpen) {
        resetIdle();
      }
    }

    enabledInput.addEventListener('change', handleSettingsChange);
    idleInput.addEventListener('change', handleSettingsChange);
    graceInput.addEventListener('change', handleSettingsChange);

    // ---------- Build Inactivity Overlay (only if data-inactivity="true") ----------
    let idleOverlay = null;
    let idleTitleEl = null;
    let idleDescEl = null;
    let idleCountdownEl = null;
    let idleCallNowBtn = null;
    let idleOkBtn = null;

    if (isInactivityPage) {
      idleOverlay = document.createElement('div');
      idleOverlay.id = 'b2s-assist-idle-overlay';
      idleOverlay.setAttribute('role', 'alertdialog');
      idleOverlay.setAttribute('aria-modal', 'true');
      idleOverlay.setAttribute('aria-labelledby', 'b2s-assist-idle-title');
      idleOverlay.hidden = true;

      idleOverlay.innerHTML = `
        <div id="b2s-assist-idle-card">
          <h2 id="b2s-assist-idle-title">Are you still there?</h2>
          <p id="b2s-assist-idle-desc">No deliberate activity detected. Tap anywhere, press any key, or blink deliberately (250 ms+) to dismiss.</p>
          <div id="b2s-assist-idle-countdown" aria-live="polite">60s</div>
          <div class="b2s-assist-idle-actions">
            <button id="b2s-assist-idle-call-now" type="button">🚨 Call caregiver now</button>
            <button id="b2s-assist-idle-ok-btn" type="button" hidden>✅ I am okay now</button>
          </div>
        </div>
      `;

      document.body.appendChild(idleOverlay);

      idleTitleEl = document.getElementById('b2s-assist-idle-title');
      idleDescEl = document.getElementById('b2s-assist-idle-desc');
      idleCountdownEl = document.getElementById('b2s-assist-idle-countdown');
      idleCallNowBtn = document.getElementById('b2s-assist-idle-call-now');
      idleOkBtn = document.getElementById('b2s-assist-idle-ok-btn');

      idleCallNowBtn.addEventListener('click', () => {
        escalateInactivity('Urgent: patient needs immediate help (pressed Call caregiver now).');
      });

      idleOkBtn.addEventListener('click', () => {
        if (watchdogState === 'ESCALATED') {
          handlePatientRecovery();
        }
      });
    }

    // ---------- Audio & Speech Helpers ----------
    function playAlertBeep() {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtx) {
          audioCtx = new AudioCtx();
        }
        if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
          audioCtx.resume().catch(() => {});
        }
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(660, audioCtx.currentTime);
        gain.gain.setValueAtTime(0.25, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.22);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.22);
      } catch {}
    }

    function speakPrompt(text) {
      try {
        if ('speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined') {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(text);
          utter.rate = 0.95;
          window.speechSynthesis.speak(utter);
        }
      } catch {}
    }

    function stopPromptAudio() {
      if (beepIntervalId) {
        clearInterval(beepIntervalId);
        beepIntervalId = null;
      }
      try {
        if ('speechSynthesis' in window && typeof window.speechSynthesis.cancel === 'function') {
          window.speechSynthesis.cancel();
        }
      } catch {}
    }

    // ---------- Watchdog Core ----------
    function clearTimers() {
      if (idleTimerId) {
        clearTimeout(idleTimerId);
        idleTimerId = null;
      }
      if (graceIntervalId) {
        clearInterval(graceIntervalId);
        graceIntervalId = null;
      }
      stopPromptAudio();
    }

    function getEffectiveIdleMs() {
      if (demoOverrides.idleSeconds !== null) {
        return Math.round(demoOverrides.idleSeconds * 1000);
      }
      return settings.idleMinutes * 60 * 1000;
    }

    function getEffectiveGraceSeconds() {
      if (demoOverrides.graceSeconds !== null) {
        return Math.max(1, Math.round(demoOverrides.graceSeconds));
      }
      return settings.graceSeconds;
    }

    function hideIdleOverlay() {
      if (!idleOverlay) return;
      idleOverlay.hidden = true;
      idleOverlay.classList.remove('b2s-assist-escalated');
      if (idleCallNowBtn) {
        idleCallNowBtn.disabled = false;
        idleCallNowBtn.textContent = '🚨 Call caregiver now';
      }
      if (idleOkBtn) {
        idleOkBtn.hidden = true;
      }
    }

    function escalateInactivity(customUrgentText) {
      if (!isInactivityPage || !idleOverlay) return;
      if (watchdogState === 'ESCALATED' || escalationSentForCurrentEpisode) return;

      clearTimers();
      watchdogState = 'ESCALATED';
      escalationSentForCurrentEpisode = true;
      recoverySentForCurrentEpisode = false;

      idleOverlay.hidden = false;
      idleOverlay.classList.add('b2s-assist-escalated');
      idleTitleEl.textContent = 'Caregiver is being alerted';
      idleDescEl.textContent = 'An urgent message has been sent to your caregiver monitor. Tap anywhere, press any key, or blink deliberately (250 ms+) when you are okay.';
      idleCountdownEl.textContent = 'ALERT SENT';
      if (idleCallNowBtn) {
        idleCallNowBtn.disabled = true;
        idleCallNowBtn.textContent = '🚨 Caregiver alerted';
      }
      if (idleOkBtn) {
        idleOkBtn.hidden = false;
      }

      const urgentMessage = customUrgentText ||
        'Urgent: patient is not responding after an inactivity check. Please help and check on them now.';
      notifyCaregiver(urgentMessage).catch(() => {});
    }

    function showInactivityPrompt() {
      if (!isInactivityPage || !idleOverlay) return;
      if (isGuideOpen || !settings.enabled) return;

      clearTimers();
      watchdogState = 'PROMPTING';
      escalationSentForCurrentEpisode = false;
      recoverySentForCurrentEpisode = false;
      graceRemaining = getEffectiveGraceSeconds();

      idleOverlay.classList.remove('b2s-assist-escalated');
      idleTitleEl.textContent = 'Are you still there?';
      idleDescEl.textContent = 'No deliberate activity detected. Tap anywhere, press any key, or blink deliberately (250 ms+) to dismiss.';
      idleCountdownEl.textContent = `${graceRemaining}s`;
      if (idleCallNowBtn) {
        idleCallNowBtn.disabled = false;
        idleCallNowBtn.textContent = '🚨 Call caregiver now';
      }
      if (idleOkBtn) {
        idleOkBtn.hidden = true;
      }
      idleOverlay.hidden = false;

      playAlertBeep();
      beepIntervalId = setInterval(playAlertBeep, 2000);
      speakPrompt('Are you still there? Please blink, tap, or press any key.');

      graceIntervalId = setInterval(() => {
        graceRemaining -= 1;
        if (graceRemaining <= 0) {
          idleCountdownEl.textContent = '0s';
          escalateInactivity();
        } else {
          idleCountdownEl.textContent = `${graceRemaining}s`;
        }
      }, 1000);
    }

    function scheduleIdleTimer() {
      if (!isInactivityPage) return;
      clearTimers();
      if (!settings.enabled || isGuideOpen) {
        watchdogState = 'PAUSED_FOR_GUIDE';
        return;
      }
      watchdogState = 'IDLE_MONITORING';
      escalationSentForCurrentEpisode = false;
      recoverySentForCurrentEpisode = false;
      idleTimerId = setTimeout(showInactivityPrompt, getEffectiveIdleMs());
    }

    function handlePatientRecovery() {
      if (watchdogState !== 'ESCALATED' || recoverySentForCurrentEpisode) return;
      recoverySentForCurrentEpisode = true;
      hideIdleOverlay();
      watchdogState = 'IDLE_MONITORING';
      scheduleIdleTimer();

      sendPatientMessage('I am okay now.', 'predefined')
        .then(() => {
          if (typeof showToast === 'function') {
            showToast('Updated caregiver: I am okay now.', false);
          }
        })
        .catch(() => {});
    }

    function resetIdle() {
      if (!isInactivityPage) return;
      if (watchdogState === 'ESCALATED') {
        handlePatientRecovery();
        return;
      }
      if (watchdogState === 'PROMPTING') {
        hideIdleOverlay();
      }
      scheduleIdleTimer();
    }

    function pauseIdleForGuide() {
      if (!isInactivityPage) return;
      clearTimers();
      if (watchdogState === 'PROMPTING') {
        hideIdleOverlay();
      }
      watchdogState = 'PAUSED_FOR_GUIDE';
    }

    // ---------- Guide Open / Close ----------
    function openGuide() {
      if (isGuideOpen) return;

      // Opening the guide counts as activity (even for recovery if escalated) and pauses idle timer
      if (isInactivityPage && watchdogState === 'ESCALATED') {
        handlePatientRecovery();
      }

      lastFocusedBeforeGuide = document.activeElement;
      isGuideOpen = true;
      backdrop.hidden = false;
      guideBtn.setAttribute('aria-expanded', 'true');
      pauseIdleForGuide();

      if (closeBtn && typeof closeBtn.focus === 'function') {
        closeBtn.focus();
      }
    }

    function closeGuide() {
      if (!isGuideOpen) return;
      isGuideOpen = false;
      backdrop.hidden = true;
      guideBtn.setAttribute('aria-expanded', 'false');

      const restoreTarget = (lastFocusedBeforeGuide && document.contains(lastFocusedBeforeGuide) && typeof lastFocusedBeforeGuide.focus === 'function')
        ? lastFocusedBeforeGuide
        : guideBtn;
      lastFocusedBeforeGuide = null;
      if (restoreTarget && typeof restoreTarget.focus === 'function') {
        restoreTarget.focus();
      }

      if (isInactivityPage) {
        scheduleIdleTimer();
      }
    }

    guideBtn.addEventListener('click', () => {
      if (isGuideOpen) {
        closeGuide();
      } else {
        openGuide();
      }
    });

    closeBtn.addEventListener('click', closeGuide);

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        closeGuide();
      }
    });

    // ---------- Global Keyboard Shortcuts & Activity Tracking ----------
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isGuideOpen) {
        e.preventDefault();
        closeGuide();
        return;
      }

      if (e.key === '?' && !isTypingTarget(e.target) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        if (isGuideOpen) closeGuide();
        else openGuide();
        return;
      }

      if (e.key === 'F1') {
        e.preventDefault();
        if (isGuideOpen) closeGuide();
        else openGuide();
        return;
      }

      if (e.altKey && (e.key === 'h' || e.key === 'H') && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        if (isGuideOpen) closeGuide();
        else openGuide();
      }
    });

    if (isInactivityPage) {
      const onUserActivity = (e) => {
        if (e && e.target && typeof e.target.closest === 'function') {
          if (e.target.closest('#b2s-assist-idle-call-now')) {
            return;
          }
        }
        if (isGuideOpen) {
          return;
        }
        resetIdle();
      };

      window.addEventListener('keydown', onUserActivity, true);
      window.addEventListener('pointerdown', onUserActivity, true);
      window.addEventListener('touchstart', onUserActivity, true);
      window.addEventListener('b2s:activity', () => {
        if (isGuideOpen) return;
        resetIdle();
      });

      scheduleIdleTimer();
    }

    // Expose public assistive API
    window.B2S_ASSIST = {
      openGuide,
      closeGuide,
      resetIdle,
      notifyCaregiver
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
