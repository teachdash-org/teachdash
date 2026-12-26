# Tasks

## 1. Failing tests

- [x] 1.1 Add one backend test for each of item-matching R4-S1 to R4-S11: R4-S1 to S6 and S11 in `items/api` (beside `MatchingPayloadTest`), R4-S7 and S8 in `MatchingItemTypeTest`, R4-S9 and S10 in `answers/api/MatchingAnswerTest`. No production change: unit tests read a payload with `extraRights` from JSON with the mapper (not the record constructor), and tests that need a stored item with extras before the answer or read they check write it directly (constitution §2, "Red (pass 1)").
- [x] 1.2 Run the classes of the new tests: every new test (item-matching R4-S1 to R4-S11) fails at its THEN step.

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Backend

- [x] 3.1 `MatchingPayload`: add `extraRights` with its count limit and the one-argument constructor (D13); R4-S1 proves the JSON binding.
- [x] 3.2 `MatchingItemType`: limits of 100 (left) and 500 (right), checks of the extras, the student view, `validateAnswer` (design.md, "Files"). Run the matching and import list test classes.

## 4. Changed tests

These existing tests are changed only after group 3 (D15): with its code, item-matching/R2-S2 and the refused right of content-import/R10-S6 (101) go red; R2-S1 and the accepted right of 100 stay green on the old numbers until then. The commit holds test files and task ticks only; then these tests get a `reviewer` round and the tests gate again (`openspec/workflow.md` step 8, `reapproval`).

- [x] 4.1 Change the existing tests (no assertion is dropped):
  - `items/api/MatchingPayloadTest`, item-matching/R2-S1: the right of 100 Cyrillic letters becomes 500, the right of 50 emoji becomes 250.
  - `items/api/MatchingPayloadTest`, item-matching/R2-S2: the right of 101 letters becomes 501, the right of 51 emoji becomes 251.
  - `imports/api/ImportExtractListTypesTest`, content-import/R10-S6: the case "right of 101" becomes 501 and the case "right of 100" becomes 500, with their names.
- [x] 4.2 Prove that each changed test can fail: with the right limit in the code put back to 100, R2-S1 and the accepted 500 of R10-S6 fail at their THEN step; with it raised to 501, R2-S2 and the refused 501 of R10-S6 fail; then restore the limit.

## 5. Frontend e2e number

- [x] 5.1 In `frontend/e2e/itemMatching.spec.ts`, web-item-matching/R2-S6, third filling: 101 letters become 501 and the case name says 501; no other change (a search of `frontend/e2e` and `frontend/src` found no other test of the old right limit against the real backend). Do not run e2e; check the file with `scripts/frontend-files`.

## 6. Build

- [x] 6.1 `scripts/full-build` is green (with the scenario coverage check).

## 7. Workflow follow-up

- [ ] 7.1 Code review gate.
- [ ] 7.2 Archive the change in the same PR.
- [ ] 7.3 Mark the PR ready for the final code owner review.
