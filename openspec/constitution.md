# teachdash Constitution

Non-negotiable principles for every change. Proposals, designs, tasks and code
MUST comply. Changing this file requires explicit approval from the project owner.

## 1. Workflow

The workflow (roles, steps, gates) is in `openspec/workflow.md`.

## 2. Testing (backend)

- JUnit 5 + Testcontainers (real Postgres, never H2) + RestAssured.
- One test per spec scenario. `@DisplayName` starts with the scenario ID, e.g.
  `@DisplayName("[accounts/R4-S2] Teacher cannot call admin endpoints")`.
- Test body is structured with `// given`, `// when`, `// then` comments.
- Every spec scenario has a matching test. CI runs `scripts/check-scenario-coverage.sh`
  and fails on a missing test.
- Frontend: Vitest for logic, Playwright E2E for key user flows. No review gate.
- Every new or changed backend and Vitest test is proven able to fail: break the
  production code it covers, see it fail for the right reason, restore the code. The
  report names the break and the failure. In pass 1 the red run is this proof. An e2e
  test has none, because it runs only on `main`, so what Vitest can check goes to Vitest.

### Red (pass 1)

- Write backend tests for every scenario; they MUST compile and fail for the right
  reason: each test fails at its THEN step because the behaviour is missing — not in
  setup, not because classes are missing.
- Test setup MUST NOT depend on endpoints that are not implemented yet (create data
  and sessions directly).
- Pass 1 may add only:
  - **stubs** that return 501, each marked with a `STUB` comment; pass 2 rewrites them;
  - **schema migrations** — permanent production code; the engineer reviews them
    as production code at the test review gate. One exception: a stub or migration that needs no
    `reviewer` round at the tests gate (`openspec/workflow.md` "Gates") is first read at the code gate.

### Approved tests

Approved tests MUST NOT be changed. If one looks wrong, stop and ask the engineer; an agent that cannot ask the engineer reports to the agent that started it. In an unattended run the main agent decides, unless the change weakens what the scenario checks (fewer assertions or a changed THEN), which stays a stop-list item. A fresh `reviewer` checks the test diff against the scenario.

## 3. Architecture

Monorepo:

```
backend/    Spring Boot (Java, Gradle) — REST + WebSocket
frontend/   React + TypeScript + Vite
infra/      docker-compose, Caddyfile, Grafana Alloy config, encrypted secrets
openspec/   specs and changes
```

- **Database:** PostgreSQL. Schema changes only via Flyway migrations in `backend/`.
  Migrations are forward-only; never edit an applied migration.
- **Frontend** is static files served by Caddy. One domain: `/api/*` and `/ws/*`
  are proxied to the backend — no CORS.
- **Whiteboard:** Excalidraw on the frontend, Spring WebSocket relay on the backend.
- **Terms:** a *lesson* is content inside a course. A *class* is a scheduled call
  with a student. "Lesson" never means a class.
- **Video:** external provider (LiveKit Cloud); no custom WebRTC. Until it is built,
  a class holds a meeting link.
- **Roles:** admin, teacher, student. Authorization is checked on the backend for
  every endpoint; the frontend only hides UI.

### Code layout (backend)

Package by feature first, then by role inside the feature:

```
com/teachdash/
  <feature>/          e.g. accounts
    api/              controllers
      dto/            request/response records
    domain/           entities, enums, services
    persistence/      repositories
  common/             cross-feature code: security, errors, clock
```

`dto/` holds the request and response records of controllers. A record that the domain or persistence layer returns or uses (for example `UserSummary` and `TeacherName`) lives in `domain/`, so persistence does not depend on the web layer.

Classes used across subpackages are `public`. Tests mirror the main packages;
test helpers shared across features live in `com.teachdash.support`, helpers
for one feature in `com.teachdash.<feature>.support`.

## 4. Secrets

- Never commit plaintext secrets. Local: `.env` (gitignored), `.env.example` is
  committed and lists every variable.
- Config comes from environment variables; no secrets in `application.yml`.
- A new variable or secret, or deployment work: also see `docs/deployment.md`
  (production secrets and deploy).

## 5. Observability

- Backend logs structured JSON to stdout (Spring Boot structured logging). No log
  files. Never log secrets, passwords, tokens or full personal data.
- Never put text a user selects, students' answers, or LLM prompts and replies into
  logs, traces or metrics. Record IDs, sizes and outcomes instead.
- Metrics: Actuator + Micrometer (Prometheus format). Traces: OpenTelemetry Java agent.
- Grafana Alloy on the server ships logs, metrics and traces to Grafana Cloud.

## 6. Deployment

- Flyway runs on application start.
- Environments: local and prod. No staging for now.
- Pipeline, server and backups: `docs/deployment.md`.

## 7. Simplicity

- Prefer boring, well-known libraries. Add a dependency only with a stated reason
  in `design.md`.

## 8. Multiple teachers

- The platform serves several teachers from day one (about 1000 teachers).
- One shared database. Teacher-owned data (students' enrolments, courses, lessons
  and their content, classes, share links, materials) carries an owning `teacher_id`.
- A teacher sees and changes only their own data. Every backend query on
  teacher-owned data is scoped by the current teacher; tests cover access to
  another teacher's data.
- Exception: sharing by link. A teacher may create a link to their own course or
  lesson. Another teacher who opens it gets a read-only preview and may copy it.
  Without a link, other teachers see nothing. A copy is an independent record owned
  by the copying teacher; later edits to the original or the copy do not affect the
  other.
- Student data, answers, homework results and progress are never shared and stay
  private to the teacher.
- A student has at most one teacher.
- Admin manages accounts and can read all data, including any teacher's courses
  and lessons, except what students produce (answers, homework results).

## 9. Subjects and languages

- A course may teach any subject. The core (courses, lessons, classes) MUST NOT
  depend on the subject.
- Every course has an instruction language (the language it is taught in). A course
  MAY also have a target language (the language it teaches). Both are ISO 639-1
  codes from a configured list of supported languages, initially `en` and `ru`;
  other languages are added on request. Code MUST NOT hard-code specific languages;
  language-specific behaviour (answer normalisation, LLM prompts) comes from
  per-language settings.
- A course's languages never change after it is created.
- A lesson joins or is copied only into a course with the same (instruction,
  target) pair. A course without a target language matches only courses with the
  same instruction language and no target language.
- A course does not record who takes it: students with different native languages
  may take the same course. Every student and every teacher has a native language
  from a configured list of native languages (ISO 639-1 codes). A student's is set by
  their teacher or chosen by the student when joining through a link, and is student
  data (section 8); a teacher's is set by the admin when creating the account and
  changed by the teacher. The supported course languages are a subset of that list.
- Language features (translation, vocabulary) apply only to courses with a target
  language. Translation goes from the course's target language into the reader's
  native language (a student's or a teacher's), so every language in the list of
  native languages MUST be supported as a translation target. A reader whose native language is the target
  language gets no translation.
- Features that handle learning content MUST work for every supported language,
  including Cyrillic text; specs include scenarios for `en` and `ru`.
- The UI language is separate from course languages. The first release ships the UI
  in English and Russian; every UI string goes through i18n.

## 10. Access from Russia and the EU

- The platform MUST be usable on fixed-line internet from both Russia and the EU.
  Mobile internet in Russia is not required.
- The browser reaches the app and its files only through the app's own domain. Direct
  links to third-party storage or CDNs are not used, because they can be throttled or
  blocked in Russia.
- Any other external service the browser must reach, such as video, is checked for
  access from both places before it is chosen.
- Exception: YouTube videos. A teacher may add a YouTube video to a lesson; the
  browser loads it directly from YouTube in an embedded player. YouTube is throttled
  in Russia, so a teacher who chooses it accepts that students there may not be able
  to watch. YouTube is the only embedded video host; any other video URL is shown
  as a plain link.
- A hosting provider is tested from inside Russia before it is chosen.
