# Skill-to-Job Recommendation System

An intelligent system that helps candidates discover suitable job opportunities by comparing their skills, education, and experience with job requirements. The system also identifies missing skills and, as an planned extension, uses job-related mock tests to analyse topic-wise performance and suggest areas for improvement.

> **Project status:** Development / team project  
> **Note:** Mock-test assessment and personalized improvement features are proposed extensions to the core system and should be implemented and evaluated by the team.

## 1. Problem Statement

Traditional job-search platforms mainly allow candidates to search using job titles, keywords, or locations. Candidates must manually read job descriptions and compare their skills with the requirements. This can take time, and missing skills may not be clearly identified.

Our system aims to automate skill-based job matching, rank suitable jobs, show matching scores, and identify skills the candidate may need to develop.

## 2. Existing System

- Candidates search using job names, keywords, or locations.
- Candidates read job descriptions and compare skills manually.
- Finding suitable opportunities can take time.
- Missing skills may not be clearly identified.

## 3. Proposed System

The proposed system recommends jobs based on a candidate's skills, education, and experience.

### Core features

1. **Candidate Profile** – collects candidate details, education, experience, and skills.
2. **Skill Matching** – compares candidate skills with job requirements.
3. **Job Recommendation** – suggests suitable job roles.
4. **Matching Score** – displays a similarity score for each recommended job.
5. **Job Ranking** – displays the highest-matching jobs first.
6. **Skill Gap Analysis** – identifies skills required by a job that are missing from the candidate profile.
7. **Admin Module** – allows administrators to manage job information.

### Planned extension: Mock Tests and Performance Analysis

The team plans to add job-related mock tests so candidates can check their understanding of important topics.

- Provide tests based on a selected job role.
- Calculate an overall score and topic-wise scores.
- Identify topics in which the candidate needs more practice.
- Show strengths and improvement areas in a supportive way.
- Recommend relevant topics and practice activities.
- Allow candidates to take tests again and compare progress.

Example test areas:
- **Python Developer:** Python, OOP, SQL, Data Structures and Algorithms.
- **Data Analyst:** Python, SQL, Excel, Statistics.
- **Web Developer:** HTML, CSS, JavaScript.

The mock-test score and job-matching score will be displayed separately because they measure different things.

## 4. How the Core System Works

1. Candidate registration and profile creation.
2. Collect job listings and candidate information.
3. Clean and organize the data.
4. Apply TF-IDF to convert text into numerical features.
5. Use Cosine Similarity to compare candidate information with job requirements.
6. Rank jobs according to matching scores.
7. Identify missing skills.
8. Display recommended jobs, matching scores, and skill gaps.

### Planned mock-test workflow

1. Candidate selects a job role.
2. System displays a role-related mock test.
3. Candidate submits answers.
4. System calculates overall and topic-wise performance.
5. System identifies topics that need improvement.
6. System displays an improvement plan and progress after later attempts.

## 5. Datasets

### Job Listings Dataset

Expected fields:
- Job ID
- Job Title
- Job Description
- Required Skills
- Qualification
- Experience

### Candidate Profiles Dataset

Expected fields:
- Candidate ID
- Skills
- Education
- Experience
- Certifications

Possible dataset discovery sources:
- Kaggle
- Hugging Face
- Google Dataset Search

Mock-test questions and their topic labels will need to be prepared or sourced separately and checked for accuracy.

## 6. Technologies

| Technology | Purpose |
|---|---|
| Python | Main programming language |
| Pandas | Data handling |
| NumPy | Mathematical calculations |
| Scikit-learn | Machine-learning tools |
| TF-IDF | Converts text into numerical features |
| Cosine Similarity | Compares candidate skills and job requirements |
| Flask | Connects Python logic to the website |
| HTML, CSS, JavaScript | Website interface |
| SQLite or MySQL | Stores application data |

## 7. Machine-Learning Methods

- **TF-IDF:** Converts text into numerical values that can be processed by the system.
- **Cosine Similarity:** Measures similarity between candidate skills and job requirements.
- **Possible future experiments:** Decision Tree, Random Forest, and K-Nearest Neighbors (KNN), if suitable labelled data and a clear prediction task are available.

## 8. Main Application Modules

1. Home Page
2. User Registration and Login
3. Candidate Profile and Skill Input
4. Job Recommendation
5. Skill Gap Analysis
6. Admin Module
7. **Planned:** Mock Test
8. **Planned:** Performance Dashboard and Improvement Suggestions

## 9. Evaluation

For the job recommendation component:
- **Precision@K:** measures how many of the top K recommended jobs are relevant.
- **Recall@K:** measures how many relevant jobs appear in the top K recommendations.
- Precision, Recall, and F1-score can also be used when the evaluation setup provides suitable relevance labels.

For the mock-test component:
- Check whether answer scoring is correct.
- Check whether topic-wise scores match the submitted answers.
- Test whether improvement suggestions correspond to the topics where the candidate scored lower.
- Track changes across attempts.

Accuracy should only be reported when the project has a clearly defined prediction task and suitable ground-truth labels.

## 10. Expected Benefits

- Reduces manual job searching and skill comparison.
- Recommends jobs based on candidate information.
- Shows job matching scores.
- Identifies missing skills.
- Helps candidates understand areas to improve.
- Combines job recommendations with a planned performance-assessment feature.

## 11. Future Improvements

- Resume upload and automatic skill extraction.
- Job-location preferences.
- Salary-based recommendations.
- More job datasets.
- User feedback system.
- Additional machine-learning methods.
- Expanded mock-test question bank.
- Coding assessments and progress tracking.

## 12. Team Work Division

The project has two leaders and two team members. The following is the proposed responsibility split.

| Team role | Main responsibilities | Expected output |
|---|---|---|
| Leader 1 – Data and Dataset | Find job and candidate datasets; collect and clean data; standardize skill names; organize mock-test questions and topic labels | Clean datasets and question bank |
| Leader 2 – ML and Recommendation | Implement TF-IDF and Cosine Similarity; calculate matching scores; rank jobs; perform skill-gap analysis; define mock-test performance analysis | Recommendation engine and analysis logic |
| Team Member 1 – Frontend | Build home page, registration/profile forms, skill input, job results, mock-test screens, and performance dashboard | User interface |
| Team Member 2 – Backend and Database | Build Flask routes; design SQLite/MySQL tables; store profiles, jobs, tests, and results; connect frontend and ML modules; test integration | Backend and integrated application |

Both leaders should review progress, coordinate integration, and help resolve blockers. Each member should commit their own completed work to the shared repository.

## 13. Suggested 30-Day Development Schedule

| Days | Work |
|---|---|
| 1–5 | Finalize requirements, repository structure, datasets, and development setup |
| 6–12 | Clean datasets, build initial recommendation logic, prepare interface designs and mock-test topics |
| 13–19 | Implement recommendation engine, backend routes, frontend pages, and mock-test scoring |
| 20–24 | Connect database, frontend, recommendation engine, and performance dashboard |
| 25–27 | Test matching results, mock-test scoring, topic analysis, and application integration |
| 28–30 | Fix issues, improve interface, prepare documentation and project demonstration |

## 14. Repository Collaboration

- Each collaborator should clone the shared repository.
- Each person should work on an assigned task, preferably in a separate branch.
- Collaborators should commit and push their changes.
- Open pull requests to merge completed work into the main branch.
- Review changes before merging.
- Keep this README updated as features are completed.

## 15. Conclusion

The Skill-to-Job Recommendation System aims to help candidates find suitable jobs by comparing their skills, education, and experience with job requirements. It uses TF-IDF and Cosine Similarity to support skill matching, job ranking, and skill-gap identification. The planned mock-test extension will add topic-wise performance analysis and improvement suggestions, helping candidates understand what to practise as they prepare for suitable job roles.
