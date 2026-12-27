# Tasks

## 1. Failing tests

- [x] 1.1 Stubs: add the components `caption` and `otherAnswers` to `LabelPicture` and `caption` to `StudentPicture`, without constraints or behaviour, each marked `STUB`, keeping the present constructors (design.md). Verified by: the backend test sources compile and the existing label-pictures tests pass unchanged. No migration.
- [x] 1.2 `items/api/LabelPicturesCaptionTest` (new): R5-S1 and R5-S3. Verified by: both fail at THEN.
- [x] 1.3 `items/api/LabelPicturesOtherAnswersPayloadTest` (new): R2-S9 and R6-S1 to R6-S5. Verified by: all fail at THEN.
- [x] 1.4 `items/domain/labelpictures/LabelPicturesCaptionViewTest` (new): R5-S2 and R6-S7. Verified by: both fail at THEN.
- [x] 1.5 `answers/api/LabelPicturesOtherAnswersTest` (new): R4-S9 to R4-S12 and R6-S6. Verified by: all fail at THEN. Items with the new properties are created directly in the database where the scenario does not test adding them.
- [x] 1.6 Run the new classes and record the red run; no existing test class is edited.

Parts already true on `main` sit inside scenarios that are red for another reason: the JSON type and NUL refusals (R5-S1, R6-S2), the repeated label in `pick` and the repeated file (R6-S3, R6-S5), and the 404s for another teacher and their student, the list of A's part and the read of A's lesson included (R6-S6).

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Backend implementation

- [x] 3.1 Records: the constraints of `caption` and `otherAnswers` in `LabelPicture`; confirm that Jackson binds the canonical constructors. Verified by: the limit cases of R5-S1 and R6-S2 pass.
- [x] 3.2 `extraChecks` and `requireComplete` as design.md. Verified by: R2-S9, R6-S1, R6-S3 to R6-S5 and R6-S7 pass.
- [x] 3.3 `mark` and `acceptedAnswers` with the further answers. Verified by: R4-S9 to R4-S12 and R6-S6 pass.
- [x] 3.4 `studentView` passes the caption. Verified by: R5-S2 and R5-S3 pass.
- [x] 3.5 Prove that the parts green in pass 1 can fail (the list in section 1, the hidden reads of R6-S6 too): break the production code each covers with a single file edit, see the failure, restore (shared config too). Breaks to use: for the absence of the further answers' texts ("sprinted") in the student view (R5-S2, R5-S3), put the further answers into the `labels` of the "type" student view in `LabelPicturesItemType`, not into the caption (no break reaches the absence of the key `otherAnswers`: it is checked in the same body text); for the number 5 (R5-S1, R6-S2), `common/StrictStringJsonConfig`; for the NUL (R6-S2), `common/NulRejectingJsonConfig`. Verified by: the break and the failure are in the report.
- [x] 3.6 Remove the `STUB` comments and run `scripts/full-build`. Result on 1b5f9ed04: not green. Backend, checks, scenario coverage and bridge ok; one Vitest test failed in `LessonPageActions.test.tsx`, which this change does not touch. That file alone passed (55 tests) and `ci-ok` was green on the same commit (D15).

## Workflow follow-up

- Code review gate.
- Archive in the same PR (sync the `item-label-pictures` spec).
- Mark the PR ready for the final code owner review.
