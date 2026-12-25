# Tasks: ci-fast-tests-e2e-on-main

`skip_specs: true`: no "Failing tests" section and no test review. Each task says how it is proven; the numbers go into the PR block "Proofs".

## 1. Fast local build

- [x] 1.1 `backend/build.gradle.kts`: JVM count, compiler, collector, heap. The password encoder of the test configuration. One new test pins the strength of the production encoder. Proof: the full suite passes, with times before and after; the new test fails with another strength.
- [x] 1.2 `frontend/vite.config.ts`: the pool, and the setup file with the missing global. Proof: every test file and test of before is listed and passes; the globals of both pools are compared; a broken test fails; CPU time before and after.
- [x] 1.3 `scripts/check-scenario-coverage.sh` reads the backend test names once. Proof: its test script; the same output on the repository; one test name removed is reported missing; times before and after.
- [x] 1.4 `scripts/full-build`. Proof: a green run, a run with a broken backend test, a broken Vitest test and a lint error, each reported by name with exit 1; an interrupt leaves no process behind; an unchanged frontend is skipped, a changed, a new and a deleted file under `frontend/` are not, nor is a frontend whose last run was red, that was edited during the run, or whose installed packages changed; times alone; two builds started together from two clones, with different `TMPDIR`, run one after the other and the second prints that it waits, and a killed first build frees the second. shellcheck passes, in CI too.

## 2. CI

- [x] 2.1 The jobs and shards of the design table, `ci-ok`. Proof: the PR run has every backend and frontend job at 5 minutes or less, setup included; the Vitest shards add up to the whole suite.
- [x] 2.2 E2e shards, after the other jobs. Proof: a dispatched run (allowed by the engineer for this PR): 3 + 2 + 5 jobs, the tests of each project add up to one full project.
- [x] 2.3 JSON reports of Vitest and Playwright, uploaded by every Vitest and e2e job. Proof: the artifacts of the PR run (Vitest). A real failing Vitest report comes from a local run with a broken test. A real Playwright report with a failure comes from a throwaway spec without a page, run locally with a throwaway config that has the reporter of the project's config and no `globalSetup`, so it needs no stack; shortened, both become fixtures of `scripts/flow/test`.

## 3. `main-red`

- [x] 3.1 One issue per failed Vitest and e2e test, the fallback, the projects, the error text, the PR range and the limit. Proof: cases in `scripts/flow/test` for each, with hostile text in a title and an error, a failed file, errors outside tests beside a failed test, a report of an earlier attempt, equal file names, a long and a Cyrillic title, a partial PR range; a run against real reports with `gh` writes faked.

## 4. Rules

- [x] 4.1 `openspec/workflow.md`, `openspec/config.yaml`, `.agents/orchestrator.md`, `.agents/delegated-mode.md`, `README.md`, `CONTRIBUTING.md`. Proof: a search for local e2e runs, locks, per-slice coverage, full lint and full Vitest finds only `test-runner.md` and the engineer's instructions.
- [x] 4.2 `.agents/roles/`, `.agents/zshots.md`. Proof: the same search; `scripts/setup-agents` generates every role.
- [x] 4.3 `scripts/frontend-files` and the three permission files. Proof: each mode fails on a file with an error and passes on a clean one; an option, a missing file and a path outside `frontend/` are refused; the JSON files parse; shellcheck passes, in CI too.
- [x] 4.4 `scripts/flow/test` passes.

## Workflow follow-up

- [x] Code review gate
- [x] Archive the change in the same PR
- Mark the PR ready for the final code owner review
