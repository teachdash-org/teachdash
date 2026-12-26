# Fix the Tab counts of three outline e2e tests

## Clarifications

Unattended run. Every decision below is "decided by the main agent on the engineer's delegation"; the engineer was not asked.

1. A test problem, not a product bug. PR #1182 put "Start live lesson" last in the lesson head, which the specs place in the Tab order (web-content-items R14-S1, R1-S27, R21-S3). #1182 updated the test of R14-S1 but not those of R14-S2, S6 and S7.
2. The fix is in `frontend/e2e/items.spec.ts` only: R14-S2 gets a 5th `Tab` press from "Rename" to the first skip link (one block, used by the Enter and the click run); R14-S6 gets `step < 16` instead of `step < 15` and "the head's five controls" in the comment; R14-S7 gets a 5th press in both blocks (CI stopped before the second one, which would fail next).
3. No assertion is added, removed or weakened, and the scenario texts stay. A change to existing tests that does not weaken them is a run decision; it goes to the PR block "Decisions to check".
4. Proof: e2e does not run before the merge. A temporary Playwright script, not committed, records the names of the Tab stops (design.md). The main agent allowed this script as an exception to `.agents/zshots.md` item 1: it takes no shots and runs no test of the suite.
5. The PR fixes #1189, #1190 and #1191, but its text closes #1189 only; the main agent closes #1190 and #1191 by hand after the merge.

## Research

No research beyond the diagnosis `.agents/reports/red-main-1189-1191/researcher-1.md`: stale Tab counts, and no other test at risk (section 4).

## Why

`main` is red: the e2e tests of web-content-items R14-S2, R14-S6 and R14-S7 still count the four head controls that existed before #1182 (issues #1189, #1190, #1191).

## What changes

- The Tab counts of these three tests in `frontend/e2e/items.spec.ts`.

## Out of scope

R7-S4 of web-item-label-pictures (#1151), also red on `main` and older than #1182; the flaky Vitest test of web-live-lesson R1-S3. R14-S6 can compare two empty lists (no assertion change here): a comment on #1145.

## Impact

One e2e spec file (`skip_specs: true`). No product code, capability, API, migration or dependency change.
