# Tasks: e2e-mail-smoke

`skip_specs: true`: no "Failing tests" section and no test review. Each task says how it is proven; the proofs go into the PR block "Proofs". No agent runs the smoke specs or any e2e, locally or by dispatch, except as in `proposal.md`, Clarifications 12 (the main agent started the two manual runs on the engineer's words; no other agent starts one).

## 1. Smoke specs (frontend/)

- [x] 1.1 `frontend/playwright.smoke.config.ts`, `frontend/tsconfig.node.json`, `frontend/Dockerfile.dockerignore` (design "Playwright config", "Type check and web image"). Proof: `npx tsc -p tsconfig.node.json --listFilesOnly` lists the config (and, after 1.3, the files of `e2e-smoke`); `scripts/frontend-files check` passes on the new config; the web image builds in task 4.6.
- [x] 1.2 `frontend/e2e-smoke/mailpit.ts` and `teacher.ts`. Proof: type check, lint and format pass; behaviour in tasks 4.3 and 4.6.
- [x] 1.3 `teacher-invite.spec.ts`, `forgot-password.spec.ts`, `join-verify.spec.ts`. Each `logOut` is followed by the wait for `/login` (design "Helpers"). Proof: type check, lint and format pass; `playwright test --list` with the smoke config lists these three tests in `desktop-chromium`, and with the default config lists none of them; behaviour in tasks 4.3 and 4.6.

## 2. Stack and CI

- [x] 2.1 `infra/docker-compose.mail-smoke.yml`. Proof: `docker compose -f compose.yaml -f infra/docker-compose.ci.yml -f infra/docker-compose.mail-smoke.yml config --quiet` exits 0 (never print the resolved config); behaviour in task 4.6.
- [x] 2.2 `.github/workflows/ci.yml`: job `e2e-mail`, `ci-ok`, `main-red`, the comment on `e2e` (10 becomes 11). Proof: the diff shows `needs` and `if` equal to `e2e`, its own cache key, no `test-report-*` artifact, `e2e-flaky` unchanged and `main-red` listing the job (it runs only on a push, so the diff is its proof); the diff shows `ci-ok` with `e2e-mail` in `needs`, `E2E_MAIL` in `env` and its check in both branches (pull request: `success` or `skipped`; else only `success`); the script of the `ci-ok` step, taken from `ci.yml` and run locally with every other result `success`, exits 1 with `E2E_MAIL=failure` for `EVENT=push`, `workflow_dispatch` and `pull_request`, with `E2E_MAIL=skipped` exits 0 for `pull_request` and 1 for the other two, and with `E2E_MAIL=success` exits 0 for all three; the pull request run has `e2e-mail` skipped and `ci-ok` green; behaviour in tasks 4.3 and 4.6.
- [x] 2.3 One line in the section "CI" of `CONTRIBUTING.md`. Proof: the diff; `openspec/workflow.md` and `scripts/flow/` are not in the diff of the branch.

## 3. Full build

- [x] 3.1 `scripts/full-build`, once, on the complete code, committed. Proof: it passes; its result is in the PR block "Proofs". The backend half is PR CI on the final head (Clarifications 11).

## 4. Red and green proof

- [x] 4.1 Commit: `{link}` becomes `{link` in `backend/src/main/resources/mail/set-password.en.txt`, with a one-line message; push it (the change orchestrator or the main agent). Proof: the commit SHA is the pushed head.
- [x] 4.2 STOP. Ask the main agent for the engineer's manual run 1 of `ci.yml` on this head (it also starts the 10 `e2e` shards). Push nothing until task 4.3 is done. Proof: the URL of the run, on the SHA of 4.1.
- [x] 4.3 Read run 1 after its `e2e-mail` job has finished. Proof: the job is red, and the failing assertion of each of the three specs is the brace assertion on the set-password mail; the URL of the job and the message are recorded. Red for another reason proves nothing: stop and report.
- [x] 4.4 Only now: revert the commit of 4.1 (`git revert --no-commit <sha>`, then a commit with a one-line message) and push. Proof: `git diff <sha of the head before 4.1> HEAD -- backend/src/main` is empty.
- [x] 4.5 STOP. Ask the main agent for the engineer's manual run 2 of `ci.yml` on the revert head. Proof: the URL of the run, on the SHA of 4.4.
- [x] 4.6 Read run 2. Proof: the `e2e-mail` job is green, so the stack with Mailpit starts (`service_healthy`, the web image builds), the helper finds each mail by address (`query`) and each link has the origin `http://localhost:8081`; its duration is below 15 minutes.
- [x] 4.7 Write the PR block "Proofs" with `scripts/flow/pr-block proofs <file>`: the full build, both runs with SHAs and `e2e-mail` job URLs, the failing assertion, the job's duration and, if `main` was merged after run 2, that the merge was not run again (design "Order in the code phase"). Proof: the PR description shows the block.

## Workflow follow-up

- [ ] Code review gate, on the head after task 4.4
- [ ] Archive the change in the same PR
- [ ] Mark the PR ready for the final code owner review
