/* ==========================================================================
   Skill2Job AI — Candidate Profile Logic (profile.js)
   --------------------------------------------------------------------------
   PURPOSE:
   Manages the Candidate Profile page (profile.html) in Demo Mode:
   - Loads the active candidate profile from localStorage (via window.S2J)
   - Supports View Mode and Edit Mode with Edit, Save, and Cancel actions
   - Adds and removes tags for Technical Skills, Certifications, and
     Career Interests while blocking empty or duplicate entries
   - Validates personal/academic fields before saving
   - Calculates a transparent 100% weighted Profile Completeness score
   - Updates the shared sidebar preview after saving
   ========================================================================== */

(function () {
  'use strict';

  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  /**
   * Weighted Profile Completeness Rules (Total = 100%).
   * Technical skills carry 20% because they drive skill matching.
   * Each of the other 8 fields contributes 10%.
   */
  const COMPLETENESS_RULES = [
    { key: 'fullName',        label: 'Full Name',                weight: 10, check: (p) => String(p.fullName || '').trim().length >= 2 },
    { key: 'email',           label: 'Email Address',            weight: 10, check: (p) => EMAIL_PATTERN.test(String(p.email || '').trim()) },
    { key: 'education',       label: 'Education',                weight: 10, check: (p) => String(p.education || '').trim().length > 0 },
    { key: 'college',         label: 'College Name',             weight: 10, check: (p) => String(p.college || '').trim().length >= 2 },
    { key: 'graduationYear',  label: 'Graduation Year',          weight: 10, check: (p) => isValidGradYear(p.graduationYear) },
    { key: 'technicalSkills', label: 'Technical Skills (≥ 1)',   weight: 20, check: (p) => Array.isArray(p.technicalSkills) && p.technicalSkills.length > 0 },
    { key: 'certifications',  label: 'Certifications (≥ 1)',     weight: 10, check: (p) => Array.isArray(p.certifications) && p.certifications.length > 0 },
    { key: 'experience',      label: 'Experience / Projects',    weight: 10, check: (p) => String(p.experience || '').trim().length >= 5 },
    { key: 'careerInterests', label: 'Career Interests (≥ 1)',   weight: 10, check: (p) => Array.isArray(p.careerInterests) && p.careerInterests.length > 0 }
  ];

  // Runtime state
  let savedProfile = null;
  let draftProfile = null;
  let isEditing = false;

  /* ---------- 1. Data Normalization & Cloning ---------- */

  function isValidGradYear(year) {
    const num = Number(year);
    return Number.isInteger(num) && num >= 1990 && num <= 2035;
  }

  /**
   * Ensures every profile has consistent arrays and Stage 5 fields
   * even if it was originally saved in Stage 4 (register.html) or demo default.
   */
  function normalizeProfile(raw = {}) {
    return {
      fullName: String(raw.fullName || '').replace(' (Demo)', '').trim(),
      email: String(raw.email || '').trim(),
      education: String(raw.education || '').trim(),
      college: String(raw.college || '').trim(),
      graduationYear: raw.graduationYear ? String(raw.graduationYear).trim() : '',
      targetRole: String(raw.targetRole || 'Python Developer').trim(),
      experience: String(raw.experience || '').trim(),
      technicalSkills: Array.isArray(raw.technicalSkills) ? [...raw.technicalSkills] : [],
      softSkills: Array.isArray(raw.softSkills) ? [...raw.softSkills] : [],
      certifications: Array.isArray(raw.certifications) ? [...raw.certifications] : [],
      careerInterests: Array.isArray(raw.careerInterests)
        ? [...raw.careerInterests]
        : raw.targetRole
          ? [raw.targetRole]
          : [],
      isDemoProfile: Boolean(raw.isDemoProfile)
    };
  }

  function cloneProfile(profile) {
    return JSON.parse(JSON.stringify(profile));
  }

  /* ---------- 2. Completeness Calculation ---------- */

  function calculateCompleteness(profile) {
    let score = 0;
    let completedCount = 0;

    const breakdown = COMPLETENESS_RULES.map((rule) => {
      const done = rule.check(profile);
      if (done) {
        score += rule.weight;
        completedCount++;
      }
      return {
        label: rule.label,
        weight: rule.weight,
        done
      };
    });

    return {
      score,
      completedCount,
      totalCount: COMPLETENESS_RULES.length,
      breakdown
    };
  }

  /* ---------- 3. UI Helpers ---------- */

  function showAlert(message, type = 'success') {
    const alertEl = document.getElementById('profileAlert');
    if (!alertEl) return;
    alertEl.className = `alert alert-${type} small mb-4`;
    alertEl.textContent = message;
    alertEl.classList.remove('d-none');
  }

  function hideAlert() {
    document.getElementById('profileAlert')?.classList.add('d-none');
  }

  function setInlineError(inputId, errorId, message) {
    const input = document.getElementById(inputId);
    const err = document.getElementById(errorId);
    if (!input) return false;

    if (message) {
      input.classList.add('is-invalid');
      input.classList.remove('is-valid');
      if (err) {
        err.textContent = message;
        err.classList.add('d-block');
      }
      return false;
    }

    input.classList.remove('is-invalid');
    if (isEditing) input.classList.add('is-valid');
    if (err) {
      err.textContent = '';
      err.classList.remove('d-block');
    }
    return true;
  }

  function clearValidationStyles() {
    document.querySelectorAll('#profileForm .form-control, #profileForm .form-select').forEach((el) => {
      el.classList.remove('is-invalid', 'is-valid');
    });
    document.querySelectorAll('#profileForm .invalid-feedback').forEach((el) => {
      el.textContent = '';
      el.classList.remove('d-block');
    });
    ['techSkillError', 'certError', 'interestError'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.textContent = '';
        el.classList.add('d-none');
      }
    });
  }

  function setTagError(errorId, message) {
    const el = document.getElementById(errorId);
    if (!el) return;
    if (message) {
      el.textContent = message;
      el.classList.remove('d-none');
    } else {
      el.textContent = '';
      el.classList.add('d-none');
    }
  }

  /* ---------- 4. Rendering Functions ---------- */

  function renderTagList(containerId, items, tagClass, arrayKey, emptyText) {
    const container = document.getElementById(containerId);
    if (!container) return;

    if (!items || items.length === 0) {
      container.innerHTML = `<span class="text-muted-custom small fst-italic">${window.S2J.escapeHTML(emptyText)}</span>`;
      return;
    }

    container.innerHTML = items
      .map((item, idx) => {
        const safe = window.S2J.escapeHTML(item);
        const removeBtn = isEditing
          ? `<button type="button" class="remove-tag-btn ms-1" data-array="${arrayKey}" data-index="${idx}" aria-label="Remove ${safe}">
               <i class="bi bi-x-lg"></i>
             </button>`
          : '';
        return `<span class="skill-tag ${tagClass}">${safe}${removeBtn}</span>`;
      })
      .join('');
  }

  function renderCompleteness(profile) {
    const { score, completedCount, totalCount, breakdown } = calculateCompleteness(profile);

    const badge = document.getElementById('completenessPercentBadge');
    const fraction = document.getElementById('completenessFraction');
    const bar = document.getElementById('completenessBar');
    const list = document.getElementById('completenessChecklist');

    if (badge) {
      badge.textContent = `${score}%`;
      badge.className = `match-badge ${window.S2J.getMatchBadgeClass(score)}`;
    }
    if (fraction) fraction.textContent = `${completedCount} / ${totalCount} fields`;
    if (bar) {
      bar.style.width = `${score}%`;
      bar.className = `progress-bar ${window.S2J.getProgressBarClass(score)}`;
      bar.parentElement?.setAttribute('aria-valuenow', String(score));
    }

    if (list) {
      list.innerHTML = breakdown
        .map(
          (item) => `
          <li class="d-flex align-items-center justify-content-between gap-2">
            <span class="d-inline-flex align-items-center gap-2 ${item.done ? 'text-dark' : 'text-muted-custom'}">
              <i class="bi ${item.done ? 'bi-check-circle-fill text-success' : 'bi-circle text-secondary'}"></i>
              ${window.S2J.escapeHTML(item.label)}
            </span>
            <span class="fw-semibold ${item.done ? 'text-success' : 'text-muted-custom'}">${item.weight}%</span>
          </li>`
        )
        .join('');
    }
  }

  function renderSummaryHeader(profile) {
    const avatar = document.getElementById('profileAvatar');
    const nameEl = document.getElementById('summaryFullName');
    const subtitleEl = document.getElementById('summarySubtitle');
    const emailEl = document.getElementById('summaryEmail');
    const gradYearEl = document.getElementById('summaryGradYear');
    const targetRoleEl = document.getElementById('summaryTargetRole');

    if (avatar) avatar.textContent = window.S2J.getInitials(profile.fullName || 'Candidate');
    if (nameEl) nameEl.textContent = profile.fullName || 'Unnamed Candidate';
    if (subtitleEl) {
      const edu = profile.education || 'Education not set';
      const col = profile.college || 'College not set';
      subtitleEl.textContent = `${edu} • ${col}`;
    }
    if (emailEl) emailEl.textContent = profile.email || 'Not set';
    if (gradYearEl) gradYearEl.textContent = profile.graduationYear || 'Not set';
    if (targetRoleEl) targetRoleEl.textContent = profile.targetRole || 'Not set';
  }

  function populateInputs(profile) {
    document.getElementById('fullName').value = profile.fullName;
    document.getElementById('email').value = profile.email;
    document.getElementById('education').value = profile.education;
    document.getElementById('college').value = profile.college;
    document.getElementById('graduationYear').value = profile.graduationYear;
    document.getElementById('experience').value = profile.experience;

    const targetSelect = document.getElementById('targetRole');
    if (targetSelect) {
      const exists = Array.from(targetSelect.options).some((opt) => opt.value === profile.targetRole);
      targetSelect.value = exists ? profile.targetRole : 'Python Developer';
    }
  }

  function renderAll() {
    const active = isEditing ? draftProfile : savedProfile;

    renderSummaryHeader(active);
    populateInputs(active);

    renderTagList('techSkillsContainer', active.technicalSkills, 'skill-tag-primary', 'technicalSkills', 'No technical skills added yet.');
    renderTagList('certificationsContainer', active.certifications, 'skill-tag-matched', 'certifications', 'No certifications added yet.');
    renderTagList('interestsContainer', active.careerInterests, 'skill-tag-preferred', 'careerInterests', 'No career interests added yet.');
    renderTagList('softSkillsContainer', active.softSkills, '', 'softSkills', 'No soft skills recorded yet.');

    const techBadge = document.getElementById('techSkillsBadge');
    if (techBadge) techBadge.textContent = `${active.technicalSkills.length} Skill${active.technicalSkills.length === 1 ? '' : 's'}`;

    const certBadge = document.getElementById('certsBadge');
    if (certBadge) certBadge.textContent = `${active.certifications.length} Added`;

    const interestBadge = document.getElementById('interestsBadge');
    if (interestBadge) interestBadge.textContent = `${active.careerInterests.length} Added`;

    const softCount = document.getElementById('softSkillsCount');
    if (softCount) softCount.textContent = `${active.softSkills.length}`;

    renderCompleteness(active);
  }

  /* ---------- 5. Edit / Save / Cancel Mode Switching ---------- */

  function setEditMode(enable) {
    isEditing = enable;

    // Enable or disable standard inputs
    document.querySelectorAll('.profile-input').forEach((el) => {
      el.disabled = !enable;
    });

    // Show/hide edit buttons & tag controls
    document.getElementById('topEditProfileBtn')?.classList.toggle('d-none', enable);
    document.getElementById('editActionsTop')?.classList.toggle('d-none', !enable);
    document.getElementById('editActionsBottom')?.classList.toggle('d-none', !enable);

    ['techSkillControls', 'certControls', 'interestControls'].forEach((id) => {
      document.getElementById(id)?.classList.toggle('d-none', !enable);
    });
    ['techSkillHint', 'certHint', 'interestHint'].forEach((id) => {
      document.getElementById(id)?.classList.toggle('d-none', enable);
    });

    const modeBadge = document.getElementById('profileModeBadge');
    if (modeBadge) {
      modeBadge.textContent = enable ? 'Editing Mode' : 'View Mode';
      modeBadge.className = enable
        ? 'badge rounded-pill bg-warning-subtle text-warning border'
        : 'badge rounded-pill bg-primary-subtle text-primary border';
    }

    if (!enable) clearValidationStyles();
    renderAll();
  }

  function enterEditMode() {
    hideAlert();
    draftProfile = cloneProfile(savedProfile);
    setEditMode(true);
    document.getElementById('fullName')?.focus();
  }

  function cancelEditMode() {
    draftProfile = null;
    setEditMode(false);
    hideAlert();
    window.S2J.showToast('Changes discarded.', 'info');
  }

  function syncDraftFromInputs() {
    if (!isEditing || !draftProfile) return;
    draftProfile.fullName = (document.getElementById('fullName')?.value || '').trim();
    draftProfile.email = (document.getElementById('email')?.value || '').trim();
    draftProfile.education = (document.getElementById('education')?.value || '').trim();
    draftProfile.college = (document.getElementById('college')?.value || '').trim();
    draftProfile.graduationYear = (document.getElementById('graduationYear')?.value || '').trim();
    draftProfile.targetRole = (document.getElementById('targetRole')?.value || 'Python Developer').trim();
    draftProfile.experience = (document.getElementById('experience')?.value || '').trim();
  }

  function validateProfile(profile) {
    let valid = true;

    valid = setInlineError(
      'fullName',
      'fullNameError',
      profile.fullName.length < 2 ? 'Please enter your full name (min. 2 characters).' : ''
    ) && valid;

    valid = setInlineError(
      'email',
      'emailError',
      !EMAIL_PATTERN.test(profile.email) ? 'Please enter a valid email address.' : ''
    ) && valid;

    valid = setInlineError(
      'education',
      'educationError',
      !profile.education ? 'Please enter your education qualification.' : ''
    ) && valid;

    valid = setInlineError(
      'college',
      'collegeError',
      profile.college.length < 2 ? 'Please enter your college or university name.' : ''
    ) && valid;

    valid = setInlineError(
      'graduationYear',
      'graduationYearError',
      !isValidGradYear(profile.graduationYear) ? 'Enter a valid graduation year (1990–2035).' : ''
    ) && valid;

    valid = setInlineError(
      'experience',
      'experienceError',
      profile.experience.length < 5 ? 'Please add a brief experience or project summary (min. 5 characters).' : ''
    ) && valid;

    if (profile.technicalSkills.length === 0) {
      setTagError('techSkillError', 'Please add at least one technical skill.');
      valid = false;
    } else {
      setTagError('techSkillError', '');
    }

    return valid;
  }

  /* ---------- 6. Tag Add / Remove Logic ---------- */

  function addTag(arrayKey, inputId, errorId, label) {
    if (!isEditing || !draftProfile) return;
    const input = document.getElementById(inputId);
    const value = (input?.value || '').trim().replace(/\s+/g, ' ');

    if (!value) {
      setTagError(errorId, `Please type a ${label} before clicking Add.`);
      input?.focus();
      return;
    }

    const exists = draftProfile[arrayKey].some(
      (item) => window.S2J.normalizeSkill(item) === window.S2J.normalizeSkill(value)
    );
    if (exists) {
      setTagError(errorId, `"${value}" is already added.`);
      window.S2J.showToast(`Duplicate ${label} ignored.`, 'warning');
      input?.select();
      return;
    }

    setTagError(errorId, '');
    draftProfile[arrayKey].push(value);
    if (input) input.value = '';
    renderAll();
    input?.focus();
  }

  function addDirectInterest(value) {
    if (!isEditing || !draftProfile) return;
    const exists = draftProfile.careerInterests.some(
      (item) => window.S2J.normalizeSkill(item) === window.S2J.normalizeSkill(value)
    );
    if (exists) {
      setTagError('interestError', `"${value}" is already in your career interests.`);
      return;
    }
    setTagError('interestError', '');
    draftProfile.careerInterests.push(value);
    renderAll();
  }

  function removeTag(arrayKey, index) {
    if (!isEditing || !draftProfile || !Array.isArray(draftProfile[arrayKey])) return;
    draftProfile[arrayKey].splice(index, 1);
    renderAll();
  }

  /* ---------- 7. Save Handler ---------- */

  async function handleSave(event) {
    event.preventDefault();
    if (!isEditing || !draftProfile) return;

    syncDraftFromInputs();
    if (!validateProfile(draftProfile)) {
      showAlert('Please fix the highlighted fields before saving your profile.', 'danger');
      return;
    }

    try {
      // Save locally in Demo Mode via shared helper
      window.S2J.saveCandidateProfile(draftProfile);

      // Call centralized API layer (no-op demo stub until Flask backend exists)
      if (window.API?.profile?.update) {
        await window.API.profile.update(draftProfile);
      }

      savedProfile = cloneProfile(draftProfile);
      savedProfile.isDemoProfile = false;
      draftProfile = null;

      window.S2J.populateSidebarUser();
      window.S2J.logActivity('bi-person-check', 'stat-icon-blue', 'Updated candidate profile and skills (Demo Mode).');
      setEditMode(false);

      const { score } = calculateCompleteness(savedProfile);
      showAlert(`Profile saved in local Demo Mode! Completeness score: ${score}%.`, 'success');
      window.S2J.showToast('Profile saved successfully!', 'success');
    } catch (err) {
      console.error('Error saving profile:', err);
      showAlert(err.message || 'Could not save your profile right now.', 'danger');
    }
  }

  /* ---------- 8. Initialization & Event Binding ---------- */

  function bindTagEnter(inputId, handler) {
    document.getElementById(inputId)?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handler();
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    savedProfile = normalizeProfile(window.S2J.getCandidateProfile());
    renderAll();

    // Edit / Cancel / Save controls
    document.getElementById('topEditProfileBtn')?.addEventListener('click', enterEditMode);
    document.getElementById('cancelProfileBtn')?.addEventListener('click', cancelEditMode);
    document.getElementById('cancelProfileBtnBottom')?.addEventListener('click', cancelEditMode);
    document.getElementById('profileForm')?.addEventListener('submit', handleSave);

    // Live completeness updates while editing text fields
    document.querySelectorAll('.profile-input').forEach((el) => {
      el.addEventListener('input', () => {
        if (!isEditing) return;
        syncDraftFromInputs();
        renderSummaryHeader(draftProfile);
        renderCompleteness(draftProfile);
      });
      el.addEventListener('change', () => {
        if (!isEditing) return;
        syncDraftFromInputs();
        renderSummaryHeader(draftProfile);
        renderCompleteness(draftProfile);
      });
    });

    // Add tag buttons & Enter key handlers
    document.getElementById('addSkillBtn')?.addEventListener('click', () => {
      addTag('technicalSkills', 'newSkillInput', 'techSkillError', 'technical skill');
    });
    bindTagEnter('newSkillInput', () => addTag('technicalSkills', 'newSkillInput', 'techSkillError', 'technical skill'));

    document.getElementById('addCertBtn')?.addEventListener('click', () => {
      addTag('certifications', 'newCertInput', 'certError', 'certification');
    });
    bindTagEnter('newCertInput', () => addTag('certifications', 'newCertInput', 'certError', 'certification'));

    document.getElementById('addInterestBtn')?.addEventListener('click', () => {
      addTag('careerInterests', 'newInterestInput', 'interestError', 'career interest');
    });
    bindTagEnter('newInterestInput', () => addTag('careerInterests', 'newInterestInput', 'interestError', 'career interest'));

    // Quick-add career interest pills
    document.querySelectorAll('.quick-interest-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        addDirectInterest(btn.getAttribute('data-interest'));
      });
    });

    // Event delegation for remove (×) buttons inside tag containers
    document.getElementById('profileForm')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.remove-tag-btn');
      if (!btn) return;
      const arrayKey = btn.getAttribute('data-array');
      const idx = Number(btn.getAttribute('data-index'));
      if (arrayKey && Number.isInteger(idx)) {
        removeTag(arrayKey, idx);
      }
    });
  });
})();
