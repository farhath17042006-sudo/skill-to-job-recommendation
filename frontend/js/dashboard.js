/* ==========================================================================
   Skill2Job AI — Main Dashboard Logic (dashboard.js)
   --------------------------------------------------------------------------
   PURPOSE:
   Powers dashboard.html using clearly labeled DEMO DATA from api.js and
   local state from localStorage (via window.S2J):
   - Renders the candidate welcome banner and separate KPI cards
     (Job Match Score and Mock Test Score are NEVER combined!)
   - Renders two separate Chart.js visualizations:
       1) Skill overlap across top sample jobs (demo calculation)
       2) Mock-test attempt scores (shown only when real attempts exist)
   - Displays Matched vs. Missing skills for the candidate's target role
   - Displays top recommended sample job cards
   - Displays Recent Activity log from localStorage
   ========================================================================== */

(function () {
  'use strict';

  // Keep Chart.js instances so they can be cleanly replaced if refreshed
  let jobMatchChartInstance = null;
  let mockTestChartInstance = null;

  /* ---------- 1. Helper: Find Target Role Recommendation ---------- */

  function pickTargetRecommendation(recommendations, targetRole) {
    if (!recommendations.length) return null;
    const targetLower = String(targetRole || '').trim().toLowerCase();
    return (
      recommendations.find((r) => r.job.job_title.toLowerCase() === targetLower) ||
      recommendations[0]
    );
  }

  /* ---------- 2. Banner & Separate KPI Cards ---------- */

  function renderBanner(profile) {
    const cleanName = String(profile.fullName || 'Candidate').replace(' (Demo)', '').trim();
    const firstName = cleanName.split(/\s+/)[0] || 'Candidate';
    const skillsCount = Array.isArray(profile.technicalSkills) ? profile.technicalSkills.length : 0;

    document.getElementById('bannerGreeting').textContent = `Welcome back, ${firstName}!`;
    document.getElementById('bannerTargetRole').textContent = `Target Role: ${profile.targetRole || 'Python Developer'}`;
    document.getElementById('bannerSummary').textContent =
      `${profile.education || 'Student'} • ${profile.college || 'College not set'} • ${skillsCount} technical skill${skillsCount === 1 ? '' : 's'} active in Demo Mode.`;
  }

  function renderKpis(recommendations, targetRec, testHistory) {
    // KPI 1: Job Match Score (Demo skill overlap — separate from Mock Test!)
    const topRec = recommendations[0];
    const kpiJobMatch = document.getElementById('kpiJobMatch');
    const kpiJobMatchMeta = document.getElementById('kpiJobMatchMeta');
    if (topRec && kpiJobMatch) {
      kpiJobMatch.textContent = `${topRec.matching_score}%`;
      if (kpiJobMatchMeta) {
        kpiJobMatchMeta.textContent = `Top overlap: ${topRec.job.job_title}`;
      }
    }

    // KPI 2: Mock Test Score (Separate assessment metric — NO fake scores!)
    const kpiMockScore = document.getElementById('kpiMockScore');
    const kpiMockScoreMeta = document.getElementById('kpiMockScoreMeta');
    if (Array.isArray(testHistory) && testHistory.length > 0) {
      const latest = testHistory[0];
      kpiMockScore.textContent = `${latest.percentage}%`;
      kpiMockScoreMeta.textContent = `${latest.role} (${testHistory.length} attempt${testHistory.length === 1 ? '' : 's'})`;
    } else {
      kpiMockScore.textContent = '—';
      kpiMockScoreMeta.textContent = 'No attempts recorded yet';
    }

    // KPI 3: Recommended Jobs Count
    document.getElementById('kpiJobsCount').textContent = String(recommendations.length);

    // KPI 4: Skills Matched for Target Role
    const matchedCount = targetRec ? targetRec.matched_skills.length : 0;
    const totalReq = targetRec ? targetRec.job.required_skills.length : 0;
    document.getElementById('kpiSkillsMatched').textContent = `${matchedCount} / ${totalReq}`;
    const kpiSkillsMeta = document.getElementById('kpiSkillsMeta');
    if (kpiSkillsMeta && targetRec) {
      kpiSkillsMeta.textContent = targetRec.job.job_title;
    }
  }

  /* ---------- 3. Chart.js Charts ---------- */

  function renderJobMatchChart(recommendations) {
    const canvas = document.getElementById('jobMatchChart');
    const fallback = document.getElementById('jobMatchChartFallback');
    if (!canvas) return;

    if (typeof window.Chart === 'undefined') {
      canvas.classList.add('d-none');
      if (fallback) {
        fallback.classList.remove('d-none');
        fallback.textContent = 'Chart.js could not load (check internet connection). Demo scores are still visible in the cards below.';
      }
      return;
    }

    const topSix = recommendations.slice(0, 6);
    const labels = topSix.map((r) => r.job.job_title);
    const values = topSix.map((r) => r.matching_score);

    if (jobMatchChartInstance) jobMatchChartInstance.destroy();

    jobMatchChartInstance = new window.Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Demo Skill Overlap (%)',
            data: values,
            backgroundColor: [
              'rgba(37, 99, 235, 0.85)',
              'rgba(79, 70, 229, 0.85)',
              'rgba(124, 58, 237, 0.85)',
              'rgba(59, 130, 246, 0.78)',
              'rgba(139, 92, 246, 0.78)',
              'rgba(99, 102, 241, 0.75)'
            ],
            borderRadius: 8,
            maxBarThickness: 44
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => ` ${ctx.parsed.y}% skill overlap (Demo Data)`
            }
          }
        },
        scales: {
          y: {
            beginAtZero: true,
            max: 100,
            ticks: { callback: (val) => `${val}%` },
            grid: { color: '#E2E8F0' }
          },
          x: {
            grid: { display: false },
            ticks: {
              maxRotation: 25,
              minRotation: 0,
              font: { size: 11 }
            }
          }
        }
      }
    });
  }

  function renderMockTestChart(testHistory) {
    const wrapper = document.getElementById('mockChartWrapper');
    const emptyState = document.getElementById('mockTestEmptyState');
    const canvas = document.getElementById('mockTestChart');

    if (!Array.isArray(testHistory) || testHistory.length === 0) {
      wrapper?.classList.add('d-none');
      emptyState?.classList.remove('d-none');
      emptyState?.classList.add('d-flex');
      return;
    }

    if (typeof window.Chart === 'undefined') {
      wrapper?.classList.add('d-none');
      emptyState?.classList.remove('d-none');
      emptyState?.classList.add('d-flex');
      return;
    }

    emptyState?.classList.add('d-none');
    emptyState?.classList.remove('d-flex');
    wrapper?.classList.remove('d-none');

    // Oldest -> newest for timeline readability
    const chronological = [...testHistory].reverse().slice(-8);
    const labels = chronological.map((item, idx) => `#${idx + 1} ${item.role.split(' ')[0]}`);
    const scores = chronological.map((item) => item.percentage);

    if (mockTestChartInstance) mockTestChartInstance.destroy();

    mockTestChartInstance = new window.Chart(canvas, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Mock Test Score (%)',
            data: scores,
            borderColor: '#7C3AED',
            backgroundColor: 'rgba(124, 58, 237, 0.14)',
            pointBackgroundColor: '#2563EB',
            pointRadius: 5,
            borderWidth: 2.5,
            fill: true,
            tension: 0.3
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => ` ${ctx.parsed.y}% test accuracy`
            }
          }
        },
        scales: {
          y: {
            beginAtZero: true,
            max: 100,
            ticks: { callback: (val) => `${val}%` },
            grid: { color: '#E2E8F0' }
          },
          x: {
            grid: { display: false },
            ticks: { font: { size: 11 } }
          }
        }
      }
    });
  }

  /* ---------- 4. Skill Snapshot (Matched vs. Missing) ---------- */

  function renderSkillSnapshot(targetRec) {
    if (!targetRec) return;

    const { job, matched_skills: matched, missing_skills: missing, matching_score: pct } = targetRec;
    document.getElementById('skillSnapshotSubtitle').textContent =
      `Comparing your skills vs. ${job.job_title} (Sample Data)`;
    document.getElementById('skillSnapshotPercent').textContent = `${pct}%`;

    const bar = document.getElementById('skillSnapshotBar');
    if (bar) {
      bar.style.width = `${pct}%`;
      bar.className = `progress-bar ${window.S2J.getProgressBarClass(pct)}`;
      bar.parentElement?.setAttribute('aria-valuenow', String(pct));
    }

    const matchedEl = document.getElementById('matchedSkillsList');
    if (matchedEl) {
      matchedEl.innerHTML = matched.length
        ? matched
            .map((s) => `<span class="skill-tag skill-tag-matched"><i class="bi bi-check2"></i>${window.S2J.escapeHTML(s)}</span>`)
            .join('')
        : '<span class="text-muted-custom small fst-italic">No matching skills yet — update your profile.</span>';
    }

    const missingEl = document.getElementById('missingSkillsList');
    if (missingEl) {
      missingEl.innerHTML = missing.length
        ? missing
            .map((s) => `<span class="skill-tag skill-tag-missing"><i class="bi bi-plus"></i>${window.S2J.escapeHTML(s)}</span>`)
            .join('')
        : '<span class="text-success small fw-medium">All sample required skills matched!</span>';
    }
  }

  /* ---------- 5. Recent Activities (from localStorage) ---------- */

  function renderRecentActivities() {
    const listEl = document.getElementById('recentActivityList');
    const badgeEl = document.getElementById('activityCountBadge');
    if (!listEl) return;

    const activities = window.S2J.getStoredJSON(window.S2J.STORAGE_KEYS.ACTIVITIES, []);
    if (badgeEl) badgeEl.textContent = String(activities.length);

    if (!activities.length) {
      listEl.innerHTML = `
        <li class="text-center py-4 text-muted-custom small">
          <i class="bi bi-clock-history fs-3 d-block mb-2 text-secondary opacity-50"></i>
          No recent activity recorded yet. Edit your profile or take a mock test to see updates here.
        </li>`;
      return;
    }

    listEl.innerHTML = activities
      .slice(0, 5)
      .map(
        (act) => `
        <li class="activity-item">
          <span class="activity-dot ${window.S2J.escapeHTML(act.colorClass || 'stat-icon-blue')}">
            <i class="bi ${window.S2J.escapeHTML(act.icon || 'bi-dot')}"></i>
          </span>
          <div class="min-w-0">
            <div class="small text-dark">${window.S2J.escapeHTML(act.text)}</div>
            <div class="text-muted-custom" style="font-size: 0.74rem;">
              ${window.S2J.escapeHTML(window.S2J.formatRelativeTime(act.timestamp))}
            </div>
          </div>
        </li>`
      )
      .join('');
  }

  /* ---------- 6. Top Sample Recommended Jobs Grid ---------- */

  function renderTopJobs(recommendations) {
    const grid = document.getElementById('topJobsGrid');
    if (!grid) return;

    const topFour = recommendations.slice(0, 4);
    if (!topFour.length) {
      grid.innerHTML = `
        <div class="col-12">
          <div class="empty-state">
            <i class="bi bi-briefcase mb-2"></i>
            <h3 class="h6">No Sample Jobs Available</h3>
            <p class="small text-muted-custom mb-0">Check js/api.js sample data configuration.</p>
          </div>
        </div>`;
      return;
    }

    grid.innerHTML = topFour
      .map((rec) => {
        const { job, matching_score: pct, matched_skills: matched, missing_skills: missing } = rec;
        const initials = window.S2J.getInitials(job.company_name);
        const badgeCls = window.S2J.getMatchBadgeClass(pct);
        const matchedPreview = matched
          .slice(0, 3)
          .map((s) => `<span class="skill-tag skill-tag-matched">${window.S2J.escapeHTML(s)}</span>`)
          .join('');
        const missingPreview = missing
          .slice(0, 2)
          .map((s) => `<span class="skill-tag skill-tag-missing">${window.S2J.escapeHTML(s)}</span>`)
          .join('');

        return `
          <div class="col-md-6">
            <article class="job-card">
              <div class="d-flex align-items-start justify-content-between gap-2">
                <div class="d-flex align-items-center gap-3 min-w-0">
                  <span class="company-monogram">${window.S2J.escapeHTML(initials)}</span>
                  <div class="min-w-0">
                    <h3 class="h6 mb-0 text-truncate">${window.S2J.escapeHTML(job.job_title)}</h3>
                    <div class="text-muted-custom small text-truncate">${window.S2J.escapeHTML(job.company_name)}</div>
                  </div>
                </div>
                <span class="match-badge ${badgeCls} flex-shrink-0" title="Local demo skill overlap">
                  ${pct}% Demo
                </span>
              </div>

              <div class="d-flex flex-wrap gap-3">
                <span class="job-meta-item"><i class="bi bi-geo-alt"></i>${window.S2J.escapeHTML(job.job_location)}</span>
                <span class="job-meta-item"><i class="bi bi-cash-stack"></i>${window.S2J.escapeHTML(job.salary_range)}</span>
                <span class="job-meta-item"><i class="bi bi-tag"></i>${window.S2J.escapeHTML(job.category)}</span>
              </div>

              <div class="d-flex flex-wrap gap-1">${matchedPreview}${missingPreview}</div>

              <div class="mt-auto pt-2 border-top d-flex flex-wrap gap-2 justify-content-between align-items-center">
                <small class="text-muted-custom">${matched.length}/${job.required_skills.length} required skills matched</small>
                <div class="d-flex gap-2">
                  <a href="skill-gap.html" class="btn btn-soft-purple btn-sm analyze-gap-link" data-job-id="${window.S2J.escapeHTML(job.job_id)}">
                    Skill Gap
                  </a>
                  <a href="recommendations.html" class="btn btn-soft-primary btn-sm">
                    Details
                  </a>
                </div>
              </div>
            </article>
          </div>`;
      })
      .join('');

    // Store selected job ID so skill-gap.html can open directly to that role
    grid.querySelectorAll('.analyze-gap-link').forEach((link) => {
      link.addEventListener('click', () => {
        const jobId = link.getAttribute('data-job-id');
        if (jobId) {
          localStorage.setItem(window.S2J.STORAGE_KEYS.SELECTED_ROLE_GAP, jobId);
        }
      });
    });
  }

  /* ---------- 7. Main Init ---------- */

  async function initDashboard() {
    const profile = window.S2J.getCandidateProfile();
    const candidateSkills = Array.isArray(profile.technicalSkills) ? profile.technicalSkills : [];
    const testHistory = window.S2J.getStoredJSON(window.S2J.STORAGE_KEYS.TEST_HISTORY, []);

    renderBanner(profile);
    renderRecentActivities();

    try {
      const response = await window.API.recommendations.getForCandidate(candidateSkills);
      const recommendations = response.recommendations || [];
      const targetRec = pickTargetRecommendation(recommendations, profile.targetRole);

      renderKpis(recommendations, targetRec, testHistory);
      renderJobMatchChart(recommendations);
      renderMockTestChart(testHistory);
      renderSkillSnapshot(targetRec);
      renderTopJobs(recommendations);
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
      window.S2J.showToast(err.message || 'Unable to load dashboard demo data.', 'danger');
    }
  }

  document.addEventListener('DOMContentLoaded', initDashboard);
})();
