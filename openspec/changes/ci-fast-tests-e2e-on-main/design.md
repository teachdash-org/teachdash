# Design: ci-fast-tests-e2e-on-main

UI design: none, no product code changes.

## Local full build

`scripts/full-build [--all]`, from any folder of the repo. It starts three groups side by side and waits for all of them:

| Group | Commands |
|---|---|
| backend | `./gradlew test spotlessCheck` |
| Vitest | `vitest run`, with 40% of the processors as workers |
| checks | lint, format check, build, then `scripts/check-scenario-coverage.sh` |

- One line per group with the result and the time. Of a failed group it prints the names of the failed tests, or else the last 40 lines, and the path of the full log. Exit 0 only when all groups passed.
- Logs go to `frontend/test-results/full-build/` (ignored by git, one per clone).
- ESLint and Prettier use a cache in `frontend/node_modules/.cache/`, keyed by file content. No ESLint rule in use looks at another file, so a cached result is as good as a new one. CI runs both without a cache.
- Gradle skips the backend tests when nothing they depend on changed, so a frontend change pays only for the frontend.
- An interrupt stops the three groups it started, and nothing else.
- No lock: each clone has its own folders, and Testcontainers gives each JVM its own database on a free port.

### Why the backend was slow

Measured on the developer's machine (10 processors, 32 GB, Docker in a VM with 8 processors), all 2866 tests:

| Setting | Backend alone |
|---|---|
| 2 JVMs, as today | 6:04 |
| 5 JVMs | 5:46 |
| 6 JVMs, quick compiler, serial collector | 4:31 |
| the same, passwords hashed at strength 4, 1.5 GB heap | 3:29 |

- A profile shows a test thread that hardly waits: the JVMs compete for processors. So more JVMs alone gain little.
- `-XX:TieredStopAtLevel=1`: the JVMs live for minutes, so the optimising compiler costs more than it gives. A sixth of the suite takes 43 s with it and 84 s without.
- Gradle's default heap of 512 MB must hold up to 32 cached Spring contexts. `maxHeapSize = "1g"` takes the pressure off the collector. 6 JVMs then use up to 6 GB, 12 GB with two clones.
- Password hashing was the most expensive single method (14% of the samples). `ApiTest` already writes its accounts with strength 4; a `@Primary` encoder in the shared test configuration does the same for passwords that the application hashes. The format of the stored value (`{bcrypt}`) stays.
- Tried without a gain: Postgres in memory, one idle connection per pool, lazy beans.

### Why Vitest was slow

Each of the 329 test files gets a new worker process, which loads jsdom and the whole module graph again. The pool `vmForks` keeps the process and gives each file its own VM context, so the files stay isolated from each other. The suite then takes about 545 CPU seconds instead of about 1040.

In a VM context the errors that Node creates itself (an aborted request, a cut JSON body) are not `instanceof` the error classes the page code sees. 9 tests in 4 files check such errors. They stay in the pool `forks`, as a second Vitest project in `vite.config.ts`, each file named there with the reason. A new test of this kind fails at once in the VM pool; it does not pass wrongly, because the product code then takes the branch of an unknown error.

### Full build, measured

| Build, everything run anew | Time |
|---|---|
| today's settings in parallel (5 JVMs, 5 Vitest workers) | 9:20, 4 Vitest tests timed out under the load |
| quick compiler, 6 JVMs, 4 Vitest workers | 6:42 |
| and 1 GB heap, cheap password hashing, lint and format cache | 5:48 |
| and the Vitest pool `vmForks` | 5:01, all green |
| the same with Vitest at a lower priority (dropped) | 5:20 |
| two clones at once | TWOCLONES |

With every test run anew the build is at the limit of 5 minutes, not safely below it: the processors are the limit. What brings it below is that a change has one layer (`openspec/config.yaml`), so one half is usually unchanged since its last green run:

- Gradle already skips the backend tests then.
- `scripts/full-build` does the same for the frontend. After a green frontend half it writes a hash of the content of every file under `frontend/` that git tracks or would track, and of the Node version. With the same hash the next build prints `frontend: unchanged since the last green run` and skips Vitest, lint, format and build. The coverage check reads both sides and always runs.
- `scripts/full-build --all` runs everything anew.

Expected: a frontend change about 2:00, a backend change about 3:30. A build after a merge of `main` that brings in both sides is the 5 minute case.

## Coverage check

`has_backend_test` runs `grep -r` over `backend/src/test` for each backend scenario. The script now collects all `@DisplayName("[<id>]` texts once into a file and looks each ID up there. `scripts/test-scenario-coverage.sh` stays green, and the output on the repository is compared before and after, also with one test name removed.

## CI

| Job | Runs | Content |
|---|---|---|
| `backend` | 3 shards | as today, with the settings above from `build.gradle.kts` |
| `format` | 1 | as today |
| `vitest` | 3 shards | `vitest run --shard=<i>/3` |
| `frontend` | 1 | lint, format check, build |
| `coverage` | 1 | scenario coverage and its test, migration order, download retry test, design index |
| `scripts` | 1 | shellcheck, `setup-agents`, `scripts/flow/test` |
| `e2e` | 3 + 2 + 5 | not on a pull request; after the jobs above, also when one failed |

- `ci-ok` needs all of them. An e2e job that is skipped on a pull request stays accepted; on any other event it must succeed.
- `e2e` has `needs` on the other jobs and `if: ${{ !cancelled() && github.event_name != 'pull_request' }}`, so a failed unit test does not hide an e2e break. `main` waits about 5 minutes longer for e2e; nobody waits for that run.
- Jobs at once: at most 10 on a PR, at most 10 on `main`. GitHub's free plan allows 20.
- Expected Playwright step, from run 51813971059: `desktop-chromium` 21.6 minutes over 3 shards, `phone-chrome` 18.3 over 2, `phone-safari` 32.7 over 5: about 7, 9 and 7 minutes each.
- `main` has no required check by the name of a job other than `ci-ok`; checked before the job names change.

### Reports

- Vitest shards run with `--reporter=default --reporter=json --outputFile.json=test-report.json`. Playwright gets a `json` reporter in `playwright.config.ts` when `CI` is set, written to `frontend/test-report.json`.
- A failed job uploads its file as `test-report-<kind>-...` (`vitest` or `e2e`), kept 7 days.

## `main-red`

1. The failed jobs are read as today. The reports are downloaded with `gh run download <run> --pattern 'test-report-*'`.
2. Names. Backend: from the log, as today. Vitest and e2e: `<file name> <test title>`, the title with its `describe` titles, from the tests whose result is failed (`unexpected` in Playwright). The names go through `reduce_name`.
3. A failed job whose own report is missing, unreadable or names no failed test is named by job and step. So a stack that did not start, or a step that ran out of time, still files an issue, and one bad report does not hide the others.
4. The same name from several projects is one issue that lists the projects.
5. Limit: more than 10 different names of one kind, and the failed jobs of that kind are named by job and step instead, with the first 10 names in the body.
6. The body: run, SHA, the failed test, the project(s), the first lines of the error, and the PRs merged since the last green run.
   - Error text comes from a test and is untrusted: escapes and control characters are removed, it is cut to 5 lines and 500 characters, and it is printed as an indented code block, where Markdown, mentions and issue links do nothing.
   - PR range: the head of the last successful `push` run of `ci.yml` on `main`, the commits from there to this SHA (`compare`), and the merged PRs whose merge commit is among them. If a read fails or no green run is found, the body names the PR of the commit, as today, and says that the range is unknown.
7. A repeat comments on the open issue with the same body.

## Rules

| Rule | Files |
|---|---|
| Agents run no e2e, locally or on GitHub for a branch. They write and update the specs; `npm run lint` and `npm run build` check them (`tsconfig.node.json` includes `e2e`). Their first run is on `main`. | `workflow.md`, `orchestrator.md`, `config.yaml`, `frontend-implementer.md`, `code-gate-reviewer.md` |
| A slice runs only the tests it wrote or changed, and ESLint and Prettier on its changed files. | `implementer.md`, `frontend-implementer.md`, `config.yaml` |
| `scripts/full-build` runs before the code gate request and once after a fix round that changed code. Not for the spec gate, the tests gate, the archive or a clean merge of `main`. The coverage check is part of it. | `workflow.md`, `orchestrator.md`, `config.yaml`, `implementer.md`, `frontend-implementer.md` |
| No machine-wide lock. | `workflow.md` |
| `test-runner` runs only when the engineer asks. | `test-runner.md`, `orchestrator.md` |
| Screenshots for the visual review stay local, `desktop-chromium` only. | `frontend-implementer.md`, `.agents/zshots.md`, `visual-reviewer.md` |
| Phone width is covered by the live check and by e2e on `main` after the merge. The reviewer checks that the phone assertions exist, not that they ran. | `frontend-implementer.md`, `visual-reviewer.md`, `frontend-researcher.md`, `code-gate-reviewer.md` |
| Who takes a red `main` issue (D12). | `workflow.md`, `delegated-mode.md` |

One gap is accepted by the owner in #1119: an e2e break is found after the merge, and its fix is a new PR.

## Risks

- The quick compiler runs the same bytecode, so it cannot change a result, only the timing. Tests with short time limits are the ones to watch; the full suite passes with it on this machine and in CI.
- The hash of the frontend half could miss an input. It covers all files of `frontend/` plus Node; `node_modules` follows `package-lock.json`. CI runs everything on every push, and `ci-ok` stays the proof the gates read.
- A backend test that times password hashing would lose its meaning. None does: searched for before the change.
