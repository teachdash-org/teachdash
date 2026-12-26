# Tasks

## 1. Failing tests

- [x] 1.1 Add one backend test for each of item-matching R4-S1 to R4-S11: R4-S1 to S6 and S11 in `items/api` (beside `MatchingPayloadTest`), R4-S7 and S8 in `MatchingItemTypeTest`, R4-S9 and S10 in `answers/api/MatchingAnswerTest`. No production change: unit tests read a payload with `extraRights` from JSON with the mapper (not the record constructor), and tests that need a stored item with extras before the answer or read they check write it directly (constitution §2, "Red (pass 1)").
- [x] 1.2 Change the existing tests (no assertion is dropped):
  - `items/api/MatchingPayloadTest`, item-matching/R2-S1: the right of 100 Cyrillic letters becomes 500, the right of 50 emoji becomes 250 (fails before pass 2).
  - `items/api/MatchingPayloadTest`, item-matching/R2-S2: the right of 101 letters becomes 501, the right of 51 emoji becomes 251 (passes before and after).
  - `imports/api/ImportExtractListTypesTest`, content-import/R10-S6: the case "right of 101" becomes 501 and the case "right of 100" becomes 500, with their names (the accepted 500 fails before pass 2, the refused 501 passes before and after).
- [x] 1.3 Run the changed test classes: every new test, R2-S1 and R10-S6 fail at their THEN step. R2-S2 stays green; in pass 2 raise the right limit in the code to 501, see R2-S2 and R10-S6 (its case of 501) fail, then restore it.

## 2. Test review

- [ ] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Backend

- [ ] 3.1 `MatchingPayload`: add `extraRights` with its count limit and the one-argument constructor (D13); R4-S1 proves the JSON binding.
- [ ] 3.2 `MatchingItemType`: limits of 100 (left) and 500 (right), checks of the extras, the student view, `validateAnswer` (design.md, "Files"). Run the matching and import list test classes, and do the proof of 1.3.

## 4. Frontend e2e number

- [ ] 4.1 In `frontend/e2e/itemMatching.spec.ts`, web-item-matching/R2-S6, third filling: 101 letters become 501 and the case name says 501; no other change (a search of `frontend/e2e` and `frontend/src` found no other test of the old right limit against the real backend). Do not run e2e; check the file with `scripts/frontend-files`.

## 5. Build

- [ ] 5.1 `scripts/full-build` is green (with the scenario coverage check).

## 6. Workflow follow-up

- [ ] 6.1 Code review gate.
- [ ] 6.2 Archive the change in the same PR.
- [ ] 6.3 Mark the PR ready for the final code owner review.
