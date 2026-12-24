# Spec Delta

## MODIFIED Requirements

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
