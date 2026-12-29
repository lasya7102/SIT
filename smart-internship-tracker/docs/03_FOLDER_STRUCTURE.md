# 03 Folder Structure (Phase 1)

```
smart-internship-tracker/
├── PROJECT_STATUS.md  IMPLEMENTATION_LOG.md  BUG_TRACKER.md
├── docs/
├── backend/
│   ├── .env.example
│   ├── src/
│   │   ├── app.js            Express setup (security, parsers, routes, errors)
│   │   ├── server.js         connects DB, starts listening
│   │   ├── config/           env.js (validated env vars), db.js
│   │   ├── models/           User, Internship, SyncRun, SyncLock, Resume, Application, Roadmap, Notification, NotificationSettings, Reminder
│   │   ├── jobs/             syncJob.js, reminderJob.js (node-cron)
│   │   ├── routes/           index, authRoutes, profileRoutes
│   │   ├── controllers/      authController, profileController, internship/admin/resume/recommendation/application controllers
│   │   ├── services/         authService, indianApiClient, internshipNormalizer, syncPlanner, syncService, syncLock, internshipQueryService, resumeParser, resumeService, recommendationEngine, recommendationService, applicationService, skillAnalysis, skillAnalysisService, geminiClient, roadmapValidator, roadmapService, notificationService, reminderService
│   │   ├── middleware/       auth (protect, restrictTo), validate, errorHandler
│   │   ├── validators/       express-validator rule lists
│   │   ├── utils/            ApiError, asyncHandler, response, token
│   ├── scripts/              makeAdmin.js, probeIndianApi.js
│   └── tests/                auth.test.js, helpers/, integration/
└── frontend/
    ├── index.html            applies saved theme before React loads
    └── src/
        ├── main.jsx  App.jsx  index.css (theme tokens)
        ├── api/              axios client + endpoint functions
        ├── context/          Theme, Toast, Auth providers
        ├── config/           navigation.js (sidebar + page titles)
        ├── components/       layout/, ui/, ThemeToggle, UserMenu, NotificationBell, ProtectedRoute
        └── pages/            Login, Register, Dashboard, Profile, Internships, InternshipDetail, Recommended, InternshipManagement, SkillAnalysis, Analytics, Notifications, ComingSoon (unused now)
        (components/ also has internships/, resume/, recommendations/, applications/, skills/, notifications/, analytics/; context/ also Resume, Applications)
```
