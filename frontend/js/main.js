/* ==========================================================================
   Skill2Job AI — Shared Frontend Utilities & App Shell Logic (main.js)
   --------------------------------------------------------------------------
   PURPOSE:
   Provides reusable helper functions shared across all 9 HTML pages:
   - Centralized localStorage keys & safe JSON helpers
   - Default demo candidate profile for instant previewing
   - Safe HTML escaping (prevents XSS when showing user-entered text)
   - Demo skill-matching calculation (clearly labeled as NOT real ML)
   - Toast notifications, active sidebar highlight, mobile drawer toggle
   - Logout wiring & footer year update
   ========================================================================== */

(function (window) {
  'use strict';

  /* ---------- 1. Centralized localStorage Keys ---------- */
  const STORAGE_KEYS = {
    USERS: 's2j_users',
    CURRENT_USER: 's2j_current_user',
    PROFILE: 's2j_candidate_profile',
    SAVED_JOBS: 's2j_saved_jobs',
    TEST_HISTORY: 's2j_mock_test_history',
    LATEST_RESULT: 's2j_latest_test_result',
    SELECTED_ROLE_GAP: 's2j_selected_gap_job_id',
    ACTIVITIES: 's2j_recent_activities',
    REMEMBER_EMAIL: 's2j_remember_email'
  };

  /* Default sample profile used when a student visits pages before registering */
  const DEFAULT_DEMO_PROFILE = {
    fullName: 'Shanthi Kumar (Demo)',
    email: 'shanthi.demo@example.com',
    education: 'B.Tech Computer Science & Engineering',
    college: 'Anna University',
    technicalSkills: ['Python', 'SQL', 'HTML', 'CSS', 'JavaScript', 'Git', 'Pandas'],
    softSkills: ['Communication', 'Problem Solving', 'Teamwork'],
    experience: 'Fresher — Final Year Student (2 Academic Projects)',
    certifications: [
      'Python for Everybody — Coursera',
      'SQL Basics — HackerRank'
    ],
    targetRole: 'Python Developer',
    isDemoProfile: true
  };

  /* ---------- 2. Safe localStorage JSON Helpers ---------- */
  function getStoredJSON(key, fallback = null) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      console.warn(`Could not read "${key}" from localStorage:`, err);
      return fallback;
    }
  }

  function setStoredJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      console.warn(`Could not save "${key}" to localStorage:`, err);
      return false;
    }
  }

  function removeStored(key) {
    try {
      localStorage.removeItem(key);
    } catch (err) {
      console.warn(`Could not remove "${key}" from localStorage:`, err);
    }
  }

  /* ---------- 3. Session & Profile Helpers ---------- */
  function getCurrentUser() {
    return getStoredJSON(STORAGE_KEYS.CURRENT_USER, null);
  }

  function isLoggedIn() {
    return Boolean(getCurrentUser());
  }

  function getCandidateProfile() {
    const saved = getStoredJSON(STORAGE_KEYS.PROFILE, null);
    if (saved) return saved;
    const user = getCurrentUser();
    if (user && user.profile) return user.profile;
    return { ...DEFAULT_DEMO_PROFILE };
  }

  function saveCandidateProfile(profile) {
    setStoredJSON(STORAGE_KEYS.PROFILE, { ...profile, isDemoProfile: false });
    const currentUser = getCurrentUser();
    if (currentUser) {
      currentUser.fullName = profile.fullName || currentUser.fullName;
      currentUser.profile = { ...profile, isDemoProfile: false };
      setStoredJSON(STORAGE_KEYS.CURRENT_USER, currentUser);
    }
  }

  function logActivity(icon, colorClass, text) {
    const items = getStoredJSON(STORAGE_KEYS.ACTIVITIES, []);
    items.unshift({
      id: `ACT-${Date.now()}`,
      icon,
      colorClass,
      text,
      timestamp: new Date().toISOString()
    });
    setStoredJSON(STORAGE_KEYS.ACTIVITIES, items.slice(0, 12));
  }

  function logoutUser() {
    removeStored(STORAGE_KEYS.CURRENT_USER);
    removeStored('s2j_auth_token');
    showToast('Signed out of demo session.', 'info');
    setTimeout(() => {
      window.location.href = 'login.html';
    }, 350);
  }

  /* ---------- 4. Security & Formatting Helpers ---------- */
  function escapeHTML(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function getInitials(name) {
    const clean = String(name || 'U').replace(/\(.*?\)/g, '').trim();
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'U';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function parseSkillsInput(rawText) {
    if (Array.isArray(rawText)) return rawText;
    const seen = new Set();
    return String(rawText || '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => {
        if (!s) return false;
        const key = s.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }

  function normalizeSkill(skill) {
    return String(skill || '').trim().toLowerCase();
  }

  /**
   * DEMO skill-overlap matcher used ONLY until the Flask TF-IDF + Cosine
   * Similarity backend is connected.
   */
  function calculateSkillMatch(candidateSkills = [], requiredSkills = []) {
    const candidateSet = new Set(candidateSkills.map(normalizeSkill).filter(Boolean));
    const matched = [];
    const missing = [];

    requiredSkills.forEach((skill) => {
      if (candidateSet.has(normalizeSkill(skill))) {
        matched.push(skill);
      } else {
        missing.push(skill);
      }
    });

    const total = requiredSkills.length || 1;
    const percentage = Math.round((matched.length / total) * 100);

    return { matched, missing, percentage, totalRequired: requiredSkills.length };
  }

  function getMatchBadgeClass(percentage) {
    if (percentage >= 70) return 'match-high';
    if (percentage >= 45) return 'match-medium';
    return 'match-low';
  }

  function getProgressBarClass(percentage) {
    if (percentage >= 70) return 'bar-success';
    if (percentage >= 45) return '';
    return 'bar-warning';
  }

  function formatRelativeTime(isoString) {
    if (!isoString) return 'Just now';
    const diffMs = Date.now() - new Date(isoString).getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    const diffDays = Math.floor(diffHr / 24);
    return `${diffDays}d ago`;
  }

  /* ---------- 5. Toast Notifications ---------- */
  function showToast(message, type = 'primary') {
    let container = document.querySelector('.s2j-toast-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 's2j-toast-container';
      container.setAttribute('aria-live', 'polite');
      document.body.appendChild(container);
    }

    const iconMap = {
      success: 'bi-check-circle-fill text-success',
      warning: 'bi-exclamation-triangle-fill text-warning',
      danger: 'bi-x-circle-fill text-danger',
      info: 'bi-info-circle-fill text-primary',
      primary: 'bi-stars text-primary'
    };

    const toast = document.createElement('div');
    toast.className = `s2j-toast toast-${type}`;
    toast.innerHTML = `
      <i class="bi ${iconMap[type] || iconMap.primary} fs-6 mt-1"></i>
      <span>${escapeHTML(message)}</span>
      <button type="button" class="toast-close" aria-label="Close notification">
        <i class="bi bi-x-lg"></i>
      </button>
    `;

    toast.querySelector('.toast-close').addEventListener('click', () => toast.remove());
    container.appendChild(toast);

    setTimeout(() => {
      if (toast.isConnected) toast.remove();
    }, 3600);
  }

  /* ---------- 6. Shared App Shell Initialization ---------- */
  function highlightActiveNavLink() {
    const currentFile = window.location.pathname.split('/').pop() || 'index.html';
    document.querySelectorAll('.sidebar-link, .marketing-navbar .nav-link').forEach((link) => {
      const href = link.getAttribute('href');
      if (href && href === currentFile) {
        link.classList.add('active');
        link.setAttribute('aria-current', 'page');
      }
    });
  }

  function initSidebarDrawer() {
    const sidebar = document.getElementById('appSidebar');
    const toggleBtn = document.getElementById('sidebarToggleBtn');
    const backdrop = document.getElementById('sidebarBackdrop');

    if (!sidebar || !toggleBtn || !backdrop) return;

    const closeSidebar = () => {
      sidebar.classList.remove('open');
      backdrop.classList.remove('show');
      toggleBtn.setAttribute('aria-expanded', 'false');
    };

    toggleBtn.addEventListener('click', () => {
      const isOpen = sidebar.classList.toggle('open');
      backdrop.classList.toggle('show', isOpen);
      toggleBtn.setAttribute('aria-expanded', String(isOpen));
    });

    backdrop.addEventListener('click', closeSidebar);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeSidebar();
    });
  }

  function populateSidebarUser() {
    const nameEl = document.getElementById('sidebarUserName');
    const roleEl = document.getElementById('sidebarUserRole');
    const avatarEl = document.getElementById('sidebarUserAvatar');

    if (!nameEl && !roleEl && !avatarEl) return;

    const profile = getCandidateProfile();
    const displayName = profile.fullName || 'Candidate';
    if (nameEl) nameEl.textContent = displayName.replace(' (Demo)', '');
    if (roleEl) roleEl.textContent = profile.targetRole || profile.education || 'Candidate';
    if (avatarEl) avatarEl.textContent = getInitials(displayName);
  }

  function initMarketingNavbarScroll() {
    const navbar = document.querySelector('.marketing-navbar');
    if (!navbar) return;
    const onScroll = () => navbar.classList.toggle('scrolled', window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  function initPasswordToggles() {
    document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-toggle-password');
        const input = document.getElementById(targetId);
        if (!input) return;
        const showing = input.type === 'text';
        input.type = showing ? 'password' : 'text';
        const icon = btn.querySelector('i');
        if (icon) {
          icon.className = showing ? 'bi bi-eye' : 'bi bi-eye-slash';
        }
        btn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
      });
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    highlightActiveNavLink();
    initSidebarDrawer();
    populateSidebarUser();
    initMarketingNavbarScroll();
    initPasswordToggles();

    // Wire logout buttons wherever present
    document.querySelectorAll('[data-action="logout"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        logoutUser();
      });
    });

    // Update copyright year automatically
    document.querySelectorAll('[data-current-year]').forEach((el) => {
      el.textContent = String(new Date().getFullYear());
    });
  });

  /* Expose helpers cleanly on window.S2J */
  window.S2J = {
    STORAGE_KEYS,
    DEFAULT_DEMO_PROFILE,
    getStoredJSON,
    setStoredJSON,
    removeStored,
    getCurrentUser,
    isLoggedIn,
    getCandidateProfile,
    saveCandidateProfile,
    logActivity,
    logoutUser,
    escapeHTML,
    getInitials,
    parseSkillsInput,
    normalizeSkill,
    calculateSkillMatch,
    getMatchBadgeClass,
    getProgressBarClass,
    formatRelativeTime,
    showToast,
    populateSidebarUser
  };
})(window);
