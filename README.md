# teachdash

A lightweight teaching platform for tutors of any subject and their students: courses of lessons
with exercises, homework and live lessons. Each course has an instruction language (English or
Russian for now) and may have a target language.

Built spec-first with [OpenSpec](https://github.com/Fission-AI/OpenSpec): specs live in `openspec/`.

## Run locally

Needs Docker.

```
docker compose up --build --wait
```

`--wait` returns once Postgres, the backend and the web container are healthy (it fails if one
never becomes healthy). The web container starts without waiting for the backend, so with the
backend down it still serves the page, which shows "The server cannot be reached."

By default the backend listens on http://localhost:8080 (`/actuator/health`) and Postgres on
`localhost:5432`, both bound to the loopback interface. The dev credentials, including the
first admin (`admin@example.com` / `admin-dev-password`), are in `infra/dev.env`. They are
for local use only. To override a value, put it in a root `.env` (see `.env.example`).
Stop with `docker compose down -v`.

Backend tests: `cd backend && ./gradlew test` (needs Docker for Testcontainers).

## Frontend

Needs Node 26 (`frontend/.nvmrc`). With the stack running (`docker compose up --build --wait`), the
container serves the built app on http://localhost:8081 by default and proxies `/api/*` to the backend.
Use it for E2E and to check the real setup. For development, `cd frontend && npm ci && npm run dev`
starts Vite on http://localhost:5173, which proxies `/api` to the backend on 8080 by default. Set
`APP_BASE_URL=http://localhost:5173` in a root `.env` so links sent to users (set-password, reset,
email verification) point at Vite.

Health endpoints (default ports): the backend at http://localhost:8080/actuator/health (on 8081 that path returns
the app), the web container at http://localhost:8081/healthz. The `/api/*` target defaults to
`backend:8080`; set `BACKEND_UPSTREAM` in a root `.env` to change it. Checks: `npm run lint`, `npm run format:check`, `npm test`, `npm run build`.

The placeholder page checks the backend once on load, when the tab becomes visible and when the
browser comes back online; it does not poll. A page opened before the backend is up shows
"unreachable" until you reload it or switch back to the tab.

### Two clones on one machine

Two clones can run their own stacks at the same time. In the second clone, put these in a root
`.env` (it is ignored by git). The second clone has `infra/dev.env` from git, as the first one does. Set `COMPOSE_PROJECT_NAME` before the first `up`: a clone
that does not set it is the same compose project `teachdash` as the first one, so its `up`
recreates the first clone's containers and shares its volumes.

| Variable | Default | What it sets |
| --- | --- | --- |
| `COMPOSE_PROJECT_NAME` | `teachdash` | compose project name (containers, volumes, network) |
| `TEACHDASH_DB_PORT` | 5432 | Postgres on `127.0.0.1` |
| `TEACHDASH_BACKEND_PORT` | 8080 | backend on `127.0.0.1` |
| `TEACHDASH_SMTP_PORT` | 1025 | Mailpit SMTP on `127.0.0.1` |
| `TEACHDASH_MAIL_UI_PORT` | 8025 | Mailpit web UI on `127.0.0.1` |
| `TEACHDASH_WEB_PORT` | 8081 | web container on `127.0.0.1` |
| `APP_BASE_URL` | set in `infra/dev.env` | origin used in mail links |

Set all five ports, not only some: a clone with its own project name but a partial port set still
collides on the bind (for example, with only the web port set the second `up` fails because 5432 is
already allocated). Example root `.env` for a second clone (no secrets):

```
COMPOSE_PROJECT_NAME=teachdash-b
TEACHDASH_DB_PORT=15432
TEACHDASH_BACKEND_PORT=18080
TEACHDASH_SMTP_PORT=11025
TEACHDASH_MAIL_UI_PORT=18025
TEACHDASH_WEB_PORT=18081
APP_BASE_URL=http://localhost:18081
```

`APP_BASE_URL` is set next to the web port and does not follow it by itself (issue #831 asked for it
to follow the chosen web port; this departs from that). `infra/dev.env` is the include `env_file`,
used only as a source for `${...}` interpolation, and it sets `APP_BASE_URL`, so a compose default
such as `${APP_BASE_URL:-http://localhost:${TEACHDASH_WEB_PORT:-8081}}` would never apply. That is
why a clone that changes the web port sets `APP_BASE_URL` next to it. A clone that sets the web port
and forgets `APP_BASE_URL` gets mail links that point at the other stack's port.

A variable set in the shell beats the same variable in the root `.env`. Playwright reads
`TEACHDASH_WEB_PORT` and Vite reads `TEACHDASH_BACKEND_PORT` from the same places (shell, then the
root `.env`, then the default), so the tests and `npm run dev` of that clone follow its ports. When
5173 is busy, Vite takes the next free port; if you set `APP_BASE_URL` for Vite, use the port it
printed.

Two suites run from one tree (for example two Playwright runs with different ports) share `frontend/playwright-report`, `frontend/test-results` and `.last-run.json`, so such runs pass their own `--output` and use their own report folder (or `--reporter=line`); runs from two clones do not share them.

Browsers share cookies across ports on `localhost`, so signing in to one clone's app can sign you
out of the other. Playwright contexts are separate. For manual checks use a separate browser
profile or a private window.

### Frontend tests

Unit tests (Vitest) need no stack: `cd frontend && npm ci && npm test`.

E2E tests (Playwright) run against the container on http://localhost:8081 by default, in desktop Chromium
and in Chrome and Safari phone profiles. Once, install the
browsers (after `npm ci`, so the locked version is used):
`cd frontend && npx --no-install playwright install chromium webkit`. Then start the stack
(`docker compose up --build --wait`) and run `npm run test:e2e`. Run `docker compose up -d --wait` first if the stack was
stopped. If the web container or the backend is down, the run stops with a message saying which. The HTML report goes to `frontend/playwright-report/`.

Everything but e2e in one command, from the repo root: `scripts/full-build`. It skips a half (backend or frontend) that did not
change since its last green run (`--all` runs everything) and waits if another clone is building. On `main` CI runs the e2e tests after each merge.

Spec coverage check, from the repo root: `scripts/check-scenario-coverage.sh` (needs `npm ci` in `frontend/` first).
