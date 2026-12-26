# Fix the gap-fill list check of the label-pictures answer e2e test

## Clarifications

Unattended run.

1. Which way to fix the check: (a) drop the list check, (b) check a matching item, (c) check the list on the teacher's results page? THE ENGINEER'S DECISION (2026-12-26, his answer "1" to the main agent's question): (a), as antonspl proposed in his comment on #1151. Drop the list check for the gap fill and keep the check on the gap-fill block (no node of it has a `container-type`). The test then checks fewer things: it no longer proves on the page that rows of another type are drawn. This weakening is the engineer's decision. The `ResultRows` unit test still covers "no containment for a row without media": `[web-item-label-pictures/R7-S4] A row without media has the same DOM and classes as before, and the list has no containment` in `frontend/src/ui/ResultRows.test.tsx` (it asserts the row's DOM and that `ResultRows.module.css` has no `container-type`).
2. The spec text of web-item-label-pictures R7-S4 stays unchanged; its rewording is left to #944 part 2, which changes the words "the matching rows" anyway.
3. Decided by the main agent's orchestrator under the unattended delegation: only the assertion `await expect(other.getByRole('list')).toBeVisible()` goes. `other`, `colours` and the answer sent for it stay, because the kept check uses them; `other.evaluate` still waits for the block and fails without it, so the kept check cannot pass on a missing block. The comment above becomes untrue and is reworded to speak of the result block of another type. In the test title, the clause "and the rows of another type have no containment" becomes "and the result block of another type has no containment", on the same ground as the comment: without the list check the old words are untrue. The `[web-item-label-pictures/R7-S4]` prefix and the rest of the title stay. Nothing else in the file changes.
4. No agent runs e2e.
5. Decided by the main agent under the unattended delegation: the backend half of `scripts/full-build` cannot run on this machine (no Java runtime, and nothing is installed for it). Its other parts passed; task 1.3 stays unticked and the backend proof is the CI of the PR.
6. Decided by the main agent's orchestrator under the unattended delegation: the review of the test diff found one low point outside this change (the `ResultRows` unit test does not see the `container:` shorthand). It went to #944 as a comment, not into this PR.

## Research

One angle (is the product or the test broken, and what each fix does to the check), nothing was run. The product is right: since PR #1115 (#944 part 1) a gap fill's marks stand in its fields, and web-student-content R5-S2 requires no "Result per gap" list on the student page. The test is out of date; e2e does not run on PRs, so `main` was the first run to show it.

## Why

`main` is red (#1151): the e2e test of web-item-label-pictures R7-S4 still expects a list in the result block of the gap-fill item `colours`.

## What Changes

- In `frontend/e2e/itemLabelPicturesAnswer.spec.ts`: remove that one assertion, reword the comment above it, and change the clause of the test title about rows of another type to speak of the result block.

## Out of scope

- The words of R7-S4, including its check of "an existing type's result rows at the same page", which the e2e test no longer makes on rows (left to #944 part 2; a comment on #944 hands it over, task 1.4).
- Any product code and any other test.

## Capabilities

None (`skip_specs: true`).

## Impact

One e2e spec file. No product code, API, migration or dependency change.
