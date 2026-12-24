# item-audio Specification

## Purpose
A teacher adds and edits content items of the type `audio`: a file from their own media library, with an optional Markdown script that can be hidden from the student. Each item is linked to its file, so a file in use cannot be deleted. The student view carries the file url and, unless hidden, the script, and the student reads the file through the media-files read rule.

## Requirements

### Requirement: R1 A teacher adds, edits and removes an audio item, the file link follows it, and the student hears the audio
The type `audio` SHALL have the payload `{mediaId, script?, scriptHidden?}`, added and edited as items R1 and R4, stored as sent (`null` dropped, an edit replaces). The `item_media` link is written in the same transaction (an edit replaces it) and removed with the item; the file stays. The teacher sees the full payload. `studentView` returns `{url, script?}`, `url` "/api/media/{mediaId}", no `script` when hidden; corrupt data throws `IllegalStateException`.

#### Scenario: item-audio/R1-S1 Add an English and a Russian audio item, each is stored and linked, Cyrillic is kept exactly
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en") and the course "Литература 9 класс" (instruction "ru", no target), each with a part, an uploaded MP3 file A1 in the first and an uploaded M4A file A2 in the second
- **WHEN** teacher A adds to the first part an item of the type `audio` with the payload `{"mediaId": "<A1>", "script": "**Clerk:** Good morning.\n**Tom:** Two tickets, please.", "scriptHidden": false}` and lists the items, and adds to the second part an item with `{"mediaId": "<A2>", "script": "Вороне где-то бог послал кусочек сыра…\n«Ёлка» и «ёж»", "scriptHidden": true}`
- **THEN** both add responses are 201 with the type `audio`, `position` 1, `version` 1 and a payload with exactly the properties `mediaId`, `script` and `scriptHidden` equal to the sent ones (the Russian text character by character, the guillemets, the "ё", the "Ё" and the ellipsis unchanged), the stored and the listed payloads equal the sent ones (the teacher sees the hidden script and `scriptHidden` true), and `item_media` has exactly one row per item, for that item and its file

#### Scenario: item-audio/R1-S2 The values are stored raw, a missing or null optional value is not stored, and a hidden flag without a script is accepted
- **GIVEN** a logged-in teacher A with a part and an uploaded MP3 file A1
- **WHEN** teacher A adds items of the type `audio` with the payloads `{"mediaId": "<A1>", "script": "  # Heading\n\n<i>raw</i> $y$  "}`, `{"mediaId": "<A1>"}`, `{"mediaId": "<A1>", "script": null, "scriptHidden": null}` and `{"mediaId": "<A1>", "scriptHidden": true}`
- **THEN** all four responses are 201 in the positions 1 to 4; the first payload is exactly as sent (the spaces, the HTML, the Markdown and the `$` signs untouched), the second and the third have exactly the property `mediaId` (a `null` is dropped), the fourth has exactly `mediaId` and `scriptHidden` true and the item is accepted and stored as sent, the stored payloads equal the responses, and `item_media` has four rows, one per item, all for A1

#### Scenario: item-audio/R1-S3 Edit an audio item: the payload and the link are replaced
- **GIVEN** a logged-in teacher A with an item of the type `audio` with the payload `{"mediaId": "<A1>", "script": "Old script", "scriptHidden": true}` and `version` 1, and a second uploaded audio file A2
- **WHEN** teacher A edits it with `version` 1 and the payload `{"mediaId": "<A2>"}`
- **THEN** the response is 200 with the type `audio`, the new payload exactly as sent (replaced, not merged, so there is no `script` or `scriptHidden` any more), `version` 2 and the same `position`, `item_media` has exactly one row for this item and it is for A2, and A1 is still in teacher A's library

#### Scenario: item-audio/R1-S4 A failed edit changes neither the payload nor the link
- **GIVEN** a logged-in teacher A with an item of the type `audio` with the payload `{"mediaId": "<A1>", "script": "Keep"}` and `version` 1, a second audio file A2 of teacher A, and an audio file G of teacher B
- **WHEN** teacher A edits it, as separate requests, with `version` 1 and `{"mediaId": "<G>"}`, with `version` 1 and `{"mediaId": "<A2>", "answer": "x"}`, and with `version` 7 and `{"mediaId": "<A2>"}`, and with `version` 7 and `{"mediaId": "<G>"}`
- **THEN** each response is asserted on its own: 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "payload.mediaId", code: "INVALID_FORMAT"}]`, 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "payload", code: "UNKNOWN_FIELD"}]`, 409 `VERSION_CONFLICT`, and 409 `VERSION_CONFLICT` (the version is checked before the file, so the foreign file is not reported); after each the item keeps its payload and `version` 1, and `item_media` has exactly one row for this item and it is for A1

#### Scenario: item-audio/R1-S5 Another teacher cannot add, edit or read an audio item at any level
- **GIVEN** a logged-in teacher B with a course, a lesson, a part and an audio file G of their own, and teacher A with a course, a lesson, a part, an audio file A1 and an audio item in the part
- **WHEN** teacher B, as separate requests, adds an audio item with `{"mediaId": "<G>"}` using A's course, lesson and part ids, B's course id with A's lesson and part ids, and B's course and lesson ids with A's part id; edits A's item with `{"mediaId": "<G>"}` using A's ids, B's course id with A's lesson, part and item ids, B's course and lesson ids with A's part and item ids, and B's course, lesson and part ids with A's item id; and lists A's items with A's ids
- **THEN** all eight responses are 404, teacher A's part still has exactly the one item with its payload and `version` unchanged, `item_media` has exactly one row and it is for A's item and A1, and the file G is not linked

#### Scenario: item-audio/R1-S6 Adding, editing to another file and deleting an audio item writes, replaces and removes its link and keeps the files
- **GIVEN** a logged-in teacher A with a part and two uploaded audio files A1 and A2
- **WHEN** teacher A adds an audio item for A1, edits it to the payload for A2, and then deletes the item
- **THEN** after the add `item_media` has exactly one row for the item and A1, after the edit exactly one row for the item and A2, and after the delete no row for the item; A1 and A2 are still in teacher A's library, stored, and served to teacher A (the cascades from a part, a lesson and a course are proven in item-image R1-S6)

#### Scenario: item-audio/R1-S7 The student view carries the url and the script, hides a hidden script, and corrupt data throws
- **GIVEN** the `audio` type (unit level) and the payloads: (a) `mediaId` M1 (a canonical lowercase UUID), the script "Tom: Hello" and `scriptHidden` false; (b) `mediaId` M2, the script "Диктор: Добрый день" and no `scriptHidden`; (c) `mediaId` M3, the script "Secret-script-111" and `scriptHidden` true; (d) `mediaId` M4 only; (e) `mediaId` M5, `scriptHidden` true and no script; and payload records built directly, not validated, that count as corrupt: a `null` payload; a `null` `mediaId` with the script "Secret-script-777"; the `mediaId` "secret-888-not-a-uuid" with the script "Secret-script-999"; an upper-case form of a valid UUID; a UUID without hyphens; the `mediaId` "1-1-1-1-1"
- **WHEN** the student view of each payload is built, and for the first five serialised to JSON with the application's JSON mapper
- **THEN** each of the first five views is an instance of the allowlist record `AudioStudentView` whose record components are exactly `[url, script]` in this order; (a) has exactly the keys `url` and `script` with `url` "/api/media/M1" (built from the parsed UUID) and the sent text; (b) has exactly `url` and `script` with the Cyrillic text unchanged; (c), (d) and (e) have exactly `url`, and no key or value contains "Secret-script-111"; no JSON has a `mediaId` or `scriptHidden` key, a host name or a `null` value; and each corrupt payload throws `IllegalStateException` (not a `NullPointerException`) with no cause chained, returns no view, and no message contains a stored value, such as "777", "888" or "999"

#### Scenario: item-audio/R1-S8 A student reads an open lesson with audio items and then the audio with a Range request
- **GIVEN** a logged-in student "Anna Smith" assigned to the course "English B1" of teacher A, a lesson "Listening" open for her with a part holding an audio item with the title "Dialogue" and the payload `{"mediaId": "<A1>", "script": "Tom: Hello", "scriptHidden": false}` and a second audio item with `{"mediaId": "<A2>", "script": "Hidden text", "scriptHidden": true}`, where A1 is a stored MP3 file of teacher A
- **WHEN** Anna reads the lesson, and then requests the `url` of the first item with the header `Range: bytes=0-99`
- **THEN** the lesson response is 200 and the first item has exactly `id`, `type` "audio", `title` "Dialogue", `hint` null, `maxAttempts` null and `content` equal to `{"url": "/api/media/<A1>", "script": "Tom: Hello"}`, the second item has `content` equal to `{"url": "/api/media/<A2>"}`, the body has no `mediaId`, no `scriptHidden`, no "Hidden text" and no `payload`; the file response is 206 with `Content-Range` `bytes 0-99/<size>`, the `Content-Type` of the stored MP3 and the first 100 bytes of the stored file

### Requirement: R2 An audio payload follows the limits and the file rules
An `audio` payload SHALL follow items R2. `mediaId`: required, canonical lowercase UUID. `script`: optional Markdown, at most 20000; blank is `REQUIRED`. `scriptHidden`: optional boolean, else `INVALID_TYPE`, alone. The file SHALL exist, be audio and belong to the teacher; else 400 `payload.mediaId` `INVALID_FORMAT`, the same for unknown, foreign and image files.

#### Scenario: item-audio/R2-S1 A payload at every limit is accepted in both languages
- **GIVEN** a logged-in teacher A with a part and an uploaded audio file A1
- **WHEN** teacher A adds items of the type `audio` for A1 with: (a) a `script` of 20000 "a"; (b) a `script` of 20000 "я"; (c) a `script` of 10000 emoji "😀" (20000 UTF-16 code units)
- **THEN** all three responses are 201 with the payload exactly as sent, and the stored payloads equal the sent ones

#### Scenario: item-audio/R2-S2 A missing mediaId is required and a malformed or non-canonical one is an invalid format
- **GIVEN** a logged-in teacher A with a part and an uploaded audio file A1
- **WHEN** teacher A adds items of the type `audio` with the script "Ok" and the `mediaId` missing, `null`, `""`, `"   "` and `"\n\t  "`, and then with the `mediaId` "not-a-uuid", "12345", "1-1-1-1-1", the id of A1 in upper case, the id of A1 followed by a space, the id of A1 without its hyphens, the id of A1 in braces and the id of A1 with one character replaced by "g"
- **THEN** the first five responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.mediaId", code: "REQUIRED"}]` (not also `INVALID_FORMAT`), the last eight are 400 with `errors` exactly `[{field: "payload.mediaId", code: "INVALID_FORMAT"}]`, no body contains the sent value, and the part has no item and no link

#### Scenario: item-audio/R2-S3 An unknown file, another teacher's file and the teacher's own image file are one invalid format
- **GIVEN** a logged-in teacher A with a part, an audio file A1 of teacher A, a PNG file P1 of teacher A (an own file, but an image), an audio file G of teacher B, and a random canonical UUID of no file
- **WHEN** teacher A adds items of the type `audio` with the `mediaId` of the unknown UUID, of G and of P1, and then edits an existing audio item for A1 with each of the three
- **THEN** all six responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.mediaId", code: "INVALID_FORMAT"}]`, the responses for the unknown UUID and for G have the same body apart from `instance`, no body contains the sent id, the part has no new item, the edited item keeps its payload, `version` and its link to A1, and `item_media` has no row for any of the three

#### Scenario: item-audio/R2-S4 A present blank script is required, a longer one is too long
- **GIVEN** a logged-in teacher A with a part and an uploaded audio file A1
- **WHEN** teacher A adds items of the type `audio` for A1 with: the `script` `""`, `"   "` and 20001 spaces; a `script` of 20001 "я"; a `script` of 10001 emoji "😀" (20002 UTF-16 code units); a `script` of 20001 "z"; and a `script` of a no-break space U+00A0 only (not blank)
- **THEN** the first three responses are 400 with `errors` exactly `[{field: "payload.script", code: "REQUIRED"}]`, the next three are 400 with `[{field: "payload.script", code: "TOO_LONG"}]`, the no-break space is 201 with the script exactly as sent, no body contains a `rejectedValue` or the sent text, and the part has exactly one item

#### Scenario: item-audio/R2-S5 A wrong JSON type is rejected for every field and an unknown property is rejected
- **GIVEN** a logged-in teacher A with a part and an uploaded audio file A1
- **WHEN** teacher A adds items of the type `audio` with a valid payload changed so that: `mediaId` is 5, `script` is `["Привет"]`; with `scriptHidden` `"true"`, `1`, `"yes"` and `["x"]`; and with a valid payload plus `"url": "/api/media/x"`, plus `"answer": "x"`, and with `{"mediaId": "bad", "script": "", "kind": "audio"}`
- **THEN** the first two responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.mediaId", code: "INVALID_TYPE"}]` and `[{field: "payload.script", code: "INVALID_TYPE"}]`, the four `scriptHidden` responses are 400 with `errors` exactly `[{field: "payload.scriptHidden", code: "INVALID_TYPE"}]`, the last three are 400 with `errors` exactly `[{field: "payload", code: "UNKNOWN_FIELD"}]` (the property name is not echoed, and the third reports no `mediaId` or `script` error), no body contains "Привет", and the part has no item

#### Scenario: item-audio/R2-S6 Constraint errors come one per field and sorted by field, a type error comes alone, and a NUL or lone surrogate is rejected
- **GIVEN** a logged-in teacher A with a part and an uploaded audio file A1
- **WHEN** teacher A adds items of the type `audio` with: (a) the `mediaId` "bad" and the `script` "  "; (b) the `mediaId` `"   "` and a `script` of 20001 "z"; (c) the `mediaId` of A1 and the `script` `"a\ud800b"` (JSON escape: a lone high surrogate); (d) the `mediaId` of A1 and the `script` `"a\u0000"`; (e) the `mediaId` "bad", the `script` "  " and `scriptHidden` `"x"` (a type error mixed with constraint errors)
- **THEN** all five responses are 400 with code `VALIDATION_FAILED` and `errors` exactly (a) `[{field: "payload.mediaId", code: "INVALID_FORMAT"}, {field: "payload.script", code: "REQUIRED"}]`, (b) `[{field: "payload.mediaId", code: "REQUIRED"}, {field: "payload.script", code: "TOO_LONG"}]`, (c) and (d) `[{field: "payload", code: "INVALID_FORMAT"}]` (as items R2-S5), (e) `[{field: "payload.scriptHidden", code: "INVALID_TYPE"}]` alone (Jackson reports a type error before the constraints, so no `mediaId` or `script` error), no body contains the rejected value, and the part has no item

#### Scenario: item-audio/R2-S7 An audio whose stored file is missing is an invalid format and nothing is saved
- **GIVEN** a logged-in teacher A with a part, an audio item linked to an uploaded audio A1, and an own audio file A2 whose media row exists but whose stored file is missing
- **WHEN** teacher A adds an item of the type `audio` with the `mediaId` of A2, and then edits the existing item for A1 with the `mediaId` of A2
- **THEN** both responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.mediaId", code: "INVALID_FORMAT"}]`, no body contains the sent id, the part has no new item, the edited item keeps its payload, `version` and its link to A1, and `item_media` has no row for A2
