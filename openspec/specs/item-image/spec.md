# item-image Specification

## Purpose
A teacher adds and edits content items of the type `image`: a file from their own media library, with an optional caption and alt text, stored as structured JSON. Each item is linked to its file, so a file in use cannot be deleted. The student view carries only the file url, caption and alt, and the student reads the file through the media-files read rule.

## Requirements

### Requirement: R1 A teacher adds, edits and removes an image item, the file link follows it, and the student sees the image
The type `image` SHALL have the payload `{mediaId, caption?, alt?}`, added and edited as items R1 and R4, stored as sent (`null` dropped, an edit replaces). The `item_media` link is written in the same transaction (an edit replaces it; a failure changes nothing) and removed with the item, part, lesson or course; the file stays and a linked file cannot be deleted. `studentView` returns `{url, caption?, alt?}`, `url` "/api/media/{mediaId}"; corrupt data throws `IllegalStateException`.

#### Scenario: item-image/R1-S1 Add an English and a Russian image item, each is stored and linked, Cyrillic is kept exactly
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en") and the course "Литература 9 класс" (instruction "ru", no target), each with a part, an uploaded PNG image F1 in the first and an uploaded JPEG image F2 in the second
- **WHEN** teacher A adds to the first part an item of the type `image` with the payload `{"mediaId": "<F1>", "caption": "A red bus in London", "alt": "A red double-decker bus on a street"}` and lists the items, and adds to the second part an item with `{"mediaId": "<F2>", "caption": "Иллюстрация к басне «Ворона и лисица»", "alt": "Ворона на ёлке держит сыр"}`
- **THEN** both add responses are 201 with the type `image`, `position` 1, `version` 1 and a payload with exactly the properties `mediaId`, `caption` and `alt` equal to the sent ones (the Russian text character by character, the guillemets and the "ё" unchanged), the stored and the listed payloads equal the sent ones, and `item_media` has exactly one row per item, for that item and its file

#### Scenario: item-image/R1-S2 The values are stored raw and a missing or null caption and alt are not stored
- **GIVEN** a logged-in teacher A with a part and an uploaded WebP image F1
- **WHEN** teacher A adds an item of the type `image` with the payload `{"mediaId": "<F1>", "caption": "  Spaced   caption <b>Hi</b> $x^2$  ", "alt": "  Alt  "}`, and then items with the payloads `{"mediaId": "<F1>"}` and `{"mediaId": "<F1>", "caption": null, "alt": null}`
- **THEN** all three responses are 201 in the positions 1, 2 and 3; the first payload is exactly as sent (the spaces, the HTML and the `$` signs untouched), the second and the third have exactly the property `mediaId` (a `null` is dropped), the stored payloads equal the responses, and `item_media` has three rows, one per item, all for F1

#### Scenario: item-image/R1-S3 Edit an image item: the payload and the link are replaced
- **GIVEN** a logged-in teacher A with an item of the type `image` with the payload `{"mediaId": "<F1>", "caption": "Old", "alt": "Old alt"}` and `version` 1, and a second uploaded image F2
- **WHEN** teacher A edits it with `version` 1 and the payload `{"mediaId": "<F2>"}`
- **THEN** the response is 200 with the type `image`, the new payload exactly as sent (replaced, not merged, so there is no `caption` or `alt` any more), `version` 2 and the same `position`, `item_media` has exactly one row for this item and it is for F2, and F1 is still in teacher A's library

#### Scenario: item-image/R1-S4 A failed edit changes neither the payload nor the link
- **GIVEN** a logged-in teacher A with an item of the type `image` with the payload `{"mediaId": "<F1>", "caption": "Keep"}` and `version` 1, a second image F2 of teacher A, and an image G of teacher B
- **WHEN** teacher A edits it, as separate requests, with `version` 1 and `{"mediaId": "<G>"}`, with `version` 1 and `{"mediaId": "<F2>", "answer": "x"}`, and with `version` 7 and `{"mediaId": "<F2>"}`
- **THEN** each response is asserted on its own: 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "payload.mediaId", code: "INVALID_FORMAT"}]`, 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "payload", code: "UNKNOWN_FIELD"}]`, and 409 `VERSION_CONFLICT`; after each the item keeps its payload and `version` 1, and `item_media` has exactly one row for this item and it is for F1

#### Scenario: item-image/R1-S5 Another teacher cannot add or edit an image item
- **GIVEN** a logged-in teacher B with an image G of their own, and teacher A with a course, a lesson, a part, an image F1 and an image item in the part
- **WHEN** teacher B adds an image item to teacher A's part with `{"mediaId": "<G>"}`, and edits teacher A's item with `{"mediaId": "<G>"}`
- **THEN** both responses are 404, teacher A's part still has exactly the one item with its payload and `version` unchanged, `item_media` has exactly one row for it and it is for F1, and the course, lesson and part levels are items R1-S6 and R1-S7

#### Scenario: item-image/R1-S6 Deleting an item, a part, a lesson or a course removes the links and keeps the files, and a linked file cannot be deleted
- **GIVEN** a logged-in teacher A with a course with two lessons, each with a part holding an image item for the same file F1, a part of the first lesson holding a second image item for F2, a further part of the first lesson holding an image item for F4, and a second course with an image item for F3
- **WHEN** teacher A deletes one image item (the one for F2), then the further part (with the item for F4), then the first lesson, and then the second course; and, with the second lesson still using F1, the `media_files` row of F1 is deleted directly in the database
- **THEN** after each deletion the `item_media` rows of the removed items are gone and the rows of the remaining items are unchanged (after the first lesson is deleted, F1 is still linked to the item of the second lesson); F1, F2, F3 and F4 are still in teacher A's library, stored, and served to teacher A; and the direct delete of F1 fails with a foreign-key violation (`ON DELETE RESTRICT`) and leaves the row, the link and the stored bytes

#### Scenario: item-image/R1-S7 The student view carries the url, caption and alt, in English and Russian, and corrupt data throws
- **GIVEN** the `image` type (unit level) and two payloads: an English one with `mediaId` M1 (a canonical lowercase UUID), the caption "A red bus" and the alt "Red bus", and a Russian one with `mediaId` M2, no caption and the alt "Ворона на ёлке"; and payload records built directly, not validated, that count as corrupt: (a) a `null` payload; (b) a `null` `mediaId` with the caption "Secret-caption-777"; (c) the `mediaId` "secret-888-not-a-uuid" with the alt "Secret-alt-999"; (d) an upper-case form of a valid UUID; (e) a UUID without hyphens; (f) the `mediaId` "1-1-1-1-1"
- **WHEN** the student view of each payload is built, and for the first two serialised to JSON with the application's JSON mapper
- **THEN** each of the first two views is an instance of the allowlist record `ImageStudentView` whose record components are exactly `[url, caption, alt]` in this order; the English JSON has exactly the keys `url`, `caption` and `alt` with `url` "/api/media/M1" (built from the parsed UUID) and the sent texts; the Russian JSON has exactly the keys `url` and `alt` with `url` "/api/media/M2", no `caption` key and no `null` value anywhere; neither JSON has a `mediaId` key or a host name; and each corrupt payload throws `IllegalStateException` (not a `NullPointerException`) with no cause chained, returns no view, and no message contains a stored value, such as "777", "888" or "999"

#### Scenario: item-image/R1-S8 A student reads an open lesson with an image item
- **GIVEN** a logged-in student "Anna Smith" assigned to the course "English B1" of teacher A, a lesson "Pictures" open for her with a part holding an image item with the title "Bus" and the payload `{"mediaId": "<F1>", "caption": "A red bus", "alt": "Red bus"}`
- **WHEN** Anna reads the lesson
- **THEN** the response is 200 and the item has exactly `id`, `type` "image", `title` "Bus", `hint` null, `maxAttempts` null and `content` equal to `{"url": "/api/media/<F1>", "caption": "A red bus", "alt": "Red bus"}`, and the body has no `mediaId` and no `payload`

### Requirement: R2 An image payload follows the limits and the file rules
An `image` payload SHALL follow items R2. `mediaId`: required, the canonical lowercase 36-character hyphenated UUID (anything else is `INVALID_FORMAT`). `caption`: optional, at most 1000; `alt`: optional, at most 300; blank is `REQUIRED`, before length. After the payload passes, the file SHALL exist, be an image and belong to the teacher; else 400 `payload.mediaId` `INVALID_FORMAT`, one response for unknown, foreign and the teacher's own audio file. One image per item; no new upload limit.

#### Scenario: item-image/R2-S1 A payload at every limit is accepted in both languages
- **GIVEN** a logged-in teacher A with a part and an uploaded image F1
- **WHEN** teacher A adds items of the type `image` for F1 with: (a) a `caption` of 1000 "a" and an `alt` of 300 "a"; (b) a `caption` of 1000 "Я" and an `alt` of 300 "я"; (c) a `caption` of 500 emoji "😀" (1000 UTF-16 code units) and an `alt` of 150 emoji
- **THEN** all three responses are 201 with the payload exactly as sent, and the stored payloads equal the sent ones

#### Scenario: item-image/R2-S2 A missing mediaId is required and a malformed or non-canonical one is an invalid format
- **GIVEN** a logged-in teacher A with a part and an uploaded image F1
- **WHEN** teacher A adds items of the type `image` with the caption "Ok" and the `mediaId` missing, `null`, `""`, `"   "` and `"\n\t  "`, and then with the `mediaId` "not-a-uuid", "12345", "1-1-1-1-1", the id of F1 in upper case, the id of F1 followed by a space, the id of F1 without its hyphens, the id of F1 in braces and the id of F1 with one character replaced by "g"
- **THEN** the first five responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.mediaId", code: "REQUIRED"}]` (not also `INVALID_FORMAT`), the last eight are 400 with `errors` exactly `[{field: "payload.mediaId", code: "INVALID_FORMAT"}]`, no body contains the sent value, and the part has no item and no link

#### Scenario: item-image/R2-S3 An unknown file, another teacher's file and the teacher's own audio file are one invalid format
- **GIVEN** a logged-in teacher A with a part, an image F1 of teacher A, an MP3 file A1 of teacher A (an own file, but audio), an image G of teacher B, and a random canonical UUID of no file
- **WHEN** teacher A adds items of the type `image` with the `mediaId` of the unknown UUID, of G and of A1, and then edits an existing image item for F1 with each of the three
- **THEN** all six responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.mediaId", code: "INVALID_FORMAT"}]`, the responses for the unknown UUID and for G have the same body apart from `instance`, no body contains the sent id, the part has no new item, the edited item keeps its payload, `version` and its link to F1, and `item_media` has no row for any of the three

#### Scenario: item-image/R2-S7 An image whose stored file is missing is an invalid format and nothing is saved
- **GIVEN** a logged-in teacher A with a part, an image item linked to an uploaded image F1, and an own image F2 whose media row exists but whose stored file is missing
- **WHEN** teacher A adds an item of the type `image` with the `mediaId` of F2, and then edits the existing item for F1 with the `mediaId` of F2
- **THEN** both responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.mediaId", code: "INVALID_FORMAT"}]`, no body contains the sent id, the part has no new item, the edited item keeps its payload, `version` and its link to F1, and `item_media` has no row for F2

#### Scenario: item-image/R2-S4 A present blank caption or alt is required, a longer one is too long
- **GIVEN** a logged-in teacher A with a part and an uploaded image F1
- **WHEN** teacher A adds items of the type `image` for F1 with: the `caption` `""`, `"   "` and 1001 spaces; the `alt` `""` and 301 spaces; a `caption` of 1001 "Я"; an `alt` of 301 "я"; a `caption` of 501 emoji "😀" (1002 UTF-16 code units); and a `caption` of a no-break space U+00A0 only (not blank)
- **THEN** the first five responses are 400 with `errors` exactly `[{field: "payload.caption", code: "REQUIRED"}]` (three times) and `[{field: "payload.alt", code: "REQUIRED"}]` (twice), the next three are 400 with `[{field: "payload.caption", code: "TOO_LONG"}]`, `[{field: "payload.alt", code: "TOO_LONG"}]` and `[{field: "payload.caption", code: "TOO_LONG"}]`, the no-break space is 201 with the caption exactly as sent, no body contains a `rejectedValue` or the sent text, and the part has exactly one item

#### Scenario: item-image/R2-S5 A wrong JSON type is an invalid type and an unknown property is rejected
- **GIVEN** a logged-in teacher A with a part and an uploaded image F1
- **WHEN** teacher A adds items of the type `image` with a valid payload changed so that: `mediaId` is 5, `mediaId` is `["<F1>"]`, `caption` is 5, `alt` is `["Привет"]`; and with a valid payload plus `"url": "/api/media/x"`, plus `"answer": "x"`, and with `{"mediaId": "bad", "caption": "", "kind": "image"}`
- **THEN** the first four responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.mediaId", code: "INVALID_TYPE"}]` (twice), `[{field: "payload.caption", code: "INVALID_TYPE"}]` and `[{field: "payload.alt", code: "INVALID_TYPE"}]`, the last three are 400 with `errors` exactly `[{field: "payload", code: "UNKNOWN_FIELD"}]` (the property name is not echoed, and the third reports no `mediaId` or `caption` error), no body contains "Привет", and the part has no item

#### Scenario: item-image/R2-S6 Errors come one per field and sorted by field, and a NUL or lone surrogate is rejected
- **GIVEN** a logged-in teacher A with a part and an uploaded image F1
- **WHEN** teacher A adds items of the type `image` with: (a) the `mediaId` "bad", a `caption` of 1001 "Я" and the `alt` "  "; (b) the `mediaId` `"   "`, the `caption` "  " and an `alt` of 301 "z"; (c) the `mediaId` of F1 and the `caption` `"a\ud800b"` (JSON escape: a lone high surrogate); (d) the `mediaId` of F1 and the `alt` `"a\u0000"`
- **THEN** all four responses are 400 with code `VALIDATION_FAILED` and `errors` exactly (a) `[{field: "payload.alt", code: "REQUIRED"}, {field: "payload.caption", code: "TOO_LONG"}, {field: "payload.mediaId", code: "INVALID_FORMAT"}]`, (b) `[{field: "payload.alt", code: "TOO_LONG"}, {field: "payload.caption", code: "REQUIRED"}, {field: "payload.mediaId", code: "REQUIRED"}]`, (c) and (d) `[{field: "payload", code: "INVALID_FORMAT"}]` (as items R2-S5), no body contains the rejected value, and the part has no item
