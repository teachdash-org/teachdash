# Proposal: main-conflicts-and-review-rules (Closes #1119)

Third and last PR of #1119: its Part 2, and the rules of its Part 3.

## Clarifications

Unattended run. The owner's decisions are in #1119, "Decisions". D1-D12 were decided by the main agent on the engineer's delegation.

- Asked (2026-12-25, in PR #1122): a tooling change may not touch `frontend/src`, but the flaky tests are there. What now? Answer: allow it for test files and fix the rule. This PR writes that rule down.
- D1. `skip_specs: true`: flow scripts, CI, the Playwright config, workflow and role texts. Nothing changes under `backend/src/main` or `frontend/src`.
- D2. A conflict is checked against the base branch of the PR, because that is the one GitHub merges for its CI run. For a stacked PR this is the parent's branch.
- D3. `gate-request` refuses on a conflict, and `gate-check` fails on one instead of waiting for a CI run that never starts.
- D4. A conflict always sits in a file that the change itself edited, so "resolved by hand" alone cannot mean "review it": then #1119's "no repeated review when its own lines did not change" would never hold. The line is drawn by the change's own lines: when every line that the change adds or removes against `main` is the same before and after the merge, nothing is reviewed again. Otherwise the resolution is reviewed, and only that.
- D5. A merge without a conflict is proven by doing it again: git must produce exactly the same content. So a merge with a hidden extra edit is not taken as clean.
- D6. Only merges of `main` count. A merge of any other branch is read as an ordinary change.
- D7. No new script and no new permission entry for the merge itself: it is `git fetch origin main` and `git merge origin/main`.
- D8. A stacked PR does not merge `main` or its parent, because `restack` refuses a merge in the change's own commits. A conflict with a parent that moved goes to the engineer, as today.
- D9. The low-findings limit of 150 lines counts the change's own lines only, without the lines that a merge of `main` brought in. Otherwise a fix round followed by a merge would always need a new review.
- D10. One Playwright retry, in CI only. A test that passes on the retry is recorded by a new script, `scripts/flow/main-flaky`, in a job of its own, because the `main-red` job does not run on a green `main`. It comments on the open issue of the test. When there is none it creates `Flaky test: <test>`, so that a new flake is not lost.
- D11. The proof that a test can fail is asked for backend and Vitest tests that are new or whose assertions changed. For a backend test of pass 1 the red run is the proof. E2e tests have none, because no agent runs them.
- D12. The spec critic runs again only after a medium or high finding. The rule exists for all reviews ("Re-review after a fix"); it is now said for the critic by name.

## Why

GitHub starts no CI for a PR that conflicts with its base, so a gate waits for a run that never comes. The merge that fixes it makes the code approval stale, and reviews are repeated although the change is the same. On 2026-12-25 agents also spent 6.3 hours in `sleep` and polling loops, and 59 of 65 repeated review rounds found only low findings or none. The most frequent serious finding is a test that passes with broken code.

## What Changes

- `scripts/flow/lib.sh`, `gate-request`, `gate-check`, `gate-approve`, `gate-status`: the conflict check, and merges of `main` that need no new review.
- `frontend/playwright.config.ts`, `.github/workflows/ci.yml`, `scripts/flow/main-flaky`: the retry and the record of a flaky test.
- `openspec/workflow.md`, `openspec/constitution.md` section 2, `.agents/orchestrator.md`, `.agents/delegated-mode.md`, `.agents/roles/`: when a branch takes `main` and what is repeated after it, the proof that a test can fail, the critic's second round, waiting without polling, test files in a tooling change.

## Out of scope

- The flaky tests themselves: the first PR of #1119 fixed or recorded them.
- The backend flake script `scripts/flow/flake`.
- A conflict of a stacked PR with a parent that moved.
