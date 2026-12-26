# Contributing

## Pick a task

The backlog is in [GitHub Issues](https://github.com/antonspl/teachdash/issues).
Labels: `area:backend`, `area:frontend`, `area:devops`, `type:task`, `type:bug`,
`needs-spec`.

1. Take an open issue without an assignee and assign it to yourself.
2. Issues labelled `needs-spec` have no OpenSpec change yet — the spec comes first. The label means "no OpenSpec change yet"; `scripts/flow/pr-draft` removes it when it opens the draft PR.
3. Bugs: reproduce, write a failing test, fix.

## Agent setup

The workflow runs in Claude Code, opencode or Codex. Agent files are generated, not
in git. After cloning:

1. Copy `.agents/models.example` to `.agents/models.local` and set a model for each
   tool and class (`strong`, `medium`) you use. Without an entry, a role runs on the
   session's model.
2. Run `scripts/setup-agents`.
3. Codex only: trust the project, or Codex ignores `.codex/`.

Rerun `scripts/setup-agents` after you pull a change to `.agents/` (roles or
skills), after `openspec update`, and after you edit `.agents/models.local`.
`scripts/setup-agents --check` prints `ok` or `stale`. The agent runs it for you at
the start of a session and restarts if needed.

## How a change is done

Read `openspec/workflow.md` first (the workflow), then the sections of `openspec/constitution.md` your task touches.

**One change = one branch = one PR.** The PR passes three review gates. You, the
engineer who took the task, approve each one after checking what the agent produced:

| Phase | Author does | Gate |
|---|---|---|
| Spec | OpenSpec change in `openspec/changes/<name>/`; open a **draft** PR | you approve the spec |
| Tests | one failing backend test per scenario, scenario ID in `@DisplayName`; each fails at its THEN step | you approve the tests |
| Code | implement until all tests pass; approved tests are not changed | you approve the code |

A frontend change has no tests gate (tests and code are reviewed together at the code gate). A tooling change (`skip_specs: true`) has no tests gate and records its proofs in the PR "Proofs" block.

Then the author archives the change (in the same PR) and marks the PR ready. A
**code owner** (`.github/CODEOWNERS`) other than the author reviews spec, tests and
code together and approves the PR. Then anyone on the team merges it.

### Steps and commands

| Step | How |
|---|---|
| Explore (optional, for a big or unclear feature; skip when the issue already has it) | `/openspec-explore` (Codex: `$openspec-explore`) |
| Clarify, Research | the agent restates the task and asks only what the issue does not answer; you answer and agree the research angles (or none; a change touching `frontend/src` always gets at least one `frontend-researcher`) |
| Propose + spec critique | `/openspec-propose` (Codex: `$openspec-propose`); the agent runs one critic, the frontend-spec-critic when the change touches `frontend/src`, otherwise the spec-critic, then stops for "spec approved" |
| Tests, then code | `/openspec-apply-change` (Codex: `$openspec-apply-change`). Backend: pass 1 writes failing tests and stops for "tests approved"; pass 2 writes the code. Frontend-only: tests and code in one pass. The agent runs the code-gate review (with the visual-reviewer alongside it when the PR has a final screenshot set), then stops for "code approved" |
| Archive | `/openspec-archive-change` (Codex: `$openspec-archive-change`), then mark the PR ready |
| Final review | another code owner approves; then anyone merges |

The author answers the clarifying questions and decides trade-offs for their change.
Anyone can improve the workflow (`AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING.md`,
the other files in `.agents/`, the PR template) through a normal PR. Changes to the constitution,
`openspec/workflow.md`, `openspec/config.yaml`, `.github/CODEOWNERS`, the permission files
(`.claude/settings.json`, `opencode.json`, `.codex/rules/`) and the scripts they
allow without asking (`scripts/flow/`, `scripts/setup-agents`) and the role
definitions (`.agents/roles/`) need the owner's approval.

At each gate the agent stops and posts the commit range of that phase
(e.g. `Tests: abc123..def456`), so you read only what is new.

To approve a gate: post a comment naming it ("spec approved", "tests approved",
"code approved") and tick the box in the PR description. GitHub's "Approve"
button is used only for the final review. Request changes the usual way.

**Tests phase (pass 1).** Tests "fail for the right reason": each fails at its
THEN step, never in setup. Setup creates data and sessions directly, not through
endpoints that do not exist yet. Production code in pass 1 is limited to stubs
returning 501 (marked `STUB`) and schema migrations; the PR description lists
both (the "Pass 1 production code" block, written with `scripts/flow/pr-block stubs`). Migrations are permanent — review them as production code. The
`coverage` job of CI must pass before the tests review; for a hand run of
`scripts/check-scenario-coverage.sh`, do `npm ci` in `frontend/` first.

**CI.** CI runs on every pull request, and `ci-ok` must be green to merge. On a
draft PR, red is expected until the code phase, and only as follows: `coverage` in
the spec phase (scenarios with no tests yet); `backend` (the `Test` step) in the
tests phase of a backend change (tests fail by design); in a frontend change
`coverage` stays red from the first ticked task until the last task group lands its
tests (a frontend change has no tests phase). A format failure (the `format` job)
is not expected red. A PR runs the whole backend suite, in four shards (`backend (1)` to `backend (4)`): each runs the classes whose hashed name falls in its shard (`-PtestShard=<i>/<n>`; leave it out locally to run everything), plus Vitest in three shards (`vitest (1)` to `vitest (3)`), `frontend` (lint, format, build), `scripts` (checks of the workflow scripts), `coverage` and `format`. Pull requests run no Playwright tests, so `ci-ok` on a PR does
not include e2e. After a merge, `main` runs the e2e suite on all 3 projects (desktop
Chromium, phone Chrome, phone Safari), and `ci-ok` on `main` needs it. The projects
run there in 3, 2 and 5 shards, split by file (`e2e (phone-safari, 1)` and so on), after the other jobs. A red `main`
opens an issue titled `main red: <name>` in the milestone `15 Red main`, one per failed test or step;
agents ignore it (`openspec/workflow.md`, "Red `main`"). Before the code review run `scripts/full-build` (all tests but
e2e, lint, format, build, coverage); no step of a change runs e2e.
`e2e-mail` runs on `main` after the merge, not on a pull request, and proves the mail path end to end against Mailpit (teacher invite, password reset, join verification, and their links).

**Specs reach `main` only at the end.** A change's spec is not on `main` until
its whole PR merges. A change that depends on another unmerged change branches
from it and targets its branch (stacked PRs, e.g. #2 on `accounts`).

## Reviewing

Any code owner can give the final approval on any PR except their own. PRs waiting
for it: [open PRs ready for review](https://github.com/antonspl/teachdash/pulls?q=is%3Apr+is%3Aopen+draft%3Afalse).
Check against the constitution and `openspec/workflow.md`: one test per scenario, tests assert the scenario's
THEN, per-teacher data scoping, no secrets.

## Git

- `main` is protected: changes land only through PRs with a code owner's approval and
  green `ci-ok`. Anyone on the team can merge such a PR; only the owner may merge
  without an approval.
- Branch name = change name. Link the issue in the PR (`Closes #N`).
- A Flyway version number is assigned at merge: rebase on `main` first and renumber
  your migration if another one landed; the `require-ci` ruleset does not require
  up-to-date branches, so `scripts/check-migration-order.sh` in CI is the guard.

## Backend formatting

Java in `backend/` is formatted by Spotless with the Eclipse profile
`backend/config/eclipse-formatter.xml`. Run `./gradlew spotlessApply` before every
commit that touches Java (agents too). `./gradlew spotlessCheck` is the check CI runs
in the `format` job; a format failure is not expected red. In IntelliJ,
install the Eclipse Code Formatter plugin and point it at that profile.

## Run locally

See README. Backend tests need Docker (Testcontainers).

**Colima instead of Docker Desktop.** Testcontainers fails with "Could not find a
valid Docker environment". Fix: create `~/.testcontainers.properties` with

```
docker.host=unix:///Users/<you>/.colima/default/docker.sock
```

`./gradlew test` sets `TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock`
itself (Ryuk needs it), unless you set it yourself. In IntelliJ, run tests through
Gradle, or set the variable in the JUnit run configuration template.
