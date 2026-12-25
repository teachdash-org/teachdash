# Proposal: main-conflicts-and-review-rules (Closes #1119)

Third and last PR of #1119: its Part 2, and the rules of its Part 3.

## Clarifications

Unattended run. The owner's decisions are in #1119, "Decisions". D1-D12 were decided by the main agent on the engineer's delegation.

- Asked (2026-12-25, in PR #1122): a tooling change may not touch `frontend/src`, but the flaky tests are there. What now? Answer: allow it for test files and fix the rule. This PR writes that rule down.
- D1. `skip_specs: true`: flow scripts, CI, the Playwright config, workflow and role texts. Nothing changes under `backend/src/main` or `frontend/src`.
- D2. A conflict is checked against the base branch of the PR, because that is the one GitHub merges for its CI run. For a stacked PR this is the parent's branch.
- D3. `gate-request` refuses on a conflict, and `gate-check` fails on one instead of waiting for a CI run that never starts.
- D4. Every conflict resolved by hand is reviewed, but only the resolution. #1119 says both that and "no repeated review when its own lines did not change". A conflict always sits in a file that the change edited, and no comparison of lines can prove that a hand resolution lost nothing of `main`, so the safer reading holds. "No repeated review" is kept for the rest of the PR and for a merge without a conflict.
- D5. A merge without a conflict is proven by doing it again: git must produce exactly the same content. This replaces the comparison of the own diff that #1119 names: it also finds a hidden edit in a merge.
- D6. Only merges of `main` count. A merge of any other branch is read as an ordinary change.
- D7. No new script and no new permission entry for the merge itself: it is `git fetch origin main` and `git merge origin/main`.
- D8. A stacked PR does not merge `main` or its parent, because `restack` refuses a merge in the change's own commits. When the parent has landed, `restack` is the way; when it has not, or `restack` refuses, the conflict parks the issue in an unattended run, and the stop list says so.
- D9. The low-findings limit of 150 lines counts the change's own lines only, without the lines that a merge of `main` brought in. Otherwise a fix round followed by a merge would always need a new review.
- D10. One Playwright retry, in CI only. A test that passes on the retry is recorded by a new script, `scripts/flow/main-flaky`, in a job of its own, because the `main-red` job does not run on a green `main`. It comments on the open issue of the test. When there is none it creates `Flaky test: <test>`, without a milestone as `main-red` does, so that a new flake is not lost.
- D11. The proof that a test can fail is asked for every new or changed backend and Vitest test. For a backend test of pass 1 the red run is the proof. E2e tests have none, because no agent runs them.
- D12. The spec critic runs again only after a medium or high finding, or when the gate cannot pass without it: a question or an `engineer-decision` finding to close, or low fixes above 150 lines. `gate-check` already works that way.

## Why

GitHub starts no CI for a PR that conflicts with its base, so a gate waits for a run that never comes. The merge that fixes it makes the code approval stale, and reviews are repeated although the change is the same. On 2026-12-25 agents also spent 6.3 hours in `sleep` and polling loops, and 59 of 65 repeated review rounds found only low findings or none. The most frequent serious finding is a test that passes with broken code.

## What Changes

- `scripts/flow/lib.sh`, `gate-request`, `gate-check`, `gate-approve`, `gate-status`: the conflict check, and merges of `main` that need no new review.
- `frontend/playwright.config.ts`, `.github/workflows/ci.yml`, `scripts/flow/main-flaky`: the retry and the record of a flaky test.
- `openspec/workflow.md`, `openspec/constitution.md` section 2, `.agents/orchestrator.md`, `.agents/delegated-mode.md`, `.agents/roles/`: when a branch takes `main` and what is repeated after it, the proof that a test can fail, the critic's second round, waiting without polling, test files in a tooling change (`gate-check` too).

## Out of scope

- The flaky tests themselves: the first PR of #1119 fixed or recorded them.
- The backend flake script `scripts/flow/flake`.
- A conflict of a stacked PR with a parent that moved.
