## ADDED Requirements

### Requirement: R33 An import keeps the name of its file
Upload, list and import responses SHALL give `fileName` (string or null): the part's `filename`, `filename*` or encoded word; `%22`, `%0D`, `%0A` decoded; the text after the last `/` or `\`; no controls, U+2028, U+2029, lone surrogates; NFC; trimmed; at most 200 code points, extension kept. Only white space and format characters: null, as on old imports. In a part header of at most 8 KB a name refuses no upload unless undecodable (400 `MALFORMED_REQUEST`). No log, error or storage key holds it.

#### Scenario: content-import/R33-S1 The upload, the list and the single import give the file name
- **GIVEN** a logged-in teacher A and a valid PNG
- **WHEN** teacher A uploads it with the file name "lesson 3.png", lists the imports and reads the import
- **THEN** the upload answers 201, and its response, the list item and the single import each have `fileName` "lesson 3.png"

#### Scenario: content-import/R33-S2 Cyrillic, emoji and right-to-left names are kept exactly
- **GIVEN** a logged-in teacher A and the names "Урок 3, стр. 42.png", "👩‍🏫 lesson.png" (U+1F469 U+200D U+1F3EB), "שיעור" U+200F " 3.png" and "درس 3.png"
- **WHEN** teacher A uploads a valid PNG under each name, as raw UTF-8 bytes
- **THEN** each response is 201 with `fileName` equal to the sent name, code point for code point, the U+200D and the U+200F included

#### Scenario: content-import/R33-S3 A decomposed letter is composed
- **GIVEN** a logged-in teacher A and the name "Мои" U+0306 ".png" (U+0438 followed by U+0306, as a browser on a Mac sends "й")
- **WHEN** teacher A uploads a valid PNG under it
- **THEN** `fileName` is "Мой.png" with the single code point U+0439

#### Scenario: content-import/R33-S4 Only the text after the last slash or backslash is the name
- **GIVEN** a logged-in teacher A and the names `../../x.pdf`, `..\..\x.pdf`, `C:\dir\x.pdf`, `a/b\c.png`, `<b>x</b>.png` and `units/`
- **WHEN** teacher A uploads a valid PNG under each name, as raw UTF-8 bytes
- **THEN** each response is 201, with `fileName` `x.pdf`, `x.pdf`, `x.pdf`, `c.png`, `b>.png` and null

#### Scenario: content-import/R33-S5 HTML in a name is stored and returned as text
- **GIVEN** a logged-in teacher A and the name `<img src=x onerror=alert(1)>&amp;.png`
- **WHEN** teacher A uploads a valid PNG under it and reads the import
- **THEN** both responses have `fileName` exactly equal to the sent name, nothing escaped or removed

#### Scenario: content-import/R33-S6 Control characters and line separators are removed and white space at the ends is trimmed
- **GIVEN** a logged-in teacher A and two names: "a" TAB "b" U+0001 "c" U+007F "d" U+0085 "e" U+2028 "f" U+2029 "g.png", and U+00A0 U+3000 " my lesson.png" U+00A0 " "
- **WHEN** teacher A uploads a valid PNG under each name, as raw UTF-8 bytes
- **THEN** `fileName` is "abcdefg.png" and "my lesson.png", the inner space kept

#### Scenario: content-import/R33-S7 Only the browser escapes of the quote, CR and LF are decoded, once
- **GIVEN** a logged-in teacher A and the names `a %221%22.png`, `a%0D%0Ab.png`, `a%%0D22.png` and `100%20 %2522 %0a.png`
- **WHEN** teacher A uploads a valid PNG under each name, as raw UTF-8 bytes
- **THEN** `fileName` is `a "1".png`, `ab.png`, `a%22.png` and, unchanged, `100%20 %2522 %0a.png`

#### Scenario: content-import/R33-S8 A name of only white space and format characters is null
- **GIVEN** a logged-in teacher A and the names "" (empty), three spaces, U+00A0, U+200B U+200F (format characters only), TAB U+0001, U+200F, a space, U+200F (white space between format characters) and U+3164 (neither white space nor a format character, though it shows nothing)
- **WHEN** teacher A uploads a valid PNG under each name, as raw UTF-8 bytes
- **THEN** each response is 201 with the property `fileName` present and null, except the last, whose `fileName` is U+3164 as sent, and the import is stored

#### Scenario: content-import/R33-S9 A long name is cut to 200 code points with the extension kept
- **GIVEN** a logged-in teacher A and these names, where `а` is Cyrillic and the extension is the last `.` with 1 to 10 letters or digits after it: `а`×196 ".pdf" (200 code points); `а`×197 ".pdf" (201); "a"×195 U+1F600 "bbb.png"; "a"×195 " bbbb.png"; "a"×195 U+0438 U+0306 ".png" (201 code points as sent, 200 once composed)
- **WHEN** teacher A uploads a valid PNG under each name, as raw UTF-8 bytes
- **THEN** `fileName` is, in order: `а`×196 ".pdf" unchanged; `а`×196 ".pdf"; "a"×195 U+1F600 ".png" (200 code points, the emoji whole); "a"×195 ".png" (the space at the end of the cut base dropped); "a"×195 U+0439 ".png", not cut

#### Scenario: content-import/R33-S10 A long name with a long or no extension is cut plainly
- **GIVEN** a logged-in teacher A and the names "a"×200 ".abcdefghij" (10 after the dot), "a"×200 ".abcdefghijk" (11), "a"×200 ".ab-c", "b"×201, "b"×199 " c" and U+200B×200 "a"
- **WHEN** teacher A uploads a valid PNG under each name, as raw UTF-8 bytes
- **THEN** `fileName` is, in order: "a"×189 ".abcdefghij"; "a"×200; "a"×200; "b"×200; "b"×199 (trimmed again after the cut); null (the cut leaves only format characters); no `…` is added

#### Scenario: content-import/R33-S11 A long name in a part header of at most 8 KB does not refuse the upload
- **GIVEN** a logged-in teacher A and the names `я`×300 ".png" and `я`×3800 ".png" (7600 bytes of UTF-8)
- **WHEN** teacher A uploads a valid PNG under each to the running server over a real port
- **THEN** each response is 201, not 413, with `fileName` `я`×196 ".png"

#### Scenario: content-import/R33-S12 A part header above 8 KB is refused as too large and stores nothing
- **GIVEN** a logged-in teacher A and the name `я`×4200 ".png" (8400 bytes of UTF-8)
- **WHEN** teacher A uploads a valid PNG under it over a real port, in a request within every other size limit
- **THEN** the response is 413 `FILE_TOO_LARGE` with the `limitBytes` of the largest import limit and no `errors`, and there is no `import_files` or `import_pages` row, no stored file and no temp file

#### Scenario: content-import/R33-S13 A malformed file name header is refused and stores nothing
- **GIVEN** a logged-in teacher A and a valid PNG
- **WHEN** teacher A sends it with a NUL byte in `filename`, then with `filename*=windows-1251''x.png`, then with the plain `filename` `=?x-unknown?Q?a?=` (an encoded word with an unknown charset), then as the part `file` with no `filename` at all
- **THEN** the first three responses are 400 `MALFORMED_REQUEST`, the fourth is 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "file", code: "REQUIRED"}]`, and there is no `import_files` row, no stored file and no temp file

#### Scenario: content-import/R33-S14 Two files with one name are two imports with that name
- **GIVEN** a logged-in teacher A and two different valid PNG files
- **WHEN** teacher A uploads both with the file name "lesson.png" and lists the imports
- **THEN** both responses are 201 with different ids, and the list has both items with `fileName` "lesson.png"

#### Scenario: content-import/R33-S15 An import from before the change has no name
- **GIVEN** a logged-in teacher A with an import whose `import_files` row was stored with no `file_name`
- **WHEN** teacher A lists the imports and reads the import
- **THEN** the list item and the single import each have the property `fileName` present and null

#### Scenario: content-import/R33-S16 The name is in no log line, error body or storage key
- **GIVEN** a logged-in teacher A, the log output being captured, and names that all hold the word `zqxname`
- **WHEN** teacher A uploads a valid PNG (accepted), an HTML page, a PNG of 1001 bytes and a PNG with a NUL byte in the name, then lists the imports and reads the accepted one
- **THEN** the first response is 201 with `fileName` holding `zqxname`, the others are 415, 413 and 400; no captured log line and no error body holds `zqxname`, the `storage_key` does not hold it, and the text form of the server's import record that carries the name does not hold it

#### Scenario: content-import/R33-S17 A lone surrogate is removed
- **GIVEN** the file name "a" U+D800 "b.png", which no upload over HTTP can carry
- **WHEN** it is cleaned as at an upload
- **THEN** the name is "ab.png"

#### Scenario: content-import/R33-S18 A `filename*` or an encoded word is decoded and cleaned like a plain name
- **GIVEN** a logged-in teacher A, a part with `filename="plain.png"; filename*=UTF-8''..%2F%D0%A3%D1%80%D0%BE%D0%BA%2522%01.png`, and a part whose `filename` is the encoded word `=?UTF-8?B?YS/Qo9GA0L7QuiAzLnBuZw==?=` ("a/Урок 3.png")
- **WHEN** teacher A uploads a valid PNG in each
- **THEN** each response is 201, with `fileName` `Урок".png` (from `filename*`, not "plain.png") and "Урок 3.png"

## MODIFIED Requirements

### Requirement: R1 A teacher uploads a page image for import, within size and quota limits
`POST /api/teacher/imports` (teacher, CSRF) SHALL store one JPEG, PNG or PDF (`%PDF-` in the first 1024 bytes), not as media, and return 201. Order: file (400 `VALIDATION_FAILED`), type and `max-pixels` (415 `UNSUPPORTED_FILE_TYPE`), size 10 MB, PDF 30 MB (413 `FILE_TOO_LARGE`, `limitBytes`), quota 200 MB or 100 imports (409 `IMPORT_QUOTA_EXCEEDED`, `limitBytes`, `maxImports`). At a limit passes. A deactivated teacher is refused; media and students see none; logs hold no name, key or bytes.

#### Scenario: content-import/R1-S1 A teacher uploads a JPEG and gets its id
- **GIVEN** a logged-in teacher A and a valid JPEG of 800 bytes that is 20 pixels wide and 10 high
- **WHEN** teacher A uploads it as the part `file` with the file name "page.jpg"
- **THEN** the response is 201 with exactly the properties `id`, `contentType` "image/jpeg", `sizeBytes` 800, `status` "ready", `pageCount` 1, `createdAt`, `expiresAt` and `fileName` "page.jpg", and there is one `import_files` row with that id, `teacher_id` of teacher A, the same content type and size, the sha256 of the bytes, status "ready" and a `storage_key` for which the import storage holds exactly the uploaded bytes, and one `import_pages` row with `n` 1, width 20, height 10, the same `storage_key` and size 800

#### Scenario: content-import/R1-S2 A PNG is accepted and the stored bytes are not changed
- **GIVEN** a logged-in teacher A and a valid PNG of 600 bytes whose bytes carry an EXIF-style orientation marker in a chunk
- **WHEN** teacher A uploads it
- **THEN** the response is 201 with `contentType` "image/png" and `sizeBytes` 600, the stored bytes are equal to the uploaded bytes, and the page width and height are those of the stored pixels (the orientation marker is ignored)

#### Scenario: content-import/R1-S3 The type comes from the bytes, not from the name or the header
- **GIVEN** a logged-in teacher A, a valid PNG, and an HTML page
- **WHEN** teacher A uploads the PNG with the file name "scan.pdf" and the part header `Content-Type: application/pdf`, and the HTML page with the file name "page.png" and the part header `Content-Type: image/png`
- **THEN** the first response is 201 with `contentType` "image/png", the second is 415 with code `UNSUPPORTED_FILE_TYPE` and no `errors` property, and only the PNG is stored

#### Scenario: content-import/R1-S4 WebP, GIF and other types are refused and nothing is stored
- **GIVEN** a logged-in teacher A and these non-empty files, each declared as `image/png`: a valid WebP, a valid GIF, an MP3, an M4A, bytes whose `%PDF-` starts at offset 1020, an SVG, a text file with a JPEG file name, the first 3 bytes of a PNG signature and bytes starting with `FF FF`
- **WHEN** teacher A uploads each of them
- **THEN** each response is 415 with code `UNSUPPORTED_FILE_TYPE` and no `errors` property, and no `import_files` row exists, the import storage holds no stored file and no temp file, and the limits show `usedBytes` 0

#### Scenario: content-import/R1-S5 A missing or empty file part is a validation error
- **GIVEN** a logged-in teacher A
- **WHEN** teacher A sends a multipart upload with no part `file`, and one with the part `file` of zero bytes
- **THEN** both responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "file", code: "REQUIRED"}]`, and nothing is stored

#### Scenario: content-import/R1-S6 The key and the rows hold no upload name or teacher id, and the name is not returned
- **GIVEN** a logged-in teacher A and a valid PNG
- **WHEN** teacher A uploads it with the file name "Страница учебника, стр. 42.png"
- **THEN** the response is 201 with `fileName` "Страница учебника, стр. 42.png", the column `file_name` of the `import_files` row holds that name, the `storage_key` matches `^[0-9a-f]{2}/[0-9a-f]{2}/[0-9a-f-]{36}$` with its first two directories equal to the first four characters of the uuid after them, it contains neither the id of teacher A nor the returned `id`, and no other text column of the `import_files` or `import_pages` row, nor the `storage_key`, holds "Страница" or "42.png"

#### Scenario: content-import/R1-S7 Only a teacher with the CSRF header can upload
- **GIVEN** a valid PNG, a logged-in admin, a logged-in student, a logged-in teacher A, and a client with no session
- **WHEN** the client with no session, the admin and the student upload it, and teacher A uploads it without the CSRF header
- **THEN** the responses are 401 `UNAUTHENTICATED`, 403 `FORBIDDEN`, 403 `FORBIDDEN` and 403 `CSRF_INVALID`, and nothing is stored

#### Scenario: content-import/R1-S8 A deactivated teacher can neither upload nor read imports
- **GIVEN** a teacher A with a stored import, who logged in and is then deactivated, and a valid PNG
- **WHEN** teacher A uploads the PNG, lists the imports, requests the import, its page image and `GET /api/teacher/imports/limits`
- **THEN** all five responses are 401 with code `UNAUTHENTICATED`, and nothing is stored

#### Scenario: content-import/R1-S9 The pixel count is capped from the header, and a larger image is refused
- **GIVEN** the test profile `max-pixels` of 10000, a logged-in teacher A, a valid PNG of 100 by 100 pixels, a valid JPEG of 101 by 100 pixels, a valid PNG whose header declares 60000 by 60000 pixels with almost no pixel data, and a valid JPEG of 200 by 50 pixels
- **WHEN** teacher A uploads each of them
- **THEN** the 100 by 100 PNG and the 200 by 50 JPEG are 201 (exactly the cap is accepted), the other two are 415 `UNSUPPORTED_FILE_TYPE` with no `errors` property and the same body as for an unknown type (apart from `instance`), nothing is stored for them, and no response is 500; the reader reads the header only, shown by a spy on the image reader that records no pixel decode (`read`) call, or by the 60000 by 60000 PNG being answered without a pixel buffer

#### Scenario: content-import/R1-S10 An image with an unreadable header, or one the image reader cannot read, is refused like any unknown type
- **GIVEN** a logged-in teacher A and these files, each declared as `image/jpeg`: 3 bytes `FF D8 FF`, a JPEG with markers but no SOFn segment before the end of the file, a JPEG whose SOFn gives width 0, a PNG with the signature and no complete IHDR chunk, a PNG whose IHDR gives height 0, and a PNG whose IHDR is valid but whose bytes the image reader throws on, plus a valid JPEG and a valid PNG
- **WHEN** teacher A uploads each of them
- **THEN** the first six responses are 415 `UNSUPPORTED_FILE_TYPE` with no `errors` property (none is 500), nothing is stored and no row exists for them, `usedBytes` stays 0 after them; the two valid files are 201

#### Scenario: content-import/R1-S11 A failed storage write leaves no row and no usage
- **GIVEN** a logged-in teacher A and an import storage whose put throws after some bytes
- **WHEN** teacher A uploads a valid PNG
- **THEN** the response is 500 with code `INTERNAL_ERROR` and no stack trace, no `import_files` or `import_pages` row exists, no stored file and no temp file remains, and `usedBytes` of teacher A is unchanged

#### Scenario: content-import/R1-S12 A failed row insert leaves no row and no bytes
- **GIVEN** a logged-in teacher A and a repository whose insert of the import rows throws
- **WHEN** teacher A uploads a valid PNG
- **THEN** the response is 500 with code `INTERNAL_ERROR` and no stack trace, no `import_files` or `import_pages` row exists and `usedBytes` of teacher A is unchanged, and the import storage holds no bytes for the upload

#### Scenario: content-import/R1-S13 Deleting a teacher removes the rows of their imports
- **GIVEN** teacher A with two imports and teacher B with one import, all stored
- **WHEN** teacher A is deleted in the database
- **THEN** the two `import_files` rows and their `import_pages` rows are gone by cascade, the rows of teacher B stay, and the bytes of all three imports stay in the import storage (removed later by the orphan sweep of R3)

#### Scenario: content-import/R1-S14 An import is not a library file and is invisible to the media library and to students
- **GIVEN** teacher A with a stored import I, one library file M, and a student of teacher A, an open lesson of teacher A that has an image item for M, and the media cleanup grace passed for all stored bytes
- **WHEN** teacher A reads `GET /api/teacher/media/limits`, the student requests `GET /api/media/{I}` and teacher A requests it, and a media cleanup run happens
- **THEN** no `media_files` or `item_media` row exists for I, the media `usedBytes` is the size of M only, both requests for `GET /api/media/{I}` are 404, the media cleanup run leaves the bytes of I in the import storage, and the import `usedBytes` is the size of I only

#### Scenario: content-import/R1-S15 An image exactly at the size limit is accepted, one byte over is rejected with the limit
- **GIVEN** the test profile limits of design D-7 (image 1000 bytes, multipart 2500, quota 5000, 3 imports), a logged-in teacher A, a valid PNG of exactly 1000 bytes and a valid PNG of 1001 bytes
- **WHEN** teacher A uploads each of them
- **THEN** the first response is 201 with `sizeBytes` 1000 and is stored, the second is 413 with code `FILE_TOO_LARGE`, `limitBytes` 1000 and no `errors` property, and for it no row, stored file or temp file exists and `usedBytes` is unchanged; the production value of the limit is 10485760

#### Scenario: content-import/R1-S16 A request over the multipart limit is 413 with the import limit, on the real server
- **GIVEN** a logged-in teacher A and a valid PNG padded to 2600 bytes
- **WHEN** teacher A uploads the file to the running server
- **THEN** the response is 413 with code `FILE_TOO_LARGE`, `limitBytes` 1500 (the largest import limit, that of a PDF in the test profile; not a media one) and no `errors` property, and no row, stored file or temp file exists

#### Scenario: content-import/R1-S17 An upload over the byte quota is a conflict, reaching it exactly is accepted
- **GIVEN** a logged-in teacher A whose imports hold 4900 bytes in 2 imports
- **WHEN** teacher A uploads a valid PNG of 101 bytes, and then a valid PNG of 100 bytes
- **THEN** the first response is 409 with code `IMPORT_QUOTA_EXCEEDED`, `limitBytes` 5000, `maxImports` 3 and no `errors` property, with no row for it, nothing stored and `usedBytes` still 4900, and the second is 201, after which `usedBytes` is exactly 5000

#### Scenario: content-import/R1-S18 An upload over the count limit is a conflict, whatever the size
- **GIVEN** a logged-in teacher A with 3 imports of 100 bytes each (the test limit of 3)
- **WHEN** teacher A uploads a valid PNG of 100 bytes
- **THEN** the response is 409 with code `IMPORT_QUOTA_EXCEEDED`, `limitBytes` 5000, `maxImports` 3 and no `errors` property, no row or stored file exists for it, and after teacher A deletes one import the same upload is 201

#### Scenario: content-import/R1-S19 The quota counts only the caller's own imports
- **GIVEN** teacher B whose imports hold 5000 bytes in 3 imports, and a logged-in teacher A with no imports
- **WHEN** teacher A uploads a valid PNG of 100 bytes
- **THEN** the response is 201, the usage of teacher B is still 5000 bytes and 3 imports, and that of teacher A is 100 bytes and 1 import

#### Scenario: content-import/R1-S20 Parallel uploads cannot exceed the quota
- **GIVEN** a logged-in teacher A whose imports hold 4750 bytes in 1 import, and 6 valid PNG files of 100 bytes
- **WHEN** teacher A uploads the 6 files in parallel (`support/Parallel`)
- **THEN** exactly 2 responses are 201, the other 4 are 409 `IMPORT_QUOTA_EXCEEDED`, none is 500, `usedBytes` is 4950, the bytes of every rejected upload are deleted before its 409 is sent, and the import storage holds exactly 2 new files; with the count limit alone (1 import of 100 bytes held, 6 parallel uploads of valid PNG files of 100 bytes, limit 3) exactly 2 are 201 and 4 are 409

#### Scenario: content-import/R1-S21 The checks run in the order type, size, quota, and an over-quota upload is rejected before any write
- **GIVEN** a logged-in teacher A whose imports hold 4950 bytes, and an import storage that records every write
- **WHEN** teacher A uploads an HTML page of 1500 bytes, then a valid PNG of 1001 bytes, then a valid PNG of 101 bytes
- **THEN** the first response is 415 `UNSUPPORTED_FILE_TYPE` (not 413), the second is 413 `FILE_TOO_LARGE` (not 409), the third is 409 `IMPORT_QUOTA_EXCEEDED`, and the storage received no write and holds no temp file

#### Scenario: content-import/R1-S22 The log of an upload and of a read holds ids, sizes and outcomes, no bytes, name, key or text
- **GIVEN** a logged-in teacher A, a valid PNG, and the log output being captured
- **WHEN** teacher A uploads the PNG with the file name "secret page.png", reads the import and its page image, and then uploads an HTML page
- **THEN** the captured log contains none of the file bytes (in hexadecimal or base64), the file name, the storage key or its uuid, and no line contains a `width` or `height` key or the form `20x10` (width x height of the uploaded image)

#### Scenario: content-import/R1-S23 A PDF is told by its first 1024 bytes, after the image signatures
- **GIVEN** a logged-in teacher A and, each under 1500 bytes: a file starting with `%PDF-`, one whose `%PDF-` starts at offset 1019, a GIF header followed by `%PDF-`, and a valid PNG that holds `%PDF-` near its start
- **WHEN** teacher A uploads each as `page.png` with part type `image/png`, deleting each import before the next upload
- **THEN** the first three are 201 with `contentType` "application/pdf" and `status` "processing", and the PNG is 201 with `contentType` "image/png" and `status` "ready"

#### Scenario: content-import/R1-S24 The size limit and the quota of a PDF are checked at the upload
- **GIVEN** the test profile PDF limit of 1500 bytes and quota of 5000, a logged-in teacher A, files starting with `%PDF-` of 1500 and 1501 bytes, and imports of teacher A that then hold 4000 bytes
- **WHEN** teacher A uploads the 1500 byte file and deletes that import, uploads the 1501 byte file, and then, holding 4000 bytes, the 1500 byte file again
- **THEN** the answers are 201 with `sizeBytes` 1500, 413 `FILE_TOO_LARGE` with `limitBytes` 1500, and 409 `IMPORT_QUOTA_EXCEEDED` with `limitBytes` 5000 and `maxImports` 3; the two refused uploads leave no row, no job and no stored or temp file; the production PDF limit is 31457280

### Requirement: R2 A teacher reads the list, the status and pages, the page image and the limits of their own imports
`GET /api/teacher/imports` (`page`, `size`; `q` ignored; not a list of list-paging R1), `GET .../{id}`, `GET .../{id}/pages/{n}/image` (stored bytes; `nosniff`, CSP sandbox, `no-store`; no `Range` or `ETag`) and `GET .../limits` SHALL answer only for the teacher's own imports. Another teacher's, an unknown or malformed id, a missing page, a page of an import not `ready`, or missing bytes (image) is 404; admin and student 403; no session 401. `expiresAt` is `createdAt` plus the retention.

#### Scenario: content-import/R2-S1 The list shows the teacher's own imports, newest first, in pages
- **GIVEN** a logged-in teacher A with 25 imports uploaded at different times (two of them at the same time), and teacher B with 3 imports
- **WHEN** teacher A lists the imports with `size` 10 and `page` 0, 1 and 2, and with no `page` and no `size`
- **THEN** the paged responses are 200 with 10, 10 and 5 items and `total` 25, the 25 items are all different, ordered by `createdAt` descending and then by `id`, none belongs to teacher B, the default response has 20 items and `total` 25, and each item has exactly the properties `id`, `contentType`, `sizeBytes`, `status`, `pageCount`, `createdAt`, `expiresAt` and `fileName`

#### Scenario: content-import/R2-S2 Paging parameters follow list-paging, and a search text is ignored
- **GIVEN** a logged-in teacher A with 2 imports
- **WHEN** teacher A lists the imports with `page` -1, `size` 0, `size` 101, `size` 1.5 and `page` abc, with `size` 100, with `page` 5, and with `q` "x"
- **THEN** the first five responses are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "page", code: "INVALID_FORMAT"}]`, `[{field: "size", code: "INVALID_FORMAT"}]`, `[{field: "size", code: "INVALID_FORMAT"}]`, `[{field: "size", code: "INVALID_TYPE"}]` and `[{field: "page", code: "INVALID_TYPE"}]`; `size` 100 is 200 with both imports; `page` 5 is 200 with empty `items` and `total` 2; `q` "x" is 200 with both imports

#### Scenario: content-import/R2-S3 An import is read with its status and its pages
- **GIVEN** a logged-in teacher A with an import of a 20 by 10 pixel JPEG whose stored file name is "lesson 3.jpg"
- **WHEN** teacher A requests `GET /api/teacher/imports/{id}`
- **THEN** the response is 200 with exactly `{id, status: "ready", pageCount: 1, pages: [{n: 1, width: 20, height: 10}], createdAt, expiresAt, fileName: "lesson 3.jpg"}` and no storage key, sha256 or teacher id

#### Scenario: content-import/R2-S4 The expiry is the creation time plus the retention in force at the read
- **GIVEN** an import created at a known time, the retention of 14 days, and then a run of the application with the retention of 2 days
- **WHEN** teacher A reads the import and the list with each retention
- **THEN** `expiresAt` is `createdAt` plus 14 days in the first case and plus 2 days in the second, in the detail and in the list alike

#### Scenario: content-import/R2-S5 The page image is the stored bytes with the safe headers
- **GIVEN** a logged-in teacher A with an import of a JPEG and another of a PNG, both stored, and the PNG uploaded with the part header `Content-Type: image/jpeg`
- **WHEN** teacher A requests `GET /api/teacher/imports/{id}/pages/1/image` of each, the first also with a `Range: bytes=0-9` header
- **THEN** each response is 200 with exactly the stored bytes, the `Content-Type` from the bytes ("image/jpeg" and "image/png"), `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox; default-src 'none'` and `Cache-Control: private, no-store`, with no `ETag`, and the request with the `Range` header is also 200 with the whole file

#### Scenario: content-import/R2-S6 An unknown or malformed id and a page that does not exist are 404
- **GIVEN** a logged-in teacher A who owns an import with one page
- **WHEN** teacher A requests the import and its page image with a random unknown uuid and with "not-a-uuid", the page image with `n` 2, 0, -1 and "x", and the import after it was deleted
- **THEN** each response is 404 with code `NOT_FOUND` and no `errors` property

#### Scenario: content-import/R2-S7 Another teacher's import is 404 on the list, the detail and the page image
- **GIVEN** an import I of teacher A with the file name "secret.png", and a logged-in teacher B with an import of their own
- **WHEN** teacher B requests `GET /api/teacher/imports/{I}` and its page image `pages/1/image`, and lists the imports
- **THEN** the first two responses are 404 with code `NOT_FOUND`, no `errors` property, no bytes, no content type and no file name of I, with bodies equal to those for an unknown id (apart from `instance`), and the list holds only the import of teacher B with `total` 1

#### Scenario: content-import/R2-S8 Only a teacher reads imports, and a student or an admin never does
- **GIVEN** an import I of teacher A, a client with no session, a logged-in admin and a logged-in student of teacher A
- **WHEN** each of them requests `GET /api/teacher/imports`, `GET /api/teacher/imports/{I}`, `GET /api/teacher/imports/{I}/pages/1/image` and `GET /api/teacher/imports/limits`
- **THEN** the responses of the client with no session are 401 `UNAUTHENTICATED`, those of the admin and the student are 403 `FORBIDDEN`, and none contains a byte or a property of I

#### Scenario: content-import/R2-S9 A teacher reads the limits and the usage
- **GIVEN** a logged-in teacher A with one PNG import of 1000 bytes and one JPEG import of 2000 bytes, and teacher B with one import of 500 bytes
- **WHEN** teacher A requests `GET /api/teacher/imports/limits`
- **THEN** the response is 200 with exactly `{"types": [{"contentType": "application/pdf", "maxBytes": 1500}, {"contentType": "image/jpeg", "maxBytes": 1000}, {"contentType": "image/png", "maxBytes": 1000}], "quotaBytes": 5000, "usedBytes": 3000, "maxImports": 3, "usedImports": 2, "retentionDays": 14}` (teacher B's import is not counted, and "limits" is not taken for an id); the production values are 31457280 for `application/pdf`, 10485760 for both image types, 209715200, 100 and 14

#### Scenario: content-import/R2-S10 An import whose bytes are missing from the storage is a 404 for the page image
- **GIVEN** a logged-in teacher A with an import whose row exists and whose bytes were removed from the import storage
- **WHEN** teacher A requests its page image, the import and the list
- **THEN** the page image is 404 `NOT_FOUND` without an exception or a stack trace, the import and the list are 200 and still show it

### Requirement: R4 A PDF is accepted and rendered by a job into page images
The upload of a PDF SHALL create a `processing` import and its job `import.render` in one transaction. The job SHALL store every page in order as a JPEG (quality 85) at `render-dpi` (150), long side at most `max-render-side` (2500), at most `max-pixels`, one render at a time in the whole database. Only then is the import `ready`, its PDF bytes deleted and only its pages counted in the quota. Until then `pageCount` is null, `pages` [], a crop or extraction 409 `IMPORT_NOT_READY`.

#### Scenario: content-import/R4-S1 A PDF upload answers processing and queues one job
- **GIVEN** a logged-in teacher A and a one-page PDF of N bytes, N at most 1500
- **WHEN** teacher A uploads it with the file name "page.pdf" and no job has run
- **THEN** the response is 201 with exactly `id`, `contentType` "application/pdf", `sizeBytes` N, `status` "processing", `pageCount` null, `createdAt`, `expiresAt` and `fileName` "page.pdf"; one `import_files` row is `processing` with the sha256 and a stored key holding exactly the PDF; there is no page row; one `queued` job `import.render` holds only the import id and its id is on the row; the list shows the same eight properties and `usedBytes` is N

#### Scenario: content-import/R4-S2 An upload that fails leaves no row, job or bytes
- **GIVEN** a logged-in teacher A and a repository whose insert of the import row throws
- **WHEN** teacher A uploads a PDF
- **THEN** the response is 500 `INTERNAL_ERROR`, and there is no `import_files` row, no job, no stored or temp file, and `usedBytes` is unchanged

#### Scenario: content-import/R4-S3 A two page PDF in English and Russian becomes two page images in order
- **GIVEN** `render-dpi` 150, a teacher A and a PDF whose page 1 is 144 by 72 pt with a red mark and an English sentence in black and whose page 2 is 72 by 144 pt with a blue mark and a Russian sentence in black
- **WHEN** teacher A uploads it and the job runs
- **THEN** the import is `ready` with `pageCount` 2 and `pages` `[{n: 1, width: 300, height: 150}, {n: 2, width: 150, height: 300}]`; each page image is an `image/jpeg` of that size, the first with red pixels and the second with blue ones, and each with dark pixels where its sentence lies, the Russian one too; `sizeBytes` and `usedBytes` are the sum of the two page sizes; the PDF bytes are gone, the row has no key, only the two page files are stored; the job is `done`

#### Scenario: content-import/R4-S4 The crop box and the rotation of a page are applied
- **GIVEN** `render-dpi` 150 and a PDF page of 288 by 216 pt with a crop box of 144 by 72 pt and a rotation of 90 degrees
- **WHEN** it is rendered
- **THEN** the page image is 150 by 300 pixels and shows only what lies inside the crop box

#### Scenario: content-import/R4-S5 A huge or thin page is capped by the long side and by the pixel count
- **GIVEN** PDF pages of 14400 by 14400 pt, of 14400 by 1 pt and of 200 by 200 pt
- **WHEN** the first two are rendered with `max-render-side` 2500 and `max-pixels` 40000000, and the third at 150 dpi with `max-pixels` 10000
- **THEN** the images are 2500 by 2500, 2500 by 1 and 100 by 100 pixels

#### Scenario: content-import/R4-S6 JBIG2 and JPEG 2000 pages are not blank
- **GIVEN** a PDF whose page 1 holds only a JBIG2 image with black areas and whose page 2 only a JPEG 2000 image with a coloured area
- **WHEN** it is rendered by the render process
- **THEN** both page images have the dark or coloured pixels at the places the source images have them

#### Scenario: content-import/R4-S7 The render process works from the packaged application jar
- **GIVEN** the built boot jar of the backend, the backend's child process renderer whose classpath value is that jar's path relative to the working directory, as in production, and a PDF with a text page, a JBIG2 page and a JPEG 2000 page
- **WHEN** that renderer renders it
- **THEN** it gives three page images, none of them blank

#### Scenario: content-import/R4-S8 A processing import shows its progress and no page
- **GIVEN** a logged-in teacher A, a course of A, a three-page PDF import whose render is held after the first page is stored, that page's file being larger than the PDF, and a provider that records its requests
- **WHEN** teacher A reads the list and the import, requests `pages/1/image`, and posts a crop and an extraction of page 1
- **THEN** the import has exactly `id`, `status` "processing", `pageCount` null, `pages` [], `pagesRendered` 1, `createdAt`, `expiresAt` and `fileName` null (the import was stored with no file name); the list item has `pageCount` null and no `pagesRendered`, and its `sizeBytes` and the limits' `usedBytes` are the size of the stored page; the image is 404 `NOT_FOUND`; the crop and the extraction are 409 `IMPORT_NOT_READY` with no `errors`; the provider got no request and no media file is stored; after the render is released the import is `ready` with `pageCount` 3 and has no `pagesRendered` or `failureCode`

#### Scenario: content-import/R4-S9 A blank page and harmless stray operators are accepted
- **GIVEN** a PDF of two pages, the first with no content and the second with text and a restore operator with nothing to restore
- **WHEN** it is rendered
- **THEN** both pages are images and the first is white

#### Scenario: content-import/R4-S10 Only one render runs at a time
- **GIVEN** two processing PDF imports of different teachers, two job workers, and a renderer that holds each render
- **WHEN** both workers take due jobs
- **THEN** one render runs and the other job stays `queued`; after the first ends, the second runs

#### Scenario: content-import/R4-S11 A run after a crash removes partial pages and gives the same result
- **GIVEN** a processing import of a two-page PDF whose job is `running` with an expired lease, with a page row and its bytes left by the dead run
- **WHEN** the job is claimed again and runs
- **THEN** the import is `ready` with 2 pages of the same sizes as an uninterrupted render, the bytes of the dead run are gone, only the two page files are stored, and the job is `done` with `attempts` 2

#### Scenario: content-import/R4-S12 The logs of a render hold ids, counts and outcomes only
- **GIVEN** log output captured, a PDF whose text, font name, image name and file name are marked words, and a second PDF with the same marks and a broken page
- **WHEN** both are uploaded and rendered
- **THEN** no line holds a marked word, a storage key or a library message, and one line per run names the import id, the attempt, the outcome, the page count and the time

#### Scenario: content-import/R4-S13 The render limits are read from configuration and a bad value stops the start
- **GIVEN** no render properties; then `teachdash.import.render.page-timeout` 5m with the default lease of `import.render`; then 0 as `max-pdf-pages`, `render-dpi`, `pdf-max-bytes` and `run-timeout` in turn, and `max-render-side` 31
- **WHEN** the application starts with each
- **THEN** with no property it starts with 40 pages, 150 dpi, side 2500, heap 768 MB, 2 minutes per page and 30 minutes per run; each other value stops the start with a message naming the property
