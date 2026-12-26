## Context

A tooling change (`skip_specs: true`) with eight parts: sections 1 and 3-9 of issue #1273 (the
owner added 7-9 during the run; section 2 is #1275). Ids B1-K7 are decision ids.

Hard limits (B3): nothing under `backend/src/main`; under `frontend/src` only `*.test.ts(x)`.
No migration. No new dependency (CI runs the already pinned openspec 1.15.0).

One PR, commits per section in the order 4, 8, 1, 7, 3, 9, 5, 6 (F1, F2, K7). The slices are
S1 sections 4 and 8, S2 sections 1 and 7, S3 sections 3 and 9, S4 section 5, S5 section 6;
sections 8 and 9 have their own commits. The code gate brief gives the range of each section, so
the reviewer reads eight parts. The PR may exceed about 800 lines without tests, by the owner's
"one issue, one PR" (E6).

## 1. How this PR's own gates stay trustworthy

- B1: this PR has a change folder and a spec gate, so it needs no new or loosened check.
- B2: for `code` and `archived` the main agent runs `gate-check` of `origin/main`
  (`git archive origin/main scripts/flow | tar -x -C <scratch dir>`, run from the clone) and of
  the branch. Both pass or nothing is approved; a `CHECK diff` is the same in both; a difference
  is explained or blocks. Both outputs go into "Proofs" (`archived`: the morning report).
- B3: the old checks accept the PR only within the hard limits above.
- B4: every changed or deleted existing case of `scripts/flow/test` is listed in "Proofs" with
  its reason, and the `code-gate-reviewer` compares the list with
  `git diff origin/main -- scripts/flow/test`. Each new refusal is removed once and its test must
  fail.
- B5: the old `scripts/flow/test` with the old fixtures runs against the new scripts; the failing
  cases are a subset of the B4 list, each explained.

## 2. Proof per bullet

"Test" is a named case (prefix) in `scripts/flow/test`.

| Bullet | Proof |
| --- | --- |
| 1: agents ignore runs of `main` (`workflow.md`) | grep G-main |
| 1: the same in agent files and roles | grep G-main |
| 1: `main-red` milestone, also when missing | test `main-red milestone:` |
| 1: `main-flaky` and `flake` milestone | test `main-flaky milestone:`; `flake` creates none (I7) |
| 1: `e2e-mail` specs are named | test `main-red e2e-mail:`, `main-flaky e2e-mail:`, `ci.yml names:`; report `--list` from the smoke config |
| 1: paragraph for the engineer | read in `workflow.md` |
| 1: no e2e on pull requests | diff: the `if` of `e2e` and `e2e-mail` is unchanged |
| 3: `RUN` return; writing roles leave a report file | grep G-run |
| 3: replaced orchestrator sentences, nothing in the background | grep G-run |
| 3: no second local full build | grep G-build |
| 3: full build runs the bridge tests | `scripts/full-build` output names `bridge` |
| 3: researcher writes reports | `scripts/setup-agents` output for the role |
| 3: task for older tests and texts | read in `config.yaml`; `openspec instructions tasks` shows it |
| 3: layout measured; size guideline; re-read rule | grep G-rules |
| 4: cancelled run tie (`ci_read`, `ci-watch`) | test `ci reader tie:` |
| 4: `GITHUB_RUN_ATTEMPT` | run `GITHUB_RUN_ATTEMPT=2 scripts/flow/test` |
| 4: tests gate link without test files | test `tests link:` |
| 4: "CI is running" before the wait | test `ci notice:` |
| 4: conflict warning | test `conflict warning:` |
| 4: `pr-draft --part`, and the earlier PR's approvals | test `part of:` |
| 4: dropped sentences | test `spec-dropped:`; role texts |
| 4: `validate --specs` in CI | test `openspec pin:`; the CI job of this PR |
| 5: late mode | the proof tests of G2, run |
| 5: implementer runs it | grep G-rules; `scripts/frontend-files late` run, and a non-test file refused |
| 5: `testTimeout` 15 s | config diff; Vitest run of the full build |
| 5: announcement awaited | late run of `Review.test.tsx`, R3-S1 and R3-S2 green (no edit, G1) |
| 5: rest of #1144 not here | `gh issue view 1144` shows `15 Red main` |
| 6: `llmCheck` outside test, build, CI | normal test run does not run the class |
| 6: invented set, three runs | the printed table |
| 6: table, rule for prompt changes | the table in "Proofs"; grep G-rules |
| 6: expected failures | marks in the code, from the first run |
| 6: errors apart from wrong answers; nothing left running | the table; a run stopped in the middle |
| 7: I1, I7 `flake` creates nothing | test `flake:` (no `issue create` in any case; comment on an open issue, with the safe body of I7; second run of a head refused; no issue still reruns) |
| 7: I2-I5 milestone, bar, limit, mark `issue` | grep G-follow; the rule names how the milestone is read |
| 7: the "Not filed" line | named in the rule and in the PR template; this run's block |
| 7: I6 what is not limited; I8 written once | grep G-follow |
| 7: I9 holds in this run | "Decisions to check" lists the follow-ups filed |
| 7: I10 proof | the two rows above |
| 8: the lexical heuristic is replaced (dropped, K1) | test `tests formatting:`; grep G-ws |
| 9: a crop is a page clip with a margin of 6 px or more | grep G-shots |
| 9: pointer off, transitions ended, state buttons by keyboard | grep G-shots (`mouse.move`, `getAnimations`, `Enter` in `zshots.md`) |
| 9: one shot-list line per state | grep G-shots; the `no shot:` reason check is read in `frontend-spec-critic.md` |
| Done when: `scripts/flow/test` passes, a case per changed behaviour of 1, 4, 7 and 8 | the test rows above; the full run |
| Done when: no rule to look at, wait for or fix a run of `main` | grep G-main |
| Done when: `llmCheck` ran once, table in "Proofs" | the H9 run |

Bridge state on this machine (H1): `claude` 2.1.358 logged in, python3 3.9.6, Java 27; no `.env`
with `LLM_API_KEY` in this clone, and none is needed.

## 3. Decisions per section

**4 (flow scripts).**

- C1: `ci_read` skips a cancelled run when a not-cancelled run of the head has a higher id or the
  same `createdAt`; a later cancelled run with a higher id still counts. `ci-watch`, which has its
  own copy of the filter, gets the same one.
- C2: `pr_issue <body>` reads `Closes #n` or `Part of #n` at a line start (Closes first) in the
  visible head before the first `## ` (the whole visible text when there is no such heading); used
  by `gate-check`, `gate-approve`, `gate-request`, `restack`. `pr-draft --part` writes
  `Part of #<n>`. `gate-check` ignores an `approved` entry whose range end is already in
  `origin/main`, in the tests log and the closures: it belongs to an earlier, merged PR of the
  issue.
- C3: a link, or the later commits, without a file under `backend/src/test/` needs no `reviewer`
  round only when each of its files is one of: a migration; a `backend/src/main/**/*.java` to
  which the diff of the link (or of the later commits) adds a line with the marker `STUB` and
  removes no such line; the change's own proposal, design or tasks; `.agents/reports/`. Anything
  else (production code, a build file, properties) needs a round as today. The exception applies in the link loop, in "the later commits have no review" at the
  tests gate, in the re-approval's report range (the newest link that changes a test file, or the
  newest request's own range) and in
  its file rule. A `git diff` that fails skips nothing: the gate refuses. A failing
  `git merge-base --is-ancestor` still reads as "not an ancestor", as before this change. The engineer reads a stub
  or migration of a skipped link first at the code gate, as the issue says; `constitution.md` §2
  ("Red (pass 1)") names this exception. A hand-edited merge still fails; one link with a test change and its report is
  needed. Skipped links are named, "read at the code gate". "Gates" in `workflow.md` ("Each link
  needs", "reviewed the head") says the same.
- C4: `gate-check code|archived` prints `CI is running; waiting up to <n> s` before the first
  sleep, on the descriptor `FLOW_NOTICE_FD` (default 1); `gate-approve` passes its stderr.
- C5: `pr-draft` (after opening) and `pr-ready` (before its wait) warn on a conflict, with
  `conflict_help`; exit code unchanged; `pr-ready` then does not wait. An unreadable base warns.
- C6: `scripts/flow/spec-dropped [<change>]` prints each sentence of a MODIFIED requirement in
  `openspec/specs/` that the new block lacks (white space and emphasis ignored, moved sentences not
  listed, RENAMED followed, scenario lines count; a sentence that stands fewer times in the new
  block is listed). Exit 0 with the list or "none"; exit 1 for a
  requirement not in the main spec. Read-only, no `gh`. `spec-writer` reports the output; the two
  spec critics check each line.
- C7: the CI job `coverage` runs `npx -y @fission-ai/openspec@1.15.0 validate --specs`; a flow
  test compares the version with `change-start`.
- C8: `scripts/flow/test` unsets `GITHUB_RUN_ATTEMPT`.

**8 (whitespace-only path).**

- K1: option 3 of #707. A formatting-only commit of approved tests takes the re-approval: a
  `reviewer` report with `reapproval`, one short round. The union and red paths do not use the
  removed code.
- K2: removed are `whitespace_only`, `ws_norm`, `ws_start_ok`, `ws_only`, their comments and the
  `(whitespace only)` line in `gate-check`; the zero-report call of `gate-check tests` and
  `gate-approve tests` (now a usage error, as for the other gates); the cap exception in
  `gate-approve`; the whitespace-range text and the two "whitespace-only" half sentences in `workflow.md`
  "Gates". `span_a`, `union_s`, `s_full` and `gap_has_tests` stay, the union path reads them.
  In `scripts/flow/test` the whitespace cases go and `tests formatting:` comes (a formatting-only
  range is refused without a report and passes with a `reapproval` report). Cases that test
  something else but call without a report stay and get one: the union gap (F4, FR10) and the
  request of another login (H11).
- K3: the shared "test-diff anchor" helper of #707 is not built: the union path is the only user.

**1 (red `main`).**

- D1: one milestone constant and one lookup (open milestones, `per_page=100`) in lib.sh;
  `main-red` and `main-flaky` create without a milestone and say so when it is missing or
  unreadable. Existing issues keep theirs.
- D2: the smoke config writes the JSON report under CI; the step is renamed `Run Playwright`; the
  job uploads `test-report-<attempt>-e2e-mail`; `e2e-flaky` needs `[e2e, e2e-mail]` and runs when
  either was not skipped; `report_tests` takes the folder from the last part of `.config.rootDir`,
  fallback `e2e`, so old titles do not change.
- D3: `workflow.md` "Red `main`" is rewritten (scripts file; agents do not read, wait for, report
  or fix; no queue takes the milestone; retry and flaky facts stay; the engineer's paragraph);
  also `delegated-mode.md` queue lines, `CONTRIBUTING.md`, script headers. Other mentions of e2e
  on `main` are facts and stay.

**7 (follow-ups).**

- I2: a follow-up gets the milestone of the issue being worked on, none if it has none. The
  rule names how: `gh issue view <n> --json milestone`, then `gh issue create --milestone`;
  `issue-brief` does not change.
- I3: a new issue only when it is outside the PR's scope, medium or high, noticed by a user or
  about data, security or access, and not covered by an open issue (then a comment, same bar). A
  high finding that stays open outside the PR is always filed, or added to the open issue that
  covers it.
- I4: at most one per change; high findings are filed beyond the limit. The rest is a line under
  "Not filed" in "Decisions to check", named in the rule and in the decisions comment of
  `.github/pull_request_template.md`.
- I5: the mark `issue` still means "does not block" for `gate-check`. A finding carried over after
  round 2 and the root cause of a repeated class need not be outside the PR's scope; the other
  conditions of I3 apply, and except high ones they count toward the limit of I4. No change of
  script or report format.
- I6: not limited: splitting an oversized issue, issues the engineer asks for.
- I7: `flake` reruns once; it comments on an open issue of the test or prints `no open issue`, then
  `RERUN`; creates nothing; no marker comment, no milestone check. It refuses when any
  `pull_request` run of the head has `attempt` above 1. Other refusals stay. The comment body
  keeps the safety of today's new-issue body, and its cases assert it: a code block, no live
  `@name` or `#n`, an excerpt from the failing line. The cases on `create-body` and `create-title`
  move to the comment (B4).
- I8: the rule is written only in `workflow.md` "Follow-up issues"; these places point to it:
  - `openspec/workflow.md`: step 5 and the critique paragraph under it ("findings outside the
    change into issues"), "Red `main`", "Re-review after a fix";
  - `.agents/orchestrator.md`: the two bullets on filing and `flake` (`01 Run a lesson` goes);
  - `.agents/delegated-mode.md`: "Standing permissions" and the CI paragraph;
  - `.agents/roles/change-orchestrator.md`: the filing and `flake` lines;
  - `.agents/roles/{spec-critic,frontend-spec-critic}.md`: the `issue` mark;
  - `.agents/roles/snippets/{triage,re-review,report-format}.md`.

**3 (waiting).**

- E1: `RUN` is a fifth return: per brief the role or command, paths, and what may run beside it.
  The orchestrator has committed and pushed. The main agent stores it in the state key `run`,
  as one line, `<role or command> -> <report path>; ...` in the order of the briefs, starts
  independent briefs side by side (never two writers on one tree), waits for all, then resumes
  the orchestrator or starts a fresh one. Under `RUN`, on every change, `implementer`,
  `frontend-implementer` and `spec-writer` write the full report (with the break-the-test lines,
  unsure items and commit ids) to `.agents/reports/<change-name>/<role>-<n>.md` and return the
  short summary; the brief gives `<n>`. A full build has no report file: the main agent passes on
  its last lines.
- E2: every role goes through `RUN`, in the clarify phase too; short commands stay with the
  orchestrator. The "a turn without a return means still working" rule goes.
- E3: one local full build before the first code gate request; after a fix round a push and a green
  `ci-ok`.
- E4: full build already runs the bridge tests: text only.
- E5: `researcher` gets `reports: write` and the report path `researcher-<n>.md`.
- E6, E7: the size guideline (no check), the task for older tests and texts, the layout measure
  line, and the re-read rule in step 10 and the writing roles.

**9 (screenshots).**

- K4: `.agents/zshots.md`. A crop is `page.screenshot({ clip })` of the element box, scrolled
  into view, with a margin on every side of at least 6 px (the focus ring's offset plus width),
  cut at the viewport edge; neighbours may show; never `locator.screenshot()`, also for dialogs
  and panels. An element taller than the viewport is cut there, so it gets a second crop after
  scrolling. Before each shot the pointer moves off the content (`page.mouse.move(0, 0)`) and
  every running finite animation or transition of `document.getAnimations()` ends (an endless
  one is not waited for; the wait has a limit and the report names a shot that reached it). A
  state button is pressed with `focus()` and Enter; a shot of the hover itself says so in its
  list line.
- K5: the shot list has one line per state of the visual plan: a full shot, a crop, or
  `no shot: <reason>`. The limit of 3-5 full screens stays. The `frontend-researcher` writes the
  lines; the `spec-writer` copies them and reports a state without a line; the
  `frontend-spec-critic` compares states with lines, and a changed state with `no shot:` needs a
  reason that holds (a test or a live-check item), else a finding; for the `visual-reviewer` a
  `no shot:` line is not a missing shot.
- K6: proven by grep; no screenshot run, this PR has no UI change.

**5 (flaky tests).**

- G1: R3-S1 and R3-S2 already await the announcement; only proven.
- G2: `frontend/vite.late.config.ts` and `frontend/vitest-late-setup.ts`, both in
  `tsconfig.node.json`, script `test:late`. The setup delays `Response.json` and `text` (JSON
  bodies only) by 50 ms, never under fake timers, and wraps the originals kept under a
  `Symbol.for` key so the delay does not stack across the files of a worker. `vmForks` stays.
- G3, G4: roles use `scripts/frontend-files late <file>...` (no permission change; like `test` it
  takes `*.test.ts(x)` only, and the script, header and usage say so); the
  `frontend-implementer` answers only for its new and changed tests, older late failures are named.
- G5: `testTimeout: 15_000`; existing higher limits stay, no new one; a comment on #1144.

**6 (real model).**

- H1: `llmCheck` writes a random key to a temporary env file, starts
  `scripts/llm-bridge --port <free> --env-file <temp>`, stops it and deletes the file. With
  `LLM_BASE_URL` set it uses that server and `LLM_API_KEY` and starts nothing. A shutdown hook
  stops the bridge and deletes the file too.
- H2: a JUnit class `@Tag("llm")`; `test` excludes the tag; `llmCheck` includes it (one fork, never
  up to date) and sets the property without which the class is skipped.
- H3: real `TranslationService`, `PageAnalyser` and `ImportCropService` with mocked repositories and services, real
  `application.properties`, factories in the same test packages. If a class cannot be built so:
  stop and report.
- H4, H5: English to Russian and Russian to English, default models in the table head; three pages
  drawn with Java2D into `backend/build/llm-check/`.
- H6: the table shows passes of 3 and the wrong answers, and counts apart as "error" an answer
  that failed for the infrastructure (timeout, 502); the task fails only when the check cannot
  run. An expected failure shows its issue; at 3 of 3 it asks "remove the mark?".
- H7: marks only on cases that gave a wrong answer (never an error) in the first real run: #1174, #1220, #1228.
- H8, H9: about 100 calls on the owner's login, at most 3 at a time, once in this PR; the rule for
  prompt, model and parser changes goes to "Test runs" and the `implementer` role.

## Risks / Trade-offs

- The `e2e-mail` changes run only on `main` and agents do not watch it: the PR proves them by the
  report made from the smoke config, fixtures and the `ci.yml` name test.
- `llmCheck` answers vary; it is a rule, not a gate.
- Without the whitespace path a formatting-only commit of approved tests costs one short review.
- The screenshot rules run first in the next frontend change.
- C9 (engineer must look): `spec-dropped` is a new script without an allow entry, so it may
  prompt. This change edits no permission file, because nobody asked for one. "Decisions to check"
  gives the lines the owner may add to `.claude/settings.json`, `opencode.json` and
  `.codex/rules/flow.rules`. Until then a run where the call is refused reports
  "spec-dropped: not run", and the critic compares the requirement by reading.

## Files per section

- 4: `scripts/flow/{lib.sh,ci-watch,gate-check,gate-approve,gate-request,restack,pr-draft,pr-ready,spec-dropped,test}`,
  `scripts/flow/fixtures/`, `.github/workflows/ci.yml`,
  `.agents/roles/{spec-writer,spec-critic,frontend-spec-critic}.md`, `openspec/workflow.md`.
- 8: `scripts/flow/{gate-check,gate-approve,test}`, `openspec/workflow.md`.
- 1: `scripts/flow/{lib.sh,main-red,main-flaky,flake,test}`, `.github/workflows/ci.yml`,
  `frontend/playwright.smoke.config.ts`, `openspec/workflow.md`, `.agents/delegated-mode.md`,
  `.agents/orchestrator.md`, `CONTRIBUTING.md`.
- 7: `scripts/flow/{flake,test}`, `.github/pull_request_template.md`, `openspec/workflow.md`, `.agents/{orchestrator,delegated-mode}.md`,
  `.agents/roles/{change-orchestrator,spec-critic,frontend-spec-critic}.md`,
  `.agents/roles/snippets/{triage,re-review,report-format}.md`.
- 3: `openspec/{workflow.md,config.yaml}`, `.agents/{orchestrator,delegated-mode}.md`,
  `.agents/roles/{change-orchestrator,researcher,frontend-implementer,implementer,spec-writer}.md`.
- 9: `.agents/zshots.md`, `openspec/config.yaml`,
  `.agents/roles/{frontend-researcher,spec-writer,frontend-implementer,visual-reviewer,frontend-spec-critic}.md`.
- 5: `frontend/{vite.config.ts,vite.late.config.ts,vitest-late-setup.ts,tsconfig.node.json,package.json}`,
  `scripts/frontend-files`, `.agents/roles/frontend-implementer.md`.
- 6: `backend/build.gradle.kts`, `backend/src/test/`, `openspec/workflow.md`,
  `.agents/roles/implementer.md`.
