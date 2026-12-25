# Tasks: plan-limit-media

Test paths are under `backend/src/test/java/com/teachdash/`. Pass 1 changes test code only; no stub and no migration is needed. `teachdash.media.quota-bytes` stays in both property files and in `ImportCropLargeApiTest` during pass 1 (4.1, 4.2).

## 1. Failing tests

- [x] 1.1 Test support: `support/TestPlans` inserts the tier `test-5000` when a teacher is put on it; `support/ApiTest.cleanDatabase` deletes `plans where code like 'test-%'` after the truncate; `ApiTest` gets the overridable tier of a new teacher used by `createUser` (default `pro`)
- [x] 1.2 Override the tier with `test-5000` in `media/support/MediaApiTest` (covers every class that extends it, design.md "Test helper"), `imports/api/ImportStoreBytesTest`, `imports/api/ImportCropRefusalTest` and `imports/api/ImportCropLimitTest`; assertions unchanged
- [x] 1.3 `media-files/R2-S7` in `MediaLimitsTest` reads the seeded `free` quota instead of the property; `plans/R1-S1` in `plans/persistence/PlanTableTest` compares with 1073741824 and no longer reads the configuration for the media quota
- [x] 1.4 New tests plans/R8-S1 to S3, S5, S9 and S10 over HTTP, and plans/R8-S4 beside the `imports/api/` crop tests, with real tiers and large library rows inserted directly. plans/R8-S5 records the storage writes of each copy separately
- [x] 1.5 New lock tests plans/R8-S6 to S8, with a switchable storage and a second database session; S8 has a round each for the upload, the lesson copy and the course copy. A test whose request is refused by today's pre-check never reaches the held write or the lock: it waits for either the hold or the response, so it fails at its THEN and does not hang
- [x] 1.6 New tests plans/R9-S1 to S3 (R9-S1 runs the cleanup while U is unused and attaches it after; R9-S2 moves the clock past the grace and signs in again)
- [x] 1.7 Run the changed and new tests and `scripts/check-scenario-coverage.sh`. plans/R8-S1 to S9 and R9-S1 to S3 fail at their THEN, because the quota is still 5000 for every teacher. Green already: plans/R8-S10 (answer quotas never read the library quota), plans/R1-S1 (the seeded `free` quota is already 1073741824), media-files/R2 and every other test moved to `test-5000` (the test tier and the property are both 5000)

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Backend: quota from the tier

- [x] 3.1 `MediaService` uses `PlanService.limitsOf` in the pre-check, after the row lock and in `limits()`, one local per check; the upload, crop and limits tests pass
- [x] 3.2 `ShareCopyService` uses the copier's tier in the pre-copy check and after the locks in `copy` and `copyCourse`; no sources fits; the share copy tests and plans/R9-S3 pass

## 4. Config and docs

- [x] 4.1 Remove `teachdash.media.quota-bytes` from `application.properties`; add to `docs/deployment.md` the text of design.md "Configuration and docs"; commit with the production code
- [x] 4.2 In a separate test-only commit after 3.2 and 4.1 (D20), remove the property line from `application-test.properties` and the override from `imports/support/ImportCropLargeApiTest`, with no production file in the commit; the changed tests pass, and a search for the name finds only the sentence in `docs/deployment.md` outside `openspec/`
- [x] 4.3 A `reviewer` checks the range of 4.2 and the tests gate is requested again with `reapproval` "tests changed after pass 2". HARD STOP until it is approved

## 5. Final checks

- [x] 5.1 Full backend suite (`spotlessCheck test`), `scripts/check-scenario-coverage.sh` and `openspec validate plan-limit-media --strict` pass

## Workflow follow-up

- Code review gate
- Archive in the same PR
- At archive, update the Purpose of `openspec/specs/plans/spec.md` (the tier decides a teacher's library media quota) and of `openspec/specs/media-files/spec.md` (the quota is the teacher's tier's)
- Mark the PR ready for the final code owner review
