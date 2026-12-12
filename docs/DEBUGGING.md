# Debugging DueTmr

How to find and fix problems, from the quickest checks to the deepest. For quick answers to common problems, see [Troubleshooting](../README.md#troubleshooting) in the README.

## 1. Start with `/health`

Open `/health` (locally <http://localhost:3000/health>, live <https://duetmr.onrender.com/health>).

| Response | Meaning | Next step |
|---|---|---|
| `{"status":"ok","database":"connected","commit":"abc1234",...}` | App and database are fine. `commit` is the deployed version. | Look at the browser or the logs for the specific request. |
| `{"status":"error","database":"unavailable"}` (HTTP 503) | The app runs but cannot reach PostgreSQL. | Check `DATABASE_URL` (no quotes, no spaces) and that the Neon project is running. The log line `Health check failed` gives the reason. |
| No response, or it takes about a minute | The free Render instance is asleep or restarting. | Wait a minute and retry. If it never answers, read Render → **Logs** for a startup error. |
| An old `commit` after a merge | The new version has not deployed. | Check the **Deploy to Render** job in GitHub → **Actions**. |

## 2. Read the logs

Every log entry is one line of JSON:

```json
{"time":"2026-12-12T04:40:12.260Z","level":"error","message":"Unexpected error","requestId":"af9cb241-...","method":"POST","path":"/api/assignments","error":{"name":"Error","message":"...","stack":"..."}}
```

- **Locally**: the terminal running `npm start`.
- **Live**: Render → your service → **Logs**. Use the search box.

| Level | Used for |
|---|---|
| `info` | Startup, reminder job summaries |
| `warn` | Bad requests from the client (invalid JSON, body too large) |
| `error` | Unexpected errors, failed health checks, failed emails, database pool errors, unhandled promise rejections |

### Trace one request

Every response carries an `X-Request-Id` header, and every 500 response includes `requestId` in its JSON. To trace a problem:

1. In the browser, open **DevTools → Network**, click the failing request, and copy `X-Request-Id` from the response headers (or `requestId` from the response body).
2. Search the logs for that id. The matching line has the method, path and full stack trace.

## 3. Check the browser

Open **DevTools** (F12):

- **Console**: JavaScript errors in the page scripts. Red `401` entries on the login page are normal (it checks whether you are already logged in).
- **Network**: each API call's status and response. A `400` response's `fields` object says which input is wrong; a `401` means the session ended; a `404` on your own data usually means the id is wrong or belongs to another account.

All private pages call the API through `public/api.js`. If a page seems stuck, check that `api.js` loaded before the page script.

## 4. Reproduce it in a test

The fastest way to fix a logic bug is to capture it in a failing test first.

```bash
npx jest tests/planner.test.js             # one file
npx jest -t "overdue work comes first"     # tests whose name matches
npx jest --watch                           # rerun as you edit
```

- Services, ranking and planning take a `now` value, so date bugs can be reproduced with an exact time: `createApp(db, { now: () => new Date('2026-12-11T12:00:00Z') })` or `buildPlan({ ..., now })`.
- `tests/fake*Repository.js` are in-memory stand-ins for the database. If a bug only appears with the real database, add an integration test in `tests/integration/` and run it with `TEST_DATABASE_URL` set.
- Planner bugs: call `buildPlan()` from a test with the student's assignments, hours and time zone. It is a pure function, so the output depends only on its input.

To debug in VS Code, open a **JavaScript Debug Terminal** and run `npx jest <file>`; breakpoints in `src/` will stop.

## 5. Look at the database

Use the Neon **SQL Editor** (or `psql "$DATABASE_URL"`). Useful queries:

```sql
-- A student's settings
SELECT id, email, study_hours, ranking_method, time_zone, reminders_on
FROM users WHERE email = 'student@example.com';

-- Their assignments, with remaining hours and reminder state
SELECT a.id, a.title, a.due_at, a.est_hours, a.done_hours,
       a.est_hours - a.done_hours AS remaining, a.completed_at, a.reminder_sent_at
FROM assignments a JOIN courses c ON c.id = a.course_id
WHERE c.user_id = (SELECT id FROM users WHERE email = 'student@example.com')
ORDER BY a.due_at;

-- Let an assignment be reminded again (for testing reminders)
UPDATE assignments SET reminder_sent_at = NULL WHERE id = 42;
```

## 6. Common issues and how they were diagnosed

| Symptom | Cause | How to confirm | Fix |
|---|---|---|---|
| Work planned on a day after it is due, or a day early | Wrong time zone saved | `SELECT time_zone FROM users ...` | Open the dashboard in the student's browser (it saves the browser's time zone), or update the column. |
| Plan empty although work is open | Study hours are 0 on the coming days, or no hours left on the work | `study_hours` and `remaining` in the queries above | Set hours in setup, or raise the estimate. |
| Warning will not go away | The work really does not fit before its due date | Add up the available hours from today to the due date | Log progress, add hours or change the estimate. |
| No reminder email | Reminders off, work completed, outside the 48-hour window, already reminded, or the job is not running | `reminders_on`, `completed_at`, `due_at`, `reminder_sent_at`; the **Scheduled jobs** run log | Fix the setting; check `CRON_SECRET` matches on GitHub and Render; check the `Reminder email failed` log line. |
| `Reminder email failed` with HTTP 400 or 401 | Brevo rejects the sender or the key | The message after `Brevo rejected the email` | Verify `MAIL_FROM` in Brevo; check `BREVO_API_KEY`. |
| `The request body is not valid JSON` | A client sent broken JSON | The `warn` log line with `entity.parse.failed` | Fix the client; the server is behaving correctly. |
| Login always fails after deploying | `SESSION_SECRET` changed or missing | Startup log | Set a stable `SESSION_SECRET` on Render. |

## 7. When the pipeline fails

Open GitHub → **Actions**, click the failed run, then the red job and step.

| Failed step | Likely cause | What to do |
|---|---|---|
| **Install dependencies** | `package-lock.json` out of date | Run `npm install` locally and commit `package-lock.json`. |
| **Run unit and integration tests** | A real test failure | The log names the test and shows expected versus received. Run that test locally (section 4). |
| **Trigger the Render deploy hook** | `RENDER_DEPLOY_HOOK_URL` secret missing or wrong | Copy the hook from Render → **Settings** into the GitHub secret. |
| **Wait for the new version to be healthy** | The new version crashed on start, or Render took longer than 10 minutes | Read Render → **Logs**. Usually a missing environment variable. |
| **Uptime check** (scheduled) | The site or database is down | Follow section 1. |
| **Run the reminder job** (scheduled) | `CRON_SECRET` differs between GitHub and Render (401), or the app errored (500) | Match the secrets; search the logs for the error. |

You can rerun a failed job with **Re-run jobs**, and run either workflow by hand with **Run workflow**.
