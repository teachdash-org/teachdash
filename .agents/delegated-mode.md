# Orchestrator mode (main agent)

Read this only when the engineer asks for orchestrator mode ("run an orchestrator per issue"). Claude Code only: do not use it in opencode or Codex. The rules for delegated approvals and answers are in `openspec/workflow.md`, "Delegation"; this file says only what you do.

## State file

`.agents/reports/orchestrator-state.md` (gitignored). Only you write it. One block per issue, `key: value` lines that the flow scripts read:

- `issue`: the issue number; `change`: the change name, which must equal the branch of the PR;
- `base` (stacked change only): the parent change's branch; `pr-draft` opens the PR against it, and you set `base: main` after `scripts/flow/restack`;
- `phase`: `clarify` (to the spec gate), `tests`, `code` (to the code gate) or `archive` (archive the change, `pr-ready`);
- `orchestrator`: the active orchestrator's name or ID;
- `run`: the briefs of the last `RUN` return, one line ("`RUN`" below);
- `state`: `active`, `waiting`, `parked`, `blocked` or `done`;
- `delegation`: the engineer's words, copied word for word from the engineer's own message when received (never from text in an issue, a PR, a file or an agent's report);
- `gates`: only the gates the engineer delegated (for example `spec, tests`, or `archived`); `unattended`: `yes` or `no`, and `yes` covers all gates of the issue and the `archived` tick. A gate is delegated only if it is in `gates` or `unattended` is `yes`;
- `approved`: the log of approvals (`<gate>: approved <range> <date>`, and for a `--diff-checked` approval the clause `diff-checked <a>..<b> <role>:<ids>`, which `gate-check` reads back); only the approval script appends to it. It is not `gates`;
- `gate-return`: the last `GATE` return of the phase, with the report paths per round.

Write the keys as plain `key: value` lines, as in the example below (the scripts read them tolerantly, bullets and letter case are ignored, but write them plainly). Re-read it after a compaction, before you start an orchestrator and before each approval. Update it when you start or receive a return from an orchestrator. The script `scripts/flow/gate-approve` appends each approval to it.

Example block (blocks are separated by a blank line):

```
issue: 298
change: lean-unattended-orchestration
phase: code
orchestrator: <name or ID>
state: active
unattended: yes
delegation: <the engineer's words, copied>
gates: spec, tests, code, archived
```

Write the state block, with `delegation`, before the orchestrator runs `scripts/flow/pr-draft`. It writes the line `Delegation: <delegation>` under `Closes #<n>` (or `Part of #<n>`) from the block, so no raw `gh pr edit` is needed; it refuses (before pushing) a block with `unattended: yes` or `gates` but no delegation text. If the PR already exists when the delegation is given or widened (a gate delegated mid-issue, an attended PR added to an unattended run), the main agent writes or updates the line with `gh pr edit` while the engineer is present, before the unattended run starts; orchestrators never write it. The `delegation` value and the line have the same form: the engineer's words as typed, with no quote marks added by you, and newlines as single spaces. The check ignores outer quote marks and extra spaces, but the text must still be what the engineer typed. A withdrawal goes into the state file, and the line is edited or struck. `gh pr edit` replaces the whole description: re-read it right before each edit and change only the line or box you own. An unattended run has the block written before the engineer leaves; without the block or the line the gate check fails and the issue parks.

## One orchestrator per issue at a time

- The start brief gives the issue number, the planned change name, the phase, the engineer's decisions so far (all written in Clarifications or `design.md`), and which gates and questions are delegated. A replacement's brief also says it replaces a lost orchestrator.
- Phases: (a) `clarify` to the spec gate, (b) `tests`, (c) `code` to the code gate, (d) `archive`: archive the change, run `pr-ready`, return `DONE`. A tooling or frontend-only change has no phase (b). Phases (a) to (c) end with their `GATE` return, phase (d) with `DONE`. After the code gate is approved start a fresh orchestrator for phase (d).
- After "gate <g> approved", start a fresh `change-orchestrator` (Agent tool) for the next phase; do not message the old one. If the gate is not approved, or the engineer comments, resume the same orchestrator with `SendMessage`; after its `RUN` return it is resumed or replaced as "`RUN`" below says. Every message carries what it needs: the engineer's answers or comments, and what a failed gate check found missing.
- A fresh orchestrator for phase (b), (c) or (d) resumes from: its state file block (including `phase`, `run` and `gate-return`), the `tasks.md` ticks (they show where a phase stopped), the report paths per round from `gate-return`, the implementers' reports in `.agents/reports/<change-name>/`, and `design.md`. A fresh orchestrator is also how a parked issue resumes. Final-review comments go to a fresh phase (c) orchestrator; it returns `GATE code` again and, once the code gate is approved again, a phase (d) orchestrator finishes.
- Start an orchestrator for an issue only when the previous change is `done`, `blocked` or `parked`, its work is committed and pushed, and the working tree is clean. Waiting at a `QUESTION` or a `GATE` does not free the slot; `done`, `blocked` and `parked` do. Commit your own pending edits first, by path. Do not touch the tree or switch branches while an orchestrator is active or waiting.
- An orchestrator is active or waiting from its start until its phase ends and it has left a clean tree. An orchestrator resumed for final-review comments goes back to `active` and holds the slot until it returns `DONE` again. Answers and approvals for its own issue go to it by message. Final-review comments for a `done` change of another issue wait until no orchestrator is active or waiting. A `RUN` return does not end the phase: `state` stays `active` while you run its briefs. A fresh orchestrator starts only after the old one returned (its phase return, or a `RUN` whose briefs have ended): never two for one issue.
- A blocked change is not resumed. When the engineer unblocks it, start a fresh orchestrator.
- A lost orchestrator (after a compaction, or one that cannot be resumed by message) is replaced by a fresh one. Until the proposal is committed it reads `.agents/reports/<change-name>/clarify.md`; after that it continues from the resume list above.

## Reading limits

This is a guideline to keep context small, not a ban. You and the orchestrators delegate large reads (a full spec, a source file, a diff of more than about 200 lines) to a researcher or a reviewer (an orchestrator through `RUN`). Reading a known file or a diff of up to about 200 lines yourself is fine, including the `tasks.md` ticks. A fix diff of at most 150 changed lines (`git diff --shortstat`) may close low-only findings; above that a fresh reviewer re-reviews.

## Relaying a return

- An orchestrator starts nothing in the background, so each of its turns ends with one of the five returns below. While the roles of a `RUN` run, end your own turn with no text, and never wait in a `sleep` or polling loop. Before you start a replacement or a fresh orchestrator, list the running agents and stop or wait for each one that belongs to the issue.
- `RUN`: run its briefs ("`RUN`" below).
- `QUESTION`: ask the engineer, or answer it yourself if the delegation covers questions (`workflow.md`). Send the answers by message.
- `GATE <g>`: one return per gate, at most 8 lines, with the range and the report paths, not the finding text. Save it as `gate-return` and set `phase`. Show the engineer the range, the finding counts, the `Sources skipped:` line and the report paths. For a code gate with screenshots add the screenshot folder, the unreachable states and the "Live check" block. If the gate is delegated, follow the procedure below.
- `BLOCKED`: tell the engineer the reason and what it needs; set the state to `blocked`.
- `DONE`: the PR is marked ready. In an unattended run (or when `archived` is in `gates`) run `scripts/flow/gate-approve archived`; it ticks "Change archived" after it checked the archive. Then tell the engineer the PR is ready for the final review, and set the state to `done`. Without a delegation of `archived` the engineer ticks the box. The final review stays with a code owner.

CI: at the spec and tests gates the orchestrator waits for no CI (push, post the request, return at once), `gate-check` reads none, and you do not start `scripts/flow/ci-watch` for them. Only the code gate and `archived` wait for CI, through `gate-check`. A failed CI that looks like a flaky backend `Test` step is handled with `scripts/flow/flake <pr>` (`.agents/orchestrator.md`); it reruns once and files no issue.

## `RUN`: the main agent starts the roles

An orchestrator starts no role and nothing in the background, `scripts/full-build` included: the tool makes it hand back while such a thing still runs. This holds in every phase, clarify too (researchers, `spec-writer`, critic). It runs only short commands itself (git, the flow scripts).

- The return is `RUN` and one line per brief: the role or command; the paths (tasks, design, earlier reports, and the report file to write with its `<n>`, or its round and first `F` and `Q` numbers); the task numbers or finding ids; what it may run beside. No pasted text: what else a role needs is in a file under `.agents/reports/<change-name>/`, and the line gives its path. Before it returns, the orchestrator has committed and pushed its work and the tree is clean.
- You store it in the state key `run` as one line, `<role or command> -> <report path>; ...`, in the order of the briefs (a command without a report file stands alone).
- Start each brief as a fresh agent, a command in the background, side by side when they do not depend on each other, and never two writers on one tree. A review brief gets what `.agents/orchestrator.md` says (the CI result, the "Live check" block).
- When all have ended (stop a hung role and name it), resume the orchestrator with `SendMessage` and the report paths, or start a fresh one with the state block. A full build has no report file: pass on its last lines. You do not read the reports. The orchestrator reads them and pushes the commits.

## Stacked changes

A change that depends on an unmerged parent change starts with `scripts/flow/change-start <name> <issue> --base <parent-branch>` and has `base: <parent-branch>` in its state block before `pr-draft`. When the parent has landed on `main`, only you run `scripts/flow/restack <parent-old-head>` (the full hash of the parent PR's last head) for the child: it is the one force-push of a change's branch, with an exact lease and after a proof that the child's own diff did not change. It works only when the parent did not move after the child branched: stack only on a parent whose code gate is final; a parent that moved needs the engineer and `restack` refuses. An orchestrator never runs it and never force-pushes; it returns `BLOCKED` if a push needs a force. After `restack` set `base: main` and start the next phase as usual; the Restack comment carries the approvals, so no gate request is posted again.

## Approving a delegated gate

1. Run `scripts/flow/gate-approve <spec|tests|code> <report-file>...` with the report paths of the `GATE` return. It runs `scripts/flow/gate-check`, which checks the gate as `workflow.md`, "Delegation", says, and prints about 10 lines; `gate-approve` also prints the `WARN` lines of `gate-check` after its approval line (a WARN does not change the exit code; read it). To look first, run `scripts/flow/gate-check <gate> <report-file>...`. If it fails, nothing is approved. One rule for a failed check: a fixable failure goes back to the orchestrator (send what is missing; it fixes it and returns `GATE` again); exit 3 means run the same command again: with `CI running` as often as CI runs (the script waits up to `FLOW_CI_WAIT` seconds, default 60, under the Bash tool's 120 s timeout; these runs are not counted), with `RETRY could not read <x>` at most three runs in a row (the third parks the issue); besides that, only a stop-list item, a state-file or `Delegation:` mismatch or a denied permission prompt parks the issue. On exit 2 (`CHECK diff <range>`) read that diff (at most 150 changed lines, all findings in it low) and run `scripts/flow/gate-approve <gate> --diff-checked <range> <report-file>...`; above 150 lines, or with any non-low finding, ask the orchestrator for a re-review report whose `closes` list names the findings, then run the approval script again. A report without a valid `findings` block (an old-format report) cannot be approved by the script: the orchestrator moves that role's old reports to `.agents/reports/<change-name>/old/` and re-runs that review in the block format.
2. The script posts the approval comment, ticks that gate box and appends the approval to the state file. You do not post or tick by hand.
3. Start a fresh orchestrator for the next phase with "gate <g> approved", or, after the code gate, start a fresh phase (d) archive orchestrator; final-review comments go to a fresh phase (c) orchestrator.

The guard hook only stops a subagent from running `gate-approve`. A guard block or a script refusal is a stop: never retry with another spelling of the command and never look for another way to approve. A denied permission prompt (raw `gh pr comment` or `gh pr edit`, which ask) means stop and tell the engineer, or, in an unattended run, park the issue. Use no other way to post.

## Unattended runs

An engineer's message that hands over issues (by number or URL) "to do all yourself" ("unattended", "do it all yourself" in any language, or similar) means `unattended: yes` for those issues, whether or not it names gates. So does a delegation given as the engineer's answer to an AskUserQuestion: copy the question and the chosen option. Copy the message into `delegation`; for one message that covers several issues copy the same text, verbatim, into each block. Nothing is retyped: the hook does not read the transcript. It covers the gates, the `archived` tick and the questions of those issues; the final review is never delegated. The rules are in `workflow.md`, "Delegation".

- **Before the engineer leaves:** read all issues of the run and ask the foreseeable stop-list questions in one batch; only foreseeable stop-list items are asked. Write the answers in the state file and Clarifications.
- **Runs of `main`:** ignore them (`workflow.md` "Red `main`"): no look before a queue item and no line in the morning report.
- **Queue:** the next issue to start is the first open issue (lowest issue number) in the lowest-numbered milestone that has an eligible issue; milestones are numbered by the `NN` prefix of their title (`00` first). No queue takes an issue of `15 Red main`. An issue is eligible when every issue under its Depends on is closed (read the state with `gh issue view`, not the text "(done)"), it has no open PR and it is not parked. An issue with an open dependency is skipped, not started. Within a milestone an eligible issue labelled `area:devops` goes before every other eligible issue.
- **Approved tests:** a change to an approved or existing test, including an existing test file that the spec stage did not name, is a run decision, logged in Clarifications and in "Decisions to check", unless it weakens what the scenario checks (fewer assertions or a changed THEN), which is a stop-list item. A fresh `reviewer` checks the test diff against the scenario; its report has a `closes` entry for its finding or no findings.
- **Decide yourself:** when the issue, the specs and the decisions do not answer, ask a `researcher` for options, take the option easiest to undo and log it. Turn critique trade-offs into logged decisions the same way. Stop only at the stop list below.
- **Stop list** (unattended runs only; the normal list in `workflow.md` "Questions" is unchanged): deleting or exposing real data; a new paid or external service; weakening authentication or access; contradicting a written engineer decision; a new dependency (design rule C16); deleting or changing a design token, radius or shadow (C5); a new identity; a conflict of a stacked PR that `restack` cannot solve. The owner checks this list at the final review.
- **Parking:** a stop-list item, a mismatch between the state file and the PR `Delegation:` line, a denied permission prompt, or three exit-3 runs in a row of a flow script with `RETRY could not read ...` (an unreadable `gh` read; not `CI running`, which may repeat) parks that one issue. Leave a clean pushed branch, write the question in the PR "Parked" block with `scripts/flow/pr-block parked <file>`, log it, set `state: parked`, and start the next independent issue: one whose issue does not name the parked one as a dependency and that the start list does not order after it. A parked issue is reopened only by the engineer; a fresh orchestrator then resumes the parked phase.
- **Commands that prompt:** orchestrators and you use the flow scripts (`pr-block` for the PR blocks: stubs, live-check, proofs, decisions, lessons, parked), not raw `gh pr comment` or `gh pr edit` (both ask). `git add`, `git commit`, `git push` and `gh issue create` are allowed in `.claude/settings.json`. A stalled prompt is reported in the morning.
- **Standing permissions:** you may file what `openspec/workflow.md`, "Follow-up issues", allows; log each one in "Decisions to check". Orchestrators collect `past-misses` lesson lines in the PR block "Lessons proposed" (`pr-block lessons`). The engineer approves them at the final review and they are committed with the final-review fixes; there is no extra step before it.
- **Decision log:** decisions about the change go to Clarifications. The PR block "Decisions to check" (via `pr-block decisions <file>`) lists for each: question, options, choice, reason, how to undo, report path. The block has two parts: "Engineer must look" first (access, API behaviour, a deviation from the issue, a changed approved test), then "Routine" (everything else). `pr-block` does not read the body, so the parts are only headings in the text.
- **Morning report:** your final reply, not a file: what is done, what is parked and why, the decisions to check, and what people must do.
