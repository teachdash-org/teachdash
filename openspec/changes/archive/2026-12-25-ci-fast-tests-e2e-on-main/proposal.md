# Proposal: ci-fast-tests-e2e-on-main (Refs #1119)

Second of the three PRs of #1119: its Part 1.

## Clarifications

Unattended run. The owner's decisions are in #1119, "Decisions", and in the answers below. D1-D14 were decided by the main agent on the engineer's delegation.

- Asked (2026-12-25): two clones that build at once take 15 minutes each and about 100 Vitest tests fail under the load. What then? Answer: a queue in the script: the second build waits for the first and says so.
- Asked: may the script skip a half whose files did not change since its last green run? Answer: yes; `--all` runs everything, and CI always does.
- Asked: may the main agent start `ci.yml` on this branch once to prove the e2e shards, although #1119 says agents never do that? Answer: yes, and more than once if needed. This holds for this PR only.
- Asked: may this PR add the full build and the checks of single files to the three permission files? Answer: yes.
- D1. `skip_specs: true`: CI, scripts, build and test configuration, workflow and role texts. Nothing changes under `backend/src/main`, `frontend/src` or the migrations.
- D2. The local full build is one script, `scripts/full-build`: backend tests with the format check, Vitest, and lint, format, build and the coverage check, side by side. Two builds on one machine never run at the same time: the second waits. The two old locks are gone, and e2e is in none. A half whose files did not change since its last green run is skipped, as Gradle does already; `--all` runs everything. With everything run anew the build takes about 5 minutes on the developer's machine, so the limit of #1119 is met with the skip and only just reached without it.
- D3. The backend suite is limited by CPU, not by waiting (design.md). The test JVMs run with the quick compiler only (`-XX:TieredStopAtLevel=1`) and the serial collector, in CI too, and the test configuration hashes passwords at the lowest strength, as the test accounts already do.
- D4. Test JVMs: 60% of the processors, at least 2. That is 6 on the developer's machine and 2 on a GitHub runner. Vitest keeps its own default in CI; the script gives it 40% of the processors.
- D5. Vitest runs in its pool `vmForks`, which needs half of the processor time. One small setup file adds the one global that the tests need and jsdom lacks, and makes `instanceof` work for errors and buffers that Node's fetch creates. (Changed after the spec gate: the approved text kept 4 files in the old pool, on a wrong explanation of their failures. One pool for all files is simpler and nothing is left out.)
- D6. The coverage check stays in the full build. It gets faster by reading the backend test names once, instead of one search of the whole test folder per scenario. What it accepts does not change.
- D7. Vitest runs in CI in 3 shards; lint, format and build have a job of their own; the checks of the workflow scripts leave the `coverage` job for their own. The backend gets a fourth shard: with three, one job took 5:01 with D3.
- D8. E2e on `main`: 3 shards for `desktop-chromium`, 2 for `phone-chrome`, 5 for `phone-safari`, 10 jobs. The free plan runs 20 jobs at once. E2e starts after the other jobs of the run, also when they failed, so a PR run fits beside it.
- D9. `items.spec.ts` is not split. It takes 3 minutes in its slowest project; its length is no problem for the shards.
- D10. `main-red` reads the JSON reports of Vitest and Playwright from artifacts of the run. The issue is named by the path of the file and the test title. A failed file is named by its path; a job with no readable report, or with errors outside tests, by job and step, as today.
- D11. Limit: if more than 10 different tests of one kind (backend, Vitest, e2e) fail in a run, the failed jobs of that kind get one issue each, with the first 10 names in it.
- D12. Red `main` issues are picked up by the main agent of an unattended run whose queue holds a PR of the listed range, before its next queue item (the default of #1119, with the main agent in place of the orchestrator, which has ended by then).
- D13. The `test-runner` role stays and says that only the engineer starts it. `workflow_dispatch` stays for the engineer. 
- D14. A slice checks, formats and tests its own files with `scripts/frontend-files`, which accepts only file paths. So the permission entry allows no option of ESLint, Prettier or Vitest.

## Why

Every change runs the full Vitest and the full 3-project Playwright suite on the developer's machine, one change at a time under locks. That added one to two hours to each change on 2026-12-25. The frontend CI job takes 9 to 13 minutes, and a failed e2e or Vitest test on `main` files an issue that does not name the test.

## What Changes

- `scripts/full-build`, `scripts/frontend-files`; faster backend test JVMs; the Vitest pool; a faster coverage check.
- `.github/workflows/ci.yml`: the shards and jobs of D7 and D8, JSON reports for `main-red`.
- `scripts/flow/main-red`: one issue per failed Vitest and e2e test, with projects, error, run link and the PRs merged since the last green run of `main`; the limit.
- `openspec/workflow.md`, `openspec/config.yaml`, `.agents/orchestrator.md`, `.agents/delegated-mode.md`, `.agents/roles/`, `README.md`: agents run no e2e; a slice runs only its own tests and checks its changed files; the full build runs before the code gate request and once after a fix round that changed code.

## Out of scope

- Part 2 of #1119 (conflicts with `main`) and the rules of Part 3, the Playwright retry included: the third PR.
- Changes already open keep their own "Run rules" until they end.
