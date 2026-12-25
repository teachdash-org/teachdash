# Tasks: ci-fast-tests-e2e-on-main

`skip_specs: true`: no "Failing tests" section and no test review. Each task says how it is proven; the numbers go into the PR block "Proofs".

## 1. Fast local build

- [ ] 1.1 `backend/build.gradle.kts`: JVM count, compiler, collector, heap. The password encoder of the test configuration. Proof: the full suite passes, with times before and after.
- [ ] 1.2 `frontend/vite.config.ts`: the two Vitest projects. Proof: 329 files and 6695 tests pass as before; the product code of one test in each project is broken and the test fails; CPU time before and after.
- [ ] 1.3 `scripts/check-scenario-coverage.sh` reads the backend test names once. Proof: its test script; the same output on the repository; one test name removed is reported missing; times before and after.
- [ ] 1.4 `scripts/full-build`. Proof: a green run, a run with a broken backend test, a broken Vitest test and a lint error, each reported by name with exit 1; an interrupt leaves no process behind; an unchanged frontend is skipped, a changed, a new and a deleted file under `frontend/` are not, nor is a frontend whose last run was red; times alone and with two clones at once. shellcheck passes.

## 2. CI

- [ ] 2.1 The jobs and shards of the design table, `ci-ok`. Proof: the PR run has every backend and frontend job at 5 minutes or less, setup included; the Vitest shards add up to the whole suite.
- [ ] 2.2 E2e shards, after the other jobs. Proof: one dispatched run: 3 + 2 + 5 jobs, the tests of each project add up to one full project.
- [ ] 2.3 JSON reports of Vitest and Playwright, uploaded by a failed job. Proof: the reports of real failed runs read by `main-red` in task 3.

## 3. `main-red`

- [ ] 3.1 One issue per failed Vitest and e2e test, the fallback, the projects, the error text, the PR range and the limit. Proof: cases in `scripts/flow/test` for each, with hostile text in a title and an error; a run against real reports with `gh` writes faked.

## 4. Rules

- [ ] 4.1 `openspec/workflow.md`, `openspec/config.yaml`, `.agents/orchestrator.md`, `.agents/delegated-mode.md`, `README.md`. Proof: a search for local e2e runs, locks, per-slice coverage, full lint and full Vitest finds only `test-runner.md` and the engineer's instructions.
- [ ] 4.2 `.agents/roles/`, `.agents/zshots.md`. Proof: the same search; `scripts/setup-agents` generates every role.
- [ ] 4.3 `scripts/flow/test` passes.

## Workflow follow-up

- [ ] Code review gate
- [ ] Archive the change in the same PR
- Mark the PR ready for the final code owner review
