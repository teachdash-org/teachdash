## MODIFIED Requirements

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
