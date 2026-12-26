# Proposal: e2e-mail-smoke (Refs #586)

## Clarifications

Unattended run. Copied from the clarify log of the change, with who decided each.

### Engineer's decisions

1. 2026-12-24 (stop-list answer for #586): the red proof is a pushed breaking commit followed by a plain revert commit; both stay in the history. No dropped commit, no force-push. Replaces the issue's "then the commit is dropped".
2. 2026-12-23 (standing): no design token, radius or shadow changed or added, no new dependency; a part that would need one is left out and logged, the issue is not parked.
3. Note from #527: the two limits of `POST /api/password-resets` are not lifted in the dev compose file; decide at Clarify whether `infra/docker-compose.mail-smoke.yml` lifts them, and log it.

### Main agent's defaults (from the brief)

- No local run of the smoke specs until the main agent answers otherwise; the proof is the job on the PR. (Answered below: answer 2, no local run; answer 1, the proof is the manual runs.)

### Open at Clarify (answered below)

- Where `e2e-mail` runs (PRs and main / main only / other), now that e2e runs only on `main` (PR #1125/#1129).
- Whether an agent may run the smoke specs locally.

### Answers of 2026-12-26

1. Decided by the engineer, as relayed by the main agent (words: "Так, тогда выберем b, так как этот флоу свежее и он в мейне"): option (b). `e2e-mail` runs on `main` only, gated exactly like `e2e` (also on a manual run of `ci.yml` if `e2e` runs there); `ci-ok` treats it like `e2e`. No edit in `openspec/workflow.md`; `CONTRIBUTING.md` gets one line worded for a job on `main`. Deviation from the issue ("runs on pull requests"), under "Engineer must look". Red proof: a breaking commit, then a plain revert commit, both pushed and kept; the two proof runs are runs of `ci.yml` started by hand by the engineer on the branch (one on each head). Agents never start them. tasks.md: the code phase stops and asks the main agent for each manual run. design.md: the proof cites the `e2e-mail` job of each run.

Items 2-7 and the corrections: decided by the main agent on the engineer's delegation.

2. No local run of the smoke specs by any agent. Lint, format and type checks of the new files run locally.
3. Start the stack as `e2e` does (jar on the runner, `compose.yaml` + `infra/docker-compose.ci.yml` + `infra/docker-compose.mail-smoke.yml`); deviation from the issue's command. `docker compose config --quiet` is allowed; never print the resolved config.
4. The override lifts neither password-reset limit.
5. One retry like `e2e`, only the HTML report uploaded, `scripts/flow/` unchanged, test step not named `Run Playwright`. Known gap (issue without a test name; a pass on retry not recorded) goes to an existing open issue or a follow-up.
6. The breaking commit turns `{link}` into `{link` in `set-password.en.txt`; the revert is pushed only after `e2e-mail` of the manual run finished red. The proposal notes that both commits touch `backend/src/main/resources` with no net diff, and that a backend test may go red on the breaking head.
7. `frontend/tsconfig.node.json` and `frontend/Dockerfile.dockerignore` may be touched; name them in the proposal.

Four corrections accepted, each recorded as a deviation: mail chosen by address and subject; exactly one link with the right origin and path and no braces; "no link in the answer" only on teacher create and join; Russian mail with an English page status for the join visitor.

Follow-up #1143 was filed for the known gap of answer 5 (no open issue fitted).

### After the spec critique, round 1

Decided by the change-orchestrator in the unattended run.

8. `ci-ok` requiring `e2e-mail` is proven by running the script of its step locally, taken from `ci.yml`, with set variables, per event, next to the diff check.
9. Run 2 is out of date after a later change to the job, the override, the Playwright config, the specs or helpers, or `frontend/Dockerfile.dockerignore`, and also `frontend/tsconfig.node.json`, because the web image build reads it too. A merge of `main` without a hand edit does not make it out of date; a hand-edited merge that touches these files does.
10. `ci-ok` is not part of the proofs of the two manual runs; they need only the finished `e2e-mail` job.

### In the code phase

11. Decided by the engineer (2026-12-26, his words): "This machine has no JDK. For the backend half of scripts/full-build take the green backend jobs of PR CI on the same head, and log it in the PR." So the backend half of task 3.1 is the backend and format jobs of PR CI on the final head. It replaces the main agent's earlier decision to the same effect. Facts of the local runs of `scripts/full-build`: on 16d80711a Vitest, checks and coverage passed and the backend step could not start (no JDK). After a JDK 25 was installed, on the revert head 7f87ad152: first all 2867 backend tests passed but Spotless failed on a stale cache path (`/work/backend/...`) of an older container run; then, with the generated Spotless output of this clone moved away, the script passed (backend tests up to date, Spotless run).
12. The two manual runs of `ci.yml` were started by the main agent, not by the engineer in person, on the engineer's words of 2026-12-26: "Установи JDK нужный и сам всё запусти". This changes answer 1 above for these two runs only; no other agent started a run.
13. Decided by the change-orchestrator: the code review (F1) added a limit of 8 minutes to the test step and `globalTimeout` of 7 minutes to the smoke config, so run 2 is out of date (item 9). Tasks 4.5 and 4.6 are repeated once on the head after the fix; the main agent started this third run too, on the same words of the engineer (item 12), and its `e2e-mail` job is green; the PR block "Proofs" has the run. The red proof stays valid: the specs and helpers did not change.

## Research

- A, CI gating. Conclusion: a small job `e2e-mail` in the `needs` of `ci-ok` and `main-red`, with a test step not named `Run Playwright` and no `test-report-*` artifact, needs no change in `scripts/flow/`. Running it on pull requests was recommended by the research; the engineer chose `main` only (answer 1).
- B, mail flows. Conclusion: the plan is feasible within the tooling limits, with the four corrections above. A wrong placeholder name stops the mail; a broken placeholder such as `{link` sends the raw text, so the helper asserts on the text.

## Why

Production sends mail over SMTP, while dev, tests and e2e use `response` mode. So the queue job, the template, the SMTP adapter and the link inside the mail are never run together before real students get a mail.

## What Changes

- `infra/docker-compose.mail-smoke.yml`: the backend in `smtp` mode, sending to Mailpit.
- `frontend/playwright.smoke.config.ts` and `frontend/e2e-smoke/`: a Mailpit helper, a shared teacher helper and three specs (teacher invite, forgot password, join with verification).
- `frontend/tsconfig.node.json` (type check of the new files) and `frontend/Dockerfile.dockerignore` (keeps them out of the web image).
- `.github/workflows/ci.yml`: the job `e2e-mail`, gated like `e2e`; `ci-ok` and `main-red` list it.
- `CONTRIBUTING.md`: one line.

The red proof adds two commits under `backend/src/main/resources` (a broken `mail/set-password.en.txt` and its revert) with no net diff. A backend test may go red on the breaking head.

## Deviations from the issue

All go under "Engineer must look" of the PR block "Decisions to check" (`.agents/delegated-mode.md`: a deviation from the issue).

1. `e2e-mail` runs on `main` only (and on a manual run), not on pull requests; `ci-ok` accepts `skipped` on a pull request. So the job is not green or red on the PR by itself: the proofs are two manual runs (engineer).
2. The stack starts as in `e2e` (jar built on the runner, `compose.yaml`, `infra/docker-compose.ci.yml`, the override), not with the issue's `--env-file` command (main agent).
3. The red proof commit stays in the history, followed by a revert, instead of being dropped (engineer).
4. A mail is chosen by address and subject, not by address only (main agent).
5. The helper asserts exactly one link, with the application's origin and the expected path, and no `{` or `}` in the text, instead of "the first link" and "no `{placeholder}`" (main agent).
6. "No link in the answer" is asserted on the teacher create and the join only: forgot password answers with an empty body in both modes, and the join link route always returns a link (main agent).
7. The join visitor gets a Russian mail and an English page status (main agent).

## Out of scope

- A run on pull requests, and any change of `openspec/workflow.md`, `e2e-flaky` or `scripts/flow/`. The reporting gap (a `main red` issue without a test name, a pass on retry not recorded) is #1143.
- Product code: nothing under `frontend/src`, `backend/src/main` (except the break and its revert) or the migrations.
- Real inboxes, provider, SPF, DKIM (#520). Mailpit in production.
- A local run of the smoke specs by an agent.
