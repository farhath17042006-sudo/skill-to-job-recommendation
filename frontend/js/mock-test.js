/* ==========================================================================
   Skill2Job AI — Role-Based Mock Test Logic (mock-test.js)
   --------------------------------------------------------------------------
   PURPOSE:
   Powers mock-test.html using sample questions from window.API.mockTests:
   - Reads optional `?role=...` query param or lets user pick a role track
   - Displays a pre-test instruction screen with topics & timer details
   - Runs a timed MCQ exam (4 options A-D, Next/Previous, jump palette)
   - Live countdown timer with warning (<= 2:00) and danger (<= 1:00) states
   - Auto-submits cleanly when countdown reaches 00:00
   - Computes overall and topic-wise performance (strong vs. weak topics)
   - Saves results to `s2j_latest_test_result` and `s2j_mock_test_history`
   - Redirects to `results.html` after submission

   IMPORTANT:
   Sample questions & scores are Demo Mode practice data. Mock Test Scores
   are kept strictly separate from Job Match Scores.
   ========================================================================== */

(function () {
  'use strict';

  const OPTION_LETTERS = ['A', 'B', 'C', 'D'];
  const WARNING_SECONDS = 120; // Amber warning at <= 2:00
  const DANGER_SECONDS = 60;   // Red danger at <= 1:00

  const ROLE_ICONS = {
    'Python Developer': { icon: 'bi-terminal', color: 'stat-icon-blue', desc: 'Python, OOP, SQL, DSA, Flask, REST API' },
    'Data Analyst': { icon: 'bi-graph-up-arrow', color: 'stat-icon-purple', desc: 'SQL, Pandas, Excel, Statistics, Charts' },
    'Web Developer': { icon: 'bi-code-slash', color: 'stat-icon-green', desc: 'HTML5, CSS3, JavaScript, Bootstrap, RWD' },
    'Junior ML Engineer': { icon: 'bi-cpu', color: 'stat-icon-amber', desc: 'TF-IDF, ML, NLP, Scikit-learn, Pandas' }
  };

  // Runtime state
  let availableRoles = [];
  let selectedRole = 'Python Developer';
  let testQuestions = [];
  let durationMinutes = 10;
  let userAnswers = []; // Stores selected option index (0-3) or null
  let currentIndex = 0;
  let remainingSeconds = 600;
  let timerIntervalId = null;
  let testStartedAtMs = 0;
  let hasSubmitted = false;
  let submitModalInstance = null;

  /* ---------- 1. Role Selection Helpers ---------- */

  function resolveInitialRole(roles, profile) {
    const params = new URLSearchParams(window.location.search);
    const urlRole = params.get('role');
    if (urlRole) {
      const match = roles.find((r) => r.toLowerCase() === urlRole.trim().toLowerCase());
      if (match) return match;
    }

    const profileRole = String(profile?.targetRole || '').trim().toLowerCase();
    const matchedProfileRole = roles.find((r) => r.toLowerCase() === profileRole);
    if (matchedProfileRole) return matchedProfileRole;

    return roles[0] || 'Python Developer';
  }

  function renderRoleTracks() {
    const grid = document.getElementById('roleTrackGrid');
    if (!grid) return;

    grid.innerHTML = availableRoles
      .map((role) => {
        const meta = ROLE_ICONS[role] || { icon: 'bi-journal-code', color: 'stat-icon-blue', desc: 'Sample role-based MCQs' };
        const isSelected = role === selectedRole;
        const safeRole = window.S2J.escapeHTML(role);

        return `
          <div class="col-sm-6">
            <button
              type="button"
              class="mcq-option h-100 align-items-start ${isSelected ? 'selected' : ''}"
              data-role="${safeRole}"
              role="radio"
              aria-checked="${isSelected}"
            >
              <span class="stat-icon ${meta.color}" style="width: 40px; height: 40px; font-size: 1.05rem;">
                <i class="bi ${meta.icon}"></i>
              </span>
              <span class="d-block">
                <span class="fw-bold d-block text-dark">${safeRole}</span>
                <small class="text-muted-custom fw-normal">${window.S2J.escapeHTML(meta.desc)}</small>
              </span>
            </button>
          </div>`;
      })
      .join('');
  }

  async function selectRoleTrack(role) {
    selectedRole = role;
    document.getElementById('selectedRoleBadge').textContent = role;
    renderRoleTracks();

    // Update URL query cleanly without reloading
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('role', role);
      window.history.replaceState({}, '', url.toString());
    } catch (err) {
      console.warn('Could not update role URL param:', err);
    }

    // Load preview metadata for selected track
    try {
      const data = await window.API.mockTests.getQuestions(role);
      testQuestions = Array.isArray(data.questions) ? data.questions : [];
      durationMinutes = Number(data.duration_minutes) || 10;

      document.getElementById('previewQuestionCount').textContent = String(testQuestions.length);
      document.getElementById('previewDuration').textContent = `${durationMinutes}m`;

      const uniqueTopics = Array.from(new Set(testQuestions.map((q) => q.topic)));
      document.getElementById('previewTopicsList').innerHTML = uniqueTopics
        .map((t) => `<span class="skill-tag skill-tag-primary">${window.S2J.escapeHTML(t)}</span>`)
        .join('');
    } catch (err) {
      console.error('Failed to preview role questions:', err);
      window.S2J.showToast('Could not load sample questions for this track.', 'danger');
    }
  }

  /* ---------- 2. Countdown Timer (Warning & Danger States) ---------- */

  function formatMMSS(totalSeconds) {
    const safe = Math.max(0, totalSeconds);
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function updateTimerUI() {
    const pill = document.getElementById('topbarTimerPill');
    const display = document.getElementById('timerDisplay');
    const statusText = document.getElementById('timerStatusText');
    if (!pill || !display) return;

    display.textContent = formatMMSS(remainingSeconds);
    pill.classList.remove('timer-warning', 'timer-danger');

    if (remainingSeconds <= DANGER_SECONDS) {
      pill.classList.add('timer-danger');
      if (statusText) {
        statusText.textContent = 'Less than 1 min left!';
        statusText.className = 'small fw-bold text-danger d-none d-sm-inline';
      }
    } else if (remainingSeconds <= WARNING_SECONDS) {
      pill.classList.add('timer-warning');
      if (statusText) {
        statusText.textContent = '2 minutes remaining';
        statusText.className = 'small fw-semibold text-warning d-none d-sm-inline';
      }
    } else if (statusText) {
      statusText.textContent = 'Time remaining';
      statusText.className = 'small fw-semibold text-muted-custom d-none d-sm-inline';
    }
  }

  function startTimer() {
    stopTimer();
    remainingSeconds = durationMinutes * 60;
    testStartedAtMs = Date.now();
    document.getElementById('topbarTimerPill')?.classList.remove('d-none');
    updateTimerUI();

    timerIntervalId = setInterval(() => {
      remainingSeconds -= 1;
      updateTimerUI();

      if (remainingSeconds <= 0) {
        stopTimer();
        window.S2J.showToast('Time is up! Auto-submitting your mock test...', 'warning');
        submitTest(true);
      }
    }, 1000);
  }

  function stopTimer() {
    if (timerIntervalId !== null) {
      clearInterval(timerIntervalId);
      timerIntervalId = null;
    }
  }

  /* ---------- 3. Active Test Rendering ---------- */

  function getAnsweredCount() {
    return userAnswers.filter((ans) => ans !== null).length;
  }

  function renderPalette() {
    const palette = document.getElementById('questionPalette');
    if (!palette) return;

    palette.innerHTML = testQuestions
      .map((_, idx) => {
        const classes = ['question-dot'];
        if (userAnswers[idx] !== null) classes.push('answered');
        if (idx === currentIndex) classes.push('current');
        return `
          <button
            type="button"
            class="${classes.join(' ')}"
            data-jump-index="${idx}"
            aria-label="Go to question ${idx + 1}${userAnswers[idx] !== null ? ' (answered)' : ' (unanswered)'}"
            aria-current="${idx === currentIndex ? 'true' : 'false'}"
          >
            ${idx + 1}
          </button>`;
      })
      .join('');
  }

  function renderCurrentQuestion() {
    const q = testQuestions[currentIndex];
    if (!q) return;

    const total = testQuestions.length;
    const answeredCount = getAnsweredCount();
    const pct = total ? Math.round((answeredCount / total) * 100) : 0;

    document.getElementById('answeredCounter').textContent = `${answeredCount} / ${total} answered`;
    const progressBar = document.getElementById('testProgressBar');
    if (progressBar) {
      progressBar.style.width = `${pct}%`;
      progressBar.parentElement?.setAttribute('aria-valuenow', String(pct));
    }

    document.getElementById('questionNumberLabel').textContent = `Question ${currentIndex + 1} of ${total}`;
    document.getElementById('questionTopicBadge').textContent = q.topic;
    document.getElementById('questionText').textContent = q.question;

    // Render exactly 4 options (A-D)
    const optionsEl = document.getElementById('optionsContainer');
    const selectedOpt = userAnswers[currentIndex];
    optionsEl.innerHTML = q.options.slice(0, 4)
      .map((optText, optIdx) => {
        const isSelected = selectedOpt === optIdx;
        return `
          <button
            type="button"
            class="mcq-option ${isSelected ? 'selected' : ''}"
            data-option-index="${optIdx}"
            aria-pressed="${isSelected}"
          >
            <span class="mcq-letter">${OPTION_LETTERS[optIdx]}</span>
            <span>${window.S2J.escapeHTML(optText)}</span>
          </button>`;
      })
      .join('');

    // Navigation button states
    document.getElementById('prevQuestionBtn').disabled = currentIndex === 0;
    document.getElementById('clearAnswerBtn').disabled = selectedOpt === null;

    const nextBtn = document.getElementById('nextQuestionBtn');
    if (currentIndex === total - 1) {
      nextBtn.innerHTML = '<i class="bi bi-check2-circle"></i> Review &amp; Submit';
    } else {
      nextBtn.innerHTML = 'Next <i class="bi bi-arrow-right"></i>';
    }

    renderPalette();
  }

  /* ---------- 4. Start Test ---------- */

  async function startMockTest() {
    if (!testQuestions.length) {
      await selectRoleTrack(selectedRole);
    }
    if (!testQuestions.length) {
      window.S2J.showToast('No questions available for this role.', 'danger');
      return;
    }

    hasSubmitted = false;
    currentIndex = 0;
    userAnswers = new Array(testQuestions.length).fill(null);

    document.getElementById('activeRoleBadge').textContent = selectedRole;
    document.getElementById('preTestScreen').classList.add('d-none');
    document.getElementById('activeTestScreen').classList.remove('d-none');

    renderCurrentQuestion();
    startTimer();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------- 5. Scoring & Submission ---------- */

  function calculateResults(timedOut) {
    let correctCount = 0;
    let incorrectCount = 0;
    let unansweredCount = 0;
    const topicMap = new Map();

    const reviewItems = testQuestions.map((q, idx) => {
      const selectedIndex = userAnswers[idx];
      const isUnanswered = selectedIndex === null;
      const isCorrect = !isUnanswered && selectedIndex === q.answerIndex;

      if (isUnanswered) unansweredCount++;
      else if (isCorrect) correctCount++;
      else incorrectCount++;

      if (!topicMap.has(q.topic)) {
        topicMap.set(q.topic, { topic: q.topic, total: 0, correct: 0, incorrect: 0, unanswered: 0 });
      }
      const bucket = topicMap.get(q.topic);
      bucket.total++;
      if (isUnanswered) bucket.unanswered++;
      else if (isCorrect) bucket.correct++;
      else bucket.incorrect++;

      return {
        id: q.id,
        topic: q.topic,
        question: q.question,
        options: q.options.slice(0, 4),
        selectedIndex,
        answerIndex: q.answerIndex,
        isCorrect,
        isUnanswered,
        explanation: q.explanation || ''
      };
    });

    const totalQuestions = testQuestions.length || 1;
    const percentage = Math.round((correctCount / totalQuestions) * 100);

    const topicBreakdown = Array.from(topicMap.values()).map((t) => ({
      ...t,
      percentage: Math.round((t.correct / (t.total || 1)) * 100)
    }));

    const strongTopics = topicBreakdown.filter((t) => t.percentage >= 70).map((t) => t.topic);
    const weakTopics = topicBreakdown.filter((t) => t.percentage < 70).map((t) => t.topic);

    const elapsedSeconds = Math.min(
      durationMinutes * 60,
      Math.max(1, Math.round((Date.now() - testStartedAtMs) / 1000))
    );

    return {
      attemptId: `ATT-${Date.now()}`,
      role: selectedRole,
      submittedAt: new Date().toISOString(),
      timedOut: Boolean(timedOut),
      durationMinutes,
      timeSpentSeconds: timedOut ? durationMinutes * 60 : elapsedSeconds,
      totalQuestions: testQuestions.length,
      answeredCount: testQuestions.length - unansweredCount,
      unansweredCount,
      correctCount,
      incorrectCount,
      percentage,
      topicBreakdown,
      strongTopics,
      weakTopics,
      reviewItems,
      isDemoData: true
    };
  }

  function openSubmitConfirmation() {
    if (hasSubmitted) return;
    const unanswered = testQuestions.length - getAnsweredCount();
    const summaryEl = document.getElementById('submitModalSummary');
    if (summaryEl) {
      summaryEl.innerHTML = unanswered > 0
        ? `You have answered <strong>${getAnsweredCount()} of ${testQuestions.length}</strong> questions. <strong>${unanswered} question${unanswered === 1 ? '' : 's'} remain unanswered</strong> and will count as incorrect.`
        : `Awesome! You have answered all <strong>${testQuestions.length}</strong> questions. Ready to view your score and topic breakdown?`;
    }

    if (!submitModalInstance && window.bootstrap?.Modal) {
      submitModalInstance = new window.bootstrap.Modal(document.getElementById('submitConfirmModal'));
    }
    submitModalInstance?.show();
  }

  async function submitTest(timedOut = false) {
    if (hasSubmitted) return;
    hasSubmitted = true;
    stopTimer();
    submitModalInstance?.hide();

    const result = calculateResults(timedOut);

    // Save detailed latest result (`s2j_latest_test_result`)
    window.S2J.setStoredJSON(window.S2J.STORAGE_KEYS.LATEST_RESULT, result);

    // Prepend summary to history (`s2j_mock_test_history`) — used by dashboard.js
    const history = window.S2J.getStoredJSON(window.S2J.STORAGE_KEYS.TEST_HISTORY, []);
    history.unshift({
      attemptId: result.attemptId,
      role: result.role,
      percentage: result.percentage,
      correctCount: result.correctCount,
      incorrectCount: result.incorrectCount,
      unansweredCount: result.unansweredCount,
      totalQuestions: result.totalQuestions,
      timedOut: result.timedOut,
      submittedAt: result.submittedAt
    });
    window.S2J.setStoredJSON(window.S2J.STORAGE_KEYS.TEST_HISTORY, history.slice(0, 20));

    // Log local activity
    window.S2J.logActivity(
      'bi-clipboard2-check',
      'stat-icon-purple',
      `Completed ${result.role} mock test (${result.percentage}% — ${result.correctCount}/${result.totalQuestions})${timedOut ? ' [Auto-submitted]' : ''}.`
    );

    // Notify API layer stub (ready for future Flask endpoint)
    try {
      if (window.API?.mockTests?.submit) {
        await window.API.mockTests.submit(result);
      }
    } catch (err) {
      console.warn('Demo submit API stub error:', err);
    }

    window.S2J.showToast(
      timedOut
        ? 'Time expired — test auto-submitted! Opening results...'
        : 'Mock test submitted! Opening results...',
      timedOut ? 'warning' : 'success'
    );

    setTimeout(() => {
      window.location.href = 'results.html';
    }, 650);
  }

  /* ---------- 6. Event Binding & Initialization ---------- */

  function bindEvents() {
    // Role selection on pre-test screen
    document.getElementById('roleTrackGrid')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-role]');
      if (!btn) return;
      selectRoleTrack(btn.getAttribute('data-role'));
    });

    // Start test
    document.getElementById('startTestBtn')?.addEventListener('click', startMockTest);

    // Option selection (delegated)
    document.getElementById('optionsContainer')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-option-index]');
      if (!btn || hasSubmitted) return;
      userAnswers[currentIndex] = Number(btn.getAttribute('data-option-index'));
      renderCurrentQuestion();
    });

    // Prev / Next / Clear navigation
    document.getElementById('prevQuestionBtn')?.addEventListener('click', () => {
      if (currentIndex > 0) {
        currentIndex--;
        renderCurrentQuestion();
      }
    });

    document.getElementById('nextQuestionBtn')?.addEventListener('click', () => {
      if (currentIndex < testQuestions.length - 1) {
        currentIndex++;
        renderCurrentQuestion();
      } else {
        openSubmitConfirmation();
      }
    });

    document.getElementById('clearAnswerBtn')?.addEventListener('click', () => {
      userAnswers[currentIndex] = null;
      renderCurrentQuestion();
    });

    // Question jump palette
    document.getElementById('questionPalette')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-jump-index]');
      if (!btn) return;
      const target = Number(btn.getAttribute('data-jump-index'));
      if (Number.isInteger(target) && target >= 0 && target < testQuestions.length) {
        currentIndex = target;
        renderCurrentQuestion();
      }
    });

    // Submit confirmation triggers
    document.getElementById('openSubmitModalBtn')?.addEventListener('click', openSubmitConfirmation);
    document.getElementById('sidebarSubmitBtn')?.addEventListener('click', openSubmitConfirmation);
    document.getElementById('confirmSubmitBtn')?.addEventListener('click', () => submitTest(false));
  }

  async function initMockTestPage() {
    if (!document.getElementById('mockTestApp')) return;

    bindEvents();

    try {
      const response = await window.API.mockTests.getRoles();
      availableRoles = Array.isArray(response.roles) ? response.roles : [];
      if (!availableRoles.length) {
        window.S2J.showToast('No sample mock tests found in api.js.', 'danger');
        return;
      }

      const profile = window.S2J.getCandidateProfile();
      selectedRole = resolveInitialRole(availableRoles, profile);
      await selectRoleTrack(selectedRole);
    } catch (err) {
      console.error('Failed to initialize mock test page:', err);
      window.S2J.showToast(err.message || 'Could not load mock test tracks.', 'danger');
    }
  }

  document.addEventListener('DOMContentLoaded', initMockTestPage);
})();
