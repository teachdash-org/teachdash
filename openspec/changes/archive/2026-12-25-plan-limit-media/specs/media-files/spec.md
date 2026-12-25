# Spec Delta

## MODIFIED Requirements

### Requirement: R2 Uploads are limited by size per kind and by a library quota, and the teacher can read the limits
Limits: image 10 MB, audio 30 MB, quota of the teacher's tier (`plans` R8). Order: type, size, quota. Over a kind's or the multipart (largest) limit gives 413 `FILE_TOO_LARGE`; over the quota 409 `MEDIA_QUOTA_EXCEEDED`; both with `limitBytes`. A pre-check makes no write; after the write, a check under the user row lock reads the quota again and deletes the bytes before a 409. Exactly at a limit is accepted. `GET /api/teacher/media/limits` SHALL return limits, types and usage.

#### Scenario: media-files/R2-S1 A file exactly at the limit of its kind is accepted
- **GIVEN** the test profile limits (image 1000 bytes, audio 2000, multipart 2500) and a test tier with a library quota of 5000 bytes, which every teacher of the R2 scenarios is on (in every spec, a scenario naming a 5000-byte library quota means such a tier), a logged-in teacher A, a valid PNG of exactly 1000 bytes and a valid MP3 of exactly 2000 bytes
- **WHEN** teacher A uploads each of them
- **THEN** both responses are 201 with `sizeBytes` 1000 and 2000, and both files are stored

#### Scenario: media-files/R2-S2 A file one byte over the limit of its kind is rejected with that limit
- **GIVEN** a logged-in teacher A, a valid PNG of 1001 bytes and a valid MP3 of 2001 bytes
- **WHEN** teacher A uploads each of them
- **THEN** the first response is 413 with code `FILE_TOO_LARGE`, `limitBytes` 1000 and no `errors` property, the second is 413 with code `FILE_TOO_LARGE`, `limitBytes` 2000 and no `errors` property, no row, stored file or temp file exists, and `usedBytes` is unchanged

#### Scenario: media-files/R2-S3 A request over the multipart limit is 413 with the largest limit, on the real server
- **GIVEN** a logged-in teacher A and a valid PNG padded to 2600 bytes
- **WHEN** teacher A uploads the file to the running server
- **THEN** the response is 413 with code `FILE_TOO_LARGE`, `limitBytes` 2000 and no `errors` property, and no row, stored file or temp file exists

#### Scenario: media-files/R2-S4 An upload over the quota is a conflict, reaching it exactly is accepted
- **GIVEN** a logged-in teacher A whose library holds 4900 bytes
- **WHEN** teacher A uploads a valid PNG of 101 bytes, and then a valid PNG of 100 bytes
- **THEN** the first response is 409 with code `MEDIA_QUOTA_EXCEEDED`, `limitBytes` 5000 and no `errors` property, with no row for it, nothing stored and `usedBytes` still 4900, and the second is 201, after which `usedBytes` is exactly 5000

#### Scenario: media-files/R2-S5 The quota counts only the caller's own files
- **GIVEN** teacher B whose library holds 5000 bytes, and a logged-in teacher A with an empty library
- **WHEN** teacher A uploads a valid PNG of 100 bytes
- **THEN** the response is 201, teacher B's usage is still 5000 and teacher A's is 100

#### Scenario: media-files/R2-S6 Parallel uploads cannot exceed the quota
- **GIVEN** a logged-in teacher A whose library holds 4750 bytes, and 6 valid PNG files of 100 bytes
- **WHEN** teacher A uploads the 6 files in parallel (`support/Parallel`)
- **THEN** exactly 2 responses are 201, the other 4 are 409 `MEDIA_QUOTA_EXCEEDED`, none is 500, `usedBytes` is 4950, the bytes of every rejected upload are deleted before its 409 is sent, and the storage holds exactly 2 new files

#### Scenario: media-files/R2-S7 A teacher reads the limits and the usage
- **GIVEN** a logged-in teacher A with one PNG of 1000 bytes and one MP3 of 2000 bytes, and teacher B with one PNG of 500 bytes
- **WHEN** teacher A requests `GET /api/teacher/media/limits`
- **THEN** the response is 200 with exactly `{"image": {"maxBytes": 1000, "types": ["image/jpeg", "image/png", "image/webp", "image/gif"]}, "audio": {"maxBytes": 2000, "types": ["audio/mpeg", "audio/mp4"]}, "usedBytes": 3000, "quotaBytes": 5000}` (teacher B's file is not counted); the values of the production properties are 10485760 and 31457280, and the seeded `free` tier's quota is 1073741824

#### Scenario: media-files/R2-S8 Only a teacher can read the limits
- **GIVEN** a client with no session, a logged-in admin and a logged-in student
- **WHEN** each of them requests `GET /api/teacher/media/limits`
- **THEN** the responses are 401 `UNAUTHENTICATED`, 403 `FORBIDDEN` and 403 `FORBIDDEN`

#### Scenario: media-files/R2-S10 An upload over the quota is rejected before any write
- **GIVEN** a logged-in teacher A whose library holds 4900 bytes, and a storage that records every write
- **WHEN** teacher A uploads a valid PNG of 101 bytes
- **THEN** the response is 409 with code `MEDIA_QUOTA_EXCEEDED` and `limitBytes` 5000, and the storage received no write and holds no temp file

#### Scenario: media-files/R2-S9 The checks run in the order type, size, quota
- **GIVEN** a logged-in teacher A whose library holds 4950 bytes
- **WHEN** teacher A uploads an HTML page of 1500 bytes, and then a valid PNG of 1001 bytes
- **THEN** the first response is 415 `UNSUPPORTED_FILE_TYPE` (not 413) and the second is 413 `FILE_TOO_LARGE` (not 409), and nothing is stored
