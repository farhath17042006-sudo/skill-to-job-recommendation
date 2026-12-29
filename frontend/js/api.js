/* ==========================================================================
   Skill2Job AI — Flask API Integration Layer (api.js)
   --------------------------------------------------------------------------
   PURPOSE:
   Keeps all backend communication in one clean place so the UI pages never
   hardcode URLs or fetch logic.

   IMPORTANT:
   - Right now, USE_DEMO_DATA is set to `true` because the Python Flask
     backend and trained ML model (TF-IDF + Cosine Similarity) are not
     connected yet.
   - All sample jobs, matching scores, and mock tests below are DEMO DATA
     for frontend development only — NOT real ML predictions.
   - Field names match your team's Excel dataset schema:
     Jobs: job_id, job_title, company_name, job_description, required_skills,
           preferred_skills, required_education, experience_required,
           job_location, job_type, salary_range, application_url
     Recommendations: recommendation_id, user_id, job_id,
                      predicted_job_role, matching_score
     Skill Gap: gap_id, user_id, job_id, candidate_skills, required_skills,
                matched_skills, missing_skills, skill_match_percentage
   ========================================================================== */

(function (window) {
  'use strict';

  /**
   * Centralized API configuration.
   * When the Flask backend is ready, set USE_DEMO_DATA to false and update
   * BASE_URL if Flask runs on a different host/port.
   */
  const API_CONFIG = {
    BASE_URL: 'http://127.0.0.1:5000/api',
    USE_DEMO_DATA: true,
    TIMEOUT_MS: 10000
  };

  /**
   * Reusable HTTP fetch wrapper with JSON handling, timeout protection,
   * auth token support, and consistent error messages.
   *
   * @param {string} endpoint - Relative API path, e.g. '/jobs'
   * @param {object} options  - Fetch options (method, body, headers)
   * @returns {Promise<any>}  - Parsed JSON response
   */
  async function apiRequest(endpoint, options = {}) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), API_CONFIG.TIMEOUT_MS);

    const token = localStorage.getItem('s2j_auth_token');
    const headers = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    };

    const config = {
      method: options.method || 'GET',
      headers,
      signal: controller.signal
    };

    if (options.body !== undefined) {
      config.body = JSON.stringify(options.body);
    }

    try {
      const response = await fetch(`${API_CONFIG.BASE_URL}${endpoint}`, config);
      clearTimeout(timeoutId);

      // Parse JSON safely (some error responses may be plain text)
      const contentType = response.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? await response.json()
        : await response.text();

      if (!response.ok) {
        const message =
          (data && typeof data === 'object' && (data.error || data.message)) ||
          `Request failed with status ${response.status}`;
        const err = new Error(message);
        err.status = response.status;
        err.payload = data;
        throw err;
      }

      return data;
    } catch (error) {
      clearTimeout(timeoutId);
      if (error.name === 'AbortError') {
        throw new Error('Request timed out. Please check if the Flask server is running.');
      }
      throw error;
    }
  }

  /* ------------------------------------------------------------------------
     SAMPLE / DEMO DATA (Clearly labeled — NOT real ML predictions)
     Matches the column structure of Skill_To_Job_Recommendation_Dataset.xlsx
     ------------------------------------------------------------------------ */
  const DEMO_JOBS = [
    {
      job_id: 'JOB-101',
      job_title: 'Python Developer',
      category: 'Software Development',
      company_name: 'Infosys Digital Lab',
      job_description:
        'Build clean backend services, REST APIs, and data automation scripts using Python, Flask, and relational databases.',
      required_skills: ['Python', 'OOP', 'SQL', 'Flask', 'Git', 'REST API'],
      preferred_skills: ['Docker', 'Unit Testing', 'Linux'],
      required_education: 'B.Tech / B.E. / MCA in CS or IT',
      experience_required: '0–2 Years (Fresher Friendly)',
      job_location: 'Bengaluru, India',
      job_type: 'Full-Time',
      salary_range: '₹4.5L – ₹7.5L / yr',
      application_url: '#'
    },
    {
      job_id: 'JOB-102',
      job_title: 'Data Analyst',
      category: 'Data & Analytics',
      company_name: 'TCS Analytics Studio',
      job_description:
        'Clean business datasets, write analytical SQL queries, create dashboards, and communicate actionable insights to product teams.',
      required_skills: ['Python', 'SQL', 'Excel', 'Statistics', 'Power BI', 'Data Visualization'],
      preferred_skills: ['Pandas', 'Tableau', 'Communication'],
      required_education: 'B.Sc / B.Tech / BCA in CS, Stats, or Math',
      experience_required: '0–2 Years',
      job_location: 'Chennai, India',
      job_type: 'Full-Time',
      salary_range: '₹4.0L – ₹7.0L / yr',
      application_url: '#'
    },
    {
      job_id: 'JOB-103',
      job_title: 'Web Developer',
      category: 'Web & UI',
      company_name: 'Zoho Corp',
      job_description:
        'Design and build responsive, accessible web interfaces using semantic HTML5, modern CSS3, JavaScript, and REST APIs.',
      required_skills: ['HTML', 'CSS', 'JavaScript', 'Bootstrap', 'Responsive Design', 'Git'],
      preferred_skills: ['REST API', 'Accessibility', 'Figma'],
      required_education: 'Any CS / IT Degree',
      experience_required: '0–2 Years',
      job_location: 'Chennai / Hybrid',
      job_type: 'Full-Time',
      salary_range: '₹5.0L – ₹8.5L / yr',
      application_url: '#'
    },
    {
      job_id: 'JOB-104',
      job_title: 'Junior ML Engineer',
      category: 'AI & Machine Learning',
      company_name: 'Freshworks AI Team',
      job_description:
        'Prepare text and tabular datasets, implement TF-IDF and supervised ML baselines with Scikit-learn, and evaluate models cleanly.',
      required_skills: ['Python', 'Machine Learning', 'Scikit-learn', 'Pandas', 'NumPy', 'SQL'],
      preferred_skills: ['NLP', 'TF-IDF', 'Flask', 'Statistics'],
      required_education: 'B.Tech / M.Sc in CS, AI, or Data Science',
      experience_required: '0–2 Years',
      job_location: 'Hyderabad, India',
      job_type: 'Full-Time',
      salary_range: '₹6.0L – ₹10.0L / yr',
      application_url: '#'
    },
    {
      job_id: 'JOB-105',
      job_title: 'Full Stack Developer',
      category: 'Web & UI',
      company_name: 'Wipro Cloud Apps',
      job_description:
        'Deliver end-to-end web modules combining responsive Bootstrap UIs with Flask/Python REST APIs and SQL databases.',
      required_skills: ['HTML', 'CSS', 'JavaScript', 'Python', 'Flask', 'SQL'],
      preferred_skills: ['Git', 'REST API', 'Problem Solving'],
      required_education: 'B.Tech / B.E. / MCA',
      experience_required: '1–3 Years',
      job_location: 'Pune / Remote',
      job_type: 'Full-Time',
      salary_range: '₹5.5L – ₹9.5L / yr',
      application_url: '#'
    },
    {
      job_id: 'JOB-106',
      job_title: 'Business Intelligence Associate',
      category: 'Data & Analytics',
      company_name: 'Deloitte Insights India',
      job_description:
        'Support enterprise reporting pipelines, KPI dashboards, and executive presentations using SQL, Excel, and Power BI.',
      required_skills: ['SQL', 'Excel', 'Power BI', 'Tableau', 'Statistics', 'Communication'],
      preferred_skills: ['Python', 'Data Visualization', 'Problem Solving'],
      required_education: 'B.Com / B.Sc / B.Tech',
      experience_required: '0–2 Years',
      job_location: 'Bengaluru, India',
      job_type: 'Hybrid',
      salary_range: '₹4.8L – ₹7.8L / yr',
      application_url: '#'
    },
    {
      job_id: 'JOB-107',
      job_title: 'Backend API Intern',
      category: 'Software Development',
      company_name: 'Razorpay Campus Labs',
      job_description:
        'Assist senior engineers in building RESTful microservices, writing database queries, and improving automated API tests.',
      required_skills: ['Python', 'SQL', 'REST API', 'Git', 'Data Structures'],
      preferred_skills: ['Flask', 'Docker', 'Unit Testing'],
      required_education: 'Pursuing B.Tech / MCA (Final Year)',
      experience_required: 'Internship (0 Years)',
      job_location: 'Bengaluru, India',
      job_type: 'Internship',
      salary_range: '₹25K – ₹35K / month',
      application_url: '#'
    },
    {
      job_id: 'JOB-108',
      job_title: 'NLP Research Trainee',
      category: 'AI & Machine Learning',
      company_name: 'Krutrim Language Labs',
      job_description:
        'Explore text preprocessing, TF-IDF feature extraction, cosine similarity ranking, and evaluation metrics for Indian-language apps.',
      required_skills: ['Python', 'NLP', 'TF-IDF', 'Scikit-learn', 'Statistics', 'Pandas'],
      preferred_skills: ['Machine Learning', 'NumPy', 'Git'],
      required_education: 'B.Tech / M.Sc in CS or Data Science',
      experience_required: '0–1 Year',
      job_location: 'Remote (India)',
      job_type: 'Full-Time',
      salary_range: '₹5.5L – ₹9.0L / yr',
      application_url: '#'
    }
  ];

  const DEMO_LEARNING_RESOURCES = {
    Python: { level: 'Core', duration: '3 weeks', tip: 'Practice functions, list comprehensions, and mini CLI projects.' },
    OOP: { level: 'Core', duration: '1.5 weeks', tip: 'Build a Library or Student class hierarchy with inheritance.' },
    SQL: { level: 'Core', duration: '2 weeks', tip: 'Master SELECT, JOIN, GROUP BY, and subqueries on sample tables.' },
    Flask: { level: 'Intermediate', duration: '2 weeks', tip: 'Create a CRUD REST API connected to SQLite returning JSON.' },
    Git: { level: 'Essential', duration: '4 days', tip: 'Practice branching, pull requests, diffs, and resolving merge conflicts.' },
    'REST API': { level: 'Core', duration: '1 week', tip: 'Learn HTTP methods, status codes (200/201/400/404), and JSON payloads.' },
    Docker: { level: 'Bonus', duration: '1.5 weeks', tip: 'Containerize a simple Flask app with a Dockerfile.' },
    HTML: { level: 'Core', duration: '1 week', tip: 'Focus on semantic tags, accessible forms, and clean structure.' },
    CSS: { level: 'Core', duration: '1.5 weeks', tip: 'Practice Flexbox, CSS Grid, custom properties, and responsive layouts.' },
    JavaScript: { level: 'Core', duration: '3 weeks', tip: 'Master DOM manipulation, arrays, async/await, and fetch API.' },
    Bootstrap: { level: 'Essential', duration: '5 days', tip: 'Use Bootstrap grid, cards, modals, and utility classes cleanly.' },
    'Responsive Design': { level: 'Core', duration: '1 week', tip: 'Design mobile-first breakpoints and test on phone viewports.' },
    Excel: { level: 'Core', duration: '1 week', tip: 'Practice PivotTables, VLOOKUP/XLOOKUP, and conditional formatting.' },
    Statistics: { level: 'Core', duration: '2 weeks', tip: 'Review mean/median, variance, probability, and correlation.' },
    'Power BI': { level: 'Intermediate', duration: '2 weeks', tip: 'Build an interactive sales/job-market dashboard from Excel data.' },
    Tableau: { level: 'Intermediate', duration: '2 weeks', tip: 'Create visual stories with filters, calculated fields, and KPIs.' },
    'Data Visualization': { level: 'Core', duration: '1 week', tip: 'Choose the right chart type and label axes cleanly.' },
    Pandas: { level: 'Core', duration: '1.5 weeks', tip: 'Practice DataFrames, cleaning nulls, groupby, and merges.' },
    NumPy: { level: 'Core', duration: '1 week', tip: 'Learn vectorized arrays, slicing, and basic linear algebra.' },
    'Scikit-learn': { level: 'Intermediate', duration: '2 weeks', tip: 'Implement train/test split, TF-IDF vectorizer, and evaluation metrics.' },
    'Machine Learning': { level: 'Intermediate', duration: '4 weeks', tip: 'Understand supervised vs unsupervised workflows and overfitting.' },
    NLP: { level: 'Intermediate', duration: '2.5 weeks', tip: 'Learn tokenization, stop-word removal, TF-IDF, and cosine similarity.' },
    'TF-IDF': { level: 'Project Focus', duration: '4 days', tip: 'Compare skill vectors using TfidfVectorizer and cosine_similarity.' },
    'Data Structures': { level: 'Core', duration: '4 weeks', tip: 'Practice arrays, hash maps, stacks, queues, and basic sorting.' },
    Communication: { level: 'Soft Skill', duration: 'Ongoing', tip: 'Explain technical projects clearly in 2-minute summaries.' }
  };

  /**
   * Role-based demo mock test bank matching README example tracks.
   * Each question has 4 options, 0-based `answerIndex`, and a `topic` label.
   */
  const DEMO_MOCK_TESTS = {
    'Python Developer': [
      {
        id: 'PY-1',
        topic: 'Python',
        question: 'Which data structure in Python stores unique, unordered elements?',
        options: ['List', 'Tuple', 'Set', 'Dictionary keys with duplicates'],
        answerIndex: 2,
        explanation: 'A Python set automatically removes duplicate entries and is unordered.'
      },
      {
        id: 'PY-2',
        topic: 'OOP',
        question: 'What is the purpose of the `__init__` method in a Python class?',
        options: [
          'To delete an object from memory',
          'To initialize a newly created object’s attributes',
          'To import external modules',
          'To handle syntax errors automatically'
        ],
        answerIndex: 1,
        explanation: '`__init__` runs when an instance is created and sets up its initial attributes.'
      },
      {
        id: 'PY-3',
        topic: 'SQL',
        question: 'Which SQL clause filters grouped records after aggregation?',
        options: ['WHERE', 'ORDER BY', 'HAVING', 'DISTINCT'],
        answerIndex: 2,
        explanation: '`HAVING` filters results produced by `GROUP BY`, while `WHERE` filters rows before grouping.'
      },
      {
        id: 'PY-4',
        topic: 'Data Structures',
        question: 'Which data structure follows the LIFO (Last In, First Out) principle?',
        options: ['Queue', 'Stack', 'Linked List', 'Binary Heap'],
        answerIndex: 1,
        explanation: 'A stack pushes and pops items from the same end, so the last item added comes out first.'
      },
      {
        id: 'PY-5',
        topic: 'Flask',
        question: 'In Flask, which decorator binds a URL path to a Python view function?',
        options: ['@app.bind()', '@app.route()', '@app.path()', '@app.url()'],
        answerIndex: 1,
        explanation: '`@app.route("/example")` registers a URL endpoint with Flask.'
      },
      {
        id: 'PY-6',
        topic: 'REST API',
        question: 'Which HTTP status code indicates that a new resource was successfully created?',
        options: ['200 OK', '201 Created', '302 Found', '404 Not Found'],
        answerIndex: 1,
        explanation: 'Status code `201 Created` is the standard response when a POST request creates a resource.'
      }
    ],
    'Data Analyst': [
      {
        id: 'DA-1',
        topic: 'SQL',
        question: 'Which JOIN returns all rows from the left table and matched rows from the right table?',
        options: ['INNER JOIN', 'LEFT JOIN', 'RIGHT JOIN', 'CROSS JOIN'],
        answerIndex: 1,
        explanation: '`LEFT JOIN` keeps every record from the left table and uses NULL where no right match exists.'
      },
      {
        id: 'DA-2',
        topic: 'Python',
        question: 'In Pandas, which method displays the first 5 rows of a DataFrame?',
        options: ['df.top()', 'df.first()', 'df.head()', 'df.sample()'],
        answerIndex: 2,
        explanation: '`df.head()` returns the top 5 rows by default.'
      },
      {
        id: 'DA-3',
        topic: 'Excel',
        question: 'Which Excel tool quickly summarizes large tables by dragging rows, columns, and values?',
        options: ['Freeze Panes', 'PivotTable', 'Data Validation', 'Text to Columns'],
        answerIndex: 1,
        explanation: 'PivotTables let analysts group, sum, average, and filter large datasets interactively.'
      },
      {
        id: 'DA-4',
        topic: 'Statistics',
        question: 'Which measure of central tendency is least affected by extreme outliers?',
        options: ['Mean', 'Median', 'Range', 'Variance'],
        answerIndex: 1,
        explanation: 'The median depends on the middle position rather than the magnitude of extreme values.'
      },
      {
        id: 'DA-5',
        topic: 'Data Visualization',
        question: 'Which chart is best suited to show trends over continuous time?',
        options: ['Pie chart', 'Line chart', 'Stacked Venn diagram', 'Histogram'],
        answerIndex: 1,
        explanation: 'Line charts clearly highlight upward, downward, and seasonal changes across time.'
      },
      {
        id: 'DA-6',
        topic: 'Statistics',
        question: 'What does a correlation coefficient close to 0 indicate?',
        options: [
          'Strong positive linear relationship',
          'Strong negative linear relationship',
          'Little to no linear relationship',
          'Guaranteed causation'
        ],
        answerIndex: 2,
        explanation: 'A correlation near 0 means there is almost no linear relationship between the two variables.'
      }
    ],
    'Web Developer': [
      {
        id: 'WD-1',
        topic: 'HTML',
        question: 'Which HTML5 element represents the main navigation links of a page?',
        options: ['<section>', '<nav>', '<aside>', '<header-links>'],
        answerIndex: 1,
        explanation: '`<nav>` is the semantic HTML5 tag reserved for primary navigation links.'
      },
      {
        id: 'WD-2',
        topic: 'CSS',
        question: 'Which CSS property turns a container into a Flexbox layout?',
        options: ['position: flex;', 'display: flex;', 'layout: flexbox;', 'align-items: flex;'],
        answerIndex: 1,
        explanation: '`display: flex;` enables Flexbox positioning for direct child elements.'
      },
      {
        id: 'WD-3',
        topic: 'JavaScript',
        question: 'Which method converts a JavaScript object into a JSON string for localStorage?',
        options: ['JSON.parse()', 'JSON.stringify()', 'Object.toJSON()', 'JSON.encode()'],
        answerIndex: 1,
        explanation: '`JSON.stringify()` serializes an object into a JSON string before storing it.'
      },
      {
        id: 'WD-4',
        topic: 'Bootstrap',
        question: 'How many equal-width columns make up a standard Bootstrap 5 grid row?',
        options: ['8', '10', '12', '16'],
        answerIndex: 2,
        explanation: 'Bootstrap uses a responsive 12-column grid system.'
      },
      {
        id: 'WD-5',
        topic: 'JavaScript',
        question: 'Which keyword declares a block-scoped variable whose binding cannot be reassigned?',
        options: ['var', 'let', 'const', 'static'],
        answerIndex: 2,
        explanation: '`const` prevents reassignment of the variable binding within its block scope.'
      },
      {
        id: 'WD-6',
        topic: 'Responsive Design',
        question: 'Which CSS feature applies styles only when the viewport matches a specific width?',
        options: ['Keyframes', 'Media queries', 'Pseudo-elements', 'Z-index layers'],
        answerIndex: 1,
        explanation: 'CSS `@media` queries adapt layouts to phones, tablets, and desktops.'
      }
    ],
    'Junior ML Engineer': [
      {
        id: 'ML-1',
        topic: 'TF-IDF',
        question: 'What does TF-IDF stand for in text feature extraction?',
        options: [
          'Text Frequency – Index Data Format',
          'Term Frequency – Inverse Document Frequency',
          'Total Features – Internal Data Filter',
          'Token Filter – Input Document Factor'
        ],
        answerIndex: 1,
        explanation: 'TF-IDF balances how often a term appears in one document against how rare it is overall.'
      },
      {
        id: 'ML-2',
        topic: 'Machine Learning',
        question: 'Why do we split data into training and testing sets?',
        options: [
          'To make the CSV file smaller',
          'To evaluate how well a model generalizes to unseen data',
          'To avoid cleaning missing values',
          'To increase training accuracy to 100%'
        ],
        answerIndex: 1,
        explanation: 'Testing on held-out data detects overfitting and measures realistic performance.'
      },
      {
        id: 'ML-3',
        topic: 'NLP',
        question: 'What is the range of Cosine Similarity for non-negative TF-IDF vectors?',
        options: ['-10 to +10', '0 to 1', '1 to 100', '0 to infinity'],
        answerIndex: 1,
        explanation: 'Because TF-IDF values are non-negative, cosine similarity lies between 0 and 1.'
      },
      {
        id: 'ML-4',
        topic: 'Scikit-learn',
        question: 'Which Scikit-learn class converts raw text into TF-IDF vectors?',
        options: ['TextEncoder', 'TfidfVectorizer', 'WordSplitter', 'CosineTransformer'],
        answerIndex: 1,
        explanation: '`sklearn.feature_extraction.text.TfidfVectorizer` builds the TF-IDF matrix.'
      },
      {
        id: 'ML-5',
        topic: 'Pandas',
        question: 'Which Pandas method checks how many missing (NaN) values exist per column?',
        options: ['df.isna().sum()', 'df.empty()', 'df.nullCount()', 'df.drop()'],
        answerIndex: 0,
        explanation: '`df.isna().sum()` counts missing values column by column.'
      },
      {
        id: 'ML-6',
        topic: 'Statistics',
        question: 'In Precision@K for recommendations, what does Precision@K measure?',
        options: [
          'How fast the Flask server responds',
          'How many of the top K recommended jobs are relevant',
          'Total number of registered candidates',
          'Average salary of recommended jobs'
        ],
        answerIndex: 1,
        explanation: 'Precision@K is the fraction of relevant items among the top K recommendations.'
      }
    ]
  };

  /* ------------------------------------------------------------------------
     PUBLIC API SERVICE OBJECT
     Each method returns demo data when USE_DEMO_DATA = true, or calls the
     future Python Flask REST endpoint when USE_DEMO_DATA = false.
     ------------------------------------------------------------------------ */
  const API = {
    config: API_CONFIG,
    request: apiRequest,

    // Read-only access to sample datasets (clearly labeled as demo data)
    demoData: {
      jobs: DEMO_JOBS,
      learningResources: DEMO_LEARNING_RESOURCES,
      mockTests: DEMO_MOCK_TESTS
    },

    /** Auth endpoints (future Flask: POST /api/auth/login, /api/auth/register) */
    auth: {
      async login(credentials) {
        if (!API_CONFIG.USE_DEMO_DATA) {
          return apiRequest('/auth/login', { method: 'POST', body: credentials });
        }
        return { demo: true, message: 'Demo mode login handled locally via auth.js.' };
      },
      async register(payload) {
        if (!API_CONFIG.USE_DEMO_DATA) {
          return apiRequest('/auth/register', { method: 'POST', body: payload });
        }
        return { demo: true, message: 'Demo mode registration handled locally via auth.js.' };
      }
    },

    /** Candidate Profile endpoints (future Flask: GET/PUT /api/profile) */
    profile: {
      async get(userId) {
        if (!API_CONFIG.USE_DEMO_DATA) {
          return apiRequest(`/profile/${encodeURIComponent(userId)}`);
        }
        return { demo: true, profile: window.S2J?.getCandidateProfile() || null };
      },
      async update(profileData) {
        if (!API_CONFIG.USE_DEMO_DATA) {
          return apiRequest('/profile', { method: 'PUT', body: profileData });
        }
        return { demo: true, profile: profileData };
      }
    },

    /** Jobs & Recommendations (future Flask: GET /api/jobs, POST /api/recommendations) */
    jobs: {
      async list() {
        if (!API_CONFIG.USE_DEMO_DATA) {
          return apiRequest('/jobs');
        }
        return {
          demo: true,
          source: 'Sample Data (Not from live Flask API)',
          jobs: DEMO_JOBS
        };
      }
    },

    recommendations: {
      /**
       * In production, Flask will run TF-IDF + Cosine Similarity and return
       * ranked recommendations with `matching_score`.
       * In demo mode, we return simple skill-overlap calculations.
       */
      async getForCandidate(candidateSkills = []) {
        if (!API_CONFIG.USE_DEMO_DATA) {
          return apiRequest('/recommendations', {
            method: 'POST',
            body: { skills: candidateSkills }
          });
        }

        const calculator = window.S2J?.calculateSkillMatch;
        const recommendations = DEMO_JOBS.map((job, idx) => {
          const match = calculator
            ? calculator(candidateSkills, job.required_skills)
            : { matched: [], missing: job.required_skills, percentage: 0 };

          return {
            recommendation_id: `REC-DEMO-${idx + 1}`,
            job_id: job.job_id,
            predicted_job_role: job.job_title,
            matching_score: match.percentage, // DEMO skill-overlap score, NOT TF-IDF
            matched_skills: match.matched,
            missing_skills: match.missing,
            is_demo_calculation: true,
            job
          };
        }).sort((a, b) => b.matching_score - a.matching_score);

        return {
          demo: true,
          note: 'Calculated locally using sample skill overlap (not real ML/TF-IDF).',
          recommendations
        };
      }
    },

    /** Skill Gap Analysis (future Flask: POST /api/skill-gap) */
    skillGap: {
      async analyze(jobId, candidateSkills = []) {
        if (!API_CONFIG.USE_DEMO_DATA) {
          return apiRequest('/skill-gap', {
            method: 'POST',
            body: { job_id: jobId, candidate_skills: candidateSkills }
          });
        }

        const job = DEMO_JOBS.find((j) => j.job_id === jobId) || DEMO_JOBS[0];
        const match = window.S2J?.calculateSkillMatch(candidateSkills, job.required_skills) || {
          matched: [],
          missing: job.required_skills,
          percentage: 0
        };

        return {
          demo: true,
          gap_id: `GAP-DEMO-${job.job_id}`,
          job_id: job.job_id,
          job_title: job.job_title,
          candidate_skills: candidateSkills,
          required_skills: job.required_skills,
          matched_skills: match.matched,
          missing_skills: match.missing,
          skill_match_percentage: match.percentage,
          analysis_date: new Date().toISOString().split('T')[0],
          recommendations: match.missing.map((skill) => ({
            skill,
            ...(DEMO_LEARNING_RESOURCES[skill] || {
              level: 'Recommended',
              duration: '1–2 weeks',
              tip: `Review core fundamentals and build a small hands-on exercise using ${skill}.`
            })
          }))
        };
      }
    },

    /** Mock Test endpoints (future Flask: GET /api/mock-tests/:role, POST /api/mock-tests/submit) */
    mockTests: {
      async getRoles() {
        if (!API_CONFIG.USE_DEMO_DATA) {
          return apiRequest('/mock-tests/roles');
        }
        return { demo: true, roles: Object.keys(DEMO_MOCK_TESTS) };
      },
      async getQuestions(role) {
        if (!API_CONFIG.USE_DEMO_DATA) {
          return apiRequest(`/mock-tests/${encodeURIComponent(role)}`);
        }
        const selectedRole = DEMO_MOCK_TESTS[role] ? role : 'Python Developer';
        return {
          demo: true,
          role: selectedRole,
          duration_minutes: 10,
          questions: DEMO_MOCK_TESTS[selectedRole]
        };
      },
      async submit(submission) {
        if (!API_CONFIG.USE_DEMO_DATA) {
          return apiRequest('/mock-tests/submit', { method: 'POST', body: submission });
        }
        return { demo: true, submission };
      }
    }
  };

  window.API = API;
})(window);
