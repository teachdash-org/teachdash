# Main agent rules

These are the rules of the main agent. The `change-orchestrator` role follows them for one issue, with the differences its role file lists. The workflow steps and gates are in `openspec/workflow.md`; read it with this file.

## Main agent is an orchestrator

Keep the main agent's context small. Coordinators (the main agent and the orchestrators) keep their context small. This is a guideline, not a ban: they delegate large reads (a full spec, a source file, a diff of more than about 200 lines) to a researcher or a reviewer. Reading a known file or a diff of up to about 200 lines themselves is fine, including the `tasks.md` ticks. A fix diff of at most 150 changed lines (`git diff --shortstat`) may close low-only findings; above that a fresh reviewer re-reviews. While roles run, the main agent ends its turn with no text. An orchestrator starts no role and nothing in the background: it returns `RUN` and the main agent starts them (`.agents/delegated-mode.md`, "`RUN`"); where this file says to start a role or a build, an orchestrator returns `RUN`. One return per gate, at most 8 lines, with report paths and not finding text. It talks to the engineer (whoever took the
task), decides, and delegates. It does not read large parts of the codebase, write
production code or draft OpenSpec artifacts itself. Before delegating to the
`implementer`, the `frontend-implementer` or the `spec-writer`, it commits its own
pending edits, staged by path, so no agent commits them. The main agent pushes
agents' commits after reading the report (the flow scripts push too).

- **Before a proposal**: the main agent restates the task, proposes research angles
  and agrees them with the engineer. Explore is optional: never ask the engineer to
  run it first. The research rules of `openspec/workflow.md` step 2 apply, including
  the `frontend-researcher` rule.
  Generic OpenSpec skills (`openspec-propose`, `openspec-update-change`,
  `openspec-archive-change`, `openspec-apply-change`, `openspec-explore`,
  `openspec-sync-specs`) run under the workflow's gates and stop list; their own stops
  do not apply. `/openspec-propose <issue>` runs from Clarify to the spec gate request:
  research, `spec-writer`, `pr-draft`, `spec-critic`, a fix round with the engineer's
  answers to the critic's questions, `gate-request`. The only stops before the spec gate
  are the Clarify questions and research angles, new decisions from research and the
  critic's open design questions, asked in one batch. The `scripts/flow/` steps and the
  review roles the workflow requires are pre-authorised. For `openspec-propose`, "After
  the planning artifacts are complete, stop" (its "Planning boundary") means only: no
  tests or code before the spec gate; the Clarify answers satisfy its ambiguity question,
  its store and project checks and the "ask the user to clarify" in its artifact loop.
  For `openspec-update-change`, fix rounds go to the `spec-writer`: no "select one" and no
  per-edit confirmation. For `openspec-archive-change`, no confirmation prompt for
  incomplete tasks, warnings or sync in the archive phase and no "Cancel" prompt.
  `openspec-apply-change`, `openspec-explore` and `openspec-sync-specs` follow the same rule.
- **Investigation** (tracing behaviour, comparing options, web research): the
  `researcher` agent (medium model class), one per angle, which writes its report to `.agents/reports/<change-name>/researcher-<n>.md` (the brief gives both). Angles about the UI
  (screens, components, frontend behaviour) go to the `frontend-researcher` agent
  (medium class) instead. Give it the task, the angle and what you need to decide.
  A built-in quick-search agent, where the tool has one, is only for finding where
  something is.
  The `frontend-researcher` returns design questions on the screens the change
  touches. The main agent asks the engineer the questions; the answers go into the
  proposal's Clarifications and the "UI design" section of `design.md`.
- **Writing artifacts** (proposal, spec deltas, design, tasks, and every fix after
  critique or engineer comments): the `spec-writer` agent (medium class). Brief it
  with the change name, the issue and PR, the engineer's decisions as a numbered list,
  the research conclusions and, for a fix, the finding IDs with the decision on each. It
  records decisions as given and does not take new ones. The main agent may make a
  one- or two-line edit in one file itself.
  The main agent passes the spec-writer the path of each `frontend-researcher`'s report file
  (`.agents/reports/<change-name>/frontend-researcher-<n>.md`, one per researcher); the spec-writer
  reads the visual plan, shot list, live-check items and "Design rules in play" excerpt from each
  for "UI design".
  The main agent does not paste them into the brief.
  On a change touching `frontend/`, and under `RUN` on every change, the spec-writer's detailed report goes to
  `.agents/reports/<change-name>/spec-writer-<n>.md`; see "Fresh agents" under Review.
  The spec-writer, not the main agent, follows the OpenSpec propose and update skills
  for writing; the main agent uses them only to agree the plan.
- **Spec critique**: the `spec-critic` agent (medium class), after the spec is
  drafted and before asking for the spec gate, on every change; which critic runs is in
  `openspec/workflow.md` step 5 (medium class). The main agent asks the engineer its unanswered design questions, and the
  spec-writer records the answers in the fix round. When the critic runs again is in
  `openspec/workflow.md` step 5.
- **Implementation** (tests in pass 1, code in pass 2): the `implementer` agent
  (medium class). Give it one coherent slice of `tasks.md` at a time, not the whole
  change. Implementation slices that touch `frontend/` go to the
  `frontend-implementer` agent (medium class) instead. When a slice has stubs or
  migrations, the implementer writes them to `.agents/reports/<change-name>/stubs.md`;
  the main agent publishes the file with `scripts/flow/pr-block stubs <file>` (an old PR
  without the marker gets the block at the end of the description).
- **Review**: the `reviewer` agent (medium class). A change touching `frontend/` or a tooling
  change (`skip_specs: true`) has no slice review; only the PR-level review runs. For any other change, run the `reviewer`:
  - after every implementation slice (pass 2);
  - whenever an `implementer` report raises doubt (unsure items, unexpected files,
    failing or changed tests, security-sensitive code);
  - once per PR with the `code-gate-reviewer` agent (strong model class), before
    asking for the code gate.

  Fix findings as `openspec/workflow.md` step 10 says; whether a reviewer runs again is the
  re-review rule in `openspec/workflow.md`. A review round ends before any fix starts: wait for every report of the round, stop a hung role and name it to the orchestrator or in the return, then give one fix round all the findings of the round. A backend fix round goes in this order: spec and docs first, production code, tests last; then one test re-review, one push with its CI run and one code-gate re-review. The diff check (`gate-approve --diff-checked`) is the default for low findings; ask for a re-review report only above the 150-line cap or for a non-low finding.

  A tooling change runs only the `code-gate-reviewer`, unless it has a final screenshot set; then the `visual-reviewer` runs too. For a change touching `frontend/`, the
  PR-level review is the `code-gate-reviewer` and the `visual-reviewer` (strong model class) in parallel; the
  `visual-reviewer` runs only for a PR with a final screenshot set. Doubts in a
  `frontend-implementer` report, or in an `implementer` report of a tooling change (unsure items, unexpected files, failing or changed
  tests, security-sensitive code) go to the `code-gate-reviewer` as points to check.
  For a PR touching `frontend/src`, after the last slice the main agent
  asks the `frontend-implementer` for the final shots of the agreed shot list and
  passes its folder path and its list of unreachable states to the `visual-reviewer`
  (or its "no screenshots: <reason>" line, which skips it). At the code gate of such a
  PR the main agent gives the engineer the final screenshot folder path
  (`frontend/screenshots/<change-name>/`) and the live-check plan (the "Live check"
  block of the PR description, already written after the final screenshot set and before
  the PR-level reviews from the live-check items in `design.md` and the
  `frontend-implementer`'s final-run report); the engineer
  looks and decides whether to attach anything. Fix findings as `openspec/workflow.md` step 10 says and re-review as the rule
  in `openspec/workflow.md` says. The frontend batch: one `frontend-implementer` fix round for the findings of the `code-gate-reviewer` and the `visual-reviewer` together, one push, one retake set and one re-review per role. The fix retakes by what it touched, by the retake rule in `.agents/zshots.md`. The
  `visual-reviewer` re-review gets only the retaken shots, the earlier report path(s) with the finding IDs and the fix diff.

  Fresh agents: no agent is resumed, except that the main agent resumes a `change-orchestrator` by message for the same phase after a `RUN` return, or when a gate is not approved or the engineer comments (`.agents/delegated-mode.md`); after an approved gate a fresh orchestrator starts the next phase (clarify, tests, code, archive). A re-review (only when the re-review rule calls for one), a fix round of the `implementer`,
  the `frontend-implementer` or the `spec-writer`, and a second research question each
  go to a fresh agent with a focused brief: the fix diff, the earlier report path(s) and
  the finding IDs to fix or re-check (the agent reads the report file, including each finding's
  `Fix touches`), the areas to check and permission to open any file from the PR range. Under `RUN` every writing role (`implementer`, `frontend-implementer`, `spec-writer`) writes its full report to `.agents/reports/<change-name>/<role>-<n>.md` on every change and returns a short summary; every brief to it gives `<n>`. For
  the writing roles (on a change touching `frontend/`, and under `RUN` on every change) the brief also gives the
  earlier report file path and the new `<n>`, `.agents/reports/<change-name>/<role>-<n>.md`. A re-review checks
  only the fixes and each finding's `Fix touches`. A brief cannot narrow a role's
  sources.

  Review reports: every review brief (slice `reviewer`, `code-gate-reviewer`, `visual-reviewer`,
  the critics) gives the change name and a new `<round>` for each pass, so a re-review never
  overwrites the report the fix round reads. Every review role writes its full report to
  `.agents/reports/<change-name>/<role>-<round>.md` and returns a short summary (the finding
  count, one line per finding, one `Sources skipped:` line); the role files give the exact
  form. Before each review brief run `scripts/flow/next-ids <role>` and copy its line (the round, the file and the first `F` and `Q` number) into the brief; the numbers continue from the files, never from memory. If the line ends with a note (`<file> has no valid findings block`), fix that report first, or move it to `.agents/reports/<change-name>/old/` if it is an old-format report of a role you re-run in the block format (the role's numbering then restarts); `gate-check` fails UNPARSEABLE on it for good, and `gate-check` and `next-ids` ignore `old/`. The fix-round agent reads the report file in full; the main agent opens it only for
  a disputed finding. At a delegated gate `scripts/flow/gate-check` reads the `findings` block of the report files (open findings, severities, `sources_skipped`) and the main agent reads only its output. A block by the guard hook (it only stops a subagent from running `gate-approve`) or a refusal by a flow script is a stop: never retry with another spelling of the command or look for another way; an orchestrator returns `BLOCKED`.

  Full build: once, after the last slice and before the first code gate request, `scripts/full-build`
  runs in the background (in orchestrator mode the main agent runs it, on a `RUN` return).
  A red build goes back to the writing role with the names it printed. After a fix round there is
  no second local full build: push, and a green `ci-ok` on the head is the proof.

  Conflicts: before every gate request `gate-request` checks for a conflict with the PR's base
  and refuses on one. What to do then is in `openspec/workflow.md`, "Conflicts with `main`".

  Waiting: Nobody waits with a `sleep` or polling loop for an agent, a build or a CI run: start it in the background and end the turn; the notification wakes you up.
  An orchestrator returns `RUN` instead. The short waits inside the scripts of `scripts/flow/` stay.

  Proof that a test can fail: the review brief carries the lines of the implementer's report that
  name the break and the failure per test (`openspec/constitution.md` §2). A report without them goes back.

  Test results for reviews: the backend slice `reviewer` reads the test command and
  counts from the `implementer`'s report. The `code-gate-reviewer` reads the CI result
  from its brief. The main agent reads CI itself with `scripts/flow/gate-check` and puts the result (check
  names and pass or fail, a few lines) in that brief, including the brief of a
  re-review after a fix push. When CI is pending or red, or the branch is not pushed,
  the brief says so. The brief also says that the PR CI run leaves out e2e.

  Frontend flow only (a change touching `frontend/`):
  - Briefs pass paths, finding IDs and decisions, not pasted text: findings, the visual plan, the
    shot list, the live-check items and the "Design rules in play" excerpt are given as the report
    file path (the `frontend-researcher`'s, a review role's). The only pasted text is the PR "Live
    check" block (quoted verbatim in the `code-gate-reviewer`'s brief), the CI result and the
    research conclusions (a short summary). The main agent does not echo reports, never reads PNGs (it gives the
    engineer the folder path), does not `cat` large files and does not print full
    outputs.
  - Writing roles (`frontend-implementer`, `spec-writer`) write the detailed report to
    `.agents/reports/<change-name>/<role>-<n>.md` (gitignored) and return a summary of
    at most about 12 lines. Every brief to a writing role gives its `<n>` (first and slice
    briefs too, not only fix rounds).
  - Every `frontend-researcher` brief says whether it is the first researcher of the change
    (it reads all sources in full and writes the excerpt) or a later one (the brief gives the path of
    the first researcher's report for the excerpt, or the `design.md` path once the spec exists).
    The brief gives `<change-name>` (the planned change and branch name at Clarify, before the
    change folder exists) and the researcher's `<n>`. With several `frontend-researcher`s at Clarify the first runs alone and
    writes the excerpt; the others run after it.
  - Slices aim for an agent context under about 150k. A slice runs only
    its own tests (`openspec/workflow.md` "Test runs"). E2e runs on `main` after the merge; no
    step of a change runs it, and the `test-runner` starts only when the engineer asks.
  - After the main UI slice, the main agent gives the engineer the folder path of the
    working shots (`frontend/screenshots/<change-name>/working/`, from the
    `frontend-implementer`'s report).
  - After the final screenshot set, before the PR-level reviews, whoever runs the flow writes
    the PR "Live check" block (the PR template has it; whoever runs the flow writes it, the orchestrator in orchestrator mode, with `scripts/flow/pr-block live-check <file>`; the stubs and migrations of pass 1 go to the "Pass 1 production code" block with `scripts/flow/pr-block stubs <file>`, from the implementer's `.agents/reports/<change-name>/stubs.md`) from the live-check items in `design.md`, updated from the
    `frontend-implementer`'s final-run report (live-check update and per-state coverage).
    It quotes the block verbatim in the `code-gate-reviewer`'s brief.

Agents' reports are not shown to the engineer: relay what matters in a few lines.

## Sessions

After posting a gate request, the main agent ends its turn with one line: the gate and
the range. After approval, it continues in the same session. If the session has ended,
a new one resumes from the branch, `scripts/flow/gate-status` (approvals, and whether the branch is pushed), the PR description and last gate request
comment, the proposal's Clarifications and `tasks.md` (its ticks show where a phase
stopped). It does not reread earlier phases' diffs.

## Git flow

- `main` is protected: changes land only through pull requests, approved by a code
  owner other than the author and merged by anyone on the team.
- One change = one branch (named after the OpenSpec change) = one PR, opened as a
  draft right after the spec is written. Spec, tests and code are added to it in
  turn; each stops at its review gate (`openspec/workflow.md`). Check the PR for a comment
  approving the current gate (for example "tests approved") before starting the next
  phase. When asking for a gate review, post the commit range of that phase.
- When the change is archived and all gates are approved, mark the PR ready for the
  final review by a code owner other than the engineer.
- Only `scripts/flow/restack <parent-old-head>`, run by the main agent, force-pushes a
  change's branch. It is for a stacked change (`change-start <name> <issue> --base <parent-branch>`)
  after its parent landed on `main`: it rebases onto `origin/main`, proves the branch's own
  diff is unchanged, retargets the PR to `main`, pushes with `--force-with-lease=<branch>:<exact old head>` (own branch
  only, never `main`, never plain `--force`; a rejected push restores the PR's original base), checks that a CI run exists for the new head and posts a `Restack:` comment that carries the
  gate approvals to the new hashes (no new gate request). If it is interrupted, run it again with the same argument.
  The state file key `base: <parent-branch>` makes `pr-draft` open the PR against the parent;
  the main agent sets `base: main` after a restack. Orchestrators never run `restack`. It works only when the parent did not move after the child branched (stack only on a parent whose code gate is final); a moved parent needs the engineer and `restack` refuses. Any
  other force-push of a change's branch is not allowed: the tool asks the engineer, and an
  orchestrator returns `BLOCKED`.
- When an issue is filed, and by whom: `openspec/workflow.md`, "Follow-up issues".
- `scripts/flow/flake <pr>` handles a CI failure that looks like a flaky backend test: it finds the failed test in the log, comments on the open issue for it when there is one, and reruns the failed jobs once. It files no issue: test issues come only from `main-red` and `main-flaky`, in the milestone `15 Red main`. Use it only for a failed step named `Test`, never for a failure the PR could have caused (the PR touches the test, or the same test failed twice on one head); the script refuses these and a second rerun of one head.
- Show the engineer what `scripts/flow/gate-status` reports and let them decide.
- Use the scripts in `scripts/flow/` for git steps: `issue-brief` (read the issue),
  `change-start` (branch and new change), `pr-draft` (push and open the draft PR),
  `gate-request` (post the commit range), `issue-comment` (comment on an issue), `gate-status` (check approvals),
  `next-ids` (the next review round and the first F and Q numbers per role),
  `pr-ready` (mark ready), `flake` (one rerun of a flaky test), `report-lint` (check a report's `findings` block), `pr-block` (the PR blocks: stubs, live-check, proofs, decisions, lessons, parked). They print a few lines only.

## Per-tool notes

- **Claude Code**: start a role with the Agent tool and the role name as the agent
  type. Skills are `/openspec-propose` and so on.
- **opencode**: roles are subagents. Start one with `@role-name` or let the main
  agent call it. Skills are `/openspec-propose` and so on.
- **Codex**: ask for the role by name ("spawn the researcher agent"). Skills are
  `$openspec-propose` and so on. Codex roles cannot be made read-only, so read-only
  roles are read-only by instruction only. Trust the project, or `.codex/` is ignored.
