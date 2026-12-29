/* ==========================================================================
   Skill2Job AI — Demo Mode Authentication Logic (auth.js)
   --------------------------------------------------------------------------
   PURPOSE:
   Handles client-side validation, demo registration, demo login, and
   Remember Me (email only) for login.html and register.html.

   SECURITY NOTE (IMPORTANT):
   - This is DEMO MODE ONLY — NOT real authentication.
   - Plaintext passwords are NEVER saved into localStorage.
   - We compute a one-way SHA-256 demo digest (using Web Crypto when
     available, or a simple non-reversible fallback on restricted file://
     contexts) strictly to simulate credential checks locally.
   - Real production authentication MUST run on the Python Flask backend
     with salted password hashing (e.g., bcrypt / werkzeug.security),
     HTTPS, and server-side sessions or signed tokens.
   ========================================================================== */

(function () {
  'use strict';

  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  /* ---------- 1. Small Field Validation Helpers ---------- */

  /**
   * Marks an input valid or invalid and writes an accessible inline message.
   */
  function setFieldError(inputEl, errorEl, message) {
    if (!inputEl) return false;
    if (message) {
      inputEl.classList.add('is-invalid');
      inputEl.classList.remove('is-valid');
      inputEl.setAttribute('aria-invalid', 'true');
      if (errorEl) {
        errorEl.textContent = message;
        errorEl.classList.add('d-block');
      }
      return false;
    }
    inputEl.classList.remove('is-invalid');
    inputEl.classList.add('is-valid');
    inputEl.removeAttribute('aria-invalid');
    if (errorEl) {
      errorEl.textContent = '';
      errorEl.classList.remove('d-block');
    }
    return true;
  }

  /**
   * Displays a banner alert inside login or registration card.
   */
  function showFormAlert(alertId, message, type = 'danger') {
    const alertEl = document.getElementById(alertId);
    if (!alertEl) return;
    alertEl.className = `alert alert-${type} small mb-3`;
    alertEl.innerHTML = window.S2J.escapeHTML(message);
    alertEl.classList.remove('d-none');
  }

  function hideFormAlert(alertId) {
    const alertEl = document.getElementById(alertId);
    if (alertEl) alertEl.classList.add('d-none');
  }

  /**
   * Computes a one-way demo digest so raw passwords are NEVER saved in
   * localStorage. Not a substitute for backend salted hashing!
   */
  async function createDemoDigest(password, emailSalt) {
    const input = `s2j-demo::${String(emailSalt).toLowerCase()}::${password}`;

    if (window.crypto && window.crypto.subtle && window.TextEncoder) {
      try {
        const bytes = new TextEncoder().encode(input);
        const hashBuffer = await window.crypto.subtle.digest('SHA-256', bytes);
        return Array.from(new Uint8Array(hashBuffer))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
      } catch (err) {
        console.warn('Web Crypto unavailable; using fallback demo digest.', err);
      }
    }

    // Fallback for non-HTTPS / restricted file:// browsers (demo only)
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b1;
    for (let i = 0; i < input.length; i++) {
      const ch = input.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
    }
    return `demo-${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
  }

  /**
   * Simple password strength feedback helper for register.html.
   */
  function evaluatePasswordStrength(password) {
    if (!password) {
      return { text: 'Use 8+ characters with at least one letter and one number.', cls: 'text-muted-custom' };
    }
    let score = 0;
    if (password.length >= 8) score++;
    if (/[A-Za-z]/.test(password) && /\d/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;
    if (password.length >= 12) score++;

    if (score <= 1) return { text: 'Strength: Weak — add length, letters, and numbers.', cls: 'text-danger fw-medium' };
    if (score === 2) return { text: 'Strength: Fair — add a symbol to make it stronger.', cls: 'text-warning fw-medium' };
    return { text: 'Strength: Good demo password format.', cls: 'text-success fw-medium' };
  }

  /* ---------- 2. Login Page Logic (login.html) ---------- */

  function initLoginPage() {
    const form = document.getElementById('loginForm');
    if (!form) return;

    const emailInput = document.getElementById('loginEmail');
    const passwordInput = document.getElementById('loginPassword');
    const rememberCheckbox = document.getElementById('rememberMe');
    const demoLoginBtn = document.getElementById('demoLoginBtn');

    // Pre-fill remembered email (never passwords!)
    const rememberedEmail = localStorage.getItem(window.S2J.STORAGE_KEYS.REMEMBER_EMAIL);
    if (rememberedEmail && emailInput) {
      emailInput.value = rememberedEmail;
      if (rememberCheckbox) rememberCheckbox.checked = true;
    }

    // Clear inline error as user types
    emailInput?.addEventListener('input', () => {
      if (emailInput.classList.contains('is-invalid')) {
        setFieldError(emailInput, document.getElementById('loginEmailError'), '');
      }
    });
    passwordInput?.addEventListener('input', () => {
      if (passwordInput.classList.contains('is-invalid')) {
        setFieldError(passwordInput, document.getElementById('loginPasswordError'), '');
      }
    });

    // Quick sample-profile entry (no password required)
    demoLoginBtn?.addEventListener('click', () => {
      const demoProfile = { ...window.S2J.DEFAULT_DEMO_PROFILE };
      window.S2J.setStoredJSON(window.S2J.STORAGE_KEYS.CURRENT_USER, {
        userId: 'DEMO-USER-001',
        fullName: demoProfile.fullName,
        email: demoProfile.email,
        isDemoSession: true,
        profile: demoProfile,
        signedInAt: new Date().toISOString()
      });
      window.S2J.setStoredJSON(window.S2J.STORAGE_KEYS.PROFILE, demoProfile);
      window.S2J.logActivity('bi-person-check', 'stat-icon-blue', 'Entered workspace with Sample Student Profile.');
      window.S2J.showToast('Signed in with sample demo profile.', 'success');

      showFormAlert(
        'loginAlert',
        'Demo session started! Redirecting to your dashboard...',
        'success'
      );
      setTimeout(() => {
        window.location.href = 'dashboard.html';
      }, 900);
    });

    // Handle standard demo login submission
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      hideFormAlert('loginAlert');

      const email = (emailInput?.value || '').trim().toLowerCase();
      const password = passwordInput?.value || '';

      let isValid = true;
      if (!email) {
        isValid = setFieldError(emailInput, document.getElementById('loginEmailError'), 'Please enter your email address.') && isValid;
      } else if (!EMAIL_PATTERN.test(email)) {
        isValid = setFieldError(emailInput, document.getElementById('loginEmailError'), 'Please enter a valid email address (e.g., you@example.com).') && isValid;
      } else {
        setFieldError(emailInput, document.getElementById('loginEmailError'), '');
      }

      if (!password) {
        isValid = setFieldError(passwordInput, document.getElementById('loginPasswordError'), 'Please enter your password.') && isValid;
      } else if (password.length < 6) {
        isValid = setFieldError(passwordInput, document.getElementById('loginPasswordError'), 'Password must be at least 6 characters long.') && isValid;
      } else {
        setFieldError(passwordInput, document.getElementById('loginPasswordError'), '');
      }

      if (!isValid) return;

      // Remember email only (never store password)
      if (rememberCheckbox?.checked) {
        localStorage.setItem(window.S2J.STORAGE_KEYS.REMEMBER_EMAIL, email);
      } else {
        window.S2J.removeStored(window.S2J.STORAGE_KEYS.REMEMBER_EMAIL);
      }

      try {
        // Call centralized API layer (returns demo stub until Flask is ready)
        if (window.API?.auth?.login) {
          await window.API.auth.login({ email });
        }

        const users = window.S2J.getStoredJSON(window.S2J.STORAGE_KEYS.USERS, []);
        const matchedUser = users.find((u) => u.email === email);

        if (!matchedUser) {
          showFormAlert(
            'loginAlert',
            'No local demo account found for that email. Please register first or click "Continue with Sample Student Profile".',
            'warning'
          );
          return;
        }

        const candidateDigest = await createDemoDigest(password, email);
        if (candidateDigest !== matchedUser.passwordDigest) {
          setFieldError(passwordInput, document.getElementById('loginPasswordError'), 'Incorrect password for this demo account.');
          showFormAlert('loginAlert', 'Sign-in failed. Please double-check your demo password.', 'danger');
          return;
        }

        // Save active demo session (no password or digest copied to session)
        window.S2J.setStoredJSON(window.S2J.STORAGE_KEYS.CURRENT_USER, {
          userId: matchedUser.userId,
          fullName: matchedUser.fullName,
          email: matchedUser.email,
          isDemoSession: true,
          profile: matchedUser.profile,
          signedInAt: new Date().toISOString()
        });
        window.S2J.setStoredJSON(window.S2J.STORAGE_KEYS.PROFILE, matchedUser.profile);
        window.S2J.logActivity('bi-box-arrow-in-right', 'stat-icon-blue', `Signed in as ${matchedUser.fullName} (Demo Mode).`);
        window.S2J.showToast(`Welcome back, ${matchedUser.fullName}!`, 'success');

        showFormAlert(
          'loginAlert',
          'Demo sign-in successful! Redirecting to your dashboard...',
          'success'
        );
        setTimeout(() => {
          window.location.href = 'dashboard.html';
        }, 900);
      } catch (err) {
        console.error('Demo login error:', err);
        showFormAlert('loginAlert', err.message || 'Unable to sign in right now. Please try again.', 'danger');
      }
    });
  }

  /* ---------- 3. Registration Page Logic (register.html) ---------- */

  function initRegisterPage() {
    const form = document.getElementById('registerForm');
    if (!form) return;

    const fullNameEl = document.getElementById('regFullName');
    const emailEl = document.getElementById('regEmail');
    const passwordEl = document.getElementById('regPassword');
    const confirmPasswordEl = document.getElementById('regConfirmPassword');
    const educationEl = document.getElementById('regEducation');
    const collegeEl = document.getElementById('regCollege');
    const experienceEl = document.getElementById('regExperience');
    const targetRoleEl = document.getElementById('regTargetRole');
    const techSkillsEl = document.getElementById('regTechSkills');
    const softSkillsEl = document.getElementById('regSoftSkills');
    const certsEl = document.getElementById('regCertifications');
    const strengthEl = document.getElementById('passwordStrengthText');
    const skillCountEl = document.getElementById('techSkillCount');

    // Live password strength hint
    passwordEl?.addEventListener('input', () => {
      if (!strengthEl) return;
      const result = evaluatePasswordStrength(passwordEl.value);
      strengthEl.textContent = result.text;
      strengthEl.className = `form-helper ${result.cls}`;
    });

    // Live count of parsed technical skills
    techSkillsEl?.addEventListener('input', () => {
      if (!skillCountEl) return;
      const parsed = window.S2J.parseSkillsInput(techSkillsEl.value);
      skillCountEl.textContent = parsed.length
        ? `${parsed.length} unique technical skill${parsed.length === 1 ? '' : 's'} detected.`
        : 'Separate skills with commas.';
    });

    // Validate all required registration fields
    function validateRegistration() {
      let valid = true;

      const fullName = (fullNameEl?.value || '').trim();
      if (fullName.length < 2) {
        valid = setFieldError(fullNameEl, document.getElementById('regFullNameError'), 'Please enter your full name (at least 2 characters).') && valid;
      } else {
        setFieldError(fullNameEl, document.getElementById('regFullNameError'), '');
      }

      const email = (emailEl?.value || '').trim().toLowerCase();
      if (!EMAIL_PATTERN.test(email)) {
        valid = setFieldError(emailEl, document.getElementById('regEmailError'), 'Please enter a valid email address.') && valid;
      } else {
        setFieldError(emailEl, document.getElementById('regEmailError'), '');
      }

      const password = passwordEl?.value || '';
      if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
        valid = setFieldError(
          passwordEl,
          document.getElementById('regPasswordError'),
          'Password must be at least 8 characters and include letters and numbers.'
        ) && valid;
      } else {
        setFieldError(passwordEl, document.getElementById('regPasswordError'), '');
      }

      const confirmPassword = confirmPasswordEl?.value || '';
      if (!confirmPassword || confirmPassword !== password) {
        valid = setFieldError(confirmPasswordEl, document.getElementById('regConfirmPasswordError'), 'Passwords do not match.') && valid;
      } else {
        setFieldError(confirmPasswordEl, document.getElementById('regConfirmPasswordError'), '');
      }

      if (!educationEl?.value) {
        valid = setFieldError(educationEl, document.getElementById('regEducationError'), 'Please select your education qualification.') && valid;
      } else {
        setFieldError(educationEl, document.getElementById('regEducationError'), '');
      }

      if ((collegeEl?.value || '').trim().length < 2) {
        valid = setFieldError(collegeEl, document.getElementById('regCollegeError'), 'Please enter your college or university name.') && valid;
      } else {
        setFieldError(collegeEl, document.getElementById('regCollegeError'), '');
      }

      if (!experienceEl?.value) {
        valid = setFieldError(experienceEl, document.getElementById('regExperienceError'), 'Please select your experience level.') && valid;
      } else {
        setFieldError(experienceEl, document.getElementById('regExperienceError'), '');
      }

      const techSkills = window.S2J.parseSkillsInput(techSkillsEl?.value || '');
      if (techSkills.length === 0) {
        valid = setFieldError(techSkillsEl, document.getElementById('regTechSkillsError'), 'Please enter at least one technical skill.') && valid;
      } else {
        setFieldError(techSkillsEl, document.getElementById('regTechSkillsError'), '');
      }

      return {
        valid,
        data: {
          fullName,
          email,
          password,
          education: educationEl?.value || '',
          college: (collegeEl?.value || '').trim(),
          experience: experienceEl?.value || '',
          targetRole: targetRoleEl?.value || 'Python Developer',
          technicalSkills: techSkills,
          softSkills: window.S2J.parseSkillsInput(softSkillsEl?.value || ''),
          certifications: window.S2J.parseSkillsInput(certsEl?.value || '')
        }
      };
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      hideFormAlert('registerAlert');

      const { valid, data } = validateRegistration();
      if (!valid) {
        showFormAlert('registerAlert', 'Please fix the highlighted fields before creating your demo account.', 'danger');
        return;
      }

      try {
        const users = window.S2J.getStoredJSON(window.S2J.STORAGE_KEYS.USERS, []);
        if (users.some((u) => u.email === data.email)) {
          setFieldError(emailEl, document.getElementById('regEmailError'), 'This email is already registered in demo mode.');
          showFormAlert('registerAlert', 'An account with this email already exists locally. Please sign in instead.', 'warning');
          return;
        }

        // Notify API layer (stub in demo mode; future Flask endpoint later)
        if (window.API?.auth?.register) {
          await window.API.auth.register({
            full_name: data.fullName,
            email: data.email,
            education: data.education,
            college: data.college,
            technical_skills: data.technicalSkills
          });
        }

        const passwordDigest = await createDemoDigest(data.password, data.email);
        const userId = `DEMO-${Date.now()}`;

        const profile = {
          fullName: data.fullName,
          email: data.email,
          education: data.education,
          college: data.college,
          technicalSkills: data.technicalSkills,
          softSkills: data.softSkills,
          experience: data.experience,
          certifications: data.certifications,
          targetRole: data.targetRole,
          isDemoProfile: false
        };

        // Store ONLY digest + profile (NEVER the plaintext password)
        users.push({
          userId,
          fullName: data.fullName,
          email: data.email,
          passwordDigest,
          createdAt: new Date().toISOString(),
          profile
        });
        window.S2J.setStoredJSON(window.S2J.STORAGE_KEYS.USERS, users);

        // Start demo session immediately
        window.S2J.setStoredJSON(window.S2J.STORAGE_KEYS.CURRENT_USER, {
          userId,
          fullName: data.fullName,
          email: data.email,
          isDemoSession: true,
          profile,
          signedInAt: new Date().toISOString()
        });
        window.S2J.setStoredJSON(window.S2J.STORAGE_KEYS.PROFILE, profile);
        window.S2J.logActivity('bi-person-plus', 'stat-icon-green', `Registered demo account for ${data.fullName}.`);
        window.S2J.showToast('Demo account created successfully!', 'success');

        showFormAlert(
          'registerAlert',
          'Account saved locally in Demo Mode! Redirecting to your dashboard...',
          'success'
        );
        setTimeout(() => {
          window.location.href = 'dashboard.html';
        }, 1000);
      } catch (err) {
        console.error('Demo registration error:', err);
        showFormAlert('registerAlert', err.message || 'Unable to register right now. Please try again.', 'danger');
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initLoginPage();
    initRegisterPage();
  });
})();
