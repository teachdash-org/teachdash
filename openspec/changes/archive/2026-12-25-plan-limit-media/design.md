# Design: plan-limit-media

## Context

`MediaService` and `ShareCopyService` inject `teachdash.media.quota-bytes`. `PlanService.limitsOf(teacherId)` gives the stored tier, else the default tier, and reads the database at each call. Decisions D1-D21 are in proposal.md.

## Goals / Non-Goals

Goals: every library quota check and the limits endpoint use the teacher's tier; no file is deleted because of the quota. Non-goals: a cache, a lock shared with the admin's plan write, any new log line, any screen.

No Flyway migration and no new dependency.

## Decisions

### Where the quota is read (D1, D2)

`MediaService` and `ShareCopyService` get `PlanService` instead of the property. `media` and `sharelinks` then use `plans`, which imports only itself, so there is no cycle.

| Place | Read |
|---|---|
| `MediaService.storeInLibrary` (`upload`, `storeBytes`) | pre-check, before the write |
| `MediaService.insertWithinQuota` | after `findActiveByIdForUpdate` |
| `MediaService.limits` | at the request |
| `ShareCopyService.preCopy` | pre-check, no row lock |
| `ShareCopyService.copy` and `copyCourse` | after the copier's row lock and the other locks, where the check is today |

Each check reads the value into one local and uses it for both the comparison and `limitBytes`. The value of a pre-check is never passed to the locked check. `copy` and `copyCourse` take the copier's id, never the owner's. The answer quotas of `uploadAnswerFile` are not touched.

### Locks and races (D2, D3, D4, D14)

- Uploads and share copies lock the teacher's user row (`for update`). The quota is read by a later statement of the same transaction. All transactions run at the default READ COMMITTED (no code or configuration sets another level), so that statement sees a tier committed while the transaction waited for the lock. A read before the lock would not.
- The admin's `PUT` is one upsert. With a stored plan it takes the update path, which changes no key, so PostgreSQL does not check the foreign key to `users` again and takes no lock on the user row: the `PUT` does not wait. With no stored plan the insert checks the foreign key, which takes `for key share` on the user row; that conflicts with `for update`, so the `PUT` waits until the running insert or copy ends. There is no deadlock: an upload or copy reads the plan without a lock, so it never waits for the admin.
- A downgrade committed after the locked read lets that one upload or copy through (D3). The next request sees it.
- A tier raised after the upload pre-check refused leaves that request at 409. A tier raised during the share copy pre-check only means no pre-copy: the locked check uses the new tier and the files stream under the locks, as for any missed pre-copy (D4).
- A deactivated teacher is refused as today. Removing a student changes no library usage.

Lock tests: plans/R8-S6 and S7 change the tier while the bytes are written (upload) or pre-copied (share copy) and turn red if the pre-check's value is carried over. plans/R8-S8 changes it while the request waits for the row lock, for an upload, a lesson copy and a course copy, and turns red if the quota is read just before the lock.

### Both pre-checks stay

The upload pre-check refuses without writing any byte (`media-files` R2-S10). The share copy pre-check avoids streaming files that the locked check would refuse (`content-sharing` R8-S7: the storage receives no write). Neither decides alone that a request passes.

The share copy pre-check still never fails the request: `limitsOf` is not transactional, so it marks nothing rollback-only, and a stored plan code always names a tier (foreign key, `plans` R3-S12). A database error there behaves as one of the usage query does today.

### A copy without library files (D5)

`requireFitsQuota`, the check under the locks, returns at once for no sources, before it looks at usage or tier. Without this, a teacher above the quota, a state that only a downgrade or a direct write can reach, would be refused a text-only lesson. `preCopy` already skips empty sources.

### Errors, logs, input (D15, D16)

Status, code and `limitBytes` keep their form; `limitBytes` is now the tier's quota. No new log line; no tier or quota is logged. No new request field or external call. The limits endpoint reads usage and tier separately, not in one snapshot, and does not cap `usedBytes`.

### Test helper and existing tests (D11, D12)

- `TestPlans` inserts the tier `test-5000` when a teacher is put on it: rank above every test and seeded rank, not default, 5000 media bytes, the other limits those of `pro`. `ApiTest.cleanDatabase` runs `delete from plans where code like 'test-%'` after the truncate, so the tier never reaches the catalogue tests.
- `ApiTest` gets a `protected` hook for the tier of a new teacher (default `pro`), used by `createUser`.
- Test classes that rely on a 5000-byte library quota override it with `test-5000`: the base `media/support/MediaApiTest`, `imports/api/ImportStoreBytesTest`, `imports/api/ImportCropRefusalTest` and `imports/api/ImportCropLimitTest`. The override stays out of `ImportCropApiTest`, whose other subclasses need no small quota.
- `MediaApiTest` covers every class that extends it, directly or not: its classes in `media/api` (among them `AnswerFileUploadTest`, whose `media-files` R4-S6 could not fail on `pro`), `items/api/TeacherOnlyItemLimitTest`, `MediaCleanupTestBase` and its tests in `media/domain`, `lessons/support/LessonCopyApiTest` and the `CopyLesson*` tests, and every `Share*` class built on `sharelinks/support/ShareCopyApiTest`. None of them needs more than 5000 bytes on a new teacher: they pass today, when every teacher has 5000, and none overrides the property. New tests in these classes set each teacher's tier themselves.
- `imports/support/ImportCropLargeApiTest` drops its `teachdash.media.quota-bytes` override (its teachers are on `pro`), and `application-test.properties` drops the property (D20). Both lines stay in pass 1. A separate test-only commit after the production code removes them, a `reviewer` checks it and the tests gate is requested again with `reapproval`.
- `MediaLimitsTest` (R2-S7) reads the seeded `free` quota instead of the production property; `plans/persistence/PlanTableTest` (R1-S1) compares with the literal 1073741824.
- The `ImportUpload*` and `ImportDelete` tests that use 5000 bytes test the import quota, a separate property, and do not change. Answer file tests use the answer quotas and do not change.
- New tests insert library rows with a large `size_bytes` directly (D12).
- plans/R8-S5 uses a storage that records the writes of each copy, so A's copies are told apart from B's: a pre-check with the wrong tier would write A's files before the locked check refuses.

### Alternatives rejected

- A cache of tiers or of a teacher's quota: a tier change would not apply at the next request.
- Carrying the pre-check's value into the locked check: a downgrade during a long write or pre-copy would be ignored.
- Making the admin's `PUT` lock the teacher's row: it would wait for uploads and long share copies, and it would still not order a `PUT` against a request whose check has passed.
- Keeping the property as an override or upper bound: two sources of one quota, and it would hide the tier.
- A test property per teacher or a quota stub bean instead of a test tier: the tests would not run the code that reads the tier.

## Configuration and docs (D18)

`teachdash.media.quota-bytes` leaves `application.properties` with the production code and `application-test.properties` in the later test-only commit (D20). It is in no compose file, env example or CI file. `docs/deployment.md` gets a short text: the teacher's tier decides the library quota (`free` 1 GB, `standard` 5 GB, `pro` 20 GB); existing and new teachers are on `pro`, so size the media volume for it; the admin changes a tier with `PUT /api/admin/teachers/{id}/plan`; no file is deleted because of the quota; `teachdash.media.quota-bytes` (`TEACHDASH_MEDIA_QUOTA_BYTES`) no longer does anything; the student and teacher answer quotas stay settings.

## Risks / Trade-offs

- [D19: every existing teacher is on `pro`, so the library quota goes from 1 GB to 20 GB each, and the server disk has to hold it] → the PR lists it for the engineer and `docs/deployment.md` says so; a lower tier per teacher is the lever.
- [D1: a deployment that lowered the property to protect its disk loses that limit] → the same text.
- [D3: a downgrade committed after the locked check lets one upload or copy through] → accepted; the next request is refused.
- [D9, D10: approved tests change their wording or setup] → no assertion about a number or a refusal gets weaker; the PR lists them.

## Migration Plan

Deploy as usual; the tier quotas apply at once. Rollback is the previous image, which uses the configured 1 GB again. No data changes. Teachers who stored more than 1 GB after this change keep their files under the old image but cannot upload until they are under its quota.
