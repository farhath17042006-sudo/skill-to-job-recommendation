/* ==========================================================================
   Skill2Job AI — Skill-Gap Analysis Logic (skill-gap.js)
   --------------------------------------------------------------------------
   PURPOSE:
   Powers skill-gap.html using window.API and window.S2J:
   - Selects the target job role from:
       1) URL query parameter `?job=<job_id>`
       2) localStorage key `s2j_selected_gap_job_id`
       3) Candidate's saved targetRole
       4) First sample job fallback
   - Lets users switch between all available sample job roles
   - Calls API.skillGap.analyze(jobId, candidateSkills)
   - Displays Candidate, Required, Matched, Missing, and Preferred skills
   - Visualizes readiness using a Chart.js Doughnut chart + progress bars
   - Displays sample learning recommendations mapped to missing skills
   - Links directly to the closest role-based mock test (`mock-test.html?role=...`)

   IMPORTANT:
   All calculations are local Demo Mode set overlaps, NOT live ML/TF-IDF
   predictions, and remain separate from Mock Test scores.
   ========================================================================== */

(function () {
  'use strict';

  let availableJobs = [];
  let gapChartInstance = null;

  /**
   * Maps each sample job title to the closest available demo mock-test track
   * inside API.demoData.mockTests.
   */
  const MOCK_TEST_TRACK_MAP = {
    'Python Developer': 'Python Developer',
    'Backend API Intern': 'Python Developer',
    'Data Analyst': 'Data Analyst',
    'Business Intelligence Associate': 'Data Analyst',
    'Web Developer': 'Web Developer',
    'Full Stack Developer': 'Web Developer',
    'Junior ML Engineer': 'Junior ML Engineer',
    'NLP Research Trainee': 'Junior ML Engineer'
  };

  /* ---------- 1. Job Selection Resolution ---------- */

  function resolveInitialJobId(jobs, profile) {
    const validIds = new Set(jobs.map((j) => j.job_id));

    // Priority 1: URL query parameter (?job=JOB-102)
    const params = new URLSearchParams(window.location.search);
    const urlJobId = params.get('job');
    if (urlJobId && validIds.has(urlJobId)) {
      return urlJobId;
    }

    // Priority 2: localStorage selection from Dashboard / Recommendations
    const storedJobId = localStorage.getItem(window.S2J.STORAGE_KEYS.SELECTED_ROLE_GAP);
    if (storedJobId && validIds.has(storedJobId)) {
      return storedJobId;
    }

    // Priority 3: Match candidate's targetRole title
    const targetLower = String(profile.targetRole || '').trim().toLowerCase();
    const matchedByTitle = jobs.find((j) => j.job_title.toLowerCase() === targetLower);
    if (matchedByTitle) {
      return matchedByTitle.job_id;
    }

    // Priority 4: First sample job
    return jobs[0]?.job_id || '';
  }

  function persistSelectedJob(jobId) {
    if (!jobId) return;
    localStorage.setItem(window.S2J.STORAGE_KEYS.SELECTED_ROLE_GAP, jobId);

    // Keep URL in sync without reloading the page (works cleanly over http/https;
    // safely ignored on restricted browser file:// origins if disallowed)
    try {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('job', jobId);
      window.history.replaceState({}, '', nextUrl.toString());
    } catch (err) {
      console.warn('Could not update URL query parameter:', err);
    }
  }

  function getRelatedMockRole(jobTitle) {
    return MOCK_TEST_TRACK_MAP[jobTitle] || 'Python Developer';
  }

  /* ---------- 2. Rendering Helpers ---------- */

  function renderTags(containerId, items, cssClass, emptyText, iconHtml = '') {
    const container = document.getElementById(containerId);
    if (!container) return;

    if (!items || items.length === 0) {
      container.innerHTML = `<span class="text-muted-custom small fst-italic">${window.S2J.escapeHTML(emptyText)}</span>`;
      return;
    }

    container.innerHTML = items
      .map((item) => `<span class="skill-tag ${cssClass}">${iconHtml}${window.S2J.escapeHTML(item)}</span>`)
      .join('');
  }

  function renderRoleSelector(jobs, selectedId) {
    const select = document.getElementById('jobRoleSelect');
    if (!select) return;

    select.innerHTML = jobs
      .map(
        (job) =>
          `<option value="${window.S2J.escapeHTML(job.job_id)}" ${job.job_id === selectedId ? 'selected' : ''}>
            ${window.S2J.escapeHTML(job.job_title)} — ${window.S2J.escapeHTML(job.company_name)} (${window.S2J.escapeHTML(job.job_id)})
          </option>`
      )
      .join('');
  }

  function renderGapChart(matchedCount, missingCount) {
    const canvas = document.getElementById('skillGapChart');
    const fallback = document.getElementById('skillGapChartFallback');
    if (!canvas) return;

    document.getElementById('legendMatched').textContent = String(matchedCount);
    document.getElementById('legendMissing').textContent = String(missingCount);

    if (typeof window.Chart === 'undefined') {
      canvas.classList.add('d-none');
      if (fallback) {
        fallback.classList.remove('d-none');
        fallback.textContent = 'Chart.js could not load (check internet connection). See skill counts and progress bars beside this card.';
      }
      return;
    }

    canvas.classList.remove('d-none');
    fallback?.classList.add('d-none');

    if (gapChartInstance) gapChartInstance.destroy();

    gapChartInstance = new window.Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: ['Matched Required Skills', 'Missing Required Skills'],
        datasets: [
          {
            data: [matchedCount, missingCount],
            backgroundColor: ['#059669', '#DC2626'],
            hoverBackgroundColor: ['#047857', '#B91C1C'],
            borderWidth: 2,
            borderColor: '#FFFFFF'
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '66%',
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => ` ${ctx.label}: ${ctx.parsed}`
            }
          }
        }
      }
    });
  }

  function renderSkillChecklist(requiredSkills, matchedSkills) {
    const container = document.getElementById('skillChecklistBars');
    if (!container) return;

    const matchedSet = new Set(matchedSkills.map(window.S2J.normalizeSkill));

    container.innerHTML = requiredSkills
      .map((skill) => {
        const isMatched = matchedSet.has(window.S2J.normalizeSkill(skill));
        const pct = isMatched ? 100 : 0;
        const barCls = isMatched ? 'bar-success' : 'bar-danger';
        const statusText = isMatched ? 'Matched in Profile' : 'Missing — Needs Learning';
        const statusCls = isMatched ? 'text-success' : 'text-danger';

        return `
          <div>
            <div class="d-flex justify-content-between align-items-center small mb-1">
              <span class="fw-semibold text-dark">${window.S2J.escapeHTML(skill)}</span>
              <span class="fw-semibold ${statusCls}">
                <i class="bi ${isMatched ? 'bi-check-circle-fill' : 'bi-x-circle-fill'} me-1"></i>${statusText}
              </span>
            </div>
            <div class="progress progress-modern" style="height: 8px;" role="progressbar" aria-label="${window.S2J.escapeHTML(skill)} readiness" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
              <div class="progress-bar ${barCls}" style="width: ${pct}%;"></div>
            </div>
          </div>`;
      })
      .join('');
  }

  function renderLearningRoadmap(recommendations, mockRole) {
    const grid = document.getElementById('learningRoadmapGrid');
    if (!grid) return;

    if (!recommendations || recommendations.length === 0) {
      grid.innerHTML = `
        <div class="col-12">
          <div class="surface-card p-4 text-center">
            <span class="stat-icon stat-icon-green mx-auto mb-3"><i class="bi bi-trophy"></i></span>
            <h3 class="h6 mb-1">Great Coverage on Sample Required Skills!</h3>
            <p class="text-muted-custom small mb-3">
              Your profile matches every required skill listed for this sample role.
              Challenge yourself with preferred skills or attempt the ${window.S2J.escapeHTML(mockRole)} mock test!
            </p>
            <a href="mock-test.html?role=${encodeURIComponent(mockRole)}" class="btn btn-brand btn-sm">
              <i class="bi bi-stopwatch"></i> Start ${window.S2J.escapeHTML(mockRole)} Mock Test
            </a>
          </div>
        </div>`;
      return;
    }

    grid.innerHTML = recommendations
      .map((rec) => {
        return `
          <div class="col-md-6 col-xl-4">
            <article class="surface-card surface-card-hover p-4 h-100 d-flex flex-column">
              <div class="d-flex align-items-start justify-content-between gap-2 mb-2">
                <h3 class="h6 mb-0">${window.S2J.escapeHTML(rec.skill)}</h3>
                <span class="skill-tag skill-tag-preferred">${window.S2J.escapeHTML(rec.level)}</span>
              </div>
              <div class="small text-muted-custom mb-2">
                <i class="bi bi-clock me-1 text-primary"></i>Suggested time:
                <strong class="text-dark">${window.S2J.escapeHTML(rec.duration)}</strong>
              </div>
              <p class="small text-muted-custom mb-0 flex-grow-1">${window.S2J.escapeHTML(rec.tip)}</p>
              <div class="pt-3 mt-3 border-top d-flex justify-content-between align-items-center small">
                <span class="text-danger fw-semibold"><i class="bi bi-flag me-1"></i>Gap Priority</span>
                <span class="text-muted-custom">Demo Suggestion</span>
              </div>
            </article>
          </div>`;
      })
      .join('');
  }

  /* ---------- 3. Analyze & Render Selected Role ---------- */

  async function analyzeAndRender(jobId) {
    const profile = window.S2J.getCandidateProfile();
    const candidateSkills = Array.isArray(profile.technicalSkills) ? profile.technicalSkills : [];
    const job = availableJobs.find((j) => j.job_id === jobId) || availableJobs[0];
    if (!job) return;

    persistSelectedJob(job.job_id);

    try {
      const analysis = await window.API.skillGap.analyze(job.job_id, candidateSkills);
      const {
        matched_skills: matched,
        missing_skills: missing,
        required_skills: required,
        skill_match_percentage: pct,
        analysis_date: analysisDate,
        recommendations
      } = analysis;

      // Update KPI cards
      document.getElementById('gapMatchPercent').textContent = `${pct}%`;
      document.getElementById('gapAnalysisMeta').textContent = `${job.job_title} (Demo overlap)`;
      document.getElementById('gapMatchedCount').textContent = String(matched.length);
      document.getElementById('gapMissingCount').textContent = String(missing.length);
      document.getElementById('gapRequiredCount').textContent = String(required.length);
      document.getElementById('gapJobIdMeta').textContent = job.job_id;

      // Role heading & overall progress bar
      document.getElementById('selectedRoleHeading').textContent = `${job.job_title} — Skill Checklist`;
      document.getElementById('selectedRoleCompany').textContent = `${job.company_name} • ${job.job_location}`;

      const badge = document.getElementById('roleMatchBadge');
      badge.textContent = `${pct}% Demo`;
      badge.className = `match-badge ${window.S2J.getMatchBadgeClass(pct)}`;

      document.getElementById('roleProgressLabel').textContent = `${matched.length} of ${required.length} (${pct}%)`;
      const bar = document.getElementById('roleProgressBar');
      bar.style.width = `${pct}%`;
      bar.className = `progress-bar ${window.S2J.getProgressBarClass(pct)}`;
      bar.parentElement?.setAttribute('aria-valuenow', String(pct));

      // Chart.js Donut & Checklist Bars
      renderGapChart(matched.length, missing.length);
      renderSkillChecklist(required, matched);

      // Four skill lists + counts
      document.getElementById('candidateSkillsCount').textContent = String(candidateSkills.length);
      document.getElementById('requiredSkillsCount').textContent = String(required.length);
      document.getElementById('matchedListCount').textContent = String(matched.length);
      document.getElementById('missingListCount').textContent = String(missing.length);

      renderTags('candidateSkillsTags', candidateSkills, 'skill-tag-primary', 'No candidate skills saved yet. Visit Profile to add skills.');
      renderTags('requiredSkillsTags', required, '', 'No required skills listed.');
      renderTags('preferredSkillsTags', job.preferred_skills, 'skill-tag-preferred', 'No preferred skills listed.');
      renderTags('matchedSkillsTags', matched, 'skill-tag-matched', 'No matching required skills yet.', '<i class="bi bi-check2"></i>');
      renderTags('missingSkillsTags', missing, 'skill-tag-missing', 'No missing required skills!', '<i class="bi bi-plus"></i>');

      // Related mock-test links
      const mockRole = getRelatedMockRole(job.job_title);
      const mockUrl = `mock-test.html?role=${encodeURIComponent(mockRole)}`;
      document.getElementById('takeMockTestBtn').href = mockUrl;
      document.getElementById('roadmapMockBtn').href = mockUrl;
      document.getElementById('mockRoleLabel').textContent = mockRole;

      // Learning recommendations & analysis date
      renderLearningRoadmap(recommendations, mockRole);
      document.getElementById('analysisDateText').textContent = `Analysis date: ${analysisDate}`;
    } catch (err) {
      console.error('Skill-gap analysis error:', err);
      window.S2J.showToast(err.message || 'Could not compute skill-gap analysis.', 'danger');
    }
  }

  /* ---------- 4. Initialization ---------- */

  async function initSkillGapPage() {
    try {
      const response = await window.API.jobs.list();
      availableJobs = response.jobs || [];
      if (!availableJobs.length) {
        window.S2J.showToast('No sample jobs found in api.js.', 'warning');
        return;
      }

      const profile = window.S2J.getCandidateProfile();
      const initialJobId = resolveInitialJobId(availableJobs, profile);

      renderRoleSelector(availableJobs, initialJobId);
      await analyzeAndRender(initialJobId);

      // Role dropdown switching
      document.getElementById('jobRoleSelect')?.addEventListener('change', (e) => {
        analyzeAndRender(e.target.value);
      });
    } catch (err) {
      console.error('Failed to initialize skill-gap page:', err);
      window.S2J.showToast(err.message || 'Unable to load sample roles.', 'danger');
    }
  }

  document.addEventListener('DOMContentLoaded', initSkillGapPage);
})();
