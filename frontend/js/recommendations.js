/* ==========================================================================
   Skill2Job AI — Job Recommendations Logic (recommendations.js)
   --------------------------------------------------------------------------
   PURPOSE:
   Powers recommendations.html using window.API and window.S2J:
   - Fetches sample job recommendations aligned with the Jobs dataset schema
   - Provides live search, category filter pills (+ Saved filter), and sorting
   - Persists bookmarked jobs in localStorage key `s2j_saved_jobs`
   - Populates a Bootstrap 5 Job Details modal with matched/missing/preferred skills
   - Navigates to skill-gap.html with the selected job_id (?job=... + localStorage)

   IMPORTANT:
   All match scores are local Demo Mode skill-overlap calculations,
   NOT real ML/TF-IDF predictions and separate from Mock Test scores.
   ========================================================================== */

(function () {
  'use strict';

  // Page state
  let allRecommendations = [];
  let savedJobIds = [];
  let activeCategory = 'All';
  let searchQuery = '';
  let sortMode = 'match-desc';
  let activeModalJobId = null;
  let detailsModalInstance = null;

  /* ---------- 1. Bookmark / Save Persistence (`s2j_saved_jobs`) ---------- */

  function loadSavedJobIds() {
    const stored = window.S2J.getStoredJSON(window.S2J.STORAGE_KEYS.SAVED_JOBS, []);
    savedJobIds = Array.isArray(stored) ? stored : [];
  }

  function isJobSaved(jobId) {
    return savedJobIds.includes(jobId);
  }

  function toggleSaveJob(jobId) {
    const rec = allRecommendations.find((r) => r.job.job_id === jobId);
    const title = rec ? rec.job.job_title : jobId;

    if (isJobSaved(jobId)) {
      savedJobIds = savedJobIds.filter((id) => id !== jobId);
      window.S2J.showToast(`Removed "${title}" from saved jobs.`, 'info');
      window.S2J.logActivity('bi-bookmark-dash', 'stat-icon-amber', `Removed bookmark for ${title}.`);
    } else {
      savedJobIds.push(jobId);
      window.S2J.showToast(`Saved "${title}" to bookmarks!`, 'success');
      window.S2J.logActivity('bi-bookmark-heart', 'stat-icon-purple', `Bookmarked sample job: ${title}.`);
    }

    window.S2J.setStoredJSON(window.S2J.STORAGE_KEYS.SAVED_JOBS, savedJobIds);
    updateModalBookmarkButton();
    renderCategoryPills();
    renderJobs();
  }

  /* ---------- 2. Navigation Helper to Skill-Gap Page ---------- */

  function getSkillGapUrl(jobId) {
    return `skill-gap.html?job=${encodeURIComponent(jobId)}`;
  }

  function rememberSelectedGapJob(jobId) {
    if (jobId) {
      localStorage.setItem(window.S2J.STORAGE_KEYS.SELECTED_ROLE_GAP, jobId);
    }
  }

  /* ---------- 3. Filtering & Sorting Pipeline ---------- */

  function getFilteredAndSortedJobs() {
    const query = searchQuery.trim().toLowerCase();

    const filtered = allRecommendations.filter((rec) => {
      const job = rec.job;

      // Category / Saved filter
      if (activeCategory === 'Saved' && !isJobSaved(job.job_id)) {
        return false;
      }
      if (activeCategory !== 'All' && activeCategory !== 'Saved' && job.category !== activeCategory) {
        return false;
      }

      // Live search across key schema fields
      if (!query) return true;
      const haystack = [
        job.job_id,
        job.job_title,
        job.company_name,
        job.category,
        job.job_location,
        job.job_type,
        job.job_description,
        ...(job.required_skills || []),
        ...(job.preferred_skills || [])
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(query);
    });

    // Sort copy without mutating original array
    return filtered.sort((a, b) => {
      if (sortMode === 'title-asc') {
        return a.job.job_title.localeCompare(b.job.job_title);
      }
      if (sortMode === 'category-asc') {
        const catCompare = a.job.category.localeCompare(b.job.category);
        return catCompare !== 0 ? catCompare : b.matching_score - a.matching_score;
      }
      // Default: skill overlap high -> low
      return b.matching_score - a.matching_score || a.job.job_title.localeCompare(b.job.job_title);
    });
  }

  /* ---------- 4. Rendering Functions ---------- */

  function renderCategoryPills() {
    const bar = document.getElementById('categoryFilterBar');
    if (!bar) return;

    const categories = Array.from(new Set(allRecommendations.map((r) => r.job.category))).sort();
    const pills = [
      { key: 'All', label: `All (${allRecommendations.length})` },
      ...categories.map((cat) => ({
        key: cat,
        label: cat
      })),
      { key: 'Saved', label: `Saved (${savedJobIds.length})`, icon: 'bi-bookmark-fill' }
    ];

    bar.innerHTML = pills
      .map((p) => {
        const isActive = activeCategory === p.key;
        const iconHtml = p.icon ? `<i class="bi ${p.icon} me-1"></i>` : '';
        return `
          <button
            type="button"
            class="filter-pill ${isActive ? 'active' : ''}"
            data-category="${window.S2J.escapeHTML(p.key)}"
            aria-pressed="${isActive}"
          >
            ${iconHtml}${window.S2J.escapeHTML(p.label)}
          </button>`;
      })
      .join('');
  }

  function updateSummaryStats(shownList, profileSkillsCount) {
    document.getElementById('statShownCount').textContent = String(shownList.length);
    document.getElementById('statSavedCount').textContent = String(savedJobIds.length);
    document.getElementById('statProfileSkills').textContent = String(profileSkillsCount);

    const topOverlap = allRecommendations.length ? allRecommendations[0].matching_score : 0;
    document.getElementById('statTopOverlap').textContent = `${topOverlap}%`;

    const hasFilters = Boolean(searchQuery.trim()) || activeCategory !== 'All' || sortMode !== 'match-desc';
    document.getElementById('resetFiltersBtn')?.classList.toggle('d-none', !hasFilters);
  }

  function renderSkillChips(skills, cssClass, emptyText) {
    if (!skills || skills.length === 0) {
      return `<span class="text-muted-custom small fst-italic">${window.S2J.escapeHTML(emptyText)}</span>`;
    }
    return skills
      .map((skill) => {
        const icon =
          cssClass === 'skill-tag-matched'
            ? '<i class="bi bi-check2"></i>'
            : cssClass === 'skill-tag-missing'
              ? '<i class="bi bi-plus"></i>'
              : '';
        return `<span class="skill-tag ${cssClass}">${icon}${window.S2J.escapeHTML(skill)}</span>`;
      })
      .join('');
  }

  function renderJobs() {
    const grid = document.getElementById('jobsGrid');
    const emptyState = document.getElementById('jobsEmptyState');
    if (!grid) return;

    const profile = window.S2J.getCandidateProfile();
    const profileSkillsCount = Array.isArray(profile.technicalSkills) ? profile.technicalSkills.length : 0;
    const list = getFilteredAndSortedJobs();

    updateSummaryStats(list, profileSkillsCount);

    if (list.length === 0) {
      grid.innerHTML = '';
      emptyState?.classList.remove('d-none');
      return;
    }

    emptyState?.classList.add('d-none');

    grid.innerHTML = list
      .map((rec) => {
        const { job, matching_score: pct, matched_skills: matched, missing_skills: missing } = rec;
        const saved = isJobSaved(job.job_id);
        const initials = window.S2J.getInitials(job.company_name);
        const badgeCls = window.S2J.getMatchBadgeClass(pct);
        const barCls = window.S2J.getProgressBarClass(pct);

        return `
          <div class="col-lg-6">
            <article class="job-card">
              <!-- Card Header -->
              <div class="d-flex align-items-start justify-content-between gap-2">
                <div class="d-flex align-items-center gap-3 min-w-0">
                  <span class="company-monogram">${window.S2J.escapeHTML(initials)}</span>
                  <div class="min-w-0">
                    <h2 class="h6 mb-0 text-truncate">${window.S2J.escapeHTML(job.job_title)}</h2>
                    <div class="text-muted-custom small text-truncate">
                      ${window.S2J.escapeHTML(job.company_name)} •
                      <span class="badge bg-light text-secondary border fw-medium">${window.S2J.escapeHTML(job.category)}</span>
                    </div>
                  </div>
                </div>

                <div class="d-flex align-items-center gap-2 flex-shrink-0">
                  <span class="match-badge ${badgeCls}" title="Local demo skill overlap (not ML)">
                    ${pct}% Demo
                  </span>
                  <button
                    type="button"
                    class="btn btn-sm ${saved ? 'btn-soft-purple' : 'btn-outline-brand'} toggle-save-btn"
                    data-job-id="${window.S2J.escapeHTML(job.job_id)}"
                    aria-label="${saved ? 'Remove bookmark for' : 'Save'} ${window.S2J.escapeHTML(job.job_title)}"
                    title="${saved ? 'Saved — click to remove' : 'Save job'}"
                  >
                    <i class="bi ${saved ? 'bi-bookmark-fill' : 'bi-bookmark'}"></i>
                  </button>
                </div>
              </div>

              <!-- Key Jobs Schema Metadata -->
              <div class="d-flex flex-wrap gap-3">
                <span class="job-meta-item"><i class="bi bi-geo-alt text-primary"></i>${window.S2J.escapeHTML(job.job_location)}</span>
                <span class="job-meta-item"><i class="bi bi-clock text-secondary"></i>${window.S2J.escapeHTML(job.job_type)}</span>
                <span class="job-meta-item"><i class="bi bi-cash-stack text-success"></i>${window.S2J.escapeHTML(job.salary_range)}</span>
                <span class="job-meta-item"><i class="bi bi-briefcase text-warning"></i>${window.S2J.escapeHTML(job.experience_required)}</span>
              </div>

              <div class="small text-muted-custom">
                <i class="bi bi-mortarboard me-1"></i><strong>Education:</strong> ${window.S2J.escapeHTML(job.required_education)}
              </div>

              <!-- Demo Skill Overlap Bar -->
              <div>
                <div class="d-flex justify-content-between small mb-1">
                  <span class="text-muted-custom">Required Skill Overlap (Demo)</span>
                  <strong class="text-dark">${matched.length} / ${job.required_skills.length} matched</strong>
                </div>
                <div class="progress progress-modern" role="progressbar" aria-label="Skill overlap for ${window.S2J.escapeHTML(job.job_title)}" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
                  <div class="progress-bar ${barCls}" style="width: ${pct}%;"></div>
                </div>
              </div>

              <!-- Matched vs Missing Skills -->
              <div class="d-flex flex-column gap-2">
                <div class="d-flex flex-wrap align-items-center gap-1">
                  <small class="fw-semibold text-success me-1">Matched:</small>
                  ${renderSkillChips(matched, 'skill-tag-matched', 'None yet')}
                </div>
                <div class="d-flex flex-wrap align-items-center gap-1">
                  <small class="fw-semibold text-danger me-1">Missing:</small>
                  ${renderSkillChips(missing, 'skill-tag-missing', 'All matched!')}
                </div>
                <div class="d-flex flex-wrap align-items-center gap-1">
                  <small class="fw-semibold text-muted-custom me-1">Preferred:</small>
                  ${renderSkillChips(job.preferred_skills, 'skill-tag-preferred', 'Not listed')}
                </div>
              </div>

              <!-- Actions -->
              <div class="mt-auto pt-3 border-top d-flex flex-wrap justify-content-between align-items-center gap-2">
                <small class="text-muted-custom font-monospace">${window.S2J.escapeHTML(job.job_id)}</small>
                <div class="d-flex gap-2">
                  <button
                    type="button"
                    class="btn btn-outline-brand btn-sm open-details-btn"
                    data-job-id="${window.S2J.escapeHTML(job.job_id)}"
                  >
                    <i class="bi bi-eye"></i> Details
                  </button>
                  <a
                    href="${getSkillGapUrl(job.job_id)}"
                    class="btn btn-brand btn-sm analyze-gap-link"
                    data-job-id="${window.S2J.escapeHTML(job.job_id)}"
                  >
                    <i class="bi bi-bar-chart-steps"></i> Analyze Skill Gap
                  </a>
                </div>
              </div>
            </article>
          </div>`;
      })
      .join('');
  }

  /* ---------- 5. Bootstrap Job Details Modal ---------- */

  function updateModalBookmarkButton() {
    const btn = document.getElementById('modalBookmarkBtn');
    if (!btn || !activeModalJobId) return;
    const saved = isJobSaved(activeModalJobId);
    btn.className = `btn btn-sm ${saved ? 'btn-soft-purple' : 'btn-outline-brand'}`;
    btn.innerHTML = saved
      ? '<i class="bi bi-bookmark-fill"></i> Saved'
      : '<i class="bi bi-bookmark"></i> Save Job';
  }

  function openJobDetailsModal(jobId) {
    const rec = allRecommendations.find((r) => r.job.job_id === jobId);
    if (!rec) return;

    activeModalJobId = jobId;
    const { job, matching_score: pct, matched_skills: matched, missing_skills: missing } = rec;

    document.getElementById('modalCompanyMonogram').textContent = window.S2J.getInitials(job.company_name);
    document.getElementById('modalJobTitle').textContent = job.job_title;
    document.getElementById('modalCompanyName').textContent = job.company_name;
    document.getElementById('modalJobId').textContent = job.job_id;

    const badge = document.getElementById('modalMatchBadge');
    badge.textContent = `${pct}% Demo Overlap`;
    badge.className = `match-badge ${window.S2J.getMatchBadgeClass(pct)}`;

    document.getElementById('modalDescription').textContent = job.job_description;
    document.getElementById('modalLocationType').textContent = `${job.job_location} • ${job.job_type}`;
    document.getElementById('modalSalary').textContent = job.salary_range;
    document.getElementById('modalEducation').textContent = job.required_education;
    document.getElementById('modalExperience').textContent = job.experience_required;

    document.getElementById('modalMatchedSkills').innerHTML = renderSkillChips(
      matched,
      'skill-tag-matched',
      'No matched required skills yet.'
    );
    document.getElementById('modalMissingSkills').innerHTML = renderSkillChips(
      missing,
      'skill-tag-missing',
      'No missing required skills!'
    );
    document.getElementById('modalPreferredSkills').innerHTML = renderSkillChips(
      job.preferred_skills,
      'skill-tag-preferred',
      'None specified.'
    );

    const gapBtn = document.getElementById('modalAnalyzeGapBtn');
    gapBtn.href = getSkillGapUrl(job.job_id);
    gapBtn.setAttribute('data-job-id', job.job_id);

    updateModalBookmarkButton();

    if (!detailsModalInstance && window.bootstrap?.Modal) {
      detailsModalInstance = new window.bootstrap.Modal(document.getElementById('jobDetailsModal'));
    }
    detailsModalInstance?.show();
  }

  /* ---------- 6. Reset Filters & Event Binding ---------- */

  function resetFilters() {
    searchQuery = '';
    activeCategory = 'All';
    sortMode = 'match-desc';
    document.getElementById('jobSearchInput').value = '';
    document.getElementById('jobSortSelect').value = 'match-desc';
    renderCategoryPills();
    renderJobs();
  }

  function bindEvents() {
    // Live search
    document.getElementById('jobSearchInput')?.addEventListener('input', (e) => {
      searchQuery = e.target.value || '';
      renderJobs();
    });

    // Sort selector
    document.getElementById('jobSortSelect')?.addEventListener('change', (e) => {
      sortMode = e.target.value || 'match-desc';
      renderJobs();
    });

    // Reset filter buttons
    document.getElementById('resetFiltersBtn')?.addEventListener('click', resetFilters);
    document.getElementById('emptyResetBtn')?.addEventListener('click', resetFilters);

    // Category filter pill clicks (delegated)
    document.getElementById('categoryFilterBar')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-category]');
      if (!btn) return;
      activeCategory = btn.getAttribute('data-category') || 'All';
      renderCategoryPills();
      renderJobs();
    });

    // Card button delegation: Save, Details, Analyze Skill Gap
    document.getElementById('jobsGrid')?.addEventListener('click', (e) => {
      const saveBtn = e.target.closest('.toggle-save-btn');
      if (saveBtn) {
        toggleSaveJob(saveBtn.getAttribute('data-job-id'));
        return;
      }

      const detailsBtn = e.target.closest('.open-details-btn');
      if (detailsBtn) {
        openJobDetailsModal(detailsBtn.getAttribute('data-job-id'));
        return;
      }

      const gapLink = e.target.closest('.analyze-gap-link');
      if (gapLink) {
        rememberSelectedGapJob(gapLink.getAttribute('data-job-id'));
      }
    });

    // Modal bookmark & skill-gap link
    document.getElementById('modalBookmarkBtn')?.addEventListener('click', () => {
      if (activeModalJobId) toggleSaveJob(activeModalJobId);
    });
    document.getElementById('modalAnalyzeGapBtn')?.addEventListener('click', (e) => {
      rememberSelectedGapJob(e.currentTarget.getAttribute('data-job-id'));
    });
  }

  /* ---------- 7. Initialization ---------- */

  async function initRecommendations() {
    loadSavedJobIds();
    bindEvents();

    const profile = window.S2J.getCandidateProfile();
    const candidateSkills = Array.isArray(profile.technicalSkills) ? profile.technicalSkills : [];

    try {
      const response = await window.API.recommendations.getForCandidate(candidateSkills);
      allRecommendations = response.recommendations || [];
      renderCategoryPills();
      renderJobs();
    } catch (err) {
      console.error('Failed to load job recommendations:', err);
      window.S2J.showToast(err.message || 'Could not load sample job recommendations.', 'danger');
    }
  }

  document.addEventListener('DOMContentLoaded', initRecommendations);
})();
