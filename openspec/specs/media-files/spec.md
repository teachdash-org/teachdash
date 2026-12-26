# media-files Specification

## Purpose

Lets a teacher upload image and audio files to their own library, within per-kind size limits and the library quota of the teacher's plan tier. The teacher reads them back as the owner, with Range and ETag support. A student entitled through a lesson open to them also reads a file used in that lesson. A student uploads recordings (WebM, MP4) and photos (JPEG, PNG, WebP) as answer files with a size limit and a quota of their own; only the student and their teacher read them.

## Requirements

### Requirement: R1 A teacher uploads an image or audio file to their library
`POST /api/teacher/media` (part `file`, CSRF header) SHALL store the file and return 201 `{id, kind, contentType, sizeBytes}`. Only the bytes decide the type (JPEG, PNG, WebP, GIF, MP3, M4A), else 415 `UNSUPPORTED_FILE_TYPE`; an image needs a readable header (R1-S14). No or empty `file`: 400 `VALIDATION_FAILED` (field `file`, `REQUIRED`); malformed multipart: 400 `MALFORMED_REQUEST`. A short transaction locks the user row, checks the quota and inserts the row. A file has no `en` or `ru` text.

#### Scenario: media-files/R1-S1 A teacher uploads a JPEG and gets its id
- **GIVEN** a logged-in teacher A and a valid JPEG of 800 bytes
- **WHEN** teacher A uploads it as the part `file`
- **THEN** the response is 201 with exactly the properties `id`, `kind` "image", `contentType` "image/jpeg" and `sizeBytes` 800, and there is one `media_files` row with that id, `teacher_id` of teacher A, the same kind, content type and size, the sha256 of the bytes, and a `storage_key` for which the storage holds exactly the uploaded bytes

#### Scenario: media-files/R1-S2 Each allowed type is accepted with its kind
- **GIVEN** a logged-in teacher A and small valid files of the types PNG, WebP, GIF, MP3 with an ID3 tag, MP3 with only a valid frame sync, and M4A with each of the major brands `M4A ` and `M4B `
- **WHEN** teacher A uploads each of them
- **THEN** each response is 201 with the kind and content type "image" "image/png", "image" "image/webp", "image" "image/gif", "audio" "audio/mpeg", "audio" "audio/mpeg", and "audio" "audio/mp4" for the two M4A files

#### Scenario: media-files/R1-S3 The type comes from the bytes, not from the name or the header
- **GIVEN** a logged-in teacher A, a valid PNG, and an HTML page
- **WHEN** teacher A uploads the PNG with the file name "song.mp3" and the part header `Content-Type: audio/mpeg`, and the HTML page with the file name "photo.png" and the part header `Content-Type: image/png`
- **THEN** the first response is 201 with kind "image" and content type "image/png", the second is 415 with code `UNSUPPORTED_FILE_TYPE` and no `errors` property, and only the PNG is stored

#### Scenario: media-files/R1-S4 Other types and near misses are rejected and nothing is stored
- **GIVEN** a logged-in teacher A and these non-empty files, each declared as `image/png`: an SVG, a PDF, a video with the `ftyp` major brand `qt  `, an MP4 with the major brand `isom` and one with `mp42`, each listing `M4A ` among its compatible brands (as a phone video may; only the major brand at offset 8 counts, compatible brands are ignored), a file starting with a truncated `ftyp` box of fewer than 12 bytes, a text file with a JPEG file name, the first 3 bytes of a PNG signature, an AAC stream starting with the ADTS header `FF F1`, bytes starting with `FF FF`, a RIFF file of the form `WAVE`, and a file starting with `GIF88a`
- **WHEN** teacher A uploads each of them
- **THEN** each response is 415 with code `UNSUPPORTED_FILE_TYPE` and no `errors` property, and the library has no row, the storage has no stored file and no temp file, and teacher A's `usedBytes` is 0

#### Scenario: media-files/R1-S5 A missing or empty file part is a validation error
- **GIVEN** a logged-in teacher A
- **WHEN** teacher A sends a multipart upload with no part `file`, and one with the part `file` of zero bytes
- **THEN** both responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "file", code: "REQUIRED"}]`, and nothing is stored

#### Scenario: media-files/R1-S6 The key and the row hold no upload name, teacher id or item data
- **GIVEN** a logged-in teacher A and a valid GIF
- **WHEN** teacher A uploads it with the file name "Секретный план урока.gif"
- **THEN** the response is 201 with exactly the properties `id`, `kind`, `contentType` and `sizeBytes` and does not contain "Секретный", the `storage_key` matches `^[0-9a-f]{2}/[0-9a-f]{2}/[0-9a-f-]{36}$` with its first two directories equal to the first four characters of the uuid after them, it contains neither the id of teacher A nor the returned `id`, and no text column of the `media_files` row holds the upload name

#### Scenario: media-files/R1-S7 Only a teacher with the CSRF header can upload
- **GIVEN** a valid PNG, a logged-in admin, a logged-in student, a logged-in teacher A, and a client with no session
- **WHEN** the client with no session, the admin and the student upload it, and teacher A uploads it without the CSRF header
- **THEN** the responses are 401 `UNAUTHENTICATED`, 403 `FORBIDDEN`, 403 `FORBIDDEN` and 403 `CSRF_INVALID`, and nothing is stored

#### Scenario: media-files/R1-S8 A deactivated teacher can neither upload, read limits nor read a file
- **GIVEN** a teacher A with a stored file, who logged in and is then deactivated, and a valid PNG
- **WHEN** teacher A uploads the PNG, requests `GET /api/teacher/media/limits` and requests `GET /api/media/{id}` of the stored file
- **THEN** all three responses are 401 with code `UNAUTHENTICATED`, and nothing is stored

#### Scenario: media-files/R1-S9 The FileStorage contract holds
- **GIVEN** the `FileStorage` contract run against the disk implementation on a temp directory
- **WHEN** a stream is put under a key, opened whole, opened from an offset with a length, checked with exists, deleted and checked again, and a put is made with a stream that throws after some bytes
- **THEN** the put returns the size and sha256 computed while streaming, the opened bytes equal the put bytes (whole and in the range), exists is true then false, and the failed put throws and leaves no file under the key and no temp file in the directory

#### Scenario: media-files/R1-S10 A failed storage write leaves no row and no usage
- **GIVEN** a logged-in teacher A and a storage whose put throws after some bytes
- **WHEN** teacher A uploads a valid PNG
- **THEN** the response is 500 with code `INTERNAL_ERROR` and no stack trace, no `media_files` row exists, no stored file and no temp file remains, and `usedBytes` of teacher A is unchanged

#### Scenario: media-files/R1-S11 A failed row insert leaves no row and no bytes
- **GIVEN** a logged-in teacher A and a repository whose insert throws
- **WHEN** teacher A uploads a valid PNG
- **THEN** the response is 500 with code `INTERNAL_ERROR` and no stack trace, no `media_files` row exists and `usedBytes` of teacher A is unchanged, and the storage holds no bytes for the upload

#### Scenario: media-files/R1-S12 Deleting a teacher removes the rows of their files
- **GIVEN** teacher A with two files and teacher B with one file, all stored
- **WHEN** teacher A is deleted in the database
- **THEN** the two rows of teacher A are gone by cascade, the row of teacher B stays, and the bytes of all three files stay in the storage (removed later by #265)

#### Scenario: media-files/R1-S13 A multipart request without a boundary is a bad request and nothing is stored
- **GIVEN** a logged-in teacher A
- **WHEN** teacher A sends `POST /api/teacher/media` with `Content-Type: multipart/form-data` and no boundary
- **THEN** the response is 400 with code `MALFORMED_REQUEST` and no `errors` property, and no row, stored file or temp file exists

#### Scenario: media-files/R1-S14 An image with an unreadable header is refused like any unknown type, and nothing is stored or counted
- **GIVEN** a logged-in teacher A and these files, each declared as `image/jpeg`: 3 bytes `FF D8 FF`, a JPEG with markers but no SOFn segment before the end of the file, a JPEG whose SOFn gives width 0, a PNG with the signature and no complete IHDR chunk (a chunk cut inside its 4 CRC bytes counts as incomplete), a PNG whose IHDR gives height 0, a PNG whose IHDR gives width 2147483648, a WebP with `RIFF`, `WEBP` and a VP8L chunk header but no VP8L header bytes, a WebP with a VP8 chunk whose frame width is 0, a GIF with `GIF89a` and no logical screen size, a GIF whose logical screen width is 0, a WebP cut short in its RIFF header (16 bytes: `RIFF`, a size, `WEBP` and a chunk name, with no chunk size), a WebP cut short in its VP8X chunk (the file ends after 5 of the chunk's 10 data bytes), plus a valid JPEG, PNG, WebP and GIF whose headers parse
- **WHEN** teacher A uploads each of them to `POST /api/teacher/media`
- **THEN** the first twelve responses are 415 `UNSUPPORTED_FILE_TYPE` with no `errors` property and the same body as for an unknown type (apart from `instance`), nothing is stored and no row exists for them, `usedBytes` stays 0 after them; the four valid files are 201 with their kind and content type

#### Scenario: media-files/R1-S15 A JPEG is read segment by segment up to its real SOFn, wherever it lies
- **GIVEN** a logged-in teacher A and these JPEG files: a progressive JPEG (SOF2), a JPEG with an arithmetic-coded SOF9, a JPEG with a DHT (`FF C4`) and a DAC (`FF CC`) segment before its SOFn, a JPEG with several `FF` fill bytes before a marker and standalone RST0 and TEM markers between segments, a JPEG whose EXIF APP1 segment holds a thumbnail with its own SOFn of width 0 before the real SOFn, a JPEG whose APP segments together are 800 bytes long, so that its SOFn starts after byte 800 (within the test image limit of 1000 bytes); and these refused JPEG files, each with the SOI first: a second SOI before any SOFn, an SOS (`FF DA`) before any SOFn, an EOI (`FF D9`) before any SOFn, a segment with a length field of 1, a segment whose length runs past the end of the file, a SOF0 declaring length 17 whose file ends after its 5 size bytes, a SOF0 declaring length 7
- **WHEN** teacher A uploads each of them to `POST /api/teacher/media`
- **THEN** the six first files are 201 with kind "image" and content type "image/jpeg" and are stored as uploaded (a DHT or a DAC is skipped, not taken for a SOFn; the thumbnail's SOFn is skipped with its whole segment, so only the real SOFn counts), and the seven others are 415 `UNSUPPORTED_FILE_TYPE` with no `errors` property, the same body as for an unknown type (apart from `instance`), nothing stored and `usedBytes` unchanged by them

#### Scenario: media-files/R1-S16 A WebP of each kind of chunk header is accepted, and the RIFF size is not checked
- **GIVEN** a logged-in teacher A and three small WebP files, each with `RIFF`, a size, `WEBP` and one complete header chunk: `VP8 ` (frame start code, width and height 16), `VP8L` (signature byte `2F`, packed sizes stored as size minus 1, so 0 means a size of 1) and `VP8X` (canvas width and height stored as size minus 1, so 0 means a size of 1), and a fourth VP8L file whose RIFF size field is 0 and does not match the file size; and these refused WebP files: a VP8 chunk whose start code at data offset 3 is not `9D 01 2A`, a VP8L chunk whose first byte is not `2F`
- **WHEN** teacher A uploads each of them to `POST /api/teacher/media`
- **THEN** the four first responses are 201 with kind "image" and content type "image/webp" and the bytes are stored as uploaded, and the two refused files are 415 `UNSUPPORTED_FILE_TYPE` with the same body as for an unknown type, nothing stored and `usedBytes` unchanged (the sizes of VP8L and VP8X cannot be zero, only the 14-bit fields of VP8 can, and the RIFF size is intentionally not compared with the file size)

#### Scenario: media-files/R1-S17 Stray bytes between JPEG markers are skipped, up to the end of the file
- **GIVEN** a logged-in teacher A and these JPEG files, each with the SOI first: one with a JFIF APP0 segment, then the bytes `00 11 22 33`, then a SOF0 of width and height 8; one the same with the two bytes `FF 00` in place of those four; one the same with a run of 500 zero bytes in their place; one with `FF 00` right after the SOI, then the APP0 segment and the SOF0; and a refused one with no SOFn, whose APP0 segment follows the SOI and is followed only by non-`FF` bytes up to the end of the file
- **WHEN** teacher A uploads each of them to `POST /api/teacher/media`
- **THEN** the first four are 201 with kind "image" and content type "image/jpeg" and are stored as uploaded, and the fifth is 415 `UNSUPPORTED_FILE_TYPE` with no `errors` property and the same body as for an unknown type (apart from `instance`), with nothing stored and `usedBytes` unchanged by it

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

### Requirement: R3 The owner teacher or an entitled student reads a file, with Range
`GET /api/media/{id}` SHALL serve a library file to its teacher, and to a student when an item that is not teacher-only, in a lesson open to them, references it and it belongs to that course's teacher; an answer file only to its student and to the teacher it belongs to, while the student is still theirs. A signed-in teacher who has previewed a valid share link of a course or lesson (content-sharing R4-R6, in the same session) also reads the image and audio files of the items that are not teacher-only in the shared lesson, or in the lessons of the shared course, owned by the link's teacher and never an answer file; the link is checked again on every request, so a regenerated, disabled or deleted link, a deactivated owner or a new session ends the access at once. An admin reads a library file that an item of a lesson of the file's own teacher references, teacher-only or not, also when that teacher is deactivated (admin-content R1-R3); an answer file and a file no item references stay 404 to the admin. The session keeps at most 20 link hashes (a repeated preview of a link moves its hash to the newest position, the oldest is dropped) and never the token. Anyone else, bad ids and missing bytes get one identical 404 `NOT_FOUND`, no session 401. Range, headers, `ETag` and the access check before `If-Match` and `If-None-Match` are in the scenarios.

#### Scenario: media-files/R3-S1 The owner reads the whole file with the safe headers
- **GIVEN** a logged-in teacher A who owns a stored MP3 of 5000 bytes
- **WHEN** teacher A requests `GET /api/media/{id}` with `Accept-Encoding: gzip`
- **THEN** the response is 200 with a body equal to the stored bytes, `Content-Length` 5000, `Accept-Ranges` "bytes", `Content-Type` "audio/mpeg", `X-Content-Type-Options` "nosniff", `Content-Security-Policy` "sandbox; default-src 'none'", `Cache-Control` exactly "private, no-cache" (Spring Security's default no-store headers do not replace it, and there is no `Pragma` or `Expires`), `ETag` equal to the quoted sha256 of the bytes, `Content-Disposition` "inline" with no file name, and no `Content-Encoding`

#### Scenario: media-files/R3-S2 A byte range and a suffix range give 206
- **GIVEN** a logged-in teacher A who owns a stored MP3 of 5000 bytes
- **WHEN** teacher A requests the file with `Range: bytes=100-199`, with `Range: bytes=-500` and with `Range: bytes=4999-4999`
- **THEN** the responses are 206 with the bytes 100 to 199, the last 500 bytes and the last byte, `Content-Range` "bytes 100-199/5000", "bytes 4500-4999/5000" and "bytes 4999-4999/5000", and each carries `Accept-Ranges`, `Content-Type` "audio/mpeg" and the safe headers of R3-S1

#### Scenario: media-files/R3-S3 An open end and an end beyond the size are clamped
- **GIVEN** a logged-in teacher A who owns a stored MP3 of 5000 bytes
- **WHEN** teacher A requests the file with `Range: bytes=0-` and with `Range: bytes=4000-9999`
- **THEN** the responses are 206 with the whole file and the bytes 4000 to 4999, `Content-Range` "bytes 0-4999/5000" and "bytes 4000-4999/5000", and the safe headers of R3-S1

#### Scenario: media-files/R3-S4 A range that cannot be satisfied gives 416
- **GIVEN** a logged-in teacher A who owns a stored MP3 of 5000 bytes
- **WHEN** teacher A requests the file with `Range: bytes=5000-5100` and with `Range: bytes=9000-`
- **THEN** both responses are 416 with `Content-Range` "bytes */5000" and the safe headers of R3-S1, and have no file bytes in the body

#### Scenario: media-files/R3-S5 A multi-range or malformed Range is ignored
- **GIVEN** a logged-in teacher A who owns a stored MP3 of 5000 bytes
- **WHEN** teacher A requests the file with `Range: bytes=0-9,20-29`, `Range: bytes=abc`, `Range: bytes=5-2` and `Range: items=0-9`
- **THEN** each response is 200 with the full body, `Content-Length` 5000 and the safe headers of R3-S1, and none is 500

#### Scenario: media-files/R3-S10 If-Range applies the Range only for the current ETag
- **GIVEN** a logged-in teacher A who owns a stored MP3 of 5000 bytes and the `ETag` of its first response
- **WHEN** teacher A requests the file with `Range: bytes=0-99` and `If-Range` equal to that `ETag`, and with `Range: bytes=0-99` and `If-Range` of another value
- **THEN** the first response is 206 with the first 100 bytes and `Content-Range` "bytes 0-99/5000", and the second is 200 with the full body

#### Scenario: media-files/R3-S6 A matching If-None-Match gives 304
- **GIVEN** a logged-in teacher A who owns a stored MP3 and the `ETag` of its first response
- **WHEN** teacher A requests the file with `If-None-Match` equal to that `ETag`, and with `If-None-Match` of another value
- **THEN** the first response is 304 with an empty body and the same `ETag` and `Cache-Control` "private, no-cache" and no `Content-Type`, and the second is 200 with the full body

#### Scenario: media-files/R3-S7 Another teacher, an admin and a student get 404, a stranger gets 401
- **GIVEN** a file F of teacher A, a logged-in teacher B with no share grant for F, a logged-in admin, a separate library file F0 of teacher A that no item references, a logged-in student of teacher A with no open lesson using F (F unreferenced; F referenced only by an item of a closed lesson; and a student whose assignment and lesson access were removed, and a student of a deactivated teacher, whose assignments the deactivation removed), a logged-in student of teacher B, a file G of teacher B that an item of a lesson open to the student of teacher A references (written directly to the database, since item-image R2 refuses it), and a client with no session
- **WHEN** teacher B and each of those students request `GET /api/media/{id}` of F, and the admin requests F0 (R3-S26 and R3-S27 cover the admin and a referenced file), each also with `If-None-Match` of its `ETag`; the student of teacher A requests G, and the client with no session requests F
- **THEN** every response from the logged-in clients is 404 with code `NOT_FOUND` and no `errors` property, carries no `ETag` and contains none of the file's bytes or its content type, all those bodies are equal apart from `instance`, and the last is 401 `UNAUTHENTICATED`

#### Scenario: media-files/R3-S8 An unknown or malformed id is 404
- **GIVEN** a logged-in teacher A who owns a file
- **WHEN** teacher A requests `GET /api/media/` with a random unknown uuid, with "not-a-uuid" and with the id of a file whose row was deleted
- **THEN** each response is 404 with code `NOT_FOUND` and no `errors` property

#### Scenario: media-files/R3-S9 The stored type is served, not the client's header
- **GIVEN** a logged-in teacher A who uploaded a valid PNG with the part header `Content-Type: text/html` and the file name "page.html", and a valid M4A
- **WHEN** teacher A requests both files
- **THEN** the first response has `Content-Type` "image/png" and the second "audio/mp4", both with `X-Content-Type-Options` "nosniff" and no file name in any header

#### Scenario: media-files/R3-S11 If-Match is checked before If-None-Match and Range
- **GIVEN** a logged-in teacher A who owns a stored MP3 of 5000 bytes and the quoted `ETag` of its first response
- **WHEN** teacher A requests the file with `If-Match` of another quoted value, with the weak `If-Match: W/"<etag>"`, with `If-Match: *`, with `If-Match` equal to that `ETag`, with a non-matching `If-Match` together with an `If-None-Match` equal to that `ETag`, and with a non-matching `If-Match` together with `Range: bytes=0-99`
- **THEN** the first and the second (strong comparison) responses are 412 with an empty body and no `Content-Range`, the third and the fourth are 200 with the full body and the safe headers of R3-S1, the fifth is 412 (not 304) and the sixth is 412 (not 206)

#### Scenario: media-files/R3-S12 A row whose bytes are missing from the storage is a 404
- **GIVEN** a logged-in teacher A who owns a `media_files` row whose bytes are missing from the storage (for example after a restore of the database without the media volume)
- **WHEN** teacher A requests `GET /api/media/{id}` of that row, and requests an unknown id
- **THEN** the first response is 404 with code `NOT_FOUND`, no `errors` property and the same body as the second response (the unknown id) apart from `instance`, with no `ETag` and none of the row's metadata

#### Scenario: media-files/R3-S13 A student of an open lesson that uses the file reads it
- **GIVEN** an image F1 of 3000 bytes of teacher A, an image item for F1 in a lesson open for the logged-in student Anna of teacher A
- **WHEN** Anna requests `GET /api/media/{F1}` with `Accept-Encoding: gzip`, with `Range: bytes=100-199`, with `If-None-Match` equal to its `ETag`, and with a non-matching `If-Match`
- **THEN** the first response is 200 with a body equal to the stored bytes and the same headers as R3-S1 (`Content-Type` "image/png", `nosniff`, the sandbox CSP, `Cache-Control` "private, no-cache", the quoted sha256 `ETag`, `Accept-Ranges`, no `Content-Encoding`), the second is 206 with the bytes 100 to 199 and `Content-Range` "bytes 100-199/3000", the third is 304 with an empty body and the same `ETag`, and the fourth is 412 with an empty body

#### Scenario: media-files/R3-S14 The student loses access when the lesson is closed or the item no longer uses the file
- **GIVEN** an image F1 of teacher A used by an image item in a lesson open for the logged-in student Anna, whose first request returned 200 and the `ETag`, and a second student Boris of teacher A to whom the lesson is closed
- **WHEN** Anna requests the file with `If-None-Match` equal to that `ETag` after teacher A closes the lesson for her, then again after teacher A opens it, and then after teacher A edits the item to use another file F2; Boris requests the file throughout
- **THEN** after the close Anna's response is 404 `NOT_FOUND` with no `ETag` (not 304), after the reopen it is 304, after the edit it is 404 again, F2 gives Anna 404 before the edit and 200 after it (a lesson open for her now uses it), and every response to Boris is 404

#### Scenario: media-files/R3-S15 A student reads their own answer file with the safe headers, Range and ETag
- **GIVEN** a logged-in student Anna of teacher A with an answer file F of 3000 bytes (WebM, uploaded through R4) linked to her answer or not linked yet
- **WHEN** Anna requests `GET /api/media/{F}` with `Accept-Encoding: gzip`, with `Range: bytes=100-199`, with `If-None-Match` equal to its `ETag`, and with a non-matching `If-Match`
- **THEN** the first response is 200 with a body equal to the stored bytes and the same headers as R3-S1 (`Content-Type` "audio/webm", `nosniff`, the sandbox CSP, `Cache-Control` "private, no-cache", the quoted sha256 `ETag`, `Accept-Ranges`, no `Content-Encoding`, no file name), the second is 206 with the bytes 100 to 199 and `Content-Range` "bytes 100-199/3000", the third is 304 with an empty body and the same `ETag`, and the fourth is 412 with an empty body

#### Scenario: media-files/R3-S16 The teacher of the student listens, and loses access when the student is no longer theirs
- **GIVEN** a logged-in teacher A with the students Anna and Борис, an answer file F of Anna (WebM) and a second answer file G of Борис (MP4), the `ETag` of F from Anna's first response
- **WHEN** teacher A requests F and G, with `Range: bytes=0-99` and with `If-None-Match` equal to the `ETag`, and then teacher A removes Anna from their students and requests F again, also with the `If-None-Match`
- **THEN** the first requests are 200 (the whole file, `Content-Type` "audio/webm" and "audio/mp4"), 206 and 304 as for the student, and after the removal the response for F is 404 `NOT_FOUND` with no `ETag` (not 304), although `media_files.teacher_id` is still teacher A's, while G is still 200

#### Scenario: media-files/R3-S17 Nobody else reads an answer file, and no item link opens it
- **GIVEN** an answer file F of Anna (a student of teacher A, with a lesson open for her), another student Борис of teacher A and a student Вера of teacher B with lessons open for them, teacher B, an admin, a student of teacher A whose assignment was removed, a client with no session, and an `item_media` row linking F to an image item in the lesson open for Anna and Борис (written directly to the database, since items refuse it)
- **WHEN** Борис, Вера, teacher B, the admin and the removed student each request `GET /api/media/{F}` (also with `If-None-Match` of its `ETag`) and the client with no session requests it; and Anna requests a library file L of teacher A that no item references
- **THEN** every response from a logged-in client is 404 `NOT_FOUND` with no `errors` property, no `ETag`, none of the file's bytes or content type, and bodies equal apart from `instance` (also to the 404 of an unknown id), the one without a session is 401 `UNAUTHENTICATED`, and Anna's request for L is 404 too

#### Scenario: media-files/R3-S18 A removed student still reads their own answer file, their former teacher no longer does
- **GIVEN** a teacher A with a student Anna and her answer file F (WebM) that teacher A read once with a 200
- **WHEN** teacher A removes Anna from their students, and then Anna and teacher A each request `GET /api/media/{F}`
- **THEN** Anna's response is 200 with the whole file (she owns it until media-cleanup deletes it) and teacher A's is 404 `NOT_FOUND`, although `media_files.teacher_id` is still teacher A's

#### Scenario: media-files/R3-S19 A student moved to another teacher does not open their old answer files for the new teacher
- **GIVEN** teacher A with a student Anna and her answer file F (WebM, `teacher_id` of teacher A) that Anna read once (its `ETag` known), a teacher B, and a clock that has not passed the cleanup grace
- **WHEN** teacher A removes Anna from their students, teacher B adds Anna to theirs, and then teacher B, teacher A and Anna each request `GET /api/media/{F}` (teacher B also with `If-None-Match` equal to the `ETag`)
- **THEN** teacher B's response is 404 `NOT_FOUND` with no `errors` property, no `ETag`, none of the file's bytes or content type, and a body equal apart from `instance` to the 404 of an unknown id (not 304); teacher A's response is 404 too, Anna's is 200 with the whole file, and `media_files.teacher_id` is still teacher A's

#### Scenario: media-files/R3-S20 Another teacher reads the image and the audio of a shared course or lesson after a preview
- **GIVEN** teacher A with the course "English B1" with the lesson "Greetings" (an image item for an image F1 of 3000 bytes and an audio item for an MP3 F2 of 5000 bytes) and a course link, the lesson "Басни Крылова" in the course "Литература 9 класс" with an image item for F3 and a lesson link, and a logged-in teacher B who previewed both links (the lesson through the course link)
- **WHEN** teacher B requests `GET /api/media/{id}` of F1 with `Accept-Encoding: gzip` and with `If-None-Match` equal to its `ETag`, of F2 with `Range: bytes=100-199`, and of F3
- **THEN** F1's first response is 200 with a body equal to the stored bytes and the headers of R3-S1 (`Content-Type` "image/png", `nosniff`, the sandbox CSP, `Cache-Control` "private, no-cache", the quoted sha256 `ETag`, no `Content-Encoding`), the second is 304 with an empty body, F2's is 206 with the bytes 100 to 199 and `Content-Range` "bytes 100-199/5000", and F3's is 200

#### Scenario: media-files/R3-S21 A file outside the shared target, an answer file and an unreferenced file are not found
- **GIVEN** teacher A with a course link for "English B1" with the lesson "Greetings" and a lesson link for "Басни Крылова" in the course "Литература 9 класс", which also has the lesson "Загадки"; an image F1 used by "Greetings"; an image F4 used only by "Загадки" (a sibling of the linked lesson); an image F5 used only by a lesson of the course "Maths" of teacher A (no link); an unreferenced library file F6 of teacher A; an answer file F7 of a student of teacher A linked by an `item_media` row (written directly) to an image item of "Greetings"; a file F8 of a third teacher C linked by an `item_media` row (written directly, since item-image R2 refuses it) to another image item of "Greetings"; and a logged-in teacher B who previewed the two links
- **WHEN** teacher B requests F4, F5, F6, F7, F8 and an unknown id, each also with `If-None-Match` of its `ETag` where known
- **THEN** every response is 404 with code `NOT_FOUND` and no `errors` property, carries no `ETag`, contains none of the file's bytes or content type, is not 304, and all bodies are equal apart from `instance`, while F1 is still 200

#### Scenario: media-files/R3-S22 Without a preview, or in another or a new session, the file is not found
- **GIVEN** teacher A with a course link for "English B1" with an image item for F1, a logged-in teacher B who has not previewed the link, a logged-in teacher C who previewed it and then logs out and logs in again, a teacher D who posts the preview with an unknown token, and the `ETag` of F1 from teacher A
- **WHEN** teacher D posts the preview with the unknown token, teacher B requests F1, teacher C requests F1 from the new session, teacher D requests F1, and teacher C requests F1 from the first session that was ended by logout (with no session cookie)
- **THEN** the responses of B, C (new session) and D are 404 `NOT_FOUND` with no `ETag`, equal apart from `instance` to the 404 of an unknown id, and the last is 401 `UNAUTHENTICATED`

#### Scenario: media-files/R3-S23 A regenerated or disabled link, a deactivated owner or a deleted item ends the access at once
- **GIVEN** teacher A with a course link C1 for "English B1" with an image item for F1 (the `ETag` known to teacher B), a lesson link G1 for "Басни Крылова" with an image item for F3, a course link C2 of teacher D for a course with an image item for F9, and teacher B who previewed all three
- **WHEN** teacher B first requests F1, F3 and F9, then teacher A regenerates C1, teacher A disables G1, the admin deactivates teacher D, and after each step teacher B requests the affected file also with `If-None-Match` equal to its `ETag`; then teacher B previews the new link of C1 and requests F1 again, and teacher A edits the item so that it uses another file F10 and teacher B requests F1 and F10
- **THEN** before the steps F1, F3 and F9 are 200, after each step the response for F1, F3 and F9 is 404 `NOT_FOUND` with no `ETag` (not 304), after the new preview F1 is 200, after the edit F1 is 404 and F10 is 200

#### Scenario: media-files/R3-S24 A preview stores only the hash of the token, and only for a valid link
- **GIVEN** teacher A with a course link for "English B1" with the lesson "Greetings", and a logged-in teacher B and a logged-in teacher C
- **WHEN** teacher B posts the preview with the valid token and then the lesson endpoint with the valid token and a lesson not in the course, and teacher C posts the preview with an unknown token and with a blank token
- **THEN** teacher B's session, read from the session repository, holds `shareGrants` equal to exactly one entry, the SHA-256 hex of the token, and no attribute value contains the token; teacher C's session has no `shareGrants` attribute

#### Scenario: media-files/R3-S25 The session keeps at most 20 link hashes and a repeated preview moves a hash to the newest position
- **GIVEN** teacher A with 21 course links L1 to L21, each for a course with an image item for its own file F1 to F21, and a logged-in teacher B
- **WHEN** teacher B previews L1 to L21 in this order, and then requests F1 to F21; then, in a new session, teacher B previews L1 to L20, previews L1 again, previews L21, and requests F1 to F21
- **THEN** in the first session F1 is 404 `NOT_FOUND` and F2 to F21 are 200, and in the second session `shareGrants` holds 20 distinct hashes, F2 is 404, and F1 and F3 to F21 are 200

#### Scenario: media-files/R3-S26 An admin reads a library file that an item uses, with Range and ETag
- **GIVEN** teacher A with the course "English B1" with the lesson "Greetings" with an image item for a PNG F1 of 3000 bytes and an audio item for an MP3 F2 of 5000 bytes, a library file F3 of teacher B used by an item of teacher B's lesson "Падежи", and a logged-in admin
- **WHEN** the admin requests `GET /api/media/{id}` of F1 with `If-None-Match` equal to its `ETag`, of F1 without it, of F2 with `Range: bytes=100-199` and of F3
- **THEN** the first response is 304 with the `ETag` of F1 and `Cache-Control` "private, no-cache"; the second is 200 with a body equal to the stored bytes and the headers of R3-S1 (`Content-Type` "image/png", `nosniff`, the sandbox CSP, `Cache-Control` "private, no-cache", the quoted sha256 `ETag`, `Content-Disposition` "inline"); the third is 206 with the bytes 100 to 199, `Content-Range` "bytes 100-199/5000" and the safe headers; the fourth is 200 with the bytes of F3

#### Scenario: media-files/R3-S27 An admin does not read an answer file, an unused file or a file used only by another teacher's lesson
- **GIVEN** teacher A with a library file F4 that no item references (an upload), a student answer file F5 of a student of teacher A linked to an item, a library file F6 of teacher A that is referenced only by an item of teacher B's lesson "Падежи" (written directly to the database, since item-image R2 refuses it), a logged-in admin and a client with no session
- **WHEN** the admin requests F4, F5, F6 and an unknown id, each also with `If-None-Match` of its `ETag` where known, and the client with no session requests F4
- **THEN** every response to the admin is 404 with code `NOT_FOUND` and no `errors` property, carries no `ETag`, contains none of the file's bytes or content type, is not 304, and all those bodies are equal apart from `instance`, and the last response is 401 `UNAUTHENTICATED`

#### Scenario: media-files/R3-S28 An admin reads a file of a deactivated teacher
- **GIVEN** the deactivated teacher "Ольга Петрова" with the lesson "Басни Крылова" with an image item for a PNG F7 of 2000 bytes, and a logged-in admin
- **WHEN** the admin requests F7
- **THEN** the response is 200 with a body equal to the stored bytes and the headers of R3-S1

#### Scenario: media-files/R3-S29 A file used only by teacher-only items is not served to the student
- **GIVEN** a student with an open lesson that the student read, with an image F1 used only by a hidden item and an audio F2 used by a hidden and a visible item, and their `ETag`s
- **WHEN** the student requests F1 with and without `If-None-Match` and F2; the owning teacher and the admin request F1; then the teacher clears the flag and the student requests F1
- **THEN** F1 is the uniform 404 with no `ETag` (not 304), F2 is 200, the teacher and the admin get 200, and after clearing the student gets 200

#### Scenario: media-files/R3-S30 A share preview does not open files of teacher-only items
- **GIVEN** a lesson link and a course link to a lesson with an image used only by a hidden item and an image of a visible item, and teacher B who previewed them
- **WHEN** teacher B requests both files
- **THEN** the hidden item's file is the uniform 404 and the visible one's is 200

#### Scenario: media-files/R3-S31 Answer files are not affected by the flag
- **GIVEN** a student's voice answer file for an item that is then hidden
- **WHEN** the student and the teacher request the file
- **THEN** both get 200

### Requirement: R4 A student uploads an answer file, within a size limit and a quota of their own
`POST /api/student/media` (part `file`, CSRF header) SHALL store an answer file, 201 `{id, kind, contentType, sizeBytes}`. Checks in order: auth, role, CSRF, the student's teacher (none: 404), `Content-Length` over limit plus allowance (413), the bytes: WebM or MP4 (kind `audio`), valid JPEG, PNG or WebP (kind `image`), else 415; over 10 MB (413 `FILE_TOO_LARGE`); student quota 200 MB (409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes`); teacher answer cap (409, no `limitBytes`). Kept as uploaded.

#### Scenario: media-files/R4-S1 A student uploads a WebM and an MP4 recording and gets their ids
- **GIVEN** a logged-in student Anna of teacher A, a valid WebM of 800 bytes (the EBML header with DocType "webm", as Chrome records Opus) and small valid MP4 files with the major brands `M4A `, `isom`, `mp42` and `dash`
- **WHEN** Anna uploads each of them as the part `file`
- **THEN** every response is 201 with exactly the properties `id`, `kind` "audio", `contentType` and `sizeBytes`, the content type "audio/webm" for the WebM and "audio/mp4" for the MP4 files; there is one `media_files` row per upload with `student_id` of Anna, `teacher_id` of teacher A, the same kind, content type and size, the sha256 of the bytes, a `storage_key` for which the storage holds exactly the uploaded bytes (no conversion), and no `item_media` or `answer_media` row

#### Scenario: media-files/R4-S10 The WebM header is parsed element by element, not at a fixed offset
- **GIVEN** a logged-in student Anna of teacher A and four WebM files: one whose EBML header holds extra elements (EBMLVersion, EBMLReadVersion, EBMLMaxIDLength, EBMLMaxSizeLength) before the DocType so that the DocType "webm" starts at byte 40, one with the elements in another order, one with the DocType "webm" starting after the first 64 bytes, and one whose header length claims more bytes than the file holds
- **WHEN** Anna uploads each of them
- **THEN** the first two are 201 with `contentType` "audio/webm", the third and the fourth are 415 `UNSUPPORTED_FILE_TYPE` and nothing is stored for them

#### Scenario: media-files/R4-S11 A request announced as too large by its Content-Length is refused before its body is read
- **GIVEN** the test limits of R4-S5 (answer file 1000 bytes, allowance `teachdash.media.answer-upload-allowance-bytes` 100 in the test profile, so the threshold is 1100, below the multipart limit 2500; production allowance 65536), a logged-in student Anna of teacher A, and a chunked upload (no `Content-Length`) of a valid WebM of 1001 bytes
- **WHEN** a raw socket test sends the headers of a multipart upload by Anna with `Content-Length: 1101`, then another with `Content-Length: 2400`, then one with `Content-Length: 2400` and a partial body, each with no further bytes, and reads the response within a timeout; and Anna sends the chunked upload
- **THEN** each of the three raw responses is 413 `FILE_TOO_LARGE` with `limitBytes` 1000 and no `errors` property, received within the timeout while the body is still unsent; the chunked upload is 413 `FILE_TOO_LARGE` with `limitBytes` 1000 from the existing size check; nothing is stored in the storage or in `media_files` for any of them

#### Scenario: media-files/R4-S12 The teacher's answer cap counts the answer files of all their students, also removed ones, and not the library
- **GIVEN** the test limits of R4-S5 and a teacher answer cap of 4000 bytes (`teachdash.media.teacher-answer-quota-bytes`, production 5368709120), teacher A with the students Борис (answer files of 900 bytes) and Вера (none) and a removed student Anna whose answer files of 3000 bytes are not yet cleaned, a library of teacher A holding 4900 bytes, and a student Глеб of teacher B with answer files of 3000 bytes
- **WHEN** Вера uploads a valid WebM of 101 bytes and then one of 100 bytes, and then Борис uploads one of 100 bytes
- **THEN** the first response is 409 `MEDIA_QUOTA_EXCEEDED` with no `limitBytes` and no `errors` property and no number from the other students' usage, with no row and nothing stored; the second is 201 (the answer files of teacher A then hold exactly 4000 bytes: Anna's 3000, Борис's 900 and Вера's 100); the third is 409 of the same shape; the library files of teacher A and the files of teacher B's student do not count, and a student's own 409 at the student quota (R4-S6) still carries `limitBytes` 3000

#### Scenario: media-files/R4-S13 A Content-Length over the threshold is checked only after authentication, role, CSRF and the teacher lookup
- **GIVEN** the test limits of R4-S11, a logged-in student Anna of teacher A, a logged-in student Вера with no teacher, a logged-in teacher A, and a client with no session
- **WHEN** each of them sends the headers of a multipart upload to `POST /api/student/media` with `Content-Length: 2400` and no body (Anna also once without the CSRF header, the others with it), and a raw socket test reads each response within a timeout
- **THEN** the responses are 401 `UNAUTHENTICATED` for the client with no session, 403 `FORBIDDEN` for teacher A, 404 `NOT_FOUND` for Вера, 403 `CSRF_INVALID` for Anna without the header, and 413 `FILE_TOO_LARGE` with `limitBytes` 1000 only for Anna with the header; the first four are never 413; nothing is stored

#### Scenario: media-files/R4-S14 When the student quota and the teacher cap are both exceeded, the student quota answer is returned
- **GIVEN** the test limits of R4-S12, a logged-in student Anna of teacher A whose answer files hold 2950 bytes (student quota 3000), a student Борис of teacher A whose answer files hold 1000 bytes (so the answer files of teacher A hold 3950 bytes, cap 4000), and a valid WebM of 101 bytes
- **WHEN** Anna uploads the WebM
- **THEN** the response is 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` 3000 and no `errors` property (not the cap's answer without `limitBytes`), and nothing is stored

#### Scenario: media-files/R4-S15 An upload that brings the teacher's answer total to exactly the cap succeeds, one byte over is refused
- **GIVEN** the test limits of R4-S12, teacher A whose answer files hold 3899 bytes (a removed student Anna's 3000 and Борис's 899, not yet cleaned) and a student Вера of teacher A with no earlier files, and valid WebM files of 102, 101 and 100 bytes
- **WHEN** Вера uploads the file of 102 bytes, then the one of 101 bytes, then the one of 100 bytes
- **THEN** the first response is 409 `MEDIA_QUOTA_EXCEEDED` (the total would be 4001) with no `limitBytes` and no `errors` property and nothing stored; the second is 201 and the answer files of teacher A then hold exactly 4000 bytes; the third is 409 of the same shape as the first; the bounded overshoot under parallel uploads of different students is not tested (design Risks)

#### Scenario: media-files/R4-S2 Other types are refused, and the teacher upload rules stay as they are
- **GIVEN** a logged-in student Anna of teacher A, a logged-in teacher A, and these files: a GIF, an SVG image, an MP3, a WAV, an Ogg file, an HTML page declared as `audio/webm`, an EBML file with DocType "matroska", a WebM cut inside the header, a file starting with a truncated `ftyp` box of fewer than 12 bytes, a text file named "voice.webm", an MP4 file with the major brand `qt  `, one with `heic`, one with `avif` and one with `mif1`, plus a valid WebM and a valid MP4 with the brand `mp42`
- **WHEN** Anna uploads the first fourteen of them to `POST /api/student/media`, and teacher A uploads the valid WebM and the `mp42` MP4 to `POST /api/teacher/media`
- **THEN** each of Anna's responses is 415 `UNSUPPORTED_FILE_TYPE` with no `errors` property and nothing is stored, and each of teacher A's responses is 415 too (media-files R1 and R1-S4 are unchanged: an audio answer file type is not a library type)

#### Scenario: media-files/R4-S3 A missing file, a malformed request, a wrong role, a deactivated student and a missing CSRF header are refused
- **GIVEN** a valid WebM, a logged-in student Anna of teacher A, a logged-in teacher A, a logged-in admin, a student who logged in and is then deactivated, and a client with no session
- **WHEN** Anna sends a multipart upload with no part `file`, one with the part `file` of zero bytes, one with a JSON body, one with an empty non-multipart body, one with `Content-Type: multipart/form-data` and no boundary, and one without the CSRF header, the client with no session, teacher A, the admin and the deactivated student upload the WebM to `POST /api/student/media`, and Anna uploads the WebM to `POST /api/teacher/media`
- **THEN** the responses are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "file", code: "REQUIRED"}]` (four times), 400 `MALFORMED_REQUEST` with no `errors` property, 403 `CSRF_INVALID`, 401 `UNAUTHENTICATED`, 403 `FORBIDDEN`, 403 `FORBIDDEN`, 401 `UNAUTHENTICATED` and, for Anna on the teacher endpoint, 403 `FORBIDDEN`, and nothing is stored

#### Scenario: media-files/R4-S4 A student with no teacher gets 404 before anything is read or stored
- **GIVEN** the test limits of R4-S5, a logged-in student Вера with no `teacher_students` row (removed by her teacher), a valid WebM, an HTML page, a valid WebM of 1500 bytes (above the answer limit of 1000, below the multipart limit of 2500) and a valid WebM of 2600 bytes (above the multipart limit)
- **WHEN** Вера uploads each of them
- **THEN** every response is 404 `NOT_FOUND` with no `errors` property (not 415 and not 413), and no row, stored file or temp file exists

#### Scenario: media-files/R4-S5 An answer file at the limit is accepted, one byte over is rejected with the limit, also over the multipart limit, where the path decides the limit reported
- **GIVEN** the test profile limits of design D7 (answer file 1000 bytes, student quota 3000, multipart 2500, library audio limit 2000, teacher quota 5000), a logged-in student Anna of teacher A, a logged-in teacher A, and valid WebM files of 1000, 1001 and 2600 bytes and a valid PNG (header first) padded to 2600 bytes
- **WHEN** Anna uploads each WebM to the running server, and teacher A uploads the padded PNG to `POST /api/teacher/media`
- **THEN** the first response is 201 with `sizeBytes` 1000, the second and the third are 413 `FILE_TOO_LARGE` with `limitBytes` 1000 (the third is over the multipart limit, and still reports the answer limit of the student path) and no `errors` property, only the first file is stored, the teacher's response is 413 with `limitBytes` 2000 as in R2-S3, and the production values of the properties are 10485760 and 209715200

#### Scenario: media-files/R4-S6 The quota counts the student's own answer files only, and reaching it exactly is accepted
- **GIVEN** the test limits of R4-S5, a logged-in student Anna whose answer files hold 2900 bytes (one of 500 bytes uploaded and never submitted among them), a student Борис of teacher B with 3000 bytes, and teacher A whose library holds 4900 bytes
- **WHEN** Anna uploads a valid WebM of 101 bytes and then one of 100 bytes, and then Борис uploads a valid WebM of 100 bytes
- **THEN** the first response is 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` 3000 and no `errors` property, with no row and nothing stored, the second is 201 and Anna's answer files then hold exactly 3000 bytes (the never-submitted file counts until media-cleanup deletes it), the third is 409 (the quota of Борис is his own); teacher A's library usage stays 4900 (limits `usedBytes` 4900) and a later library upload of a valid PNG of 100 bytes by teacher A is 201, so the answer files count neither in the teacher's quota nor in each other's

#### Scenario: media-files/R4-S7 Parallel uploads of one student cannot exceed the quota
- **GIVEN** the test limits of R4-S5, a logged-in student Anna whose answer files hold 2750 bytes, and 6 valid WebM files of 100 bytes
- **WHEN** Anna uploads the 6 files in parallel (`support/Parallel`)
- **THEN** exactly 2 responses are 201, the other 4 are 409 `MEDIA_QUOTA_EXCEEDED`, none is 500, Anna's answer files hold 2950 bytes, nothing is written to storage or `media_files` for a rejected upload, and the storage holds exactly 2 new files

#### Scenario: media-files/R4-S8 An answer file belongs to the student's teacher and is invisible to the teacher's library and to items
- **GIVEN** a student Anna of teacher A and a student Вера of teacher B, each with an uploaded answer file (F and H), teacher A with a library audio file L and the `item-audio` and `item-image` types
- **WHEN** teacher A adds an audio item with the `mediaId` F, an audio item with H, and an image item with F, and teacher A requests `GET /api/teacher/media/limits`
- **THEN** the item responses are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "payload.mediaId", code: "INVALID_FORMAT"}]` (as for an unknown file), no `item_media` row exists, `F` has `teacher_id` of teacher A and `H` of teacher B, and the limits show `usedBytes` of the library only (L)

#### Scenario: media-files/R4-S9 Deleting a student's user row removes the rows of their answer files after the assignment has ended
- **GIVEN** a student Anna of teacher A with two answer files, one linked by her answer to a voice-recording item, and a student Борис with one linked answer file
- **WHEN** teacher A removes Anna from their students (which ends her assignments and deletes her answers and links), and then Anna's user row is deleted in the database
- **THEN** after the first step Anna's answers and `answer_media` row are gone and her two `media_files` rows stay; the delete of the user row succeeds, Anna's `media_files` rows are gone by cascade, Борис's rows and link stay, and the bytes of Anna's files stay in the storage (removed later by media-cleanup R2)

#### Scenario: media-files/R4-S16 A student uploads a JPEG, a PNG and a WebP photo and gets their ids, the bytes are kept as uploaded
- **GIVEN** a logged-in student Anna of teacher A, a JPEG of 900 bytes with an EXIF block (a GPS tag) in its first bytes, a PNG of 700 bytes and a WebP of 600 bytes (`RIFF`, `WEBP`, a `VP8 ` chunk with its header), each with a header the parser reads (the EXIF block comes before the SOF0 segment of the JPEG) and padded to its size after the header, and the test limits of R4-S5
- **WHEN** Anna uploads each of them as the part `file` to `POST /api/student/media`
- **THEN** every response is 201 with exactly the properties `id`, `kind` "image", `contentType` ("image/jpeg", "image/png", "image/webp") and `sizeBytes`; there is one `media_files` row per upload with `student_id` of Anna, `teacher_id` of teacher A, the sha256 of the bytes and a `storage_key` for which the storage holds exactly the uploaded bytes (the EXIF block is still in the JPEG), and no `item_media` or `answer_media` row; Anna's answer files hold 2200 bytes

#### Scenario: media-files/R4-S17 A photo follows the answer limit and the quota, a near miss is refused, and the library keeps its own limits
- **GIVEN** the test limits of R4-S5 (answer file 1000, student quota 3000), a logged-in student Anna whose answer files hold 1900 bytes, a logged-in teacher A, valid PNG files of 1000 and 1001 bytes, valid JPEG files of 600 and 100 bytes (each with a SOF0 segment, padded after it), a PNG of 1000 bytes for the library, a GIF, an HTML page declared as `image/jpeg`, a text file named "photo.jpg" and a JPEG cut after 2 bytes
- **WHEN** Anna uploads the PNG of 1000 bytes, the PNG of 1001 bytes, the JPEG of 600 bytes, the JPEG of 100 bytes, the GIF, the HTML page, the text file and the cut JPEG, and teacher A uploads the library PNG of 1000 bytes to `POST /api/teacher/media`
- **THEN** the responses for Anna are 201 `image` (the PNG of 1000 bytes, Anna now holds 2900), 413 `FILE_TOO_LARGE` with `limitBytes` 1000 and no `errors` property, 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` 3000, 201 `image` (Anna now holds exactly 3000), and 415 `UNSUPPORTED_FILE_TYPE` for the GIF, the HTML page, the text file and the cut JPEG; only the two accepted files are stored for Anna; teacher A's response is 201, its row has no `student_id`, the limits show `usedBytes` 1000 for the library, and Anna's answer files still hold 3000 bytes

#### Scenario: media-files/R4-S18 A photo with an unreadable header is refused like any unknown type, and nothing is stored or counted
- **GIVEN** the test limits of R4-S5, a logged-in student Anna of teacher A whose answer files hold 100 bytes, and these files: 3 bytes `FF D8 FF`, a JPEG with markers but no SOFn segment, a JPEG whose SOFn gives height 0, a PNG with the signature and no complete IHDR chunk, a WebP with `RIFF`, `WEBP` and a VP8L chunk header but no VP8L header bytes, plus a JPEG with an EXIF block before its SOFn, a PNG and a WebP whose headers parse
- **WHEN** Anna uploads each of them to `POST /api/student/media`
- **THEN** the first five responses are 415 `UNSUPPORTED_FILE_TYPE` with no `errors` property, bodies equal apart from `instance` and equal to the body for a GIF, nothing is stored, no row exists and Anna's answer files still hold 100 bytes plus only the three valid files; the three valid files are 201 `image`

#### Scenario: media-files/R4-S19 A bad GIF and a bad JPEG on the student path get the same 415 as an unknown type
- **GIVEN** the test limits of R4-S5, a logged-in student Anna of teacher A, and these files: a GIF with `GIF89a` and a logical screen of width 0 and height 0, a GIF cut after `GIF89a`, a GIF with a valid header (GIF is not an answer type), a JPEG whose SOFn gives width 0, a JPEG with a second SOI before its SOFn, an HTML page declared as `image/jpeg`
- **WHEN** Anna uploads each of them to `POST /api/student/media`
- **THEN** every response is 415 `UNSUPPORTED_FILE_TYPE` with no `errors` property and a body equal apart from `instance` to the body for the HTML page, nothing is stored, no row exists and Anna's answer files hold the same bytes as before

#### Scenario: media-files/R4-S20 A student uploads progressive, arithmetic-coded and EXIF-thumbnail JPEGs and each kind of WebP
- **GIVEN** the test limits of R4-S5 and a logged-in student Anna of teacher A with these valid files: a progressive JPEG (SOF2), a JPEG with a DHT and a DAC segment before its SOFn, a JPEG whose EXIF APP1 holds a thumbnail with its own SOFn of width 0 before the real SOFn, and a WebP of each of the chunk headers `VP8 `, `VP8L` and `VP8X`
- **WHEN** Anna uploads each of them to `POST /api/student/media`
- **THEN** every response is 201 with kind "image" and the content type "image/jpeg" or "image/webp", one `media_files` row per file with `student_id` of Anna and the storage holding exactly the uploaded bytes

#### Scenario: media-files/R4-S21 The bytes check comes before the size check, and an early Content-Length 413 still comes first
- **GIVEN** the test limits and the threshold of R4-S11 (answer file 1000 bytes, threshold 1100), a logged-in student Anna of teacher A, a JPEG of 1001 bytes with a valid header, a JPEG of 1001 bytes with `FF D8 FF` and no SOFn, and a GIF of 1001 bytes, each sent chunked (no `Content-Length`, as in R4-S11)
- **WHEN** Anna uploads the three files chunked, and a raw socket test sends the headers of a multipart upload by Anna with `Content-Length: 1101` and no body, as in R4-S11
- **THEN** the valid JPEG is 413 `FILE_TOO_LARGE` with `limitBytes` 1000, the bad JPEG and the GIF are 415 `UNSUPPORTED_FILE_TYPE` (not 413, although over the answer limit), the raw upload with `Content-Length: 1101` is 413 `FILE_TOO_LARGE` before its body is read, and nothing is stored for any of them

#### Scenario: media-files/R4-S22 A student uploads a JPEG with stray bytes between two segments
- **GIVEN** the test limits of R4-S5, a logged-in student Anna of teacher A, and the first JPEG of R1-S17 (the bytes `00 11 22 33` between the APP0 segment and the SOF0)
- **WHEN** Anna uploads it to `POST /api/student/media`
- **THEN** the response is 201 with kind "image" and content type "image/jpeg", there is one `media_files` row with `student_id` of Anna and the storage holds exactly the uploaded bytes
