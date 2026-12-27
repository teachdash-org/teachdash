# item-voice-recording Specification

## Purpose
A teacher adds speaking items of the type `voice-recording`: a Markdown prompt, an optional text to read aloud and a time limit of up to 3 minutes. The student answers with their own recording, uploaded as an answer file (media-files R4) and linked to the answer; the answer is always waiting for the teacher. The teacher listens through the media read of media-files R3. The answer, with the file id, is listed by answers R8 for the student and R9 for the teacher.

## Requirements

### Requirement: R1 A teacher adds and edits a voice-recording item within the limits, and the student view shows the prompt, the text and the time limit
The type `voice-recording` SHALL have the payload `{prompt, text, timeLimitSeconds}`, added with items R1, edited with items R4, stored as sent (a `null` `text` is dropped), with no file. `prompt` is required, not blank, at most 20000 characters; `text` is optional, not blank, at most 20000; `timeLimitSeconds` is a required integer 1 to 180. `studentView` SHALL return exactly `{prompt, text, timeLimitSeconds}`, with `text` absent when absent.

#### Scenario: item-voice-recording/R1-S1 Add an English item with a text and a Russian item without one, each is stored and listed exactly
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en") and the course "Литература 9 класс" (instruction "ru", no target), each with a part
- **WHEN** teacher A adds to the first part an item of the type `voice-recording` with the payload `{"prompt": "## Read\n\nRead the text **aloud**.\n", "text": "The cat sat on the mat.", "timeLimitSeconds": 60}`, adds to the second part items with the payloads `{"prompt": "  Расскажите о «Ёжике в тумане».  ", "timeLimitSeconds": 180}`, `{"prompt": "Прочитайте вслух.", "text": null, "timeLimitSeconds": 1}` and `{"prompt": "Прочитайте вслух.", "text": "Ёлка стоит в лесу.", "timeLimitSeconds": 30}`, and lists the items of both parts
- **THEN** all four add responses are 201 with the type `voice-recording`, `version` 1 and a payload equal to the sent one (the first with exactly `prompt`, `text` and `timeLimitSeconds`, the newlines kept; the second keeping the leading and trailing spaces and the guillemets; the second and third with exactly `prompt` and `timeLimitSeconds`, the `null` dropped; the fourth with the Cyrillic text character by character), the positions are 1 in the first part and 1, 2 and 3 in the second, the stored and the listed payloads equal the responses, and `item_media` has no row for any of the items

#### Scenario: item-voice-recording/R1-S2 A payload at every limit is accepted in both languages
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `voice-recording` with: (a) a `prompt` of 20000 English letters ("a"), a `text` of 20000 English letters and `timeLimitSeconds` 1; (b) a `prompt` of 20000 Cyrillic letters ("Я"), a `text` of 20000 Cyrillic letters ("ё") and `timeLimitSeconds` 180; (c) a `prompt` of 10000 emoji "😀" (20000 UTF-16 code units) and a `text` of 10000 emoji; (d) a `prompt` of only a no-break space U+00A0 and a `text` of only a no-break space (not blank: `Character.isWhitespace` is false for it); (e) a `prompt` containing `<b>Hi</b> $x^2$ <img src=x onerror=alert(1)>` and `timeLimitSeconds` 90
- **THEN** all five responses are 201 with the payload exactly as sent (the HTML and the `$` signs untouched), and the stored payloads equal the sent ones

#### Scenario: item-voice-recording/R1-S3 A bad prompt or text is rejected with its field and no value is echoed
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `voice-recording`, each with `"timeLimitSeconds": 60` besides: (a) no `prompt`; (b) `"prompt": null`; (c) `"prompt": ""`; (d) `"prompt": "   "`; (e) `"prompt": "ok", "text": ""`; (f) `"prompt": "ok", "text": "  \n "`; (g) a `prompt` of 20001 Cyrillic letters ("Я"); (h) a `prompt` of 10001 emoji "😀" (20002 code units); (i) `"prompt": "ok"` and a `text` of 20001 English letters; (j) `"prompt": 5`; (k) `"prompt": "ok", "text": ["Привет"]`; (l) `"prompt": "ok", "text": "a\u0000b"`; (m) `"prompt": "ok\ud800"`; (n) `"prompt": "ok", "mediaId": "Привет"`
- **THEN** all responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `payload.prompt` `REQUIRED` for (a) to (d), `payload.text` `REQUIRED` for (e) and (f), `payload.prompt` `TOO_LONG` for (g) and (h), `payload.text` `TOO_LONG` for (i), `payload.prompt` `INVALID_TYPE` for (j), `payload.text` `INVALID_TYPE` for (k), `payload` `INVALID_FORMAT` for (l) and (m) (the NUL and the lone surrogate are reported by the global request parser at `payload`, as item-audio R2-S6 pins) and `payload` `UNKNOWN_FIELD` for (n) (the payload has no file reference), no body contains a `rejectedValue`, "Привет" or the sent text, and the part has no item

#### Scenario: item-voice-recording/R1-S4 A missing or out-of-range time limit is rejected
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `voice-recording` with the prompt "Speak." and: (a) no `timeLimitSeconds`; (b) `timeLimitSeconds` null; (c) 0; (d) -1; (e) 181; (f) 2147483647; (g) 60.5; (h) the string "60"; (i) 2147483648 (an `int` overflow); (j) `true`
- **THEN** all responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.timeLimitSeconds", code: "REQUIRED"}]` for (a) and (b), `INVALID_FORMAT` for (c), (d), (e) and (f), and `INVALID_TYPE` for (g), (h), (i) and (j), and the part has no item; the values 1, 60 and 180 are accepted (R1-S2 and R1-S1)

#### Scenario: item-voice-recording/R1-S5 Edit a voice-recording item: the payload is replaced, and a bad edit changes nothing
- **GIVEN** a logged-in teacher A with an item of the type `voice-recording` with the payload `{"prompt": "Read.", "text": "The cat sat.", "timeLimitSeconds": 60}` and `version` 1
- **WHEN** teacher A edits it with `version` 1 and the payload `{"prompt": "Прочитайте.", "timeLimitSeconds": 120}`, and then with `version` 2 and the payloads `{"prompt": "  "}` and `{"prompt": "Ok", "timeLimitSeconds": 181}`
- **THEN** the first response is 200 with the new payload exactly as sent (replaced, not merged, so there is no `text` any more), `version` 2 and the same `position`; the other two are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "payload.prompt", code: "REQUIRED"}, {field: "payload.timeLimitSeconds", code: "REQUIRED"}]` and `[{field: "payload.timeLimitSeconds", code: "INVALID_FORMAT"}]`, and the item keeps its payload and `version` 2

#### Scenario: item-voice-recording/R1-S6 Another teacher cannot add or edit a voice-recording item at any level
- **GIVEN** a logged-in teacher B with a course, a lesson and a part, and teacher A with a course, a lesson, a part and a `voice-recording` item in it
- **WHEN** teacher B, as separate requests, adds a valid `voice-recording` item using A's course, lesson and part ids, B's course id with A's lesson and part ids, and B's course and lesson ids with A's part id, and edits A's item with a valid payload, using A's ids and B's ids in the course, lesson and part places
- **THEN** every response is 404 `NOT_FOUND`, and teacher A's part still has exactly the one item with its payload and `version` unchanged

#### Scenario: item-voice-recording/R1-S7 The student view keeps the prompt, the text and the time limit, and shows no text that is absent
- **GIVEN** the `voice-recording` type and the payloads `{prompt: "Read.", text: "The cat sat.", timeLimitSeconds: 60}` and `{prompt: "Прочитайте «ёлку».", text: null, timeLimitSeconds: 180}` (unit level), and a logged-in student with a lesson open for them that holds both items
- **WHEN** `studentView` is called with each payload and each view is serialised to JSON with the application's JSON mapper, and the student reads the lesson
- **THEN** each view is an instance of the allowlist record `VoiceRecordingStudentView` with exactly the fields `prompt`, `text` and `timeLimitSeconds` (a field added to the payload and not to the view is not in it); the English JSON has exactly the keys `prompt`, `text` and `timeLimitSeconds` in this order, the Russian JSON exactly `prompt` and `timeLimitSeconds`, with no `text` key and no `null` anywhere; the lesson response has the same `content` for the two items and no other key such as `mediaId`

#### Scenario: item-voice-recording/R1-S8 The student view of corrupt data throws without echoing stored values
- **GIVEN** the `voice-recording` type and payload records built directly (not validated, unit level): (a) a `null` payload (a stored JSON `null`); (b) a payload with a `null` `prompt`, the `text` "secrettext" and `timeLimitSeconds` 777; (c) a payload with a `prompt` and a `null` `timeLimitSeconds`
- **WHEN** `studentView` is called with each payload
- **THEN** each call throws `IllegalStateException` (not a `NullPointerException`) and returns no view, and no message contains a stored value, such as "secrettext" or "777"

### Requirement: R2 A student answers a voice-recording item with their own answer file, the result is unchecked
A student SHALL submit `{"mediaId": "<canonical uuid>"}` through answers submit; the result is always `unchecked`, extra keys are ignored. The file must be an audio answer file of this student that no other answer links; any other id, an image included, gives 400 `VALIDATION_FAILED` at `mediaId` with `INVALID_FORMAT`, one identical body, nothing echoed. The same file again is allowed; a new file replaces the link and the replaced file is deleted. A student's linking submits are serialised.

#### Scenario: item-voice-recording/R2-S1 A first submit stores the answer unchecked and links the file, in English and Russian
- **GIVEN** the logged-in students "Anna Smith" (course "English B1", instruction "en", target "en") and "Борис Петров" (course "Литература 9 класс", instruction "ru"), each of teacher A, each with a lesson open for them holding a `voice-recording` item and with an answer file (F1 for Anna, F2 for Борис) uploaded through media-files R4, and the injected clock fixed
- **WHEN** Anna submits `{"mediaId": "<F1>"}` to her item and Борис submits `{"mediaId": "<F2>"}` to his
- **THEN** both responses are 200 with exactly the properties `itemId`, `result`, `submittedAt`, `complete` and `units`, `result` "unchecked", `complete` true, `units` null and `submittedAt` equal to the fixed clock at millisecond precision; `answers` has one row for each, with the item type "voice-recording", the result `unchecked`, the answer `{"mediaId": "<F1>"}` (and `<F2>`), the item version and a snapshot with the item's prompt, text and time limit; `answer_media` has exactly two rows (Anna, her item, F1) and (Борис, his item, F2); the files keep their rows and bytes; and the bodies contain no prompt or text

#### Scenario: item-voice-recording/R2-S2 A re-submit with the same file keeps the link, with a new file replaces it and deletes the old file, so a retake does not burn quota
- **GIVEN** the test limits of media-files R4-S5 (student quota 3000), a logged-in student Anna with a `voice-recording` item of an open lesson, two answer files F1 of 1000 bytes and F2 of 1000 bytes of hers, a third file F3 of 500 bytes uploaded and never submitted, and the injected clock fixed
- **WHEN** Anna submits F1, advances the clock by one minute and submits F1 again, then submits F2
- **THEN** the first two responses are 200 `unchecked` with `submittedAt` one minute apart and one `answer_media` row for F1 after the second; the third is 200 `unchecked`, `answers` still has exactly one row for Anna and the item with the answer `{"mediaId": "<F2>"}`, `answer_media` has exactly one row, for F2, the `media_files` row of F1 is gone in the same transaction and its bytes are gone after the commit (a failed byte delete is left to media-cleanup R2), reading F1 gives 404, and Anna's answer files hold 1500 bytes (F2 and F3): the replaced file frees its quota at once, the never-submitted F3 counts until media-cleanup deletes it, the grace counted from its upload

#### Scenario: item-voice-recording/R2-S3 An unknown, foreign, library, linked or malformed file id is one identical 400, and nothing changes
- **GIVEN** teacher A with the students Anna and Борис and teacher B with a student Вера, a lesson open for Anna and Борис holding the `voice-recording` items I1 and I2, Anna's answer files F1 (free), F2 (linked by her answer to I2) and F3 (linked by her answer to I1), Борис's answer file G1, Вера's answer file H1, a library audio file L1 of teacher A, and a log capture
- **WHEN** Anna submits to I1 `{"mediaId": ...}` with a random unknown uuid, the id of a deleted file, G1 (another student of the same teacher), H1 (a student of teacher B), L1 (a library file), F2 (linked to another item), the uppercase form of F1, F1 without hyphens, "not-a-uuid" and "", and Борис submits F3 (Anna's file, linked to her answer) to I1
- **THEN** every response is 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "mediaId", code: "INVALID_FORMAT"}]`, all the bodies are equal apart from `instance`, none contains a submitted id or a `rejectedValue`; Anna's answer to I1 still holds F3 with its link, F1 and G1 are free and unlinked, and `answers` and `answer_media` are unchanged

#### Scenario: item-voice-recording/R2-S4 A missing or mistyped body is a validation error, and the lookup comes first
- **GIVEN** a logged-in student with a `voice-recording` item and a theory item in an open lesson, and a free answer file F1 of theirs
- **WHEN** the student submits to the voice item `{}`, `{"mediaId": null}`, an empty body, the JSON `null`, `{"mediaId": 5}`, `{"mediaId": ["<F1>"]}`, `{"mediaId": "<F1>"} xyz` and the broken JSON `{"mediaId": "<F1>"`, and submits `{"mediaId": "<F1>"}` to the theory item and to an unknown item id
- **THEN** the responses are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "mediaId", code: "REQUIRED"}]` for the first four and `[{field: "mediaId", code: "INVALID_TYPE"}]` for the next two, 400 `MALFORMED_REQUEST` with no `errors` property for the last two of the bodies, and 404 `NOT_FOUND` for the theory item and the unknown item, and `answers` and `answer_media` have no row

#### Scenario: item-voice-recording/R2-S5 Parallel submits of one file: for two items exactly one link, for one item both succeed
- **GIVEN** a logged-in student Anna with two `voice-recording` items I1 and I2 of an open lesson and, in each round, a fresh free answer file F1 of hers
- **WHEN** in several rounds Anna submits F1 to I1 and to I2 in parallel (`support/Parallel`), and in several other rounds submits F1 to I1 twice in parallel
- **THEN** in each round of the first kind exactly one response is 200 and the other is 400 `VALIDATION_FAILED` at `mediaId` `INVALID_FORMAT`, none is 500, `answer_media` has exactly one row for F1 and the answer of the refused item has no row or keeps its earlier file; in each round of the second kind both responses are 200, `answers` has one row for I1 and `answer_media` has exactly one row for F1

#### Scenario: item-voice-recording/R2-S6 Deleting the answer removes the link and keeps the file, and a linked file cannot be deleted directly
- **GIVEN** teacher A with the students Anna and Борис, each with an answer to a `voice-recording` item and the answer file linked, and a student Вера of teacher B with a linked answer
- **WHEN** teacher A deletes Anna's item, then removes Борис from their students, and then a direct `delete from media_files` of Вера's linked file is attempted
- **THEN** after the first step Anna's answer and her `answer_media` row are gone, after the second Борис's answer and link are gone, the `media_files` rows and the bytes of both files stay (media-cleanup removes them after the grace), the direct delete is refused by the database and Вера's file, answer and link are unchanged, and no step gives a 500

#### Scenario: item-voice-recording/R2-S7 No prompt, text or file content reaches the log
- **GIVEN** a logged-in student with a `voice-recording` item with the prompt "geheimeraufgabe" and the text "secretreadtext", a free answer file whose bytes contain "secretaudiobytes", and the log output being captured
- **WHEN** the teacher adds and edits the item, and the student uploads the file, submits it, submits an unknown id and reads the file
- **THEN** the captured log output contains none of "geheimeraufgabe", "secretreadtext" and "secretaudiobytes", and it may contain the ids, the sizes and the outcomes

#### Scenario: item-voice-recording/R2-S8 An extra key in the answer body is ignored
- **GIVEN** a logged-in student Anna with a `voice-recording` item of an open lesson and a free answer file F1 of hers
- **WHEN** Anna submits `{"mediaId": "<F1>", "x": "Привет", "result": "correct", "nested": {"a": 1}}`
- **THEN** the response is 200 with the result `unchecked`, the stored answer is exactly `{"mediaId": "<F1>"}` (none of the extra keys is stored or echoed), and `answer_media` has the one row for F1

#### Scenario: item-voice-recording/R2-S9 Deactivating the teacher deletes the answers and links, the files are cleaned after the grace and the teacher can no longer read them
- **GIVEN** teacher A with the students Anna and Борис, each with an answer to a `voice-recording` item with a linked answer file, and teacher B's student Вера with a linked answer
- **WHEN** the admin deactivates teacher A (all the teacher's students are removed), then teacher A requests `GET /api/media/{F}` of Anna's file, then the clock passes the grace and a cleanup run happens
- **THEN** after the deactivation the answers and the `answer_media` rows of Anna and Борис are gone, their `media_files` rows and bytes stay, teacher A's request is 401 `UNAUTHENTICATED`, Вера's answer, link and file are unchanged, and after the run the files of Anna and Борис are gone (rows and bytes) and Вера's file stays

#### Scenario: item-voice-recording/R2-S10 A parallel upload and submit by the same student both succeed
- **GIVEN** a logged-in student Anna with a `voice-recording` item of an open lesson, an answer file F1 of hers, a valid WebM to upload, and the test limits of media-files R4-S5
- **WHEN** in several rounds Anna uploads the WebM and submits F1 to the item in parallel (`support/Parallel`)
- **THEN** in each round both responses are 200 or 201 (the upload 201, the submit 200 `unchecked`), none is 500, the new file has its row, `answer_media` has exactly one row for F1, and Anna's answer files hold the sizes of the files that exist

#### Scenario: item-voice-recording/R2-S11 A submit to an item of another type takes no student row lock
- **GIVEN** a logged-in student Anna of teacher A with a `voice-recording` item (with a free answer file F1 of hers) and a `gap-fill` item in an open lesson, and a test transaction holding Anna's user row `FOR UPDATE`
- **WHEN** Anna submits an answer to the gap-fill item and the test waits (no sleep) until a `pg_locks` or `pg_stat_activity` query shows that submit waiting, and then submits `{"mediaId": "<F1>"}` to the voice item and waits (no sleep) until a `pg_locks` or `pg_stat_activity` query shows that submit waiting, and the test transaction then commits
- **THEN** the gap-fill submit was seen waiting and is 200 after the release; the voice submit was seen waiting and is then 200 `unchecked`; neither is 500

#### Scenario: item-voice-recording/R2-S12 A file of a previous teacher cannot be submitted after the student changes teachers
- **GIVEN** a student Anna with an answer file F (a WebM, `teacher_id` of teacher A, not linked), teacher B with a `voice-recording` item of a lesson open to Anna, and a clock that has not passed the cleanup grace
- **WHEN** teacher A removes Anna, teacher B adds Anna, and Anna submits `{"mediaId": "<F>"}` to the item of teacher B
- **THEN** the response is 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "mediaId", code: "INVALID_FORMAT"}]`, a body equal apart from `instance` to the 400 of an unknown id, no `answers` row and no `answer_media` row exist, and F is unlinked

#### Scenario: item-voice-recording/R2-S13 An image answer file is refused by a voice-recording item, an audio file is still accepted
- **GIVEN** a logged-in student Anna with a `voice-recording` item I1 of an open lesson, a free image answer file P1 (a JPEG) and a free audio answer file F1 (a WebM), both uploaded through media-files R4, and a log capture
- **WHEN** Anna submits `{"mediaId": "<P1>"}` to I1 and then `{"mediaId": "<F1>"}`
- **THEN** the first response is 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "mediaId", code: "INVALID_FORMAT"}]`, a body equal to the 400 of an unknown file apart from `instance`, no `rejectedValue` and no file id, `answers` and `answer_media` have no row for Anna and P1 is still free; the second is 200 `unchecked` with the one link for F1
