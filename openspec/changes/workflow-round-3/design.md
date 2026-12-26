## Context

A tooling change (`skip_specs: true`) with nine parts: sections 1-9 of issue #1273 (the owner
added 7-9 during the run). Ids A1-K7 are decision ids.

Hard limits (B3): nothing under `backend/src/main`; under `frontend/src` only `*.test.ts(x)`.
No migration. No new dependency (CI runs the already pinned openspec 1.15.0).

## 1. The light-path switch

**Declaration (A1).** One line `Path: light` in the head of the PR description (before the first
`## `), in place of the `**Change:**` line. Only `pr-draft --light` writes it. Without the line the
PR is ordinary and every check of today applies, so removing or forgetting it fails closed.
lib.sh reads it with `pr_path <body>` (`light` or `normal`, visible text of the head only).
`pr-block` refuses a result that changes the `Path:` or `List approved:` line.

**List approval (A2).** `pr-draft --light` writes `List approved: <words>` under the issue lines
and `Delegation:`, from the state block: the delegation text in an unattended run, else the key
`list-approved` written only by the main agent. Without it nothing is pushed. `gate-check code`
and `archived` compare the line with the state file (`norm_quote`). An attended light run
therefore needs a state block too.

An unattended run takes an issue on this path only when the engineer named it, and only with the
list table and the `researcher`'s check done first; both go into "Decisions to check" under
"Engineer must look". Otherwise the normal path.

**Issues of a batch (A3).** `pr-draft <name> <issue> --light [--also <n>[,<n>...]]` writes one
`Closes #<n>` line per issue; the first is the state block's. In an unattended run each `--also`
issue has its own block with `unattended: yes` and the same delegation text, checked by
`pr-draft` and again by `gate-check`. A point without an issue exists only in an attended run:
the main agent files one issue for the batch.

**A point leaves the batch.** Its commits are reverted, `pr-draft --drop <n>` removes the line
`Closes #<n>` of that further issue, the list row says "left the batch", and the point becomes an
ordinary change on its own branch from main. `--drop` can only remove: it refuses the first issue,
an ordinary PR and a number that is not there. When this cannot cure a refusal (the first issue
leaves, or a commit touched `openspec/changes/`), the PR is not converted: the main agent asks the
engineer to close it, or parks it in an unattended run, and the rest starts on a new branch.

| Script | Today | Light path |
| --- | --- | --- |
| `change-start` | branch and `openspec new change` | `--light`: branch only; refused with `--base` |
| `pr-draft` | `Change:`, `Closes #`, `Delegation:` | `--light`: head lines above, no spec and tests boxes, box "Change archived (light path: nothing to archive, the final check)"; refused with `--part`, `--base` or a state `base` other than main. `--drop <n>` on an open light PR (above) |
| `gate-request` | spec, tests, code | `code` only; runs A4 and the A2 comparison before it writes anything |
| `gate-check spec`, `tests` | checks the gate | FAIL: a light-path PR has no such gate |
| `gate-check code` | range, conflict, reports, CI, delegation | the same, plus A2, A3, A4; a `code-gate-reviewer` report is required by name; a `.css` diff without a `visual-reviewer` report is a WARN |
| `gate-check archived` | spec, tests, code approved, folder archived, bookkeeping only after the code request, CI, delegation | only code approved, ticked, not STALE; A4 replaces the spec, tests and folder checks; the other checks stay |
| `gate-approve` | relies on `gate-check` | no new logic; ticks "Change archived" |
| `pr-ready` | marks ready | runs A4 first and refuses |
| `gate-status` | per gate lines | `spec:  not needed (light path)`, the same for tests |
| `restack` | rebases a stacked PR | refused |

**Refusals (A4).** One function `light_refusals` in lib.sh, one line per reason, called by
`pr-draft --light` (nothing pushed), `gate-request code`, `gate-check code`, `gate-check archived`
and `pr-ready`. It fetches `origin/main` and reads `merge-base(origin/main, HEAD)..HEAD`, with
`--no-renames` in the diff and the log. It is an allow list. A changed file must be under:

- `frontend/src/`, except `frontend/src/styles/tokens.css` and `frontend/src/auth/`;
- `frontend/e2e/`, `frontend/e2e-smoke/`, `backend/src/test/`;
- `backend/src/main/java/`, except `SecurityConfig.java`, `*Filter.java`, `*Limiter*.java` (any
  folder), `com/teachdash/accounts/` and `com/teachdash/lessonaccess/`;
- `backend/src/main/resources/mail/`.

Every other file is refused by name. Migrations, `openspec/specs/`, `openspec/changes/` and
permission files (`.claude/`, `opencode.json`, `.codex/`) get their own message and test case.
Also refused:

- an added or removed line under `backend/src/main/java/` with `@RequestMapping`, `@GetMapping`,
  `@PostMapping`, `@PutMapping`, `@PatchMapping`, `@DeleteMapping`, `@PreAuthorize` or `@Secured`;
- `openspec/changes/` in any commit of the branch not in `origin/main`;
- a `Spec gate` or `Tests gate` request on the PR (`gate-check` only, it reads the comments);
- more than 500 changed lines (added plus deleted) outside tests (`backend/src/test/`,
  `*.test.ts`, `*.test.tsx`, `frontend/e2e/`, `frontend/e2e-smoke/`); a binary file outside tests
  counts as over the limit;
- a PR base other than main.

No flag or variable switches a refusal off. A diff that cannot be computed is a refusal; a failed
fetch is `RETRY` in `gate-check` and a refusal elsewhere. The message says "take the point out of
the batch; it needs the normal path". What a script cannot prove (a THEN, the API or access
changed in an allowed file, about 100 lines per point, the wording of a scenario) is a fixed
question list in the snippet for the `code-gate-reviewer`; a "no" is a high `fix-in-pr` finding.

**Lessons.** A light PR only proposes `past-misses` lines; the approved ones are committed with
the next ordinary change. `workflow.md` step 11 and "Re-review after a fix" say so.

**Why it cannot skip a spec gate (A6).** A PR that passes as light touched only allowed product
and test sources: no spec, change folder, migration, access file, mapping annotation, permission
or workflow file, and it is small. The checks run on the head when the PR opens, before the code
gate request (so an attended run is checked before the engineer is asked), at `pr-ready` and at
the final check. A branch that ever had a proposal, or asked for a spec gate, cannot switch. The
list approval is compared with the state file, the reviewer answers the rest, and a person still
does the final review. Attended runs without a delegation use no `gate-check`: the engineer ticks
the last box. Known limit, as for `Delegation:` today: an agent that forges both the state file
and the PR text is not caught.

**The final check without a change folder.** `gate-check archived` needs no folder: A4 proves
there is none. "Only bookkeeping after the last code request" stays, and since a light PR may not
touch `openspec/specs/` or `openspec/changes/`, only reports or a clean merge of main pass.

**Flow of a light change (A7-A10).** The main agent runs it, without orchestrator or phases:

1. The list, `.agents/reports/<name>/list.md`. Columns: number, page, role and device, what is
   wrong, how it should be, light or normal path, the existing issue. An unclear point is a
   question, not a guess.
2. A `researcher` checks the points against the code, the specs and the open issues, before the
   engineer sees the list. Only the `frontend-researcher` is not used.
3. One approval of the list, the fix slice, then `pr-draft --light` after the first fix commit (a
   PR needs one).
4. `scripts/full-build` once, reviews side by side, one fix round.
5. `gate-request code`, approval, `pr-ready`, then `gate-approve archived` under a delegation, or
   the engineer ticks the box.

No tests gate, for a backend point too: the red-before run is in "Proofs" (`pr-block proofs`, no
new block). One batch, one layer. New: skill `.agents/skills/fix-list/SKILL.md` and snippet
`.agents/roles/snippets/light-path.md` in `implementer`, `frontend-implementer`,
`code-gate-reviewer`, `visual-reviewer`, `reviewer`. The workflow section is at most 40 lines of
about 160 characters.

## 2. How this PR's own gates stay trustworthy

- B1: this PR is ordinary (change folder, spec gate, no `Path:`), so it needs no new or loosened
  check.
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

## 3. Proof per bullet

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
| 2: list and skill | the skill file; `scripts/setup-agents --check` |
| 2: list columns; a `researcher` checks the points first | grep of the skill for each column and the researcher step |
| 2: one approval of the list | test `light list approval:` |
| 2: unattended only for issues the engineer named, after the table and the check | grep of the `workflow.md` section (G-light) |
| 2: a point leaves the batch | test `light drop:`; grep of the skill for the recovery |
| 2: batches of 4-8 points | test `light also:`; the number is read in the skill |
| 2: a red test or before/after shot per fix | snippet text, grep G-light |
| 2: one review | test `light code gate:` |
| 2: end steps; no proposal, design, critique, spec gate, `frontend-researcher`, archive | test `light request:`, `light final check:`; `workflow.md` section |
| 2: conditions of a point | test `light refusal:`; the question list in the snippet |
| 2: a changed scenario text takes the normal path | test `light refusal: openspec/specs`; snippet |
| 2: snippet, no new role | `scripts/setup-agents --check` |
| 2: a light PR only proposes lessons | grep G-light |
| 2: scripts, one switch, no skipped spec gate | test `light switch:`, `light refusal:`; mutation proof |
| 2: at most one screen | line count of the section |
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
| 7: I1, I7 `flake` creates nothing | test `flake:` (no `issue create` in any case; comment on an open issue; second run of a head refused; no issue still reruns) |
| 7: I2-I5 milestone, bar, limit, mark `issue` | grep G-follow |
| 7: the "Not filed" line | named in the rule and in the PR template; this run's block |
| 7: I6 what is not limited; I8 written once | grep G-follow |
| 7: I9 holds in this run | "Decisions to check" lists the follow-ups filed |
| 7: I10 proof | the two rows above |
| 8: the lexical heuristic is replaced (dropped, K1) | test `tests formatting:`; grep G-ws |
| 9: a crop is a page clip with a margin of 6 px or more | grep G-shots |
| 9: pointer off, transitions ended, state buttons by keyboard | grep G-shots |
| 9: one shot-list line per state | grep G-shots |
| Done when: `scripts/flow/test` passes, a case per changed behaviour of 1, 2, 4 (and 8) | the test rows above; the full run |
| Done when: no rule to look at, wait for or fix a run of `main` | grep G-main |
| Done when: a light PR with a migration, spec or permission file is refused | test `light refusal:` |
| Done when: `llmCheck` ran once, table in "Proofs" | the H9 run |

Bridge state on this machine (H1): `claude` 2.1.358 logged in, python3 3.9.6, Java 27; no `.env`
with `LLM_API_KEY` in this clone, and none is needed.

## 4. One reviewable PR

One PR, commits per section in the order 4, 8, 1, 7, 3, 9, 5, 6, 2 (F1, F2, K7). The slices are
S1 sections 4 and 8, S2 sections 1 and 7, S3 sections 3 and 9, S4 section 5, S5 section 6, S6
section 2; sections 8 and 9 have their own commits. The code gate brief gives the range of each
section, so the reviewer reads nine parts. It is split only if section 2 still
has a non-low finding after its second re-review round while all other sections are clean:
section 2 moves to a new branch and PR and the first PR ends as `Part of #1273` (F3). The PR may exceed
about 800 lines without tests, by the owner's "one issue, one PR" (E6).

## Decisions per section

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
  removes no such line; the change's own proposal, design or tasks; `.agents/reports/`. Anything else (production code, a build file, properties) needs a round as
  today. The exception applies in the link loop, in "the later commits have no review" at the
  tests gate, in the re-approval's report range (the newest link that changes a test file) and in
  its file rule. A hand-edited merge still fails; one link with a test change and its report is
  needed. Skipped links are named, "read at the code gate". "Gates" in `workflow.md` ("Each link
  needs", "reviewed the head") says the same.
- C4: `gate-check code|archived` prints `CI is running; waiting up to <n> s` before the first
  sleep, on the descriptor `FLOW_NOTICE_FD` (default 1); `gate-approve` passes its stderr.
- C5: `pr-draft` (after opening) and `pr-ready` (before its wait) warn on a conflict, with
  `conflict_help`; exit code unchanged; `pr-ready` then does not wait. An unreadable base warns.
- C6: `scripts/flow/spec-dropped [<change>]` prints each sentence of a MODIFIED requirement in
  `openspec/specs/` that the new block lacks (white space and emphasis ignored, moved sentences not
  listed, RENAMED followed, scenario lines count). Exit 0 with the list or "none"; exit 1 for a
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
  `gate-approve`; the A3 text and the two "whitespace-only" half sentences in `workflow.md`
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
- I6: not limited: splitting an oversized issue, issues the engineer asks for (the batch issue, a
  point that leaves its batch).
- I7: `flake` reruns once; it comments on an open issue of the test or prints `no open issue`, then
  `RERUN`; creates nothing; no marker comment, no milestone check. It refuses when any
  `pull_request` run of the head has `attempt` above 1. Other refusals stay.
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
  and panels. Before each shot the pointer moves off the content (`page.mouse.move(0, 0)`) and
  every running finite animation or transition of `document.getAnimations()` ends (an endless
  one is not waited for; the wait has a limit and the report names a shot that reached it). A
  state button is pressed with `focus()` and Enter; a shot of the hover itself says so in its
  list line.
- K5: the shot list has one line per state of the visual plan: a full shot, a crop, or
  `no shot: <reason>`. The limit of 3-5 full screens stays. The `frontend-researcher` writes the
  lines; the `spec-writer` copies them and reports a state without a line; the
  `frontend-spec-critic` compares states with lines; for the `visual-reviewer` a `no shot:` line
  is not a missing shot.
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
- A light-path mistake that no path shows rests on one reviewer and the final review.
- `llmCheck` answers vary; it is a rule, not a gate.
- Without the whitespace path a formatting-only commit of approved tests costs one short review.
- The screenshot rules run first in the next frontend change.
- F3: the old `gate-check` reads only `Closes #`. If the PR is split, the first PR keeps
  `Closes #1273` until its `archived` approval; the main agent changes the line to
  `Part of #1273` right after it, before the merge.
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
- 2: `scripts/flow/{lib.sh,change-start,pr-draft,pr-block,pr-ready,gate-request,gate-check,gate-status,restack,test}`,
  `openspec/workflow.md`, `.agents/{orchestrator,delegated-mode}.md`,
  `.agents/skills/fix-list/SKILL.md`, `.agents/roles/snippets/light-path.md`,
  `.agents/roles/{implementer,frontend-implementer,code-gate-reviewer,visual-reviewer,reviewer}.md`.
