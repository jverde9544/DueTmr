# DueTmr

> An assignment planner that helps college students decide what to work on next.

**Live app:** <https://duetmr.onrender.com>  
**Project board (Jira):** <https://joseverdeb05.atlassian.net/jira/software/projects/DUET/boards/68>  
**Author:** Jose Verdejo · CPSC 3103 Software Development, Southern Wesleyan University

> The app runs on a free hosting plan that sleeps when idle. The first page load after a quiet period can take about a minute.

## Contents

[The problem](#the-problem) · [Sprint 1 features](#sprint-1-features) · [Screenshots](#screenshots) · [Getting started](#getting-started) · [Using the app](#using-the-app) · [Architecture](#architecture) · [Testing](#testing) · [Deployment](#deployment) · [Git workflow](#git-workflow) · [Troubleshooting](#troubleshooting) · [Known limitations](#known-limitations) · [Planned enhancements](#planned-enhancements)

## The problem

Students juggling several courses track deadlines across learning management systems, calendars and memory. A list of due dates does not say what to work on today or whether the work still fits before the deadline. The result can be late submissions, last-minute cramming and avoidable stress.

DueTmr's goal is to turn a pile of deadlines into a clear answer to **"What should I do next?"** Students enter their courses, how many hours they can study each day, and each assignment's due date, estimated hours and grade weight.

## Sprint 1 features

Sprint 1 is the MVP: *a student can sign up, set up courses and track assignments in a deployed app.* All four stories are built, tested and deployed.

| Story | What a student can do | Acceptance criteria met |
|---|---|---|
| **DUET-1** Account access | Create an account, log in and log out | Valid email and a password of at least 8 characters creates an account. A wrong login shows one message that does not say which field was wrong. After logging out, private pages redirect to the login page. |
| **DUET-2** First-time setup | Add courses and set daily study hours | New users with no courses are sent to a setup page. Hours from 0 to 12 can be set for each weekday. Courses and hours can be edited later. |
| **DUET-3** Manage assignments | Add, edit and delete assignments | Title, course, due date and estimated hours are required; grade weight is optional. Each invalid field shows its own message beside it. Deleting asks for confirmation. |
| **DUET-4** Dashboard and progress | See open work and record progress | Open assignments are listed by due date with overdue ones highlighted. Logging hours reduces the remaining estimate. Completed assignments move to their own list and can be reopened. |

Coming in later sprints: priority ranking, a seven-day study plan, overload warnings and email reminders (Sprint 2), then integration tests, CI/CD and monitoring (Sprint 3). See [Planned enhancements](#planned-enhancements).

## Screenshots

| Log in or create an account | First-time setup |
|---|---|
| ![Login page](docs/screenshots/login.png) | ![Setup page with courses and weekly study hours](docs/screenshots/setup.png) |

| Manage assignments | Dashboard with an overdue item |
|---|---|
| ![Assignments page with a form and a list](docs/screenshots/assignments.png) | ![Dashboard showing open and completed assignments](docs/screenshots/dashboard.png) |

**Unit tests passing**

![Terminal showing all tests passing](docs/screenshots/tests.png)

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

Open `.env` and fill in two values:

| Variable | What it is |
|---|---|
| `DATABASE_URL` | Your PostgreSQL connection string, for example the one Neon shows under **Connect**. Paste it with no quotes. |
| `SESSION_SECRET` | A long random string. Generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `PORT` | Optional. Defaults to `3000`. |

Never commit `.env`. It is already listed in `.gitignore`.

### Run it

```bash
npm start
```

Open <http://localhost:3000>. The database tables are created automatically the first time the server starts. To confirm the database connection works, open <http://localhost:3000/health>; it should show `"database":"connected"`.

> **Windows PowerShell:** if you see "running scripts is disabled", type `npm.cmd` instead of `npm` (for example `npm.cmd start`).

### Run the tests

```bash
npm test
```

The tests do not need a database or a `.env` file. See [Testing](#testing).

## Using the app

1. **Create an account.** On the home page choose **New here? Create an account** and enter an email and a password of at least 8 characters.
2. **Add your courses.** You are sent to the setup page. Add at least one course, pick a color, and use **Edit** or **Delete** to change them later.
3. **Set your study hours.** Enter the hours you can study on each weekday (0 to 12, in half-hour steps) and choose **Save hours**.
4. **Add assignments.** From the dashboard choose **Manage assignments**. Enter a title, course, due date and time, and estimated hours. Grade weight is optional.
5. **Work through the dashboard.** Open assignments appear soonest first, and anything past its due date is marked **Overdue**. Type the hours you worked and choose **Log hours** to see how much time is left. Choose **Mark complete** when you are done; the assignment moves to **Completed**, where **Reopen** brings it back.

### Pages and API

The app is one Express service that serves both the pages and a JSON API. Every route below except registration, login, logout and `/health` requires a logged-in user.

| Page | Purpose |
|---|---|
| `/` | Log in or create an account |
| `/setup` | Courses and weekly study hours (private) |
| `/assignments` | Add, edit and delete assignments (private) |
| `/dashboard` | Open and completed work (private) |

| Method and path | Purpose |
|---|---|
| `POST /api/register`, `/api/login`, `/api/logout` | Account access |
| `GET /api/me` | The current user |
| `GET, POST /api/courses` · `PUT, DELETE /api/courses/:id` | Courses |
| `GET, PUT /api/settings/hours` | Study hours for each weekday |
| `GET, POST /api/assignments` · `PUT, DELETE /api/assignments/:id` | Assignments |
| `POST /api/assignments/:id/progress` | Log hours worked (`{ "hours": 1.5 }`) |
| `POST /api/assignments/:id/complete`, `/reopen` | Complete or reopen an assignment |
| `GET /api/dashboard` | `{ open: [...], completed: [...] }` |
| `GET /health` | Server and database check |

Validation errors return `400` with a message for each field, for example `{ "error": "...", "fields": { "title": "Title is required." } }`.

## Architecture

DueTmr is a layered Node.js application: plain HTML, CSS and JavaScript in the browser, an Express server, and PostgreSQL.

```mermaid
flowchart TB
  Browser["Browser<br/>HTML, CSS, JavaScript"] -->|HTTP| Routes
  subgraph Server["Express server (Node.js)"]
    Routes["Routes<br/>HTTP in and out"] --> Services["Services<br/>business rules and validation"]
    Services --> Repos["Repositories<br/>all SQL"]
  end
  Repos -->|SQL| DB[("PostgreSQL on Neon")]
```

| Layer | Folder | Responsibility |
|---|---|---|
| User interface | `public/`, `private/` | Pages and the JavaScript that calls the API. Pages in `private/` are only served to logged-in users. |
| Routes | `src/routes/` | Read the request, call a service, send the response. No business rules. |
| Services | `src/services/` | Validation and business rules, such as password checks, hour limits and what counts as overdue. |
| Repositories | `src/repositories/` | The only place SQL is written. |
| Database | `src/db.js`, `src/db/` | Connection pool and table creation. |

### Design patterns

- **Repository pattern.** Each repository hides how data is stored behind methods such as `create` and `findByEmail`. Services never write SQL, so their rules can be unit tested with in-memory fake repositories and no database. It also keeps the option open to change storage later.
- **Service layer.** Business rules live in one place, separate from HTTP and from SQL, so each can change without touching the others.
- **Dependency injection.** `createApp(db, options)` receives its database, repositories and clock instead of creating them. Tests pass in fakes, and the real server passes in the real ones.
- **Strategy pattern (planned, Sprint 2).** Each ranking method will sit behind the same interface so students can switch methods without changing the planner.

### Technical decisions

- **One Express service for pages and API.** This keeps deployment simple for one developer and avoids cross-origin setup.
- **Plain JavaScript front end.** Less tooling leaves more time for the planning logic and tests. Pages build their content with `textContent`, never `innerHTML`, so text entered by users cannot inject markup.
- **PostgreSQL.** The data is relational: users have courses, and courses have assignments.
- **Sessions stored in the database.** The server keeps no session state in memory, so more instances can be added later. Cookies are `httpOnly` and `sameSite=lax`, and are `secure` over HTTPS.
- **Passwords and login.** Passwords are hashed with bcrypt. Every login failure returns the same message, and an unknown email still runs a password comparison so response time does not reveal which emails exist. The session id is regenerated at login to prevent session fixation.
- **Users can only reach their own data.** Every query is limited to the logged-in user, through the course that owns each assignment. Another user's record returns "not found".
- **Per-field validation messages.** The service reports every problem at once as `fields`, so the page can show each message beside its input.
- **Tables are created at startup** with `CREATE TABLE IF NOT EXISTS`. This is simple for an MVP; a migration tool is a possible later step.
- **Consistent error handling.** Expected errors (`AppError`) become clean JSON responses. Unexpected errors are logged and return a friendly 500.

### Database

| Table | Key columns |
|---|---|
| `users` | `id`, `email` (unique), `password_hash`, `study_hours` (hours for each weekday), `reminders_on` |
| `courses` | `id`, `user_id`, `name`, `color`. A student cannot have two courses with the same name. |
| `assignments` | `id`, `course_id`, `title`, `due_at`, `est_hours`, `done_hours`, `weight`, `completed_at` |
| `session` | Login sessions, managed by `connect-pg-simple` |

Deleting a course deletes its assignments.

### Project structure

```text
DueTmr/
├── public/              Pages and scripts anyone can load (login page, styles, page scripts)
├── private/             Pages served only to logged-in users
├── src/
│   ├── server.js        Starts the server
│   ├── app.js           Builds the Express app from its parts
│   ├── db.js            PostgreSQL connection pool
│   ├── db/              Table creation
│   ├── routes/          HTTP layer
│   ├── services/        Business rules and validation
│   ├── repositories/    All SQL
│   ├── middleware/      Login checks
│   └── errors.js        Shared error type
├── tests/               Jest tests and in-memory fake repositories
├── docs/screenshots/    Images used in this README
├── .env.example         Template for your local settings
└── package.json
```

## Testing

**Approach.** Unit tests use [Jest](https://jestjs.io/) and cover the business rules in the service layer. They run against in-memory fake repositories, so they are fast and need no database. [Supertest](https://github.com/ladjs/supertest) tests the routes with real HTTP requests against the same fakes. Each feature has success cases and failure cases, and every feature that handles user data has a test that one student cannot read or change another student's records.

**Last run: 135 tests in 10 files, all passing.**

| Area | What is tested |
|---|---|
| Accounts | Email and password rules, hashing, duplicate emails, identical messages for wrong password and unknown email, login and logout, private pages blocked after logout |
| Courses and hours | Name and color validation, duplicate names, edit and delete, 0 to 12 hour limits |
| Assignments | A message for each invalid field, optional grade weight, edit and delete, sorting by due date |
| Dashboard | Due-date order, overdue detection, logging hours, remaining time never below zero, complete and reopen |
| Ownership | One student cannot see, edit, delete or log hours on another student's data |

**Coverage** (run `npm test -- --coverage --collectCoverageFrom='src/**/*.js'`):

| Layer | Statements |
|---|---|
| Services (business rules) | 97% |
| Routes | 96% |
| All source files | 82% |

Repositories (SQL), `server.js`, `db.js` and table creation are not covered by the unit tests because they need a real database. They were checked by hand and by running the app against a real PostgreSQL database. Integration tests that cover them are planned for Sprint 3.

**Manual checks.** Before each merge, each story's acceptance criteria were tried in the browser locally, then again on the live site after deployment, including the error cases.

## Deployment

The app is hosted on [Render](https://render.com) as a Node web service, with the database on [Neon](https://neon.com). Render deploys automatically when changes are merged into `main`.

| Setting | Value |
|---|---|
| Branch | `main` |
| Build command | `npm install` |
| Start command | `npm start` |
| Environment variables | `DATABASE_URL`, `SESSION_SECRET` |

To deploy your own copy, create a Render web service from your fork with the settings above and add the two environment variables. `GET /health` returns `{"status":"ok","database":"connected"}` when the app and database are working.

## Git workflow

Each story was built on its own feature branch, with clear commit messages, and merged through a pull request after its tests passed.

| Pull request | Branch | Work |
|---|---|---|
| [#1](https://github.com/jverde9544/DueTmr/pull/1) | `feature/setup` | Express server, database connection, health check |
| [#2](https://github.com/jverde9544/DueTmr/pull/2) | `feature/US1-auth` | DUET-1: accounts and login |
| [#3](https://github.com/jverde9544/DueTmr/pull/3) | `feature/US2-setup` | DUET-2: courses and study hours |
| [#4](https://github.com/jverde9544/DueTmr/pull/4) | `feature/US3-assignments` | DUET-3: assignments |
| [#5](https://github.com/jverde9544/DueTmr/pull/5) | `feature/US4-dashboard` | DUET-4: dashboard and progress |

Branches are named `feature/<story>-<topic>`. Commit messages follow the `type: summary` style (`feat:`, `chore:`, `docs:`) with a short explanation of what changed and why.

## Troubleshooting

| Problem | Fix |
|---|---|
| PowerShell says "running scripts is disabled" | Type `npm.cmd` instead of `npm` (for example `npm.cmd test`). |
| `Failed to start: SESSION_SECRET is missing` | Add `SESSION_SECRET` to `.env` (or to your host's environment variables). |
| `/health` shows `"database":"unavailable"` | Check `DATABASE_URL`: paste the whole string, with no quotes and no extra spaces, and make sure the database is running. |
| A long "SSL modes" warning appears at startup | A harmless notice from the `pg` library. The app works normally. |
| `Port 3000 is already in use` | Stop the other program, or set `PORT=3001` in `.env`. |
| `Terminate batch job (Y/N)?` in a terminal | Type `Y` and press Enter. |
| "Debugger attached" lines in a VS Code terminal | Harmless messages from VS Code's debugger. |
| `bcrypt` fails to install | Use a current Node.js LTS release, delete `node_modules`, and run `npm install` again. |
| Everything redirects to the login page | Your session ended. Log in again. |
| The live site is slow on the first visit | The free host sleeps when idle. Wait about a minute and refresh. |
| Render did not deploy after a merge | In Render, open **Settings → Build & Deploy** and set **Auto-Deploy** to **On Commit**, or choose **Manual Deploy → Deploy latest commit**. |
| The live site shows `unavailable` for the database | In Render, open **Environment** and check that `DATABASE_URL` holds only the connection string, not extra text. |

## Known limitations

- **No planning yet.** Study hours are saved but not used until the planner is built in Sprint 2. Assignments are ordered by due date only.
- **Logged hours cannot be corrected.** Hours can only be added, not edited or removed.
- **No password reset or email verification.**
- **No login rate limiting** and no CSRF tokens. Cookies use `sameSite=lax`, which blocks most cross-site requests.
- **Due times use the browser's time zone.** Overdue is judged against the server clock.
- **Lists are not paginated.** The app is designed for the size of one student's workload.
- **Database tables are created at startup** rather than through migrations.
- **Free hosting sleeps** when idle, and its limits can change.
- **No automated pipeline yet.** Tests are run by hand before each merge. GitHub Actions comes in Sprint 3.
- **Repositories have no automated tests yet.** See [Testing](#testing).

## Planned enhancements

**Sprint 2 (feature development)**
- Two ranking methods behind the Strategy pattern: *Deadline first* and *Balanced* (due date, hours and weight), each with a short reason.
- A seven-day study plan that fits the hours available each day.
- Warnings when an assignment cannot be finished before its due date.
- Email reminders for work due within 48 hours, which students can turn off.

**Sprint 3 (testing and deployment)**
- Integration tests and a GitHub Actions pipeline that runs tests on every pull request and deploys only when they pass.
- Uptime monitoring and a friendly error page.
- Accessibility and mobile checks, and testing with real students.

**Later ideas**
- Password reset, correcting logged hours, and migrations.
- Importing deadlines from a learning management system calendar and syncing study blocks with Google Calendar.
- Learning from actual study time to improve estimates, and shared plans for group projects.
