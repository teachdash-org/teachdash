## Clarifications

Decision ids are those of `design.md`. The run is unattended (issue #1273).

**Issue (owner's text).** The scope of sections 1-6, the order of work and these decisions:
no e2e on pull requests; a red `main` is accepted until the first deploy; agents give it no
attention; failed tests go to their own milestone; all workflow changes are one issue; a
tooling change.

**Owner, during the run** (scope section 7, wins over the issue where they differ):

- I1: no agent files an issue for a failed or flaky test; only `main-red` and `main-flaky` do.
  `flake` therefore gets no milestone because it creates no issue.
- I2: a follow-up issue gets the milestone of the issue being worked on; none if it has none.

**Main agent on the engineer's delegation:**

- I3 (engineer must look): the bar for a new issue.
- I4 (engineer must look): at most one new follow-up per change; a high finding is still filed; the rest
  is a "Not filed" line.
- I5 (engineer must look): the mark `issue` no longer means that an issue is filed.
- I7 (engineer must look): `flake` only reruns once and may comment on an open issue.

**Change-orchestrator on the engineer's delegation:** all other decisions, with those on the
spec-critic findings (F1-F17, Q1).

- Engineer must look, F1: the light path allows a list of source paths and refuses every other.
- Engineer must look, F9: changes the main agent's I3 and I5. A high finding left open outside
  the PR is always filed; carried-over and root-cause findings need not be outside its scope.
- Engineer must look, Q1: an unattended run takes an issue on the light path only when the
  engineer named it, after the list table and the `researcher`'s check, both logged in
  "Decisions to check".

- Light path: A1-A10 (F2, F4-F7). One PR checking itself: B1-B5 (B2 engineer must look). Flow scripts:
  C1-C9 (C7 corrects the issue: `change-start` already pins openspec 1.15.0; C9 engineer must
  look: no allow entry for the new `spec-dropped`).
- Red `main`: D1-D3. Waiting: E1-E7. One PR: F1-F3.
- Flaky tests: G1-G5 (G1 engineer must look: already done in commit 88784a4ec). Real model: H1-H9
  (H7 engineer must look: the gap and word box page fails because of #1228, not named in the issue).
- Follow-ups: I6, I8-I10.

**Research angles**

- Rules about `main`, CI jobs, milestones, the openspec version: D1-D3, C7. The `e2e-mail` job
  uploads no report; no spec fails `validate --specs` without `--strict`, ten fail with it.
- Late Vitest mode, `llmCheck`, the bridge: G, H. The bridge can run on this machine with a
  temporary key.

## Why

Three unattended runs showed where the workflow loses time or lets defects through: lanes fixing
a red `main`, forced orchestrator returns, flaky unit tests, false refusals of `gate-check`,
fake-only checks of translation and import, and the full process for a wrong label.

## What Changes

- Agents stop looking at the runs of `main`; CI scripts file failed tests in `15 Red main`.
- A light path for small fixes: one researched and approved list, a batch per PR, one review, no
  change folder.
- Far fewer follow-up issues, with the rule written once.
- The orchestrator returns `RUN` and the main agent runs what has to be waited for.
- Flow script fixes: CI run lookup, tests gate links, conflict warnings, `Part of #`,
  dropped sentences of a MODIFIED requirement, `validate --specs` in CI.
- A late-response Vitest mode and a 15 s default test timeout.
- `llmCheck`: translation and import against a real model, by hand, not a gate.

**Out of scope:** merging through a command; #707, #709, #626, #1059, #286; the other flaky
tests and the e2e part of #1144; anything under `backend/src/main`; product files under
`frontend/src`; a change of `gate-check`'s report format.

## Capabilities

### New Capabilities

None (`skip_specs: true`).

### Modified Capabilities

None.

## Impact

`scripts/flow/`, `scripts/frontend-files`, `.github/workflows/ci.yml`, the PR template, `.agents/`, `openspec/workflow.md`,
`openspec/config.yaml`, frontend test and Playwright config, the backend test tree and
`backend/build.gradle.kts`. The owner approves the PR. After the merge each clone runs
`scripts/setup-agents` and restarts its session. No migration, no new dependency.
