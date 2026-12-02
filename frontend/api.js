/**
 * Blink2Speak DBMS - Shared Frontend API Client, Role Guard & State Manager
 */

const getApiBase = () => {
  if (typeof window !== 'undefined' && window.location) {
    if (window.location.port === '3000') {
      return '/api';
    }
    const hostname = window.location.hostname || 'localhost';
    return `http://${hostname}:3000/api`;
  }
  return 'http://localhost:3000/api';
};

const API_BASE = getApiBase();

// Authentication & Session helpers
const Auth = {
  getToken() {
    return localStorage.getItem('eyev_token');
  },
  getUser() {
    const raw = localStorage.getItem('eyev_user');
    try {
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  saveSession(token, user) {
    localStorage.setItem('eyev_token', token);
    localStorage.setItem('eyev_user', JSON.stringify(user));
  },
  clearSession() {
    localStorage.removeItem('eyev_token');
    localStorage.removeItem('eyev_user');
  },
  isLoggedIn() {
    return !!this.getToken();
  },
  getDefaultDashboard(role) {
    switch (role) {
      case 'Caregiver':
        return 'caregiver.html';
      case 'Doctor':
        return 'doctor.html';
      case 'Admin':
        return 'admin.html';
      case 'Patient':
      default:
        return 'patient.html';
    }
  },
  logout() {
    this.clearSession();
    window.location.href = 'login.html';
  }
};

// Frontend Page Access Guard
function checkPageAccess(allowedRoles = []) {
  if (window.location.pathname.includes('login.html')) {
    return true;
  }

  const user = Auth.getUser();
  if (!user || !Auth.isLoggedIn()) {
    window.location.href = 'login.html';
    return false;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    sessionStorage.setItem('b2s_auth_denied', `Access restricted: Role "${user.role}" is not authorized to access this page.`);
    const redirectPage = Auth.getDefaultDashboard(user.role);
    window.location.href = redirectPage;
    return false;
  }

  return true;
}

// Generic Fetch Wrapper with Authorization Header
async function apiRequest(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  const token = Auth.getToken();

  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  try {
    const response = await fetch(url, {
      ...options,
      headers
    });

    const contentType = response.headers.get('content-type') || '';
    let data;
    if (contentType.includes('application/json')) {
      data = await response.json();
    } else {
      const text = await response.text();
      throw new Error(`Server returned non-JSON response (status ${response.status}). Please verify the backend is running on port 3000.`);
    }

    if (!response.ok) {
      if (response.status === 401 && !window.location.pathname.includes('login.html')) {
        Auth.clearSession();
        window.location.href = 'login.html';
      }
      throw new Error(data.message || `HTTP ${response.status}: Request failed`);
    }

    return data;
  } catch (error) {
    console.error(`API Error [${endpoint}]:`, error.message);
    throw error;
  }
}

// ============================================================
// Offline Message Queue & Auto-Sync
// ============================================================
const OFFLINE_QUEUE_KEY = 'b2s_offline_queue';

function getOfflineQueue() {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveOfflineQueue(queue) {
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
  } catch {}
  updateOfflineBadge();
}

async function sendMessageWithOfflineSupport(payload) {
  try {
    return await apiRequest('/messages', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  } catch (err) {
    const isNetworkErr = !navigator.onLine || err.name === 'TypeError' || /failed to fetch|networkerror|load failed/i.test(err.message || '');
    if (isNetworkErr) {
      const queue = getOfflineQueue();
      queue.push({ ...payload, queued_at: new Date().toISOString() });
      saveOfflineQueue(queue);
      showToast(`Offline: message queued (${queue.length} pending sync)`);
      return { success: true, offlineQueued: true, queueLength: queue.length };
    }
    throw err;
  }
}

// Report live / partial patient speech attempt (appears in Caretaker Log if Notify is ON)
function reportSpeechAttempt({ attempt_id, message_text, morse_pattern = null, method = 'morse', keepalive = false }) {
  const token = Auth.getToken();
  if (!token) return Promise.resolve(null);
  const cleanText = String(message_text || '').trim();
  const cleanMorse = morse_pattern ? String(morse_pattern).trim() : '';
  if (!cleanText && !cleanMorse) return Promise.resolve(null);

  const payload = JSON.stringify({
    attempt_id: attempt_id || null,
    message_text: cleanText,
    morse_pattern: cleanMorse || null,
    method: method || 'morse'
  });

  if (keepalive && typeof fetch === 'function') {
    try {
      return fetch(`${API_BASE}/messages/attempt`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: payload,
        keepalive: true
      }).catch(() => null);
    } catch {
      return Promise.resolve(null);
    }
  }

  return apiRequest('/messages/attempt', {
    method: 'POST',
    body: payload
  }).catch(() => null);
}

async function flushOfflineQueue() {
  const queue = getOfflineQueue();
  if (!queue.length || !navigator.onLine || !Auth.isLoggedIn()) return;

  const remaining = [];
  let syncedCount = 0;
  for (const item of queue) {
    try {
      await apiRequest('/messages', {
        method: 'POST',
        body: JSON.stringify(item)
      });
      syncedCount++;
    } catch {
      remaining.push(item);
    }
  }
  saveOfflineQueue(remaining);
  if (syncedCount > 0) {
    showToast(`Synced ${syncedCount} offline message${syncedCount > 1 ? 's' : ''} to DBMS!`);
  }
}

function updateOfflineBadge() {
  const topbarRight = document.querySelector('.topbar-right') || document.querySelector('.top-right');
  if (!topbarRight) return;
  let badge = document.getElementById('b2s-offline-pill');
  const queueLen = getOfflineQueue().length;
  const offline = typeof navigator !== 'undefined' && !navigator.onLine;

  if (!offline && queueLen === 0) {
    if (badge) badge.remove();
    return;
  }

  if (!badge) {
    badge = document.createElement('span');
    badge.id = 'b2s-offline-pill';
    badge.style.cssText = 'font-size:11px; font-weight:700; padding:4px 10px; border-radius:999px; background:rgba(245,158,11,0.18); color:#b45309; border:1px solid #d97706;';
    topbarRight.insertBefore(badge, topbarRight.firstChild);
  }
  badge.textContent = offline
    ? `📡 Offline${queueLen ? ` (${queueLen} queued)` : ''}`
    : `⏳ Syncing ${queueLen} queued...`;
}

// ============================================================
// Global Accessibility Preferences (High-Contrast, Font Scale, Language)
// ============================================================
function injectAccessibilityStyles() {
  if (document.getElementById('b2s-a11y-styles')) return;
  const style = document.createElement('style');
  style.id = 'b2s-a11y-styles';
  style.textContent = `
    body.high-contrast {
      --bg: #000000 !important;
      --bg-soft: #000000 !important;
      --bg-elevated: #0a0a0a !important;
      --bg-elevated-soft: #0a0a0a !important;
      --sidebar-bg: #000000 !important;
      --panel: #0a0a0a !important;
      --panel-soft: #000000 !important;
      --text-main: #ffffff !important;
      --text: #ffffff !important;
      --text-muted: #fde047 !important;
      --muted: #fde047 !important;
      --border-subtle: #facc15 !important;
      --border: #facc15 !important;
      --accent: #facc15 !important;
      --accent-dark: #facc15 !important;
      background: #000000 !important;
      color: #ffffff !important;
    }
    body.high-contrast aside,
    body.high-contrast main,
    body.high-contrast .topbar,
    body.high-contrast .top,
    body.high-contrast .top-nav,
    body.high-contrast .card,
    body.high-contrast .kpi-card,
    body.high-contrast .section-card,
    body.high-contrast .analytics-section,
    body.high-contrast .patient-card,
    body.high-contrast .settings-card,
    body.high-contrast .history-box,
    body.high-contrast .history-item,
    body.high-contrast .msg-card,
    body.high-contrast .mode-card,
    body.high-contrast .how-card,
    body.high-contrast .morse-card,
    body.high-contrast .box {
      background: #0a0a0a !important;
      color: #ffffff !important;
      border: 2px solid #facc15 !important;
      box-shadow: none !important;
    }
    body.high-contrast .nav-link.active,
    body.high-contrast .btn-primary,
    body.high-contrast .primary-btn,
    body.high-contrast #morseBtn {
      background: #facc15 !important;
      color: #000000 !important;
    }
    body.b2s-font-large { font-size: 18px !important; }
    body.b2s-font-large .content, body.b2s-font-large main { font-size: 1.08rem; }
    body.b2s-font-xlarge { font-size: 20px !important; }
    body.b2s-font-xlarge .content, body.b2s-font-xlarge main { font-size: 1.18rem; }
    .b2s-scan-active {
      outline: 4px solid #f59e0b !important;
      outline-offset: 4px !important;
      box-shadow: 0 0 0 6px rgba(245, 158, 11, 0.35) !important;
      transform: translateY(-2px);
    }
  `;
  document.head.appendChild(style);
}

function applyAccessibilityPreferences() {
  injectAccessibilityStyles();
  const contrast = localStorage.getItem('b2s_contrast') || 'normal';
  const fontScale = localStorage.getItem('b2s_font_scale') || 'normal';
  document.body.classList.toggle('high-contrast', contrast === 'high');
  document.body.classList.toggle('b2s-font-large', fontScale === 'large');
  document.body.classList.toggle('b2s-font-xlarge', fontScale === 'xlarge');
}

function getPreferredSpeechLang() {
  return localStorage.getItem('b2s_speech_lang') || 'en-IN';
}

// ============================================================
// Real-Time Server-Sent Events (SSE) Subscriber
// ============================================================
function subscribeRealtimeEvents(handlers = {}) {
  const token = Auth.getToken();
  if (!token || typeof EventSource === 'undefined') return null;

  let es = null;
  let closed = false;
  let retryMs = 2000;

  function connect() {
    if (closed) return;
    const url = `${API_BASE}/events/stream?token=${encodeURIComponent(token)}`;
    es = new EventSource(url);

    es.addEventListener('connected', (e) => {
      retryMs = 2000;
      if (handlers.onConnected) {
        try { handlers.onConnected(JSON.parse(e.data)); } catch {}
      }
    });

    ['alert_created', 'alert_updated', 'caregiver_reply', 'message_sent', 'caretaker_log_entry'].forEach((evtName) => {
      es.addEventListener(evtName, (e) => {
        try {
          const data = JSON.parse(e.data);
          if (handlers[evtName]) handlers[evtName](data);
        } catch {}
      });
    });

    es.onerror = () => {
      if (es) es.close();
      if (!closed) {
        setTimeout(connect, retryMs);
        retryMs = Math.min(15000, retryMs * 1.5);
      }
    };
  }

  connect();
  return () => {
    closed = true;
    if (es) es.close();
  };
}

// Injects topbar user status & completely rebuilds role-specific sidebar navigation
function renderNavbarAuth() {
  const user = Auth.getUser();
  const topbarRight = document.querySelector('.topbar-right');
  const navEl = document.querySelector('.nav') || document.querySelector('nav');
  const currentPage = window.location.pathname.split('/').pop() || 'patient.html';

  // 1. Topbar auth badge & signout button
  if (topbarRight) {
    const existing = document.getElementById('userAuthBox');
    if (existing) existing.remove();

    const authBox = document.createElement('div');
    authBox.id = 'userAuthBox';
    authBox.style.display = 'flex';
    authBox.style.alignItems = 'center';
    authBox.style.gap = '10px';

    if (user) {
      const roleColors = {
        Patient: '#b45309',
        Caregiver: '#92400e',
        Doctor: '#78350f',
        Admin: '#991b1b'
      };
      const badgeColor = roleColors[user.role] || '#b45309';

      authBox.innerHTML = `
        <span style="font-size: 13px; font-weight: 500;">
          👤 ${user.name || user.username}
          <span style="background: ${badgeColor}; color: white; padding: 2px 8px; border-radius: 999px; font-size: 11px; margin-left: 4px;">
            ${user.role}
          </span>
        </span>
        <button id="logoutBtn" style="padding: 6px 12px; border-radius: 999px; border: 1px solid var(--border-subtle); background: transparent; cursor: pointer; color: inherit; font-size: 12px; transition: background 0.2s;">
          Log out
        </button>
      `;
      topbarRight.insertBefore(authBox, topbarRight.firstChild);

      document.getElementById('logoutBtn')?.addEventListener('click', () => {
        Auth.logout();
      });
    } else if (!window.location.pathname.includes('login.html')) {
      authBox.innerHTML = `
        <a href="login.html" style="text-decoration: none;">
          <button style="padding: 6px 14px; border-radius: 999px; background: var(--accent); color: #1c1917; font-weight: 600; border: none; cursor: pointer; font-size: 13px;">
            Log in ➜
          </button>
        </a>
      `;
      topbarRight.insertBefore(authBox, topbarRight.firstChild);
    }
  }

  // 2. Dynamic, Role-Strict Sidebar Navigation
  if (navEl && user) {
    let menuItems = [];

    if (user.role === 'Patient') {
      menuItems = [
        { href: 'patient.html', icon: '🏠', label: 'My Hub' },
        { href: 'asepcaminput.html', icon: '👁️', label: 'Blink to Speak' },
        { href: 'pressconvert.html', icon: '👆', label: 'Tap to Speak' },
        { href: 'asepsavedmsg.html', icon: '💾', label: 'Saved Messages' },
        { href: 'learnmorsecode.html', icon: '📖', label: 'Morse Guide' },
        { href: 'asephistory.html', icon: '⏱️', label: 'My History' },
        { href: 'asepsettingin.html', icon: '⚙️', label: 'Settings' }
      ];
    } else if (user.role === 'Caregiver') {
      menuItems = [
        { href: 'caregiver.html', icon: '🚨', label: 'Alert Monitor' },
        { href: 'asepsavedmsg.html', icon: '💾', label: 'Phrase Library' },
        { href: 'asephistory.html', icon: '⏱️', label: 'Patient Logs' }
      ];
    } else if (user.role === 'Doctor') {
      menuItems = [
        { href: 'doctor.html', icon: '🩺', label: 'Patient Ward' },
        { href: 'analytics.html', icon: '📊', label: 'Clinical Analytics' },
        { href: 'asephistory.html', icon: '⏱️', label: 'Patient Logs' }
      ];
    } else if (user.role === 'Admin') {
      menuItems = [
        { href: 'admin.html', icon: '🛡️', label: 'Admin & Audit' },
        { href: 'analytics.html', icon: '📊', label: 'System Analytics' },
        { href: 'doctor.html', icon: '🩺', label: 'Doctor Ward' },
        { href: 'caregiver.html', icon: '🚨', label: 'Live Alerts' }
      ];
    }

    navEl.innerHTML = menuItems.map(item => {
      const isActive = currentPage === item.href;
      return `
        <a href="${item.href}" class="nav-link ${isActive ? 'active' : ''}">
          <div class="nav-link-icon" style="font-size: 16px;">${item.icon}</div>
          <span>${item.label}</span>
        </a>
      `;
    }).join('');
  }
}

// Global notification banner
function showToast(message, isError = false) {
  let toast = document.getElementById('b2s-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'b2s-toast';
    toast.style.position = 'fixed';
    toast.style.bottom = '24px';
    toast.style.right = '24px';
    toast.style.zIndex = '9999';
    toast.style.padding = '12px 20px';
    toast.style.borderRadius = '12px';
    toast.style.fontSize = '14px';
    toast.style.fontWeight = '500';
    toast.style.boxShadow = '0 10px 30px rgba(0,0,0,0.3)';
    toast.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
    document.body.appendChild(toast);
  }

  toast.style.background = isError ? '#ef4444' : '#10b981';
  toast.style.color = '#ffffff';
  toast.textContent = message;
  toast.style.opacity = '1';
  toast.style.transform = 'translateY(0)';

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
  }, 3500);
}

// Auto-run when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  applyAccessibilityPreferences();
  renderNavbarAuth();
  updateOfflineBadge();
  flushOfflineQueue();

  window.addEventListener('online', () => {
    updateOfflineBadge();
    flushOfflineQueue();
  });
  window.addEventListener('offline', updateOfflineBadge);

  // Global patient caregiver-reply toast & speech feedback on non-dashboard patient pages
  const user = Auth.getUser();
  if (user && user.role === 'Patient' && !window.location.pathname.includes('patient.html') && !window.location.pathname.includes('login.html')) {
    subscribeRealtimeEvents({
      caregiver_reply: (reply) => {
        showToast(`💬 ${reply.sender_name}: ${reply.message}`);
        if ('speechSynthesis' in window) {
          try {
            const u = new SpeechSynthesisUtterance(reply.message);
            u.lang = getPreferredSpeechLang();
            u.rate = 0.9;
            window.speechSynthesis.speak(u);
          } catch {}
        }
      }
    });
  }

  // Show any pending toast messages from previous redirects
  const deniedMsg = sessionStorage.getItem('b2s_auth_denied');
  if (deniedMsg) {
    sessionStorage.removeItem('b2s_auth_denied');
    setTimeout(() => showToast(deniedMsg, true), 300);
  }
});
