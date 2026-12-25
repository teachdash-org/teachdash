# Spec Delta

## ADDED Requirements

### Requirement: R8 The library quota comes from the teacher's tier
A teacher's library quota SHALL be the `mediaQuotaBytes` of the teacher's stored tier, else of the default tier, in uploads, stored crops, share copies (the copier's tier) and `GET /api/teacher/media/limits`. A write MUST read it again under the teacher's row lock. A tier change applies from the next request. `validUntil` changes no quota. Answer file quotas come from no tier.

#### Scenario: plans/R8-S1 Each tier has its own boundary
- **GIVEN** teacher A on `free`, teacher B on `standard` and teacher C on `pro`, each library 100 bytes below the tier's quota (1073741824, 5368709120 and 21474836480 bytes)
- **WHEN** each of them uploads a 100-byte PNG twice
- **THEN** each first upload is 201
- **AND** each second is 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` of the caller's own tier, with no row and no stored file for it

#### Scenario: plans/R8-S2 The limits endpoint shows only the caller's own tier and usage
- **GIVEN** teacher A on `standard` with 3000 library bytes and teacher B on `free` with 500
- **WHEN** A reads `GET /api/teacher/media/limits`, and B reads it with `?teacherId=<A's id>`
- **THEN** A gets `quotaBytes` 5368709120 and `usedBytes` 3000, and B gets `quotaBytes` 1073741824 and `usedBytes` 500, each `quotaBytes` a JSON integer

#### Scenario: plans/R8-S3 An upgrade applies to the next request
- **GIVEN** teachers A and B on `free`, each library holding exactly 1073741824 bytes, both refused an upload with 409 `MEDIA_QUOTA_EXCEEDED`
- **WHEN** the admin sets A to `standard`, then A reads the limits and A and B each upload a 100-byte PNG
- **THEN** A's limits show `quotaBytes` 5368709120 and A's upload is 201
- **AND** B's upload is still 409 with `limitBytes` 1073741824

#### Scenario: plans/R8-S4 A region crop is checked against the tier
- **GIVEN** teacher A on `free` and teacher B on `standard`, each library holding 1073741824 bytes and each with an own imported page
- **WHEN** each of them saves a region crop of the own page over HTTP
- **THEN** A's answer is 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` 1073741824, with no row and no stored file for it
- **AND** B's answer is 201

#### Scenario: plans/R8-S5 A share copy uses the copier's tier, not the owner's
- **GIVEN** an owner on `pro` with a lesson link and a course link to content with one 100-byte image, and copiers A on `free` and B on `standard`, each library holding 1073741824 bytes, and a storage that records the writes of each copy
- **WHEN** A and B each copy the lesson and the course
- **THEN** A's answers are 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` 1073741824, the storage received no write for either of A's copies, and A has no new row
- **AND** B's answers are 201

#### Scenario: plans/R8-S6 A tier lowered while an upload is written refuses it
- **GIVEN** teachers A and B on `standard`, each library holding 2147483648 bytes, and A's 100-byte upload held while its bytes are being written
- **WHEN** the admin sets A to `free` while the write is held, the write is released, and B then uploads the same file
- **THEN** the admin gets 200 while the write is still held
- **AND** A's upload is 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` 1073741824, with no row, and its bytes are deleted
- **AND** B's upload is 201

#### Scenario: plans/R8-S7 A tier lowered during a share copy refuses it
- **GIVEN** copiers A and B on `standard`, each library holding 2147483648 bytes, a lesson link and a course link to content with a 100-byte image, and A's copy held while the file is pre-copied
- **WHEN** in a first round, for the lesson, the admin sets A to `free` while the copy is held, the copy is released and B makes the same copy, and a second round does the same for the course, A being on `standard` again before it
- **THEN** A's answers are 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` 1073741824, with no lesson, part, item, course or file row of A created and the pre-copied bytes deleted
- **AND** B's answers are 201

#### Scenario: plans/R8-S8 A tier lowered while a write waits for the teacher's row lock refuses it
- **GIVEN** teachers A and B on `standard`, each library holding 2147483648 bytes, and another database session holding A's user row lock
- **WHEN** A's upload, then in a second round A's lesson copy and in a third A's course copy, waits for that lock, the admin sets A to `free`, and the lock is released, A being on `standard` again before each later round
- **THEN** each of A's answers is 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` 1073741824, with no row and no stored bytes kept
- **AND** B's upload, lesson copy and course copy are 201

#### Scenario: plans/R8-S9 No stored plan is the default tier, and a past date changes nothing
- **GIVEN** teacher A without a stored plan, and teacher B on `pro` with `validUntil` `2020-06-15`, each library holding 1073741824 bytes
- **WHEN** each of them reads the limits and uploads a 100-byte PNG
- **THEN** A's `quotaBytes` is 1073741824 and A's upload is 409 with `limitBytes` 1073741824
- **AND** B's `quotaBytes` is 21474836480 and B's upload is 201

#### Scenario: plans/R8-S10 Answer file quotas come from no tier
- **GIVEN** the test limits of `media-files` R4-S12 (student 3000 bytes, teacher answer cap 4000), teacher A on `free` with 1073741824 library bytes and teacher B on `pro` with none, each with a student whose answer files hold 2900 bytes
- **WHEN** each student uploads a 100-byte photo and then another one, and after the admin sets A to `pro` A's student uploads one more
- **THEN** each first photo is 201 and each second is 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` 3000
- **AND** the upload after the change is 409 with `limitBytes` 3000

### Requirement: R9 A downgrade below the usage keeps every file and refuses new ones
Usage above the teacher's quota, as after a downgrade, SHALL delete no file: reading and attaching work as before, and the limits and plan views show the usage uncapped. A new upload, and a share copy with library files, MUST get 409 `MEDIA_QUOTA_EXCEEDED` until usage plus the new bytes fits. A share copy without library files MUST NOT be refused for the quota. `media-cleanup` deletes nothing for the quota.

#### Scenario: plans/R9-S1 A downgrade keeps every file
- **GIVEN** teachers A and B on `standard`, each library holding 2147483648 bytes; A's holds a file F used by an item, an unused file U younger than the cleanup grace and, in the rest, files that items use, all but U older than the grace
- **WHEN** the admin sets A to `free`, A reads the limits, a cleanup run happens while U is unused, and then A reads F and U and attaches U to a new item
- **THEN** the admin's `PUT` answers 200 with `usage.mediaBytes` 2147483648 and `plan.mediaQuotaBytes` 1073741824, and A's limits show `usedBytes` 2147483648 and `quotaBytes` 1073741824
- **AND** F and U are read with 200, the attach is 201, and every row and stored file of A remains
- **AND** B's `quotaBytes` is 5368709120 and B's rows are unchanged

#### Scenario: plans/R9-S2 An upload is refused until it fits
- **GIVEN** teacher A set from `standard` to `free` with 1073741924 library bytes: a 200-byte file used by one item and the rest used by another item; and teacher B on `standard` with the same usage
- **WHEN** A and B each upload a 100-byte PNG, A deletes the item of the 200-byte file and uploads again, and then, after the grace has passed and a cleanup run happened, A signs in again and uploads
- **THEN** B's upload is 201 and A's first upload is 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` 1073741824
- **AND** the item delete is 204, A's usage is unchanged and A's next upload is still 409
- **AND** after the run A's `usedBytes` is 1073741724 and A's upload is 201

#### Scenario: plans/R9-S3 Above the quota only a share copy with files is refused
- **GIVEN** teacher A set to `free` and teacher B on `standard`, each library holding 1073741924 bytes, and links to a lesson and a course with files and to a lesson and a course without files
- **WHEN** A makes each of the four copies, and B copies the lesson and the course with files
- **THEN** A's two copies with files are 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` 1073741824, with nothing written
- **AND** A's two copies without files are 201 and A's `usedBytes` is unchanged
- **AND** B's copies are 201

## MODIFIED Requirements

### Requirement: R1 The platform stores the tiers and keeps them valid
The database SHALL hold three tiers: `free` (rank 1, default, 5 students, 1073741824 media bytes, 200000 daily LLM tokens), `standard` (rank 2, 30, 5368709120, 500000) and `pro` (rank 3, 200, 21474836480, 2000000). It MUST refuse a change that leaves a repeated code or rank, a rank or limit not above 0, a missing code, rank, limit or default flag, or a default flag that is not true exactly for rank 1.

#### Scenario: plans/R1-S1 The free tier keeps today's limits
- **GIVEN** the three seeded tiers
- **WHEN** the stored `free` tier is read
- **THEN** its media quota is 1073741824 bytes and its daily LLM tokens 200000

#### Scenario: plans/R1-S2 A tier that breaks the default rule is refused
- **GIVEN** the three seeded tiers
- **WHEN** a fourth tier with an unused rank is inserted marked default, or `standard` is updated to default, or `free` is updated to not default, or `free` is updated to a missing default flag
- **THEN** the database refuses each one, for the rule it breaks

#### Scenario: plans/R1-S3 A repeated or missing code or rank and a rank not above 0 are refused
- **GIVEN** the three seeded tiers
- **WHEN** a tier is added with the rank of `standard`, or with the code `free`, or with rank 0, or with rank -1, or without a rank, or without a code, everything else in it valid
- **THEN** the database refuses each one, for the rule it breaks

#### Scenario: plans/R1-S4 A limit that is not positive or is missing is refused
- **GIVEN** the three seeded tiers
- **WHEN** a fourth tier is added with one of its three limits 0, -1 or missing, for each limit in turn, the rest valid
- **THEN** the database refuses each one, for the rule it breaks
- **AND** a fourth tier with all three limits 1 is accepted
