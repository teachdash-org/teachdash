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
- Logs go to `frontend/node_modules/.cache/full-build/` (ignored by git, one per clone; Playwright empties `test-results/` when it starts).
- ESLint and Prettier use a cache in `frontend/node_modules/.cache/`, keyed by file content. No ESLint rule in use looks at another file, so a cached result is as good as a new one. CI runs both without a cache.
- Gradle skips the backend tests when nothing they depend on changed, so a frontend change pays only for the frontend.
- An interrupt stops the three groups it started, and nothing else.
- Queue: the script takes a `flock` on `/tmp/teachdash-full-build-<user id>.lock` before it starts anything. The path does not use `TMPDIR`, which differs between tools. If another build holds it, it prints `waiting for the full build of <folder>` once and waits. The kernel drops the lock when the script ends in any way, so there is no stale lock to clean up. The child processes do not inherit the lock, or the Gradle daemon would keep it. macOS has no `flock` command; one line of `python3` takes it on a file descriptor of the script.
- INT and TERM stop the child processes before the script ends. A `kill -9` of the script alone cannot do that: its children then run on while the next build may start. That is accepted; the worst result is a slow or red build.
- With the queue a build can take 10 minutes or more, longer than the command limit of some tools. The rules say: start it in the background, wait for its end without a `sleep` loop, and never start a second one because the first is waiting.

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
- Gradle's default heap of 512 MB must hold up to 32 cached Spring contexts. `maxHeapSize = "1g"` takes the pressure off the collector (the row above was measured with 1.5 GB; the full builds below with 1 GB). 6 JVMs then use up to 6 GB, 12 GB with two clones.
- Password hashing was the most expensive single method (14% of the samples). `ApiTest` already writes its accounts with strength 4; a `@Primary` encoder in the shared test configuration does the same for passwords that the application hashes. The format of the stored value (`{bcrypt}`) stays. No other test then runs the production encoder, so one new test builds the bean of `SecurityConfig` and asserts that its hash starts with `{bcrypt}$2a$10$`.
- Tried without a gain: Postgres in memory, one idle connection per pool, lazy beans.

### Why Vitest was slow

Each of the 330 test files gets a new worker process, which loads jsdom and the whole module graph again. The pool `vmForks` keeps the process and gives each file its own VM context, so the files stay isolated from each other. The suite then takes about 545 CPU seconds instead of about 1040.

A VM context has only the globals of jsdom. 9 tests in 4 files failed there, all because they build a `ReadableStream`, which jsdom does not have. `frontend/vitest-vm-setup.ts` adds it, and all files pass in this one pool. A VM context also has its own `Error`, `SyntaxError`, `ArrayBuffer` and so on, while the fetch classes of Node throw and return those of the outer context. So `instanceof SyntaxError` was false for a body that is not JSON, and a test that came from `main` failed. The setup file makes `instanceof` of six such types accept both contexts; a subclass still accepts only its own objects. The globals of the old and the new pool were compared: the others that are missing (`TransformStream`, `CompressionStream`, `URLPattern`, `CryptoKey` and the like) are used nowhere in `frontend/src`. A test or product line that needs one of them fails with a `ReferenceError`.

### Full build, measured

| Build, everything run anew | Time |
|---|---|
| today's settings in parallel (5 JVMs, 5 Vitest workers) | 9:20, 4 Vitest tests timed out under the load |
| quick compiler, 6 JVMs, 4 Vitest workers | 6:42 |
| and 1 GB heap, cheap password hashing, lint and format cache | 5:48 |
| and the Vitest pool `vmForks` | 5:01, all green |
| the same with Vitest at a lower priority (dropped) | 5:20 |
| two clones at once, without a queue | 14:53 and 15:01, about 100 failed Vitest tests in each and 57 and 14 failed backend tests, the machine swaps |

With every test run anew the build is at the limit of 5 minutes, not safely below it: the processors are the limit. What brings it below is that a change has one layer (`openspec/config.yaml`), so one half is usually unchanged since its last green run:

- Gradle already skips the backend tests then.
- `scripts/full-build` does the same for the frontend, with a stamp file: a hash of the content of every file under `frontend/` that git tracks or would track, of `node_modules/.package-lock.json` (what is really installed), of the Node version and of the script itself. The hash is taken before the run and the old stamp is deleted then. A new stamp is written only after a green frontend half, and only if a second hash is the same, so neither a red run nor a file edited during the run leaves one. With an equal stamp the build prints `frontend: unchanged since the last green run` and skips Vitest, lint, format and build. The coverage check reads both sides and always runs.
- `scripts/full-build --all` runs everything anew.

Expected: a frontend change about 2:00, a backend change about 3:30. A build after a merge of `main` that brings in both sides is the 5 minute case.

## Coverage check

`has_backend_test` runs `grep -r` over `backend/src/test` for each backend scenario. The script now collects all `@DisplayName("[<id>]` texts once into a file and looks each ID up there. `scripts/test-scenario-coverage.sh` stays green, and the output on the repository is compared before and after, also with one test name removed.

## CI

| Job | Runs | Content |
|---|---|---|
| `backend` | 4 shards | as today, with the settings above from `build.gradle.kts` |
| `format` | 1 | as today |
| `vitest` | 3 shards | `vitest run --shard=<i>/3` |
| `frontend` | 1 | lint, format check, build |
| `coverage` | 1 | scenario coverage and its test, migration order, download retry test, design index |
| `scripts` | 1 | shellcheck, `setup-agents`, `scripts/flow/test` |
| `e2e` | 3 + 2 + 5 | not on a pull request; after the jobs above, also when one failed |

- `ci-ok` needs all of them. An e2e job that is skipped on a pull request stays accepted; on any other event it must succeed.
- `e2e` has `needs` on the other jobs and `if: ${{ !cancelled() && github.event_name != 'pull_request' }}`, so a failed unit test does not hide an e2e break. `main` waits about 5 minutes longer for e2e; nobody waits for that run.
- Jobs at once: 11 on a PR and 10 for e2e on `main`. GitHub's free plan allows 20, so beside an e2e run the last job of a PR run waits until its first one ends, about a minute. With two PR runs at the same time some jobs wait until others end; without `needs` one `main` run alone would take all 20.
- Expected Playwright step, from run 51813971059: `desktop-chromium` 21.6 minutes over 3 shards, `phone-chrome` 18.3 over 2, `phone-safari` 32.7 over 5: about 7, 9 and 7 minutes each.
- `main` has no required check by the name of a job other than `ci-ok`; checked before the job names change.

### Reports

- Vitest shards run with `--reporter=default --reporter=json --outputFile.json=test-results/test-report.json`, Playwright gets a `json` reporter in `playwright.config.ts` when `CI` is set. Both write `frontend/test-results/test-report.json`, in a folder that git and Prettier ignore.
- Every Vitest and e2e job uploads its report, green or red, kept 7 days: the reports also give the time per file for later shard changes.
- Artifact names: `test-report-<run attempt>-vitest-<shard>` and `test-report-<run attempt>-e2e-<project>-<shard>`. `main-red` reads only the names of its own `GITHUB_RUN_ATTEMPT`, so a rerun neither collides nor names the tests of an earlier attempt. The jobs get the names `vitest (<shard>)` and `e2e (<project>, <shard>)`, which map one to one to the artifacts.

## `main-red`

1. The failed jobs are read as today. The reports of this attempt are downloaded with `gh run download <run> --pattern 'test-report-<attempt>-*'`.
2. Names. Backend: from the log, as today. Vitest and e2e: `<path under frontend/> <test title>`, the title with its `describe` titles, from the tests whose result is failed (`unexpected` in Playwright). The path is the relative one, since file names such as `Editor.test.tsx` repeat.
3. Names go through `reduce_name`, which drops characters outside its list and cuts at 150. If that dropped a letter or cut the name, 8 characters of a hash of the full name are added at the end, so only tests whose names differ in nothing but ASCII signs share an issue. No two of today's names do.
4. Breaks outside a test:
   - a test file that fails as a whole (an import error, a failed `beforeAll`) is named by its path;
   - a report with errors that belong to no file, a missing or unreadable report, or a report that names no failure: the job is named by job and step, as today, beside the tests that are named. So a stack that did not start, or a step that ran out of time, still files an issue. An unhandled error is not in Vitest's JSON. If nothing else failed, the job is named by the rule above. Beside a failed test it is not filed in that run; it files its own issue in the first run after that test is fixed.
5. The same name from several projects is one issue that lists the projects.
6. Limit: more than 10 different names of one kind, and the failed jobs of that kind are named by job and step instead, with the first 10 names in the body.
7. The body: run, SHA, the failed test, the project(s), the first lines of the error, and the PRs merged since the last green run.
   - Error text comes from a test and is untrusted: escapes and control characters are removed, it is cut to 5 lines and 500 characters, and it is printed as an indented code block, where Markdown, mentions and issue links do nothing.
   - PR range: the head of the last successful `push` run of `ci.yml` on `main` that was created before this run, the commits from there to this SHA (`compare`), and the merged PRs whose merge commit is among them. If a read fails, no green run is found, or `compare` has more commits than it returns (250), the body names the PR of the commit, as today, and says `range unknown or partial`.
8. A repeat comments on the open issue with the same body.

## Rules

| Rule | Files |
|---|---|
| Agents run no e2e, locally or on GitHub for a branch. They write and update the specs; `npm run lint` and `npm run build` check them (`tsconfig.node.json` includes `e2e`). Their first run is on `main`. | `workflow.md`, `orchestrator.md`, `config.yaml`, `frontend-implementer.md`, `code-gate-reviewer.md` |
| A slice runs only the tests it wrote or changed, and checks its changed files, both with `scripts/frontend-files` (section below). | `implementer.md`, `frontend-implementer.md`, `config.yaml` |
| `scripts/full-build` runs before the code gate request and once after a fix round that changed code. Not for the spec gate, the tests gate, the archive or a clean merge of `main`. The coverage check is part of it. | `workflow.md`, `orchestrator.md`, `config.yaml`, `implementer.md`, `frontend-implementer.md` |
| A change's `tasks.md` has no "Run rules" with machine-wide locks. The only queue is inside `scripts/full-build`. | `workflow.md` |
| The permission files allow `scripts/full-build`, `scripts/full-build --all` and `scripts/frontend-files *`. | `.claude/settings.json`, `opencode.json`, `.codex/rules/flow.rules` |
| `test-runner` runs only when the engineer asks. | `test-runner.md`, `orchestrator.md` |
| Screenshots for the visual review stay local, `desktop-chromium` only. | `frontend-implementer.md`, `.agents/zshots.md`, `visual-reviewer.md` |
| Phone width is covered by the live check and by e2e on `main` after the merge. The reviewer checks that the phone assertions exist, not that they ran. | `frontend-implementer.md`, `visual-reviewer.md`, `frontend-researcher.md`, `code-gate-reviewer.md` |
| Red `main` issues are picked up (section below). | `workflow.md`, `orchestrator.md`, `delegated-mode.md` |

### Checks of single files

`scripts/frontend-files <check|format|test> <file>...`: `check` runs ESLint and `prettier --check`, `format` runs `prettier --write`, `test` runs Vitest. It accepts only existing files under `frontend/`, given relative to the repo root, and refuses everything else with exit 2: an argument that starts with `-`, a path that leads out of `frontend/`, for `test` a file that is no `*.test.ts(x)`. A permission entry for `eslint *` or `vitest *` would also allow options that write any file, such as `eslint -o <path>`; this script passes no option on.

### Who takes a red `main`

The orchestrator of a merged PR has already ended when e2e runs, so the main agent does it:

- Before it starts a queue item, and in its final or morning report, it lists the open issues with `main red:` in the title.
- An issue whose PR range holds a PR of its own queue goes before the next queue item, although it has no milestone. An issue that an open PR already names is skipped. An issue with only other PRs in the range is named in the report and left. Two clones with a PR in the range: the newest PR takes it.
- The fix is an ordinary change with its own PR. For an e2e failure the error, the trace and the page snapshot come from the artifacts of the run. The proof before the merge is a Vitest or backend test when the break is in the code; for a break in the e2e spec it is lint and types, and the next `main` run.
- The fix PR has `Closes #<n>`, so the merge closes the issue. If the test fails again on `main`, `main-red` finds no open issue and files a new one.
- Outside an unattended run the main agent only tells the engineer about these issues.

One gap is accepted by the owner in #1119: an e2e break is found after the merge, and its fix is a new PR.

## Risks

- The quick compiler runs the same bytecode, so it cannot change a result, only the timing. Tests with short time limits are the ones to watch; the full suite passes with it on this machine and in CI.
- The hash of the frontend half could miss an input. It covers all files of `frontend/`, the installed packages and Node. CI runs everything on every push, and `ci-ok` stays the proof the gates read.
- A backend test that times password hashing would lose its meaning. None does: searched for before the change.
