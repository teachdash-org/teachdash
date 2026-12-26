# Tasks

Scenario IDs below are `item-gap-fill/R3-S<n>`. Test paths are under `backend/src/test/java/com/teachdash/`. Write tests, then prove each can fail (the red run is the proof in pass 1).

## 1. Failing tests

No stub and no production code in this pass: the tests use HTTP, direct database rows and JSON only. A flagged item of a GIVEN is inserted into the database with its JSON payload. Each test fails at a THEN or when-then step, never in setup.

- [x] 1.1 `items/api/GapFillPunctuationItemTest`: R3-S1, R3-S2, R3-S8 (raw JSON bodies). Verify: each fails at its THEN (S1 and S2 get `UNKNOWN_FIELD` for `payload`; S8 at teacher A's own add).
- [x] 1.2 `answers/api/GapFillPunctuationTest`: R3-S3 to R3-S7, R3-S9, R3-S10. Verify: each fails at a THEN that needs the new step (a flagged answer is `wrong` today).

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Ignoring punctuation (backend)

- [x] 3.1 Add the component `Boolean ignorePunctuation` and the one-argument constructor to `GapFillPayload`. Verify: R3-S1, R3-S2 and R3-S8 green; `GapFillPayloadTest`, `GapFillItemTest`, `GapFillItemTypeTest` and `AcceptedAnswersHookTest` green without edits.
- [x] 3.2 Add `CourseNormalisation.normaliseIgnoringPunctuation` (design "Normalisation") and use it in `GapFillItemType.check` and `marks` for a flagged payload. Verify: R3-S3 to R3-S7, R3-S9 and R3-S10 green; the existing gap-fill, word-box, label-pictures and vocabulary tests green.

## 4. Checks

- [x] 4.1 Run `scripts/full-build` in the background. Verify: green, scenario coverage included. Result on 66eabae65: backend, checks, coverage and bridge ok; Vitest failed in two tests (`AdminTeachersPage.test.tsx` R3-S10, `ItemEditor.test.tsx` R8-S38). This change touches no file under `frontend/`, both files passed when run alone, and `ci-ok` is green on the same head; the cause of the two failures is not verified.
- [ ] 4.2 Code-gate review F1 (D19): add `0 5` for `0.5`, `1 000` for `1,000` ("en") and `0 5` for `0,5` ("ru"), each `wrong`, to the R3-S6 test in `answers/api/GapFillPunctuationTest`; change nothing else in it. Verify: green, and red at these three cases when `CourseNormalisation.isIgnored` keeps only `:` between digits.

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
