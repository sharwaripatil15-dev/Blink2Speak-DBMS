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
        Patient: '#10b981',
        Caregiver: '#3b82f6',
        Doctor: '#8b5cf6',
        Admin: '#ef4444'
      };
      const badgeColor = roleColors[user.role] || '#8ccf23';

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
          <button style="padding: 6px 14px; border-radius: 999px; background: var(--accent); color: #022c22; font-weight: 600; border: none; cursor: pointer; font-size: 13px;">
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
  renderNavbarAuth();

  // Show any pending toast messages from previous redirects
  const deniedMsg = sessionStorage.getItem('b2s_auth_denied');
  if (deniedMsg) {
    sessionStorage.removeItem('b2s_auth_denied');
    setTimeout(() => showToast(deniedMsg, true), 300);
  }
});
