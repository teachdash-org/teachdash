# Tasks

## 1. Failing tests

Tests use `ImportExtractApiTest` (fake provider, `llm.requests()` counts the calls) and create
items as R7-S3 does. In the red run each fails at its THEN (today the extract answers 400
`UNKNOWN_TYPE`); assert the outcomes before reading a request.

- [x] 1.1 Gap drafts in `ImportExtractGapTypesTest`: content-import/R9-S1, R9-S2, R9-S3, R9-S8; verify they compile and fail at THEN
- [x] 1.2 Gap rules, same class: R9-S4, R9-S5, R9-S6, R9-S7, R9-S9; verify they fail at THEN
- [x] 1.3 List drafts in `ImportExtractListTypesTest`: content-import/R10-S1, R10-S2, R10-S3, R10-S8; verify they fail at THEN
- [x] 1.4 List rules, same class: R10-S4, R10-S5, R10-S6, R10-S7, R10-S9; verify they fail at THEN

## 2. Test review

- [ ] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Backend: gap family

- [x] 3.1 The gap helper and the extractors `gap-fill`, `gap-fill-word-box`, `dropdown` with schema and prompt text; verify R9-S1, S2, S3, S5, S6, S7, S8, S9
- [x] 3.2 Change the `answerSource` line of the system prompt; verify R9-S4 and the R7 tests

## 4. Backend: list family

- [x] 4.1 The list helper and the extractors `test`, `true-false`, `matching` with schema and prompt text; verify R10-S1 to R10-S9, R6-S5, R7-S11 and R8-S1

## 5. Review fix round

- [ ] 5.1 The parser refuses a repeated key; verify the repeated-key cases of R9-S5 and R10-S5
- [ ] 5.2 Added cases of R9-S4 to S6 and R10-S4 to S6 in the two test classes

## Workflow follow-up

- Code review gate.
- Archive the change in the same PR; update the Purpose of `content-import` if "a draft item" no longer covers its scope.
- Mark the PR ready for the final code owner review.
