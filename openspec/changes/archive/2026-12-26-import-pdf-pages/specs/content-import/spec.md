# Spec Delta

## ADDED Requirements

### Requirement: R4 A PDF is accepted and rendered by a job into page images
The upload of a PDF SHALL create a `processing` import and its job `import.render` in one transaction. The job SHALL store every page in order as a JPEG (quality 85) at `render-dpi` (150), long side at most `max-render-side` (2500), at most `max-pixels`, one render at a time in the whole database. Only then is the import `ready`, its PDF bytes deleted and only its pages counted in the quota. Until then `pageCount` is null, `pages` [], a crop or extraction 409 `IMPORT_NOT_READY`.

#### Scenario: content-import/R4-S1 A PDF upload answers processing and queues one job
- **GIVEN** a logged-in teacher A and a one-page PDF of N bytes, N at most 1500
- **WHEN** teacher A uploads it and no job has run
- **THEN** the response is 201 with exactly `id`, `contentType` "application/pdf", `sizeBytes` N, `status` "processing", `pageCount` null, `createdAt` and `expiresAt`; one `import_files` row is `processing` with the sha256 and a stored key holding exactly the PDF; there is no page row; one `queued` job `import.render` holds only the import id and its id is on the row; the list shows the same seven properties and `usedBytes` is N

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
- **THEN** the import has exactly `id`, `status` "processing", `pageCount` null, `pages` [], `pagesRendered` 1, `createdAt` and `expiresAt`; the list item has `pageCount` null and no `pagesRendered`, and its `sizeBytes` and the limits' `usedBytes` are the size of the stored page; the image is 404 `NOT_FOUND`; the crop and the extraction are 409 `IMPORT_NOT_READY` with no `errors`; the provider got no request and no media file is stored; after the render is released the import is `ready` with `pageCount` 3 and has no `pagesRendered` or `failureCode`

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

### Requirement: R5 A render that fails or is stopped leaves nothing behind
A PDF that cannot be rendered whole SHALL end `failed` with a `failureCode`, keeping no page or byte and counting 0 quota bytes; a fault of the file or the quota is not retried. Time and memory SHALL be bounded. No import stays `processing` for ever. A deleted import stops its render and never comes back. Logs hold no page content, name or library message.

#### Scenario: content-import/R5-S1 An encrypted or unreadable PDF fails with its code
- **GIVEN** a logged-in teacher A and, one at a time: a PDF with a user password, a PDF with only an owner password, a PDF encrypted for a certificate, a text that starts with `%PDF-`, a PDF with no page and a PDF with a page box of no area
- **WHEN** each is uploaded and its job runs
- **THEN** the first three imports are `failed` with `failureCode` `PDF_ENCRYPTED` and the others with `PDF_UNREADABLE`; each has `pageCount` null, `pages` [], `sizeBytes` 0 and no `pagesRendered`; no page row and no stored file remain, `usedBytes` is 0 and `usedImports` counts it; the job is `failed` with `attempts` 1

#### Scenario: content-import/R5-S2 Exactly the page limit passes and one page more fails
- **GIVEN** `max-pdf-pages` 2, a PDF of 2 pages and a PDF of 3 pages
- **WHEN** both are uploaded and rendered
- **THEN** the first is `ready` with `pageCount` 2; the second is `failed` with `PDF_TOO_MANY_PAGES`, no page is rendered for it, and it holds no bytes

#### Scenario: content-import/R5-S3 A page that cannot be drawn fails the whole import
- **GIVEN** PDFs whose page 1 is good and whose page 2 has an image with an unknown filter, a JPEG 2000 image of garbage bytes, a missing image resource, or a content stream of more than 64 bytes that yields no operator
- **WHEN** each is uploaded and rendered
- **THEN** each import is `failed` with `PDF_UNREADABLE`, and nothing of page 1 remains

#### Scenario: content-import/R5-S4 A time limit kills the render process
- **GIVEN** a PDF of a form that draws itself twice, which never ends, rendered once with a page limit of 2 seconds and once with a run limit of 2 seconds
- **WHEN** its job runs
- **THEN** both times the import is `failed` with `PDF_UNREADABLE`, the job is `failed` with `attempts` 1, and no render process is left

#### Scenario: content-import/R5-S5 The memory limit kills the render process and not the backend
- **GIVEN** a render heap of 64 MB and a small PDF whose image needs more than that to decode
- **WHEN** its job runs
- **THEN** the import is `failed` with `PDF_UNREADABLE`, the job is `failed` with `attempts` 1, and the backend answers the next request

#### Scenario: content-import/R5-S6 Rendered pages that pass the quota fail the import
- **GIVEN** a teacher A whose other imports leave room for exactly the rendered pages of one PDF, and then for one byte less
- **WHEN** the PDF is rendered in each state
- **THEN** in the first it is `ready` with `usedBytes` equal to the quota; in the second it is `failed` with `IMPORT_QUOTA_EXCEEDED`, `usedBytes` is that of the other imports and no byte of it remains

#### Scenario: content-import/R5-S7 A page save waits for the teacher and counts what was taken meanwhile
- **GIVEN** a running render about to save a page, and another database session that holds the teacher's user row and adds an import that fills the quota, as a parallel upload does
- **WHEN** the page save runs and the other session then commits
- **THEN** the save waits for the commit, then the import is `failed` with `IMPORT_QUOTA_EXCEEDED` and the usage never passes the quota

#### Scenario: content-import/R5-S8 A render that dies is retried and fails after the last attempt
- **GIVEN** a processing import whose render process is killed from outside in the first run and whose renderer fails with an ordinary error in every later run
- **WHEN** the job runs each time it is due, five times in all
- **THEN** after each of the first four the import stays `processing` and the job is `queued`; after the fifth it is `failed` with `IMPORT_RENDER_FAILED`, holds no bytes and the job is `failed`

#### Scenario: content-import/R5-S9 An import whose job ended without it is failed by the repair run
- **GIVEN** processing imports whose jobs are: `running` with 5 attempts and an expired lease, `failed`, deleted, `queued`, and `running` within its lease
- **WHEN** a worker claims due jobs and then the repair run happens
- **THEN** the first three are `failed` with `IMPORT_RENDER_FAILED`, with no page or byte, and the last two are unchanged

#### Scenario: content-import/R5-S10 Deleting an import stops its running render
- **GIVEN** a teacher A and a PDF import whose render is running on a page that never ends
- **WHEN** teacher A deletes the import
- **THEN** the delete is 204, within 5 seconds the job ends `done` and no render process is left, and no row, stored file or run directory of the import exists

#### Scenario: content-import/R5-S11 Deleting a queued import leaves nothing and the job does nothing
- **GIVEN** a teacher A and a PDF import whose job has not run
- **WHEN** teacher A deletes it and the job then runs
- **THEN** the delete is 204, the job is `done`, no render is started and no row or stored file exists

#### Scenario: content-import/R5-S12 A page save waits for a delete and then writes nothing
- **GIVEN** a running render about to save a page, and a session that holds the import row, deletes it and has not committed
- **WHEN** the page save runs and the session then commits
- **THEN** the save waits, then writes no row, its page bytes are deleted, the import does not come back and the job is `done` with `attempts` 1

#### Scenario: content-import/R5-S13 A delete waits for a page being saved and removes its bytes too
- **GIVEN** a processing import, and a session that holds the import row as a page save does and adds a page with its bytes
- **WHEN** the owner deletes the import and the session then commits
- **THEN** the delete is 204 after the commit, and neither rows nor the bytes of the PDF or of that page remain

#### Scenario: content-import/R5-S14 A run that was taken over writes nothing
- **GIVEN** a render held in a first worker whose lease expired, so a second worker claimed the job and rendered the import to `ready`
- **WHEN** the first render is released and gives a further page or a failure
- **THEN** the import stays `ready` with the pages of the second run, and no file of the first run remains

#### Scenario: content-import/R5-S15 A byte delete that fails is swept later
- **GIVEN** an import storage whose delete throws while a PDF import is rendered successfully and another one fails
- **WHEN** the storage is repaired and a cleanup run happens after the grace
- **THEN** both renders ended as usual with no key on their rows, and after the run no PDF bytes and no bytes of the failed import remain

#### Scenario: content-import/R5-S16 The daily cleanup removes run directories left behind
- **GIVEN** in the work directory a run directory `render-run-<uuid>` older than the grace, left by a killed backend, a younger one, and a directory and a file of other names, both older than the grace
- **WHEN** a cleanup run happens
- **THEN** the older run directory is deleted with its files; the younger one, the other directory and the other file stay

#### Scenario: content-import/R5-S17 The retention run deletes a processing import
- **GIVEN** a processing PDF import older than the retention with two stored pages whose sizes together are more than the PDF
- **WHEN** a cleanup run happens and then its job runs
- **THEN** the row, the page rows and the bytes of the PDF and the pages are gone, the run's log line counts as bytes freed the import's counted size, the sum of the two pages, the job is `done` and nothing comes back

#### Scenario: content-import/R5-S18 Only the owner reaches a PDF import in any state
- **GIVEN** a ready one-page, a processing and a failed (`PDF_UNREADABLE`) PDF import of teacher A, a course of A, teacher B with a course, an admin, a student of teacher A, a client with no session and a provider that records its requests
- **WHEN** teacher A reads each import and its `pages/1/image`, and posts a crop and an extraction of page 1 and of page 9 of the failed one, the latter extraction with an unknown course id; teacher B reads each import and its image, posts a crop and an extraction of the processing and the failed one, and deletes each; the admin, the student and the client read and delete each
- **THEN** teacher A reads `ready` with one page and an `image/jpeg`, `processing` with `pagesRendered` 0 and `failed` with `failureCode` `PDF_UNREADABLE`, the last two with `pageCount` null, `pages` [] and a 404 image; A's crops and extractions are 409 `IMPORT_NOT_READY`; all of teacher B's requests are 404 `NOT_FOUND` with no property of the import; the admin and the student get 403 `FORBIDDEN`, the client 401 `UNAUTHENTICATED`; the three imports are unchanged, no media file is stored and the provider got no request

#### Scenario: content-import/R5-S19 The render of a deactivated teacher ends and stays unreadable to them
- **GIVEN** a processing import of teacher A, who is deactivated before the job runs
- **WHEN** the job runs
- **THEN** the import is `ready` with its pages and teacher A's requests for it are 401 `UNAUTHENTICATED`

#### Scenario: content-import/R5-S20 A late older run writes nothing and deletes nothing of the newer one
- **GIVEN** a two-page PDF import whose first run is held while it reads the stored PDF, before its first write, and whose lease then expired, so that a second worker claimed the job and is held after storing one page
- **WHEN** the first run is released and ends, and then the second is released
- **THEN** the first run renders nothing, and the second run's page row and bytes and its `render_attempt` 2 are unchanged; then the import is `ready` with 2 pages, only their two files are stored and the job is `done` with `attempts` 2

#### Scenario: content-import/R5-S21 The repair run is registered every minute, or not at all when disabled
- **GIVEN** the application started with no render properties, then with `teachdash.import.render.repair.enabled=false`
- **WHEN** the registered scheduled tasks are read
- **THEN** with no property one task of the import repair is registered with a fixed delay of one minute; with `false` none is

#### Scenario: content-import/R5-S22 A render process does not outlive the backend's side
- **GIVEN** a render process drawing a page that never ends: one started by itself, and one of a render running in the backend
- **WHEN** the standard input of the first is closed, and the backend's renderer is shut down for the second
- **THEN** each process is gone within 5 seconds

#### Scenario: content-import/R5-S23 An older run woken while the newer one renders changes nothing
- **GIVEN** a two-page PDF import whose first run is held after storing page 1 and whose lease then expired, so that a second worker claimed the job and is held after storing its page 1; and in a third case the same with each run held after storing its page 2, before it finishes
- **WHEN** the first run is released and, in one case, gives page 2 and, in another, a `PDF_UNREADABLE` refusal; in the third case, goes on to finish
- **THEN** after the first run has ended the import is still `processing` with `render_attempt` 2, the second run's size, page rows and bytes and the PDF unchanged, and no new file of the first run is left; then the second run is released, the import is `ready` with its 2 pages, only their two files are stored and the job is `done` with `attempts` 2

## MODIFIED Requirements

### Requirement: R1 A teacher uploads a page image for import, within size and quota limits
`POST /api/teacher/imports` (teacher, CSRF) SHALL store one JPEG, PNG or PDF (`%PDF-` in the first 1024 bytes), not as media, and return 201. Order: file (400 `VALIDATION_FAILED`), type and `max-pixels` (415 `UNSUPPORTED_FILE_TYPE`), size 10 MB, PDF 30 MB (413 `FILE_TOO_LARGE`, `limitBytes`), quota 200 MB or 100 imports (409 `IMPORT_QUOTA_EXCEEDED`, `limitBytes`, `maxImports`). At a limit passes. A deactivated teacher is refused; media and students see none; logs hold no name, key or bytes.

#### Scenario: content-import/R1-S1 A teacher uploads a JPEG and gets its id
- **GIVEN** a logged-in teacher A and a valid JPEG of 800 bytes that is 20 pixels wide and 10 high
- **WHEN** teacher A uploads it as the part `file`
- **THEN** the response is 201 with exactly the properties `id`, `contentType` "image/jpeg", `sizeBytes` 800, `status` "ready", `pageCount` 1, `createdAt` and `expiresAt`, and there is one `import_files` row with that id, `teacher_id` of teacher A, the same content type and size, the sha256 of the bytes, status "ready" and a `storage_key` for which the import storage holds exactly the uploaded bytes, and one `import_pages` row with `n` 1, width 20, height 10, the same `storage_key` and size 800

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
- **THEN** the response is 201 and does not contain "Страница", the `storage_key` matches `^[0-9a-f]{2}/[0-9a-f]{2}/[0-9a-f-]{36}$` with its first two directories equal to the first four characters of the uuid after them, it contains neither the id of teacher A nor the returned `id`, and no text column of the `import_files` or `import_pages` row holds the upload name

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
- **THEN** the paged responses are 200 with 10, 10 and 5 items and `total` 25, the 25 items are all different, ordered by `createdAt` descending and then by `id`, none belongs to teacher B, the default response has 20 items and `total` 25, and each item has exactly the properties `id`, `contentType`, `sizeBytes`, `status`, `pageCount`, `createdAt` and `expiresAt`

#### Scenario: content-import/R2-S2 Paging parameters follow list-paging, and a search text is ignored
- **GIVEN** a logged-in teacher A with 2 imports
- **WHEN** teacher A lists the imports with `page` -1, `size` 0, `size` 101, `size` 1.5 and `page` abc, with `size` 100, with `page` 5, and with `q` "x"
- **THEN** the first five responses are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "page", code: "INVALID_FORMAT"}]`, `[{field: "size", code: "INVALID_FORMAT"}]`, `[{field: "size", code: "INVALID_FORMAT"}]`, `[{field: "size", code: "INVALID_TYPE"}]` and `[{field: "page", code: "INVALID_TYPE"}]`; `size` 100 is 200 with both imports; `page` 5 is 200 with empty `items` and `total` 2; `q` "x" is 200 with both imports

#### Scenario: content-import/R2-S3 An import is read with its status and its pages
- **GIVEN** a logged-in teacher A with an import of a 20 by 10 pixel JPEG
- **WHEN** teacher A requests `GET /api/teacher/imports/{id}`
- **THEN** the response is 200 with exactly `{id, status: "ready", pageCount: 1, pages: [{n: 1, width: 20, height: 10}], createdAt, expiresAt}` and no storage key, file name, sha256 or teacher id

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
- **GIVEN** an import I of teacher A, and a logged-in teacher B with an import of their own
- **WHEN** teacher B requests `GET /api/teacher/imports/{I}` and its page image `pages/1/image`, and lists the imports
- **THEN** the first two responses are 404 with code `NOT_FOUND`, no `errors` property, no bytes and no content type of I, with bodies equal to those for an unknown id (apart from `instance`), and the list holds only the import of teacher B with `total` 1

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

### Requirement: R6 A teacher asks for a draft item from a rectangle of an imported page
`POST /api/teacher/imports/{importId}/pages/{n}/extract` (teacher, CSRF), body `{courseId, rect, type}`, SHALL check in order: security, body, malformed path (404), `rect` sum (R17), `type` has an extractor (else `UNKNOWN_TYPE`), own import (404), `ready` (else 409 `IMPORT_NOT_READY`), page and course (404 `NOT_FOUND`), R8 limits, page opening, 32 px minimum. It SHALL answer 200 `{type, payload, answerSource}` with `Cache-Control: no-store` and store no media, item, draft or import change.

#### Scenario: content-import/R6-S1 A draft comes back and no content is stored
- **GIVEN** a logged-in teacher A with a course with instruction language `en` and no target language, a lesson part in it, an import of a 400 by 200 pixel page, and a provider that answers a valid `theory` answer
- **WHEN** teacher A posts `{courseId, rect: {x 0, y 0, width 0.5, height 0.5}, type: "theory"}` for page 1
- **THEN** the answer is 200 with exactly `type` "theory", `payload` `{text}` and `answerSource` null, with `Cache-Control: no-store`; there is no `media_files` row, no stored media file and no item, and the import's rows and stored bytes are unchanged

#### Scenario: content-import/R6-S2 Only a signed-in active teacher with a CSRF token is served
- **GIVEN** an import I of teacher A with one page, an admin, a student of teacher A, a client with no session and teacher D with an import, deactivated while the session is open, all with a valid body
- **WHEN** the client with no session, the admin and the student post the extract of I, teacher D posts the extract of the own import, teacher A posts the extract of I without the CSRF header, and then teacher A posts it with the token and a scripted valid answer
- **THEN** the answers are 401 `UNAUTHENTICATED`, 403 `FORBIDDEN`, 403 `FORBIDDEN`, 401 `UNAUTHENTICATED` 403 `CSRF_INVALID` and 200, and the provider got only the last request

#### Scenario: content-import/R6-S3 Another teacher's or unknown import, page or course is not found
- **GIVEN** an import I of teacher A with one page and a course of teacher A, a second import of teacher A whose stored bytes are removed, and teacher B with an import and a course
- **WHEN** teacher B extracts from I with B's course; teacher A extracts from I with B's course and with a random course id; teacher A extracts with A's course from a random import id, "not-a-uuid", pages 2, 0 and "x" of I, and the import with no bytes
- **THEN** every answer is 404 `NOT_FOUND` with no `errors`, teacher B's equal to the unknown id's apart from `instance`, and the provider got no request

#### Scenario: content-import/R6-S4 A body that is missing, mistyped or out of range is refused and names the field
- **GIVEN** a logged-in teacher A with an import of one page and a course
- **WHEN** teacher A sends, the rest of the body valid: the body `{}`; `courseId` blank, "abc" and the number 5; `type` blank and the number 5; a `rect` with only `y` 0 and `width` 1; `x` as the string "0.1"; `x` -0.1; `width` 0; `height` 1.1; `x` 0.5 with `width` 0.6; `y` 0.5 with `height` 0.6; the body `{"courseId":`; `x` -0.1 for an unknown import id; `x` 0.5 with `width` 0.6 for "not-a-uuid"; and last `x` 0.7 with `width` 0.30000000000000004, with a scripted valid answer
- **THEN** all but the last two are 400, `VALIDATION_FAILED` with `errors` exactly: `courseId`, `rect`, `type` `REQUIRED`; `courseId` `REQUIRED`, `INVALID_FORMAT`, `INVALID_TYPE`; `type` `REQUIRED`, `INVALID_TYPE`; `rect.height` and `rect.x` `REQUIRED`; `rect.x` `INVALID_TYPE`; `rect.x`, `rect.width`, `rect.height`, `rect.width`, `rect.height` `INVALID_FORMAT`; the broken JSON is `MALFORMED_REQUEST`; the unknown id gives `rect.x` `INVALID_FORMAT`; "not-a-uuid" is 404 `NOT_FOUND`; the last is 200; the provider got only the last request

#### Scenario: content-import/R6-S5 A type without an extractor is refused before access
- **GIVEN** a logged-in teacher A with an import and a course
- **WHEN** teacher A extracts with `type` "video", "no-such-type" and "THEORY", with "video" for a random import id and a random course id, and with "video" for the import id "not-a-uuid"
- **THEN** all but the last are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "type", code: "UNKNOWN_TYPE"}]`, the last is 404 `NOT_FOUND`, and the provider got no request

#### Scenario: content-import/R6-S6 A rectangle under 32 pixels of the page is refused
- **GIVEN** a logged-in teacher A with a course and an import of a 200 by 4000 pixel page
- **WHEN** teacher A extracts, with x 0 and y 0, the width and height pairs (0.155, 0.5), (0.5, 0.0077) and (0.155, 0.0077), then the first pair for a random import id, and then (0.16, 0.008) with a scripted valid answer
- **THEN** the first three are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "rect.width", code: "INVALID_FORMAT"}]`, `[{field: "rect.height", code: "INVALID_FORMAT"}]` and both, `rect.height` first; the fourth is 404 `NOT_FOUND`; the last is 200; the provider got only the last request

### Requirement: R17 A teacher saves a rectangle of an imported page as a library image
`POST /api/teacher/imports/{importId}/pages/{n}/crop` (teacher, CSRF), body `{rect: {x, y, width, height}}` in page fractions, SHALL store the rectangle as a JPEG library file, 201 `{id, kind, contentType, sizeBytes}`. Order: body 400, own import 404, not `ready` 409 `IMPORT_NOT_READY`, page 404, limit 429 (R19), missing bytes 404, header unreadable 422 `PAGE_UNREADABLE`, under 32 px 400, pixels unreadable 422, media limits 413/409. A refusal stores nothing. Logs: ids, sizes, outcomes.

#### Scenario: content-import/R17-S1 A crop becomes a library image and the import does not change
- **GIVEN** a logged-in teacher A with an import of a 400 by 200 pixel PNG page and a lesson part
- **WHEN** teacher A posts the crop of page 1 with `rect` {x 0, y 0, width 0.5, height 0.5}, reads the returned id through `GET /api/media/{id}`, and creates an `image` item with it as `mediaId`
- **THEN** the crop answer is 201 with exactly `id`, `kind` "image", `contentType` "image/jpeg" and `sizeBytes`, the read is 200 with a 200 by 100 pixel JPEG of that many bytes, the item create is 201, there is exactly one `media_files` row of teacher A, and the import's rows and stored bytes are unchanged

#### Scenario: content-import/R17-S2 The crop holds the pixels of the rectangle at their size
- **GIVEN** a logged-in teacher A with a 400 by 200 pixel PNG page that is blue, except a red area x 100-199, y 50-149 and a green area x 200-299, y 50-149
- **WHEN** teacher A crops {x 0.25, y 0.25, width 0.5, height 0.5}
- **THEN** the stored JPEG is 200 by 100 pixels (not scaled up), its pixels (0, 0) and (10, 50) are red and (190, 50) and (199, 99) are green, each channel within 25 of the source

#### Scenario: content-import/R17-S3 A rectangle that reaches the page edge is accepted despite rounding in the numbers
- **GIVEN** a logged-in teacher A with a 200 by 100 pixel page
- **WHEN** teacher A crops {x 0.7, y 0, width 0.30000000000000004, height 1}, {0, 0, 1, 1}, {x 0.5, y 0, width 0.5000000005, height 1} and {x 0.5, y 0, width 0.500000002, height 1}
- **THEN** the first three are 201 with JPEGs of 60 by 100, 200 by 100 and 100 by 100 pixels, and the fourth is 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "rect.width", code: "INVALID_FORMAT"}]`

#### Scenario: content-import/R17-S4 A crop needs at least 32 pixels on each side after rounding
- **GIVEN** a logged-in teacher A with a 200 by 200 pixel page
- **WHEN** teacher A crops, with x 0 and y 0, the width and height pairs (0.16, 0.16), (0.159, 0.159), (0.155, 0.5), (0.5, 0.155) and (0.155, 0.155), and then {x 0.012, y 0, width 0.156, height 0.16} and {x 0, y 0.012, width 0.16, height 0.156}
- **THEN** the first two are 201 with 32 by 32 pixel JPEGs; the next three are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "rect.width", code: "INVALID_FORMAT"}]`, `[{field: "rect.height", code: "INVALID_FORMAT"}]` and both, `rect.height` first; nothing is stored for them; the last two are 201 with 32 by 32 pixel JPEGs (edges 2 and 34)

#### Scenario: content-import/R17-S5 A body that is missing, mistyped or out of range is refused and names the field
- **GIVEN** a logged-in teacher A with an import of one page
- **WHEN** teacher A sends the body `{}`; a `rect` with only `y` 0 and `width` 1; `x` as the string "0.1"; `width` as `true`; `rect` as the string "all"; `x` -0.1; `width` 0; `height` 1.1; `x` as the string "Infinity"; `x` 0.5 with `width` 0.6; `y` 0.5 with `height` 0.6 (the other numbers valid); the body `{"rect":`; `x` -0.1 for an unknown import id and for "not-a-uuid"; and `x` 0.5 with `width` 0.6 for both of these ids
- **THEN** each is 400, except the sum over 1 for "not-a-uuid": `VALIDATION_FAILED` with `errors` exactly: `rect` `REQUIRED`; `rect.height` and `rect.x` `REQUIRED`; `rect.x` `INVALID_TYPE`; `rect.width` `INVALID_TYPE`; `rect` `INVALID_TYPE`; `rect.x`, `rect.width`, `rect.height`, `rect.x`, `rect.width`, `rect.height` `INVALID_FORMAT`; the broken JSON is `MALFORMED_REQUEST`; with `x` -0.1 the unknown and the malformed id both give `rect.x` `INVALID_FORMAT`; with the sum over 1 the unknown id is 400 `rect.width` `INVALID_FORMAT` and the malformed one 404 `NOT_FOUND`; nothing is stored

#### Scenario: content-import/R17-S6 Only the owning teacher can crop an import
- **GIVEN** an import I of teacher A with one page, a second import of teacher A whose stored bytes are removed, teacher B with an import, an admin, a student of teacher A, a client with no session and teacher D with an import, deactivated while the session is open, all with a valid `rect`
- **WHEN** the client, the admin and the student crop I; teacher D crops the own import; teacher A crops I without the CSRF header; teacher B crops I; teacher A crops a random unknown id, "not-a-uuid", pages 2, 0 and "x" of I, and the import with no bytes
- **THEN** the answers are 401 `UNAUTHENTICATED`, 403 `FORBIDDEN`, 403 `FORBIDDEN`, 401 `UNAUTHENTICATED`, 403 `CSRF_INVALID` and then 404 `NOT_FOUND` with no `errors` for all the rest, teacher B's equal to the unknown id's apart from `instance`; no `media_files` row exists

#### Scenario: content-import/R17-S7 A page that cannot be decoded is refused, a JPEG that lacks only its end marker is not
- **GIVEN** a logged-in teacher A with stored imports of a PNG and of a JPEG, each cut off in the middle of its pixel data with a valid header, of the 3 bytes `FF D8 FF`, of a JPEG with three extra bytes before its scan marker (`FF DA`), one whole and one cut off like the others, and of a JPEG whose last two bytes (the end marker) are removed
- **WHEN** teacher A crops the whole of the cut PNG, the cut JPEG, the 3 bytes and the cut JPEG with extra bytes, then a rectangle under 32 px of the cut JPEG and of the 3-byte page, and then the whole of the JPEG without the end marker and of the whole JPEG with extra bytes
- **THEN** the first four are 422 `PAGE_UNREADABLE` with no `errors`; the small rectangle is 400 for the cut JPEG and 422 `PAGE_UNREADABLE` for the 3-byte page; the last two are 201 with JPEGs of the page size, and their files are the only `media_files` rows and stored media files

#### Scenario: content-import/R17-S8 An import deleted while its crop is running still gives the image
- **GIVEN** a logged-in teacher A with an import, and a page stream that blocks on its first read until released
- **WHEN** teacher A posts a crop, deletes the import while the crop is blocked, and the stream is released
- **THEN** the delete is 204, the crop is 201 with a JPEG in the teacher's library, and the import is gone

#### Scenario: content-import/R17-S9 A crop over the image limit or the library quota stores nothing
- **GIVEN** the test media limits (image 1000 bytes, quota 5000), a logged-in teacher A with a noise page of 100 by 100 pixels and a one-colour page of 200 by 200 pixels
- **WHEN** teacher A crops the whole noise page, and then, with the library holding 4900 bytes, a 32 by 32 pixel rectangle of the one-colour page
- **THEN** the first is 413 `FILE_TOO_LARGE` with `limitBytes` 1000, the second 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` 5000, and neither adds a `media_files` row or a stored file

#### Scenario: content-import/R17-S10 The log of a crop holds no rectangle and no bytes
- **GIVEN** a logged-in teacher A with a readable page and a cut-off page, and the log output being captured
- **WHEN** teacher A crops {x 0.1234567, y 0.2345671, width 0.3456712, height 0.4567123} of each
- **THEN** one line names the import id and the new media id, one names the import id of the cut-off page and `PAGE_UNREADABLE`, and no line holds one of the four numbers, a `width` or `height` key, a size in the form `<w>x<h>`, a storage key, or bytes of the page or the crop in hexadecimal or base64
