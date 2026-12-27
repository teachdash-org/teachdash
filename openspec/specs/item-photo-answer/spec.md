# item-photo-answer Specification

## Purpose
Lets a teacher add an item where the student answers with photos of their written work (a prompt and a limit of 1 to 5 photos). The student uploads the photos as answer files and submits their ids; the answer is always waiting for the teacher, and a re-submit replaces the photos.

## Requirements

### Requirement: R1 A teacher adds and edits a photo-answer item within the limits, and the student view shows the prompt and the photo limit
The type `photo-answer` SHALL have the payload `{prompt, maxPhotos}`, added with items R1, edited with items R4, stored as sent, with no file. `prompt` is required, not blank, at most 20000 characters; `maxPhotos` is a required integer 1 to 5. `studentView` SHALL return exactly `{prompt, maxPhotos}`.

#### Scenario: item-photo-answer/R1-S1 Add an English and a Russian item, each is stored and listed exactly
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en") and the course "Литература 9 класс" (instruction "ru", no target), each with a part
- **WHEN** teacher A adds to the first part an item of the type `photo-answer` with the payload `{"prompt": "## Homework\n\nPhotograph your **written** answer.\n", "maxPhotos": 3}`, adds to the second part items with the payloads `{"prompt": "  Сфотографируйте сочинение «Ёжик в тумане».  ", "maxPhotos": 5}` and `{"prompt": "Сфотографируйте тетрадь.", "maxPhotos": 1}`, and lists the items of both parts
- **THEN** all three add responses are 201 with the type `photo-answer`, `version` 1 and a payload equal to the sent one (exactly `prompt` and `maxPhotos`, the newlines, the leading and trailing spaces, the guillemets and the Cyrillic text kept character by character), the positions are 1 in the first part and 1 and 2 in the second, the stored and the listed payloads equal the responses, and `item_media` has no row for any of the items

#### Scenario: item-photo-answer/R1-S2 A payload at every limit is accepted in both languages
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `photo-answer` with: (a) a `prompt` of 20000 English letters ("a") and `maxPhotos` 1; (b) a `prompt` of 20000 Cyrillic letters ("Я") and `maxPhotos` 5; (c) a `prompt` of 10000 emoji "😀" (20000 UTF-16 code units) and `maxPhotos` 2; (d) a `prompt` of only a no-break space U+00A0 (not blank: `Character.isWhitespace` is false for it) and `maxPhotos` 3; (e) a `prompt` containing `<b>Hi</b> $x^2$ <img src=x onerror=alert(1)>` and `maxPhotos` 4
- **THEN** all five responses are 201 with the payload exactly as sent (the HTML and the `$` signs untouched), and the stored payloads equal the sent ones

#### Scenario: item-photo-answer/R1-S3 A bad prompt is rejected with its field and no value is echoed
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `photo-answer`, each with `"maxPhotos": 3` besides: (a) no `prompt`; (b) `"prompt": null`; (c) `"prompt": ""`; (d) `"prompt": "   "`; (e) a `prompt` of 20001 Cyrillic letters ("Я"); (f) a `prompt` of 10001 emoji "😀" (20002 code units); (g) `"prompt": 5`; (h) `"prompt": "a\u0000b"`; (i) `"prompt": "ok\ud800"`; (j) `"prompt": "ok", "mediaId": "Привет"`
- **THEN** all responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `payload.prompt` `REQUIRED` for (a) to (d), `payload.prompt` `TOO_LONG` for (e) and (f), `payload.prompt` `INVALID_TYPE` for (g), `payload` `INVALID_FORMAT` for (h) and (i) (reported by the global request parser at `payload`, as item-audio R2-S6 pins) and `payload` `UNKNOWN_FIELD` for (j) (the payload has no file reference), no body contains a `rejectedValue` or "Привет", and the part has no item

#### Scenario: item-photo-answer/R1-S4 A missing or out-of-range photo limit is rejected
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `photo-answer` with the prompt "Photograph it." and: (a) no `maxPhotos`; (b) `maxPhotos` null; (c) 0; (d) -1; (e) 6; (f) 2147483647; (g) 2.5; (h) the string "3"; (i) 2147483648 (an `int` overflow); (j) `true`
- **THEN** all responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.maxPhotos", code: "REQUIRED"}]` for (a) and (b), `INVALID_FORMAT` for (c), (d), (e) and (f), and `INVALID_TYPE` for (g), (h), (i) and (j), and the part has no item; the values 1, 3 and 5 are accepted (R1-S1 and R1-S2)

#### Scenario: item-photo-answer/R1-S5 Edit a photo-answer item: the payload is replaced, and a bad edit changes nothing
- **GIVEN** a logged-in teacher A with an item of the type `photo-answer` with the payload `{"prompt": "Photograph it.", "maxPhotos": 3}` and `version` 1
- **WHEN** teacher A edits it with `version` 1 and the payload `{"prompt": "Сфотографируйте.", "maxPhotos": 5}`, and then with `version` 2 and the payloads `{"prompt": "  "}` and `{"prompt": "Ok", "maxPhotos": 6}`
- **THEN** the first response is 200 with the new payload exactly as sent, `version` 2 and the same `position`; the other two are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "payload.maxPhotos", code: "REQUIRED"}, {field: "payload.prompt", code: "REQUIRED"}]` (sorted by field, as api-errors) and `[{field: "payload.maxPhotos", code: "INVALID_FORMAT"}]`, and the item keeps its payload and `version` 2

#### Scenario: item-photo-answer/R1-S6 Another teacher cannot add or edit a photo-answer item at any level
- **GIVEN** a logged-in teacher B with a course, a lesson and a part, and teacher A with a course, a lesson, a part and a `photo-answer` item in it
- **WHEN** teacher B, as separate requests, adds a valid `photo-answer` item using A's course, lesson and part ids, B's course id with A's lesson and part ids, and B's course and lesson ids with A's part id, and edits A's item with a valid payload, using A's ids and B's ids in the course, lesson and part places
- **THEN** every response is 404 `NOT_FOUND`, and teacher A's part still has exactly the one item with its payload and `version` unchanged

#### Scenario: item-photo-answer/R1-S7 The student view keeps the prompt and the photo limit and nothing else
- **GIVEN** the `photo-answer` type and the payloads `{prompt: "Photograph it.", maxPhotos: 3}` and `{prompt: "Сфотографируйте «ёлку».", maxPhotos: 5}` (unit level), and a logged-in student with a lesson open for them that holds both items
- **WHEN** `studentView` is called with each payload and each view is serialised to JSON with the application's JSON mapper, and the student reads the lesson
- **THEN** each view is an instance of the allowlist record `PhotoAnswerStudentView` with exactly the fields `prompt` and `maxPhotos` (a field added to the payload and not to the view is not in it); each JSON has exactly the keys `prompt` and `maxPhotos` in this order and no `null`; the lesson response has the same `content` for the two items and no other key such as `mediaId`

#### Scenario: item-photo-answer/R1-S8 The student view of corrupt data throws without echoing stored values
- **GIVEN** the `photo-answer` type and payload records built directly (not validated, unit level): (a) a `null` payload (a stored JSON `null`); (b) a payload with a `null` `prompt` and `maxPhotos` 777; (c) a payload with the prompt "secretprompt" and a `null` `maxPhotos`
- **WHEN** `studentView` is called with each payload
- **THEN** each call throws `IllegalStateException` (not a `NullPointerException`) and returns no view, and no message contains a stored value, such as "secretprompt" or "777"

### Requirement: R2 A student answers a photo-answer item with their own photos, the result is unchecked
A student SHALL submit `{"mediaIds": ["<uuid>", ...]}` through answers submit; the result is always `unchecked`, extra keys are ignored. It holds 1 to the item's current `maxPhotos` distinct free image answer files of this student and current teacher. No array: `REQUIRED` or `INVALID_TYPE` at `mediaIds`; empty `TOO_SHORT`; over the limit only `TOO_LONG`. Else each bad entry, and each repeat of an earlier one whatever its id, is `INVALID_FORMAT` at `mediaIds[i]`. A re-submit replaces the links.

#### Scenario: item-photo-answer/R2-S1 A first submit stores the answer unchecked and links the photos in the sent order, in English and Russian
- **GIVEN** the logged-in students "Anna Smith" (course "English B1", instruction "en", target "en") and "Борис Петров" (course "Литература 9 класс", instruction "ru"), each of teacher A, each with a lesson open for them holding a `photo-answer` item (`maxPhotos` 3 for Anna, 1 for Борис) and with image answer files uploaded through media-files R4 (JPEG F1, PNG F2 and WebP F3 for Anna, JPEG G1 for Борис), and the injected clock fixed
- **WHEN** Anna submits `{"mediaIds": ["<F3>", "<F1>", "<F2>"]}` to her item and Борис submits `{"mediaIds": ["<G1>"]}` to his
- **THEN** both responses are 200 with exactly the properties `itemId`, `result`, `submittedAt`, `complete` and `units`, `result` "unchecked", `complete` true, `units` null and `submittedAt` equal to the fixed clock at millisecond precision; `answers` has one row for each, with the item type "photo-answer", the result `unchecked`, the answer `{"mediaIds": [F3, F1, F2]}` in the sent order (and `[G1]`), the item version and a snapshot with the item's prompt and `maxPhotos`; `answer_media` has exactly four rows (Anna, her item, F1, F2 and F3; Борис, his item, G1); the files keep their rows and bytes; and the bodies contain no prompt

#### Scenario: item-photo-answer/R2-S2 The count is checked against the current limit of the item, and the boundaries are accepted
- **GIVEN** a logged-in student Anna with `photo-answer` items I1 (`maxPhotos` 1), I5 (`maxPhotos` 5) and I3 (`maxPhotos` 3) of an open lesson, free image answer files E1 of hers for I1 and K1 to K5 for I5, and files F1 to F4 for I3, with an answer to I3 that links F1, F2 and F3, and the teacher then edits I3 to `maxPhotos` 2
- **WHEN** Anna submits `[E1]` to I1, `[K1, K2, K3, K4, K5]` to I5, `[F1, F2, F3]` to I3, `[F1, F2]` to I3, and the teacher then edits I3 to `maxPhotos` 5 and Anna submits `[F1, F4]` to I3
- **THEN** the first two are 200 `unchecked`, the third is 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "mediaIds", code: "TOO_LONG"}]` and I3's stored answer still holds `[F1, F2, F3]` with its three links, the fourth is 200 with the answer `[F1, F2]` and F3 deleted (row now, bytes after the commit), and the last is 200 with the answer `[F1, F4]` and F2 deleted, so the limit is the item's current `maxPhotos` and not a stored one

#### Scenario: item-photo-answer/R2-S3 A re-submit replaces all links, keeps the files that stay, deletes the others and frees their quota
- **GIVEN** the test limits of media-files R4-S5 (student quota 3000), a logged-in student Anna with a `photo-answer` item (`maxPhotos` 3) of an open lesson, answer files F1, F2, F3 and F4 of 600 bytes each, and F5 of 400 bytes uploaded and never submitted, and the injected clock fixed
- **WHEN** Anna submits `[F1, F2, F3]`, advances the clock by one minute and submits `[F1, F2, F3]` again, then submits `[F3, F4]`, then submits `[F4]`
- **THEN** the first two responses are 200 `unchecked` with `submittedAt` one minute apart and three `answer_media` rows after the second; after the third `answers` still has exactly one row for Anna and the item with the answer `{"mediaIds": [F3, F4]}`, `answer_media` has exactly two rows (F3 and F4), the `media_files` rows of F1 and F2 are gone in the same transaction and their bytes after the commit (a failed byte delete is left to media-cleanup R2), reading F1 gives 404, and F3 keeps its row and bytes; after the fourth the answer is `[F4]`, F3 is gone too, and Anna's answer files hold 1000 bytes (F4 and F5): the replaced files free their quota at once, the never-submitted F5 counts until media-cleanup deletes it

#### Scenario: item-photo-answer/R2-S4 An unknown, foreign, library, audio, linked or malformed entry is one identical INVALID_FORMAT at its index, and nothing changes
- **GIVEN** teacher A with the students Anna and Борис and teacher B with a student Вера, a lesson open for Anna and Борис holding the `photo-answer` items I1 and I2 (`maxPhotos` 5), Anna's image answer files F1 (free), F2 (linked by her answer to I2) and F3 (linked by her answer to I1), Anna's audio answer file A1 (WebM), Борис's image answer file G1, Вера's image answer file H1, a library image L1 of teacher A, an image answer file P1 of Anna with `teacher_id` of teacher B (a previous teacher, written directly to the database), and a log capture
- **WHEN** Anna submits to I1 `{"mediaIds": ["<F1>", X]}` with X in turn a random unknown uuid, the id of a deleted file, G1 (another student of the same teacher), H1 (a student of teacher B), L1 (a library file), A1 (an audio file), P1, F2 (linked to another item), the uppercase form of F1's id, F1 without hyphens, "abc", "", `null`, 5 and `{}`; submits `[X1, F1, X2]` with two bad entries and `[F3, F2]`; and Борис submits `[G1, F3]` to I1; and last Anna submits `[F3]` to I1
- **THEN** every response but the last is 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "mediaIds[1]", code: "INVALID_FORMAT"}]` for the first group, `mediaIds[0]` and `mediaIds[2]` in that order (sorted by index, as api-errors) for the two bad entries, `[{field: "mediaIds[1]", code: "INVALID_FORMAT"}]` for `[F3, F2]` (F2 is linked to another item) and for Борис (F3 is Anna's file, linked to her answer); the bodies are equal per error (the same code, only `instance` and the index differ), none contains a submitted id or a `rejectedValue`; the last response is 200 `unchecked` (F3 is linked to this same answer, so it is allowed) with the answer `[F3]` and F3 still linked; F1, G1 and P1 are free and unlinked, and after the 400s `answers` and `answer_media` were unchanged

#### Scenario: item-photo-answer/R2-S5 A missing, mistyped, empty, too long or duplicate list is a validation error, and the lookup comes first
- **GIVEN** a logged-in student with a `photo-answer` item (`maxPhotos` 2) and a theory item in an open lesson, and free image answer files F1, F2 and F3 of theirs
- **WHEN** the student submits to the photo item `{}`, `{"mediaIds": null}`, an empty body, the JSON `null`, `{"mediaIds": "<F1>"}`, `{"mediaIds": {"a": "<F1>"}}`, `{"mediaIds": 5}`, `{"mediaIds": []}`, `{"mediaIds": ["<F1>", "<F2>", "<F3>"]}`, `{"mediaIds": ["<F1>", "<F1>"]}`, `{"mediaIds": ["<F1>"]} xyz` and the broken JSON `{"mediaIds": ["<F1>"`, and submits `{"mediaIds": ["<F1>"]}` to the theory item and to an unknown item id
- **THEN** the responses are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "mediaIds", code: "REQUIRED"}]` for the first four, `[{field: "mediaIds", code: "INVALID_TYPE"}]` for the next three, `[{field: "mediaIds", code: "TOO_SHORT"}]` for the empty list, `[{field: "mediaIds", code: "TOO_LONG"}]` for the list over the limit, `[{field: "mediaIds[1]", code: "INVALID_FORMAT"}]` for the duplicate (the later index), 400 `MALFORMED_REQUEST` with no `errors` property for the last two of the bodies, and 404 `NOT_FOUND` for the theory item and the unknown item, and `answers` and `answer_media` have no row

#### Scenario: item-photo-answer/R2-S6 The student and the teacher read the photos, nobody else does
- **GIVEN** teacher A with the students Anna and Борис, Anna's answer to a `photo-answer` item linking a JPEG F1 of 3000 bytes and a PNG F2, a student Вера and a teacher B, an admin, and a client with no session
- **WHEN** Anna and teacher A request `GET /api/media/{F1}` (also with `Range: bytes=100-199`), Борис, Вера, teacher B and the admin request it, the client with no session requests it, and then teacher A removes Anna from their students and requests F1 again
- **THEN** Anna's and teacher A's responses are 200 with the whole stored bytes (`Content-Type` "image/jpeg", `nosniff`, the sandbox CSP, `Cache-Control` "private, no-cache", a quoted sha256 `ETag`, no file name) and 206 with the bytes 100 to 199, Борис, Вера, teacher B and the admin get 404 `NOT_FOUND` with no `ETag` and bodies equal apart from `instance`, the client with no session gets 401 `UNAUTHENTICATED`, and after the removal teacher A gets 404 while Anna still gets 200

#### Scenario: item-photo-answer/R2-S7 Another teacher's student cannot answer the item, and a student's photos stay in the student's teacher's scope
- **GIVEN** teacher A with a student Anna and a course, a lesson open for her and a `photo-answer` item, teacher B with a student Вера with her own course, a lesson open for her and a `photo-answer` item, Вера's image answer file H1 and Anna's image answer file F1
- **WHEN** Вера submits `{"mediaIds": ["<H1>"]}` to teacher A's item, Anna submits `{"mediaIds": ["<F1>"]}` to teacher B's item, and Вера submits `{"mediaIds": ["<F1>"]}` to her own item
- **THEN** the first two responses are 404 `NOT_FOUND`, the third is 400 `VALIDATION_FAILED` `[{field: "mediaIds[0]", code: "INVALID_FORMAT"}]`, and `answers` and `answer_media` have no row, and F1 and H1 are free

#### Scenario: item-photo-answer/R2-S8 Parallel submits: a photo of two items gets exactly one link, the same item twice gets two successes
- **GIVEN** a logged-in student Anna with two `photo-answer` items I1 and I2 (`maxPhotos` 3) of an open lesson and, in each round, fresh free image answer files F1 and F2 of hers
- **WHEN** in several rounds Anna submits `[F1, F2]` to I1 and `[F2]` to I2 in parallel (`support/Parallel`), and in several other rounds submits `[F1, F2]` to I1 twice in parallel
- **THEN** in each round of the first kind exactly one response is 200 and the other is 400 `VALIDATION_FAILED` `INVALID_FORMAT` at its `mediaIds[i]`, none is 500, and `answer_media` holds only the links of the answer that won (F1 and F2 for I1, or F2 for I2), never F2 twice; in each round of the second kind both responses are 200, `answers` has one row for I1 and `answer_media` has exactly two rows for F1 and F2

#### Scenario: item-photo-answer/R2-S9 Deleting the answer removes the links and keeps the files, and a linked photo cannot be deleted directly
- **GIVEN** teacher A with the students Anna and Борис, each with an answer to a `photo-answer` item linking two image answer files (four files, F1 to F4), and a student Вера of teacher B with a linked answer
- **WHEN** teacher A deletes Anna's item, then removes Борис from their students, then the admin deactivates teacher A, and a direct `delete from media_files` of one of Вера's linked files is attempted
- **THEN** after the first step Anna's answer and her `answer_media` rows are gone, after the second Борис's answer and links are gone, `answers` has exactly the one row of Вера and `answer_media` exactly her two rows, the `media_files` rows and the bytes of all six files (Вера's two included) stay until media-cleanup (R1-S14 to R1-S16 cover answer files of any kind, images too) removes them after the grace, the direct delete is refused by the database and Вера's files, answer and links are unchanged, and no step gives a 500

#### Scenario: item-photo-answer/R2-S10 No prompt or file content reaches the log
- **GIVEN** a logged-in student with a `photo-answer` item with the prompt "geheimeraufgabe", an image answer file whose bytes contain "secretphotobytes", and the log output being captured
- **WHEN** the teacher adds and edits the item, and the student uploads the file, submits it, submits an unknown id and reads the file
- **THEN** the captured log output contains neither "geheimeraufgabe" nor "secretphotobytes", and it may contain the ids, the counts, the sizes and the outcomes

#### Scenario: item-photo-answer/R2-S11 An extra key in the answer body is ignored
- **GIVEN** a logged-in student Anna with a `photo-answer` item of an open lesson and a free image answer file F1 of hers
- **WHEN** Anna submits `{"mediaIds": ["<F1>"], "x": "Привет", "result": "correct", "nested": {"a": 1}}`
- **THEN** the response is 200 with the result `unchecked`, the stored answer is exactly `{"mediaIds": ["<F1>"]}` (none of the extra keys is stored or echoed), and `answer_media` has the one row for F1

#### Scenario: item-photo-answer/R2-S12 A list over the limit reports only TOO_LONG, whatever its entries are, and no entry is looked up
- **GIVEN** a logged-in student Anna with a `photo-answer` item (`maxPhotos` 2) of an open lesson, free image answer files F1, F2 and F3 of hers, a log capture, and a Spring spy bean on `AnswerFileLookup` that counts the calls of `isFreeAnswerFile`
- **WHEN** Anna first submits `[F1]` as a control, then submits `{"mediaIds": [...]}` with: (a) `[F1, F2, F3]`, three valid free files; (b) three entries "abc", 5 and `null`; (c) F1 and then F1 and an unknown uuid; (d) 1000 entries, each the same unknown uuid
- **THEN** the control is 200 and the counter then reads more than 0 (so the spy counts); every other response is 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "mediaIds", code: "TOO_LONG"}]`, the bodies are equal apart from `instance`, no entry is looked up (the counter does not grow after the control), none contains a submitted id, and `answers` and `answer_media` has only the control's link F1 for Anna

#### Scenario: item-photo-answer/R2-S13 Non-string entries and repeats are reported at their own index, one error per entry
- **GIVEN** a logged-in student Anna with a `photo-answer` item (`maxPhotos` 5) of an open lesson, a free image answer file F1 of hers, a random unknown uuid U and the spy bean of R2-S12 on `AnswerFileLookup`
- **WHEN** Anna submits `{"mediaIds": [...]}` with: (a) `["<F1>", 5, null, {}, ["<F1>"]]`; (b) `["<U>", "<U>"]`; (c) `["<F1>", "<U>", "<F1>", "<U>"]`
- **THEN** all are 400 `VALIDATION_FAILED` with `errors` exactly `mediaIds[1]` to `mediaIds[4]` `INVALID_FORMAT` for (a), `mediaIds[0]` and `mediaIds[1]` for (b) (the unknown id is bad at its first index, the repeat is bad at the later one whatever the id is), and `mediaIds[1]`, `mediaIds[2]` and `mediaIds[3]` for (c) (the repeat of F1 and the unknown U twice: one error per entry), sorted by index, the counter grows by exactly the entries that are strings and not repeats (1 for (a), the F1 at index 0; 1 for (b); 2 for (c)), so repeats and non-string entries are not looked up, and `answers` and `answer_media` have no row for Anna

#### Scenario: item-photo-answer/R2-S14 A free photo uploaded under a previous teacher is refused after the student moves to another teacher
- **GIVEN** a student Anna of teacher A with a free image answer file F1 (uploaded under teacher A, linked to no answer), who was then removed by teacher A and added by teacher B, a lesson of teacher B open to Anna holding the `photo-answer` item I1' (`maxPhotos` 5), and a new image answer file F2 of Anna uploaded under teacher B
- **WHEN** Anna submits `[F1]` to I1', then `[F2, F1]` to I1', then `[F2]` to I1'
- **THEN** the first two responses are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "mediaIds[0]", code: "INVALID_FORMAT"}]` and `[{field: "mediaIds[1]", code: "INVALID_FORMAT"}]` (F1 has `teacher_id` of teacher A, not the current teacher, like any foreign file), the bodies equal per error and with no submitted id, and `answers` and `answer_media` are unchanged; the third is 200 `unchecked` with the answer `[F2]` and one `answer_media` row; Anna has to upload the photo again to use it under teacher B
