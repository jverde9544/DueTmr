# DueTmr

> An assignment planner that helps college students decide what to work on next.

[![CI/CD](https://github.com/jverde9544/DueTmr/actions/workflows/ci.yml/badge.svg)](https://github.com/jverde9544/DueTmr/actions/workflows/ci.yml)
[![Scheduled jobs](https://github.com/jverde9544/DueTmr/actions/workflows/scheduled.yml/badge.svg)](https://github.com/jverde9544/DueTmr/actions/workflows/scheduled.yml)

**Live app:** <https://duetmr.onrender.com>  
**Project board (Jira):** <https://joseverdeb05.atlassian.net/jira/software/projects/DUET/boards/68>  
**Author:** Jose Verdejo · CPSC 3103 Software Development, Southern Wesleyan University

> The app runs on a free hosting plan that sleeps when idle. The first page load after a quiet period can take about a minute.

## Contents

[The problem](#the-problem) · [Features](#features) · [Screenshots](#screenshots) · [Getting started](#getting-started) · [Using the app](#using-the-app) · [Architecture](#architecture) · [Design patterns](#design-patterns) · [Testing](#testing) · [CI/CD pipeline](#cicd-pipeline) · [Deployment](#deployment) · [Email reminders](#email-reminders) · [Monitoring and logs](#monitoring-and-logs) · [Git workflow](#git-workflow) · [Troubleshooting](#troubleshooting) · [Known limitations](#known-limitations) · [Future enhancements](#future-enhancements)

## The problem

Students juggling several courses track deadlines across learning management systems, calendars and memory. A list of due dates does not say what to work on today or whether the work still fits before the deadline. The result can be late submissions, last-minute cramming and avoidable stress.

DueTmr turns a pile of deadlines into a clear answer to **"What should I do next?"** Students enter their courses, how many hours they can study each day, and each assignment's due date, estimated hours and grade weight. DueTmr ranks the work, spreads it across the week, warns when it will not fit, and emails a reminder before deadlines.

## Features

All ten user stories across the three sprints are complete.

| Sprint | Story | What a student can do |
|---|---|---|
| 1 · MVP | **DUET-1** Account access | Create an account, log in and log out. Wrong logins get one message that does not say which field was wrong. |
| 1 · MVP | **DUET-2** First-time setup | Add courses and set study hours (0 to 12) for each weekday. Edit both later. |
| 1 · MVP | **DUET-3** Manage assignments | Add, edit and delete assignments, with a message beside each invalid field and a delete confirmation. |
| 1 · MVP | **DUET-4** Dashboard and progress | See open work with overdue items highlighted, log hours, complete and reopen assignments. |
| 2 · Features | **DUET-5** Priority ranking | Choose **Deadline first** or **Balanced** (due date, hours left and grade weight). The list reorders immediately and each item shows a short reason for its rank. |
| 2 · Features | **DUET-6** Weekly study plan | See the next seven days with work spread across them. Planned hours never exceed a day's available hours, nothing is planned after its due date, and the plan updates as progress is logged. |
| 2 · Features | **DUET-7** Overload warning | Get a warning, with the number of hours short, for any assignment that cannot fit before its due date. It clears once the plan fits. |
| 2 · Features | **DUET-8** Email reminders | Get one email for open work due within 48 hours. Completed work never triggers one, and reminders can be turned off. |
| 3 · Quality | **DUET-9** Automated testing and deployment | Every pull request runs unit and integration tests in GitHub Actions; a merge to `main` deploys only after the tests pass. |
| 3 · Quality | **DUET-10** Mobile use and reliability | Every page works at 360 px wide, server errors show a friendly message and are logged, and an hourly monitor checks the health endpoint. |

## Screenshots

| Dashboard: warnings, ranked work and the weekly plan | On a phone (360 px) |
|---|---|
| ![Dashboard with an overload warning, ranked assignments with reasons, and a seven-day plan](docs/screenshots/dashboard.png) | ![The same dashboard on a 360 px wide phone screen](docs/screenshots/dashboard-mobile.png) |

| Log in or create an account | Setup: courses, hours and reminders | Manage assignments |
|---|---|---|
| ![Login page](docs/screenshots/login.png) | ![Setup page with courses, weekly study hours and the reminders switch](docs/screenshots/setup.png) | ![Assignments page with a form and a list](docs/screenshots/assignments.png) |

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org/) 20 or newer (the current LTS release is a good choice)
- [Git](https://git-scm.com/downloads)
- A PostgreSQL database. A free [Neon](https://neon.com) project works well.

### Setup

```bash
git clone https://github.com/jverde9544/DueTmr.git
cd DueTmr
npm install
```

Create your environment file from the template (use `copy` instead of `cp` on Windows):

```bash
cp .env.example .env
```

Open `.env` and fill in the values you need:

| Variable | Required | What it is |
|---|---|---|
| `DATABASE_URL` | Yes | Your PostgreSQL connection string, for example the one Neon shows under **Connect**. Paste it with no quotes. |
| `SESSION_SECRET` | Yes | A long random string. Generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `PORT` | No | Defaults to `3000`. |
| `CRON_SECRET` | No | Turns on `POST /internal/reminders`. Generate it the same way as `SESSION_SECRET`. |
| `BREVO_API_KEY`, `MAIL_FROM` | No | Send real reminder emails through Brevo. Without them, emails are printed to the console. |
| `APP_URL` | No | Base URL for links in emails. Render sets `RENDER_EXTERNAL_URL`, which is used instead. |

Never commit `.env`. It is already listed in `.gitignore`.

### Run it

```bash
npm start
```

Open <http://localhost:3000>. Database tables are created or updated automatically when the server starts. To confirm the database connection works, open <http://localhost:3000/health>; it should show `"database":"connected"`.

> **Windows PowerShell:** if you see "running scripts is disabled", type `npm.cmd` instead of `npm` (for example `npm.cmd start`).

### Run the tests

```bash
npm test                  # everything (integration tests skip without a database)
npm run test:unit         # unit tests only, no database needed
npm run test:coverage     # everything, with a coverage report in coverage/
```

To include the integration tests locally, point `TEST_DATABASE_URL` at an **empty, disposable** database. The tests create and drop their own schemas in it.

```bash
# macOS / Linux
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/duetmr_test npm test
# Windows PowerShell
$env:TEST_DATABASE_URL="postgresql://postgres:postgres@localhost:5432/duetmr_test"; npm.cmd test
```

## Using the app

1. **Create an account.** On the home page choose **New here? Create an account** and enter an email and a password of at least 8 characters.
2. **Add your courses.** You are sent to the setup page. Add at least one course and pick a color.
3. **Set your study hours** for each weekday (0 to 12, in half-hour steps) and choose **Save hours**.
4. **Choose reminders.** Leave **Email me when open work is due within 48 hours** ticked, or untick it.
5. **Add assignments.** From the dashboard choose **Manage assignments**. Enter a title, course, due date and time, and estimated hours. Grade weight is optional.
6. **Work from the dashboard.**
   - **Heads up** lists work that will not fit before it is due, and by how many hours.
   - **What to work on next** ranks open work. Switch **Rank by** between *Deadline first* and *Balanced*; each item says why it is where it is.
   - **This week's plan** shows how many hours to spend on what, day by day.
   - Type hours and choose **Log hours** to record progress; the plan and warnings update straight away. **Mark complete** moves an item to **Completed**, where **Reopen** brings it back.

### Pages and API

The app is one Express service that serves both the pages and a JSON API. Every `/api` route except registration and login requires a logged-in user.

| Page | Purpose |
|---|---|
| `/` | Log in or create an account |
| `/setup` | Courses, weekly study hours and reminders (private) |
| `/assignments` | Add, edit and delete assignments (private) |
| `/dashboard` | Warnings, ranked work, weekly plan and completed work (private) |

| Method and path | Purpose |
|---|---|
| `POST /api/register`, `/api/login`, `/api/logout` · `GET /api/me` | Account access |
| `GET, POST /api/courses` · `PUT, DELETE /api/courses/:id` | Courses |
| `GET, PUT /api/settings/hours` | Study hours for each weekday |
| `GET, PUT /api/settings/preferences` | `rankingMethod`, `timeZone` and `remindersOn` (send any of them) |
| `GET, POST /api/assignments` · `PUT, DELETE /api/assignments/:id` | Assignments |
| `POST /api/assignments/:id/progress` | Log hours worked (`{ "hours": 1.5 }`) |
| `POST /api/assignments/:id/complete`, `/reopen` | Complete or reopen an assignment |
| `GET /api/dashboard` | `{ rankingMethod, timeZone, open, completed, plan, warnings }` |
| `POST /internal/reminders` | Runs the reminder job. Needs `Authorization: Bearer <CRON_SECRET>`. |
| `GET /health` | `{ status, database, commit, uptimeSeconds }` |

Validation errors return `400` with a message for each field, for example `{ "error": "...", "fields": { "title": "Title is required." } }`. Unexpected errors return `500` with `{ "error": "...", "requestId": "..." }`.

## Architecture

DueTmr is a layered Node.js application: plain HTML, CSS and JavaScript in the browser, an Express server, and PostgreSQL. GitHub Actions runs the tests, deploys, and runs scheduled jobs.

```mermaid
flowchart TB
  Browser["Browser<br/>HTML, CSS, JavaScript"] -->|HTTP| Routes
  GHA["GitHub Actions<br/>tests, deploy, hourly jobs"] -->|deploy hook| Render
  GHA -->|/health, /internal/reminders| Routes
  subgraph Render["Render web service (Node.js + Express)"]
    Routes["Routes and middleware<br/>HTTP in and out, errors, request ids"] --> Services["Services<br/>business rules and validation"]
    Services --> Planning["Planning<br/>ranking strategies, weekly planner"]
    Services --> Repos["Repositories<br/>all SQL"]
    Services --> Mail["Mailer adapters"]
  end
  Repos -->|SQL| DB[("PostgreSQL on Neon")]
  Mail -->|HTTPS| Brevo["Brevo email API"]
```

| Layer | Folder | Responsibility |
|---|---|---|
| User interface | `public/`, `private/`, `pages/` | Pages and the JavaScript that calls the API. Pages in `private/` are only served to logged-in users; `pages/` holds the 404 and error pages. |
| Routes and middleware | `src/routes/`, `src/middleware/` | Read the request, call a service, send the response. Login checks, request ids, and the final 404 and error handlers. No business rules. |
| Services | `src/services/` | Validation and business rules: passwords, hour limits, overdue checks, putting the dashboard together, the reminder job. |
| Planning | `src/planning/` | Pure functions with no database: the ranking strategies and the weekly planner. |
| Repositories | `src/repositories/` | The only place SQL is written. |
| Notifications | `src/notifications/` | Email adapters. |
| Database | `src/db.js`, `src/db/` | Connection pool and table creation. |

### How the dashboard is built

`GET /api/dashboard` loads the student's assignments, preferences and study hours, then:

1. **Ranks** open work with the chosen strategy, adding `rank` and `rankReason` to each item (DUET-5).
2. **Plans** the next seven days with `buildPlan()` (DUET-6). It walks the calendar days in the student's time zone and fills each day's hours with the open work that is due soonest. Filling earliest-deadline-first is a classic scheduling result: if any schedule fits all the work before its deadlines, this one does. That makes a shortfall a real overload rather than a clumsy plan. The planner looks past seven days when something is due later, so long assignments are checked too.
3. **Warns** about every assignment with hours left over after planning, with the hours short (DUET-7).

Nothing is stored: the plan is rebuilt from the live numbers on every request, so it is always current.

### Technical decisions

- **One Express service for pages and API.** This keeps deployment simple for one developer and avoids cross-origin setup.
- **Plain JavaScript front end.** Less tooling leaves more time for the planning logic and tests. Pages build their content with `textContent`, never `innerHTML`, so text entered by users cannot inject markup. One shared `public/api.js` helper turns network failures and server errors into readable messages.
- **PostgreSQL.** The data is relational: users have courses, and courses have assignments.
- **Sessions stored in the database.** The server keeps no session state in memory, so more instances can be added later. Cookies are `httpOnly` and `sameSite=lax`, and are `secure` over HTTPS.
- **Passwords and login.** Passwords are hashed with bcrypt. Every login failure returns the same message, and an unknown email still runs a password comparison so response time does not reveal which emails exist. The session id is regenerated at login to prevent session fixation.
- **Users can only reach their own data.** Every query is limited to the logged-in user, through the course that owns each assignment. Another user's record returns "not found".
- **Planning code is pure.** Ranking and planning take plain data and a `now` value and return new data, with no database or clock. They are tested with exact dates and run identically everywhere.
- **Time zones.** The browser sends its time zone, which is saved with the student's preferences. The planner uses it to decide which calendar day a due date falls on; emails use it to show due times.
- **Whole quarter hours.** The planner counts in integer quarter hours, so sums like 0.25 + 0.5 + 1.25 are exact.
- **Reminders are triggered from outside.** The free Render plan sleeps when idle, so a timer inside the server would not fire. A scheduled GitHub Actions workflow calls a secret-protected endpoint every hour. Each reminder is claimed in the database before sending (so two overlapping runs cannot both send it) and released if the email fails (so the next run retries).
- **Consistent error handling.** Expected errors (`AppError`) become clean JSON responses with per-field messages. Anything else is logged in full and answered with a friendly message and a request id, never a stack trace.
- **Tables are created at startup** with `CREATE TABLE IF NOT EXISTS` and `ADD COLUMN IF NOT EXISTS`, which is safe to run repeatedly. A migration tool is a possible later step.

### Database

| Table | Key columns |
|---|---|
| `users` | `id`, `email` (unique), `password_hash`, `study_hours` (JSON, hours for each weekday), `ranking_method`, `time_zone`, `reminders_on` |
| `courses` | `id`, `user_id`, `name`, `color`. A student cannot have two courses with the same name (ignoring case). |
| `assignments` | `id`, `course_id`, `title`, `due_at`, `est_hours`, `done_hours`, `weight`, `completed_at`, `reminder_sent_at` |
| `session` | Login sessions, managed by `connect-pg-simple` |

Deleting a course deletes its assignments. Changing an assignment's due date clears `reminder_sent_at`, so the new deadline gets its own reminder.

### Project structure

```text
DueTmr/
├── .github/workflows/
│   ├── ci.yml           Tests on every pull request; deploy after tests pass on main
│   └── scheduled.yml    Hourly uptime check and reminder job
├── docs/
│   ├── DEBUGGING.md     How to find and fix problems
│   └── screenshots/     Images used in this README
├── pages/               Friendly 404 and error pages
├── public/              Public pages, styles, page scripts and the shared api.js helper
├── private/             Pages served only to logged-in users
├── src/
│   ├── server.js        Starts the server
│   ├── app.js           Builds the Express app from its parts
│   ├── db.js            PostgreSQL connection pool
│   ├── db/              Table creation
│   ├── logger.js        One-line JSON logs
│   ├── middleware/      Login checks, request ids, 404 and error handlers
│   ├── routes/          HTTP layer
│   ├── services/        Business rules and validation
│   ├── planning/        Ranking strategies and the weekly planner (pure functions)
│   ├── repositories/    All SQL
│   ├── notifications/   Email adapters
│   └── errors.js        Shared error type
├── tests/               Jest unit tests and in-memory fake repositories
│   └── integration/     Tests against a real PostgreSQL database
├── .env.example         Template for your local settings
└── package.json
```

## Design patterns

DueTmr uses five patterns. The first three are the main ones; each solves a specific problem in this app.

### 1. Strategy: ranking methods (`src/planning/rankingStrategies.js`)

**Problem.** Students disagree about what "most important" means. Some want the nearest deadline first; others want big, heavily weighted work to rise. More methods may come later.

**How it is used.** Each ranking method is an object with the same interface: `compare(a, b, now)` to order two assignments and `reason(assignment, now)` to explain a position. `deadlineFirst` and `balanced` implement it. The dashboard service calls `rankAssignments(list, getStrategy(key), now)` and never knows which method it has.

**Why this pattern.** A chain of `if (method === 'balanced')` checks would spread ranking rules across the dashboard and grow with each new method. With Strategy, adding a method is one new object plus one line in the registry; nothing else changes. Each strategy is also tested on its own. An unknown saved key falls back to the default, so a bad value can never break the dashboard.

### 2. Repository: data access (`src/repositories/`)

**Problem.** Business rules should not depend on SQL, and they must be testable without a database.

**How it is used.** Each repository hides storage behind methods such as `findByEmail`, `addProgress` and `claim`. Services never write SQL. Every query is scoped to the logged-in user, which is where ownership is enforced.

**Why this pattern.** The 229 unit tests swap in in-memory fake repositories with the same methods, so they run in about two seconds with no database. The 22 integration tests then check the real SQL against PostgreSQL. Storage could change later without touching any service.

### 3. Adapter: email providers (`src/notifications/mailers.js`)

**Problem.** The reminder job needs to send email, but every provider has a different API, and development and tests must not send real email.

**How it is used.** The reminder service depends on one method: `mailer.send({ to, subject, text })`. `createBrevoMailer` adapts that call to Brevo's REST API; `createConsoleMailer` adapts it to the console. `createMailer(env)`, a small factory, picks the adapter from environment variables.

**Why this pattern.** Switching providers (for example to SendGrid or Resend) means writing one adapter, with no change to the reminder logic. Tests pass in a recording mailer and check exactly what would have been sent.

### Supporting patterns

- **Service layer.** Business rules live in `src/services/`, separate from HTTP (routes) and SQL (repositories), so each can change without touching the others.
- **Dependency injection.** `createApp(db, options)` receives its repositories, mailer, clock and secrets instead of creating them. Tests pass in fakes and a fixed clock; the real server passes in the real ones. This is what makes the patterns above easy to test.

## Testing

**Last run: 251 tests in 17 files, all passing** (229 unit tests and 22 integration tests). GitHub Actions runs all of them on every pull request.

### Approach

| Kind | Tools | What it checks |
|---|---|---|
| **Unit tests** | [Jest](https://jestjs.io/) | Business rules in services, the ranking strategies and the planner, with in-memory fake repositories and a fixed clock. No database needed. |
| **Route tests** | Jest + [Supertest](https://github.com/ladjs/supertest) | Real HTTP requests through the whole Express app, including login, sessions, validation messages and status codes, against the fakes. |
| **Integration tests** | Jest + Supertest + PostgreSQL | `tests/integration/`: every repository's real SQL, plus a full student journey through the real app and database (sign up, set up, rank, plan, warn, log progress, remind, complete). Each test file uses its own Postgres schema so files run in parallel safely. |
| **Error handling tests** | Jest + Supertest | Malformed JSON, oversized bodies, unknown routes, thrown errors: each gets a friendly response with no stack trace, and the details are logged. |
| **Manual checks** | Chrome at 360 px and desktop | Each story's acceptance criteria tried in the browser, locally and on the live site, including error cases. |

### What is covered

| Area | Examples |
|---|---|
| Accounts | Email and password rules, hashing, duplicate emails, identical messages for wrong password and unknown email, logout blocks private pages |
| Courses, hours and preferences | Validation, duplicates, 0 to 12 hour limits, ranking method, time zone and reminder switch |
| Assignments and progress | A message for each invalid field, ownership, hours never below zero, complete and reopen |
| Ranking (DUET-5) | Both strategies' order and reasons, overdue first, ties, unknown keys, reordering after a method or assignment change |
| Weekly plan (DUET-6) | Daily limits never exceeded, nothing after a due date, time zones, quarter-hour sums, updates after progress |
| Overload warnings (DUET-7) | Hours short, overdue work, warnings clearing after progress or more hours |
| Reminders (DUET-8) | 48-hour window edges, completed and opted-out work skipped, one reminder per assignment, retry after a failed send, due date changes, endpoint secret |
| Reliability (DUET-10) | Friendly 400/404/413/500 responses, request ids, structured logs, health details |
| Ownership | One student cannot see, edit, delete or log hours on another student's data |

### Coverage

Run `npm run test:coverage`. With the integration tests included:

| Measure | Result |
|---|---|
| Statements | 94.7% |
| Branches | 90.7% |
| Functions | 95.6% |
| Lines | 95.6% |

`server.js` and `db.js` (startup code) are the only files not covered; they are exercised every time the app starts and by the post-deploy health check.

### Debugging

See **[docs/DEBUGGING.md](docs/DEBUGGING.md)** for how to find and fix problems: reading the logs, tracing a request id, running one test, checking the database and investigating a failed pipeline.

## CI/CD pipeline

Two GitHub Actions workflows live in `.github/workflows/`.

### `ci.yml`: test, then deploy

```mermaid
flowchart LR
  PR["Pull request to main"] --> T["Tests job<br/>npm ci, unit + integration tests<br/>(Postgres 16 service container)"]
  T -->|fail| X["Red check<br/>merge blocked"]
  T -->|pass| M["Merge to main"]
  M --> T2["Tests job again<br/>on the merged code"]
  T2 -->|pass| D["Deploy job<br/>Render deploy hook"]
  D --> H["Wait for /health<br/>to report the new commit"]
```

- **On every pull request** the **Tests** job installs dependencies with `npm ci`, starts a throwaway PostgreSQL 16 container, and runs every unit and integration test with coverage. The coverage report is saved as a downloadable artifact.
- **On every push to `main`** (a merged pull request) the tests run again on the merged code. Only if they pass does the **Deploy** job run. It calls Render's deploy hook, then polls `/health` until the response shows the new commit and a connected database. If the new version is not healthy within 10 minutes, the job fails.
- A newer push to the same branch cancels the older run.

### `scheduled.yml`: hourly jobs

At minute 17 of every hour, the **Uptime check** calls `/health`, allowing for a sleeping instance to wake. If the app or database is down, the run fails and GitHub emails the repository owner. Then the **Reminders** job calls `POST /internal/reminders`. Both can also be run by hand from the **Actions** tab.

### One-time setup

| Where | Setting |
|---|---|
| Render → your service → **Settings → Build & Deploy** | Copy the **Deploy Hook** URL. Set **Auto-Deploy** to **Off**, so only the pipeline deploys, and only after tests pass. Set **Health Check Path** to `/health`. |
| GitHub → **Settings → Secrets and variables → Actions** | Add `RENDER_DEPLOY_HOOK_URL` (the hook URL) and `CRON_SECRET` (the same value as on Render). |
| GitHub → **Settings → Branches** (or **Rules → Rulesets**) | Protect `main`: require a pull request and require the **Tests** status check to pass before merging. This is what makes a failing test block the merge. |
| GitHub → profile → **Settings → Notifications → Actions** | Make sure email notifications for failed workflows are on, so uptime failures reach you. |

### How the automation improves the workflow

- **Broken code cannot reach students.** Every change is tested against a real database before merging, and deployment happens only after the tests pass on the merged code.
- **Integration problems surface in the pull request.** SQL mistakes that fakes cannot catch fail the integration tests where they are cheap to fix.
- **Deployment is repeatable.** Nobody has to remember to test, click deploy or check the site; the pipeline does all three the same way every time, and confirms the new commit is live and healthy.
- **Problems after deployment are noticed.** The hourly uptime check emails the owner when the app or database is down, without anyone watching it.
- **Fast feedback.** The whole test run takes under a minute, so it never becomes a reason to skip testing.

## Deployment

The app is hosted on [Render](https://render.com) as a Node web service, with the database on [Neon](https://neon.com). Deployment is triggered by the CI/CD pipeline after the tests pass (see above).

| Setting | Value |
|---|---|
| Branch | `main` |
| Build command | `npm install` |
| Start command | `npm start` |
| Auto-Deploy | Off (the pipeline deploys through the deploy hook) |
| Health check path | `/health` |
| Environment variables | `DATABASE_URL`, `SESSION_SECRET`, `CRON_SECRET`, and optionally `BREVO_API_KEY`, `MAIL_FROM` |

To deploy your own copy, create a Render web service from your fork with the settings above, add the environment variables, then follow the CI/CD one-time setup. `GET /health` returns `{"status":"ok","database":"connected",...}` when the app and database are working.

## Email reminders

1. Create a free [Brevo](https://www.brevo.com) account (300 emails a day).
2. Under **Senders, domains & dedicated IPs**, add and verify the address emails should come from.
3. Under **SMTP & API → API keys**, create an API key.
4. In Render → **Environment**, add `BREVO_API_KEY`, `MAIL_FROM` (the verified address) and `CRON_SECRET`.
5. In GitHub → **Settings → Secrets and variables → Actions**, add the same `CRON_SECRET`.
6. Run the **Scheduled jobs** workflow by hand from the **Actions** tab to test it. The Reminders step prints a summary such as `{"checked":1,"emailsSent":1,"assignmentsReminded":1,"failures":0}`.

Without `BREVO_API_KEY` the app still works; reminder emails are written to the log instead of sent.

## Monitoring and logs

- **Uptime.** The hourly **Uptime check** in `scheduled.yml` emails the owner (through GitHub's failed-workflow notification) when `/health` fails. Render's own health check on `/health` restarts an instance that stops answering. For checks more often than hourly, add a free [UptimeRobot](https://uptimerobot.com) HTTP monitor on `https://duetmr.onrender.com/health`.
- **Logs.** Every log entry is one line of JSON with a time, level and message. Errors include the request id, method, path and full stack trace. Open them in Render → **Logs**.
- **Request ids.** Every response has an `X-Request-Id` header, and error responses include `requestId`. Search the logs for that id to see everything about the request.
- **Health details.** `/health` reports the database status, the deployed commit and the uptime in seconds.

## Git workflow

Each story was built on its own feature branch, with clear commit messages, and merged into `main` through a pull request after its tests passed.

| Branch | Work |
|---|---|
| `feature/setup` | Express server, database connection, health check |
| `feature/US1-auth` | DUET-1: accounts and login |
| `feature/US2-setup` | DUET-2: courses and study hours |
| `feature/US3-assignments` | DUET-3: assignments |
| `feature/US4-dashboard` | DUET-4: dashboard and progress |
| `docs/readme` | Sprint 1 README |
| `feature/US5-ranking` | DUET-5: ranking strategies |
| `feature/US6-weekly-plan` | DUET-6: seven-day study plan |
| `feature/US7-overload-warning` | DUET-7: overload warnings |
| `feature/US8-email-reminders` | DUET-8: email reminders |
| `feature/US9-ci-cd` | DUET-9: integration tests and GitHub Actions |
| `feature/US10-reliability` | DUET-10: error handling, logging, mobile and monitoring |
| `docs/final-readme` | Final documentation and debugging guide |

The full list is under [Pull requests](https://github.com/jverde9544/DueTmr/pulls?q=is%3Apr). Branches are named `feature/<story>-<topic>`. Commit messages follow the `type: summary` style (`feat:`, `ci:`, `docs:`, `chore:`) with a short explanation of what changed and why.

## Troubleshooting

More detail on each of these is in [docs/DEBUGGING.md](docs/DEBUGGING.md).

### Setup and running locally

| Problem | Fix |
|---|---|
| PowerShell says "running scripts is disabled" | Type `npm.cmd` instead of `npm` (for example `npm.cmd test`). |
| `Failed to start: SESSION_SECRET is missing` | Add `SESSION_SECRET` to `.env` (or to your host's environment variables). |
| `/health` shows `"database":"unavailable"` | Check `DATABASE_URL`: paste the whole string, with no quotes and no extra spaces, and make sure the database is running. |
| A long "SSL modes" warning appears at startup | A harmless notice from the `pg` library. The app works normally. |
| `Port 3000 is already in use` | Stop the other program, or set `PORT=3001` in `.env`. |
| `bcrypt` fails to install | Use a current Node.js LTS release, delete `node_modules`, and run `npm install` again. |
| `Terminate batch job (Y/N)?` or "Debugger attached" in a terminal | Harmless. Type `Y` and press Enter for the first. |

### Tests

| Problem | Fix |
|---|---|
| "22 skipped" in the test summary | Normal without a database: the integration tests need `TEST_DATABASE_URL`. They always run in GitHub Actions. |
| Integration tests fail with `ECONNREFUSED` | Postgres is not running at the address in `TEST_DATABASE_URL`. |
| Integration tests fail with `permission denied for database` | The test user must be able to create schemas. Use a database you own. |
| A test fails only in GitHub Actions | Open the failed run in the **Actions** tab and expand the failing step. Run the same command locally with `TEST_DATABASE_URL` set. |

### Using the app

| Problem | Fix |
|---|---|
| Everything redirects to the login page | Your session ended. Log in again. |
| The live site is slow on the first visit | The free host sleeps when idle. Wait about a minute and refresh. |
| "Could not reach DueTmr" message | Check your connection. If the server was asleep, try again in a minute. |
| The weekly plan is empty | Check your study hours in setup: days set to 0 get nothing planned. Assignments with no hours left are not planned. |
| A warning says work will not fit | Add study hours in setup, log hours you have already worked, or lower the estimate. The warning clears as soon as the plan fits. |
| The plan puts work on the wrong day | The plan uses the time zone saved from your browser when you open the dashboard. Reload the dashboard after travelling. |
| No reminder email arrived | Check that reminders are on in setup, the work is open and due within 48 hours, and your spam folder. Each assignment is reminded once, unless its due date changes. |

### Deployment and pipeline

| Problem | Fix |
|---|---|
| Deploy job fails: `RENDER_DEPLOY_HOOK_URL secret is not set` | Add the secret in GitHub (see [One-time setup](#one-time-setup)). |
| Deploy job fails waiting for `/health` | The new version did not start. Read Render → **Logs**; usually a missing environment variable. |
| A pull request can be merged with failing tests | Turn on branch protection for `main` and require the **Tests** check. |
| Render deploys before the tests finish | Set Render's **Auto-Deploy** to **Off**; the pipeline deploys instead. |
| Reminders step warns `CRON_SECRET is not set` | Add `CRON_SECRET` to both GitHub secrets and Render environment variables, with the same value. |
| Reminders step fails with HTTP 401 | The two `CRON_SECRET` values differ. Copy the same value into both. |
| Scheduled jobs stopped running | GitHub pauses scheduled workflows after 60 days without repository activity. Re-enable it in the **Actions** tab. |
| The live site shows `unavailable` for the database | In Render, open **Environment** and check that `DATABASE_URL` holds only the connection string. |

## Known limitations

- **Today's full hours count in the plan**, even late in the evening.
- **The plan works in hours per day, not times of day.** Work due on a given day may use that whole day's hours.
- **Logged hours cannot be corrected.** Hours can only be added, not edited or removed.
- **No password reset or email verification.**
- **No login rate limiting** and no CSRF tokens. Cookies use `sameSite=lax`, which blocks most cross-site requests.
- **Reminders are checked hourly**, so one can arrive up to an hour after work enters the 48-hour window. Brevo's free plan allows 300 emails a day.
- **Lists are not paginated.** The app is designed for the size of one student's workload.
- **Database tables are created at startup** rather than through migrations.
- **Free hosting sleeps** when idle, and its limits can change.

## Future enhancements

- Password reset, correcting logged hours, and migrations.
- Spreading the plan more evenly instead of filling the earliest days first, and planning around specific times of day.
- Importing deadlines from a learning management system calendar and syncing study blocks with Google Calendar.
- Learning from actual study time to improve estimates, and shared plans for group projects.
- Accessibility testing with screen readers and usability testing with more students.
