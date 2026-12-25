# Proposal: plan-limit-media (#461)

## Why

Every teacher has a plan with a library media quota (`plans` R1, R4), but uploads and share copies are still checked against one configured number for all teachers. The tier must decide it.

## Clarifications

Every decision below is **decided by the main agent on the engineer's delegation**.

- D1 The library quota is `mediaQuotaBytes` of `PlanService.limitsOf(teacherId)` in the pre-check of `upload` and `storeBytes`, in the check under the row lock, in the limits endpoint (`quotaBytes`) and in `ShareCopyService` (pre-copy check and the locked checks of the lesson and course copy; the copier's tier, never the owner's). No cache. `teachdash.media.quota-bytes` leaves `application.properties`, the test profile and `ImportCropLargeApiTest`. An environment that still sets it starts and it changes nothing. The per-student and per-teacher answer quotas stay configuration.
- D2 The quota is read again after the teacher's row lock, never carried over from the pre-check. One local value serves the comparison and `limitBytes`. Under READ COMMITTED each statement after the lock sees the committed tier.
- D3 The admin's `PUT` does not take the teacher's row lock when a plan is stored. With no stored plan its insert needs the foreign key share lock on the user row, so it waits for a running insert or copy; no deadlock, because uploads and copies read the plan without a lock. A downgrade committed after the locked check lets that one upload or copy through: accepted.
- D4 A tier raised after the upload pre-check refused: that request stays 409, the next passes. A tier raised during the share copy pre-check: no pre-copy, the locked check uses the new tier and the files stream under the locks.
- D5 A share copy without library files is never refused for the quota. Today a teacher above the quota would get 409 for a lesson or course without files. The issue refuses only a share copy with files, and `content-sharing` R7-S6 and R9-S11 say no quota room is needed.
- D6 The issue says the page draft uses `storeBytes`; in the code only the region crop does. The code is followed.
- D7 No endpoint deletes a library file. Files go when the cleanup run deletes files that no item uses and that are older than the grace (`media-cleanup` R1), and that frees usage. So "until usage plus the file fits" is proven with an item delete and a cleanup run.
- D8 No file is deleted for a tier change; `media-cleanup` is unchanged.
- D9 **Engineer must look** (approved tests change): `plans` R1-S1 cannot compare with the removed property; it becomes "its media quota is 1073741824 bytes and its daily LLM tokens 200000", with the three seeded tiers as GIVEN. `media-files` R2-S7: the production values are 10485760 and 31457280 (properties) and 1073741824 (the seeded `free` quota).
- D10 **Engineer must look** (the setup of approved tests changes): the text of `content-sharing` R7-R10, `content-import` R17 and R18 and `media-cleanup` R1 is not modified (issue). "The quota is 5000 in the test profile" is now a test tier's quota; numbers and assertions stay. The same holds for the teacher quota of `media-files` R4. `media-files/R2-S1` says this for every spec.
- D11 Test helper: `TestPlans` inserts the tier `test-5000` (quota 5000, high rank, not default, other limits those of `pro`); `cleanDatabase` deletes `plans where code like 'test-%'` after the truncate, so before every test. A "tier of a new teacher" hook used by `createUser` (default `pro`) is overridden in the test classes that rely on 5000: on `MediaApiTest` for all its subclasses (so `media-files` R4-S6 can still fail), and in three `imports/api` classes.
- D12 New scenarios use the real tiers: library rows with large `size_bytes` are inserted directly, uploads stay about 100 bytes.
- D13 No stored plan means the default tier (`free`, 1073741824). A `validUntil` in the past changes no quota; #463 owns expiry.
- D14 A deactivated teacher: unchanged (401 before the check, also under the lock). Removing a student: the library quota counts no student files, and answer quotas do not depend on the tier.
- D15 No new request field, external call, log line, dependency or migration. Nothing logs the tier or the quota. Numbers are `long` and `bigint`; JSON integers above 32 bits.
- D16 The limits endpoint reads usage and quota separately, not in one snapshot, as today. `usedBytes` can be above `quotaBytes`; it is not capped.
- D17 No frontend change: the media control shows `quotaBytes` from the endpoint and accepts use above the quota.
- D18 `docs/deployment.md` gets a short text: the tier decides the library quota (`free` 1 GB, `standard` 5 GB, `pro` 20 GB), all teachers are on `pro`, so size the media volume for it; `teachdash.media.quota-bytes` no longer does anything; answer quotas stay settings.
- D19 **Engineer must look:** every existing teacher is on `pro`, so the library quota rises from 1 GB to 20 GB per teacher, which the server disk has to hold. The lever is a lower tier per teacher.
- D20 The test profile and `ImportCropLargeApiTest` keep `teachdash.media.quota-bytes` in pass 1. After the production commit a separate test-only commit removes the two lines, a `reviewer` checks it and the tests gate is requested again with `reapproval`.
- D21 Comments in five approved test files still named the test profile as the source of the 5000-byte library quota. They now name the tier. Only comments change; the tests gate is requested once more.

### Research

One angle, from the code, specs and configuration (`.agents/reports/plan-limits-research.md`, rechecked on main 5e696286e); nothing was run.

- The quota is read in `MediaService` and `ShareCopyService` only; `PlanService.limitsOf` exists; no migration is needed. The admin's plan write takes no teacher row lock, so the quota must be read again after it. `plans` R1-S1 reads the removed property. The `plans` table is not truncated between tests, so a test tier needs its own clean-up.

## What Changes

- **BREAKING** (deployment): a teacher's library quota is that of the teacher's tier; `teachdash.media.quota-bytes` is removed.
- No file is deleted because of the quota, and a teacher above it can still copy shared lessons and courses that have no library files.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `plans`: adds R8 (the library quota comes from the teacher's tier) and R9 (a downgrade below the usage); modifies R1 (S1).
- `media-files`: modifies R2 (the quota is the tier's; S1 and S7).

## Out of Scope

- The student limit (#460), the daily LLM limit (#462, done) and expiry (#463).
- A tier for the answer file quotas or the import quota.
- Deleting or hiding files of a teacher above the quota, a way to delete a library file, and any screen.
- An atomic ordering between the admin's plan write and a running upload or copy (D3).

## Impact

- Backend packages `media` and `sharelinks` (both now use `plans`; no cycle); no migration, no new dependency.
- `application.properties`, the test profile and `docs/deployment.md`.
- No frontend change.
