# Design: e2e-mail-smoke

UI design: none, no rendered UI changes.

No new dependency, no Flyway migration, no design token, radius or shadow.

## CI job `e2e-mail`

In `.github/workflows/ci.yml`, after `e2e`:

- `needs` and `if` identical to `e2e`: `[backend, format, vitest, frontend, coverage, scripts]` and `${{ !cancelled() && github.event_name != 'pull_request' }}`. So it runs on a push to `main` and on a manual run, also when one of those jobs failed.
- `runs-on: ubuntu-latest`, `timeout-minutes: 15`, no matrix.
- Steps, as in `e2e` and with the same pinned actions: checkout, `docker-mirror`, Node from `frontend/.nvmrc`, JDK 25, Gradle setup, restore of the Gradle cache (not saved), `bootJar`, stack, `npm ci`, the Playwright version, browser cache, system deps (timeout 8 minutes, same apt clean-up), browser (timeout 5 minutes), both for `chromium` only.
- Stack: `docker compose -f compose.yaml -f infra/docker-compose.ci.yml -f infra/docker-compose.mail-smoke.yml up --build --wait`.
- Browser cache key `playwright-${{ runner.os }}-<version>-mail-smoke`. The key ending in `desktop-chromium` belongs to a Chromium and WebKit set; a Chromium-only job that wrote it first would leave the `e2e` jobs with a cache without WebKit that is never saved again.
- Test step `Run the mail smoke specs`: `npx --no-install playwright test --config playwright.smoke.config.ts` in `frontend/`, `timeout-minutes: 8`: a hanging run fails the step and not the job, so the upload and the compose logs still run.
- On failure: upload `frontend/playwright-report/` (name `playwright-report-mail-smoke`, 7 days) and print `docker compose ... logs --no-color` with the three files.
- No `test-report-*` artifact. `main-red` prefixes the names from those reports with `e2e/`, and the artifact name pattern of the flaky record would match an `e2e-mail` one. The step name differs from `Run Playwright` for the same reason.

`ci-ok` gets `e2e-mail` in `needs`, `E2E_MAIL: ${{ needs.e2e-mail.result }}` in `env` and `e2e-mail=$E2E_MAIL` in the echo, and treats it like `e2e`: `success` or `skipped` on a pull request, only `success` otherwise. `main-red` gets it in `needs`; a failure is filed as `main red: e2e-mail <step>` without a test name. `e2e-flaky` and `scripts/flow/` stay unchanged (#1143).

The comment on `e2e` says a `main` run takes at most 10 of the 20 parallel jobs for e2e; with `e2e-mail` it is 11.

## Compose override

`infra/docker-compose.mail-smoke.yml`, only the backend:

```yaml
services:
  backend:
    environment:
      TEACHDASH_MAIL_DELIVERY: smtp
      MAIL_HOST: mailpit
      MAIL_PORT: "1025"
      MAIL_FROM: smoke@localhost
    depends_on:
      mailpit:
        condition: service_healthy
```

The `mailpit` service itself comes from `infra/docker-compose.dev.yml`. The `postgres` dependency of the base file stays.

It lifts no rate limit. The dev file already lifts the login and password-link limits. The rest is far below the defaults, with the one retry included:

| Limit | Default | Requests in one CI run at most |
|---|---|---|
| password reset per IP | 10 per 10 min | 2 (one per attempt of spec 2) |
| password reset per address | 3 per hour | 1 (each attempt has a new address) |
| mails per address | 5 per hour | 1 (set-password; the self-service reset does not use this throttle) |
| join preview / join / verification per IP | 120 / 30 / 30 per 10 min | 2 / 2 / 2 (spec 3) |

Every run starts a fresh stack, so counters do not carry over.

## Playwright config

`frontend/playwright.smoke.config.ts`: `testDir: 'e2e-smoke'`; one project `desktop-chromium` (`devices['Desktop Chrome']`); `workers: 1`; `baseURL` `http://localhost:${readPort('TEACHDASH_WEB_PORT', 8081)}`; `locale: 'en-US'`; `retries` 1 in CI, else 0; `forbidOnly` in CI; `timeout: 90_000`, because a spec may wait up to 30 s for each of two mails; `globalTimeout` of 7 minutes, below the 8 of the CI test step, so Playwright stops first and still writes its report; reporters `list` and `html` to `playwright-report` (never opened), no `json`; no global setup (`up --wait` already waits for the stack).

The folder is outside `e2e`, so the default config, the `e2e` job and `scripts/check-scenario-coverage.sh` do not see it.

## Helpers

`e2e-smoke/mailpit.ts`:

- `waitForMail(request, { to, subject })`: polls every 500 ms for at most 30 s. `GET http://localhost:${readPort('TEACHDASH_MAIL_UI_PORT', 8025)}/api/v1/search?query=to:<address>`, then `GET /api/v1/message/{ID}` for the `messages[].ID`, and returns the `Text` of the one whose `Subject` equals `subject`.
- `linkIn(text, baseURL, path)`: asserts, in this order, that the text holds no `{` and no `}`; that it holds exactly one URL; that the URL is alone on its line; that its origin equals that of `baseURL` and its path equals `path`. Returns the URL.

The braces come first, so a broken placeholder fails with that reason.

`e2e-smoke/teacher.ts`, `inviteTeacher(page, playwright, baseURL)`:

1. A separate request context: `loginAsAdmin`, then `csrfHeaders` again (the token changes at login).
2. `POST /api/admin/teachers` with `{name: 'Smoke Teacher', email, timeZone: 'UTC', nativeLanguage: 'en'}`, `email` = `smoke-<random UUID>@example.com`. Expect 201 and a body equal to `{id: <string>, mailedTo: email}`, so no `setPasswordLink`.
3. Mail to `email`, subject `Set your TeachDash password`; `linkIn(..., '/set-password')`.
4. Open the link, fill `setPassword.password` and `setPassword.confirm`, press `setPassword.submit`, expect `/teacher`.

It returns `{name, email, password}` and leaves the page signed in. Labels come from `src/i18n/en.json`, fields are filled with `fillChecked`. From `e2e/accounts.ts` the helpers and specs use `csrfHeaders`, `loginAsAdmin`, `fillChecked`, `loginInUi` and `logOut`; not `createTeacher*` or `createStudent`, which read `setPasswordLink`.

`logOut` only clicks the menu item, so a navigation right after it can abort the logout request and leave the teacher signed in. Every `logOut` in the specs and the shared helper is followed by `await expect(page).toHaveURL(/\/login$/)` before the next navigation.

## Specs

`teacher-invite.spec.ts`:

1. `inviteTeacher`.
2. `logOut`, wait for `/login`, then `loginInUi` with the password; `/teacher`.

`forgot-password.spec.ts`:

1. `inviteTeacher`, `logOut`, wait for `/login` (`/forgot-password` is for a signed-out visitor).
2. Open `/forgot-password`, fill `login.email`, press `forgotPassword.submit`; expect `forgotPassword.sent`. The answer is 202 with an empty body in both modes, so no link assertion.
3. Mail to the same address, subject `Reset your TeachDash password`; `linkIn(..., '/set-password')`.
4. Open it, set a second password, expect `/teacher`.
5. `logOut`, wait for `/login`, `loginInUi` with the new password; `/teacher`.

`join-verify.spec.ts`:

1. `inviteTeacher`; `POST /api/teacher/join-link` through `page.request` with `csrfHeaders`; 200, take `link`. Then `logOut` and wait for `/login`.
2. Open `link`, fill `join.name`, `join.email` (a new `smoke-<UUID>` address), `join.nativeLanguage` = `ru`, `join.password`, `join.confirm` (time zone stays at the browser's), press `join.submit`.
3. The answer of `POST /api/join-links/join` is 202 and its body equals `{mailedTo: email}`, so no `verifyLink`. The page shows `join.mailSent` with the address and the teacher's name.
4. Mail to that address, subject `Подтверждение регистрации в TeachDash`, text holds `Здравствуйте!`; `linkIn(..., '/verify-email')`.
5. Open it; it verifies on load. Expect `/student` and `join.joined` with the teacher's name, in English (the page language follows the browser).

## Type check and web image

- `frontend/tsconfig.node.json`: add `e2e-smoke` and `playwright.smoke.config.ts` to `include`, or nothing type-checks them.
- `frontend/Dockerfile.dockerignore`: add `frontend/e2e-smoke`. The web image runs `npm run build`, which type-checks what `tsconfig.node.json` includes; the specs import `../e2e/accounts`, and `frontend/e2e` is not in the image, so the image build would fail.

ESLint and Prettier cover the new files as they are; Vitest includes only `src/`.

## `CONTRIBUTING.md`

One line in the section "CI": `e2e-mail` runs on `main` after the merge, not on a pull request, and proves the mail path end to end against Mailpit (teacher invite, password reset, join verification, and their links).

## Red and green proof

1. Commit 1 turns `{link}` into `{link` in `backend/src/main/resources/mail/set-password.en.txt`. The text then has a brace and no filled link, and the mail is still sent with its usual subject. All three specs invite a teacher, so each fails on the brace assertion of `linkIn`.
2. The engineer starts `ci.yml` by hand on that head. A `backend` job may go red there (inferred: `AdminMailedLinksTest`); `e2e-mail` still runs because of `!cancelled()`.
3. After the `e2e-mail` job of that run has finished red, a plain revert is pushed. Pushing earlier would leave the engineer no certain head; the order is fixed.
4. The engineer starts a second run on the revert head; its `e2e-mail` job is green.

The proof cites the `e2e-mail` job of each run and the failing assertion, not the run's overall colour. A manual run also starts the 10 `e2e` shards (and every other job). No agent starts these runs, except as in `proposal.md`, Clarifications 12 (the main agent started the two manual runs on the engineer's words; no other agent starts one). `main-red` and `e2e-flaky` run on a push only, so the red run files no issue. The push of commit 1 also starts the usual pull request run, where `backend` may be red.

### Order in the code phase

code, then full build, then the two proof commits and runs, then code review, then code gate.

- The full build runs before the proofs, so a manual run is not spent on a lint or type error. The break and the revert have no net diff, so the tree it checked is the tree of the revert head, and it is not repeated.
- The code review and the code gate come after the revert, so the head they review is the head that is merged. A proof commit after a review would make that review stale.
- Run 2 is out of date after a later change to the job, the compose override, the Playwright smoke config, a spec or a helper, `frontend/Dockerfile.dockerignore` or `frontend/tsconfig.node.json` (the web image build in the job runs `npm run build`, which type-checks what that file includes): stop and ask the main agent for another manual run. A merge of `main` made without a hand edit does not make it out of date, as in `openspec/workflow.md` "Conflicts with `main`"; a hand-edited merge that touches one of these files does.

## Assumptions to verify

| Assumption | Verified by |
|---|---|
| The override merges over the `include` of `compose.yaml` (as `docker-compose.ci.yml` does today) | tasks 2.1 (`docker compose config --quiet`, validity) and 4.3 (the answers carry no link, so `smtp` mode is on) |
| `APP_BASE_URL` of the stack is `http://localhost:8081` (inferred from the README) | task 4.6: the origin assertion passes |
| `service_healthy` works with the health check of the Mailpit image | task 4.6: the stack step succeeds |
| The Mailpit search parameter is `query` | task 4.6: the helper finds each mail by address |

Run 1 is the first run of the job. If it is red for another reason than the brace assertion, it proves nothing: fix, and ask for run 1 again with the breaking text in place.

## Risks

- A manual run puts its own `ci-ok` result on the head commit, `e2e` included. `gate-check` and `pr-ready` do not count it: `ci_read` in `scripts/flow/lib.sh` reads only `pull_request` runs, so a failed `e2e` shard of the manual run does not turn the code gate red. Whether GitHub's merge box counts it is not verified.
