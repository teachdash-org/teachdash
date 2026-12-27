# item-gap-fill Specification

## Purpose
A teacher adds and edits items of the type `gap-fill` ("fill in the blanks"): a text with gaps and the accepted answers of each gap, stored as structured JSON. The student view of the payload carries the texts and the gap positions but never the accepted answers.

## Requirements

### Requirement: R1 A teacher adds and edits a gap-fill item, and the student view hides the answers
The type `gap-fill` SHALL have the payload `{segments}` of `{type: "text", text}` and `{type: "gap", answers: [string]}`, added and edited as items R1 and R4; a gap is its 0-based position among the gaps; text and answers are stored as sent. `studentView` SHALL return `{"segments": [...]}` as an allowlist: texts with `text`, gaps as `{type: "gap"}` only. Corrupt data throws `IllegalStateException`, no stored value in its message (R1-S10).

#### Scenario: item-gap-fill/R1-S1 Add an English gap-fill item, it is stored and listed exactly
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en") with a part
- **WHEN** teacher A adds an item of the type `gap-fill` with the payload `{"segments": [{"type": "text", "text": "I "}, {"type": "gap", "answers": ["go", "walk"]}, {"type": "text", "text": " to school every day."}]}` and then lists the items of the part
- **THEN** the add response is 201 with the type `gap-fill`, `position` 1, `version` 1 and exactly the payload that was sent (the segments in the same order, `go` before `walk`), no segment has a property it was not sent with (no `null` field), and the stored payload and the listed payload equal the sent one

#### Scenario: item-gap-fill/R1-S2 Add a Russian gap-fill item, Cyrillic is kept exactly, "ё" and "е" stay distinct
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" (instruction "ru", no target) with a part
- **WHEN** teacher A adds an item of the type `gap-fill` with the payload `{"segments": [{"type": "text", "text": "  Вставьте слово: «Ёж» и "}, {"type": "gap", "answers": ["ёлка", "елка", "Ёлка"]}, {"type": "text", "text": ".  "}]}`
- **THEN** the response is 201 and the payload equals the sent one character by character (the leading and trailing spaces of the text segments, the guillemets and the three answers "ёлка", "елка" and "Ёлка" as three distinct answers in this order), and the stored payload has the same segments

#### Scenario: item-gap-fill/R1-S3 Answers are stored raw, with no trim, case change or normalisation
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds an item of the type `gap-fill` with one gap whose answers are `" go "`, `"GO"`, `"go"`, `"é"` (U+00E9) and `"é"` written as "e" followed by U+0301 (the same letter, decomposed)
- **THEN** the response is 201 and the answers are exactly these five strings in this order (the spaces kept, "GO" and "go" both kept, the composed and the decomposed "é" both kept as different strings), and the stored payload has the same five answers

#### Scenario: item-gap-fill/R1-S4 A gap may be first, last, next to another gap or the only segment
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `gap-fill` with the segments `[gap, text, gap]`, `[gap, gap, text]` (two adjacent gaps), `[text, gap, gap]` and `[gap]`
- **THEN** all four responses are 201 with the segments exactly as sent, in the positions 1 to 4

#### Scenario: item-gap-fill/R1-S5 Edit a gap-fill item: the payload is replaced, the gaps are numbered anew
- **GIVEN** a logged-in teacher A with an item of the type `gap-fill` with the segments `[text "She ", gap ["is"], text " a teacher and he ", gap ["is"], text " a doctor."]` and `version` 1
- **WHEN** teacher A edits it with `version` 1 and the payload `{"segments": [gap ["She"], text " is a teacher and he ", gap ["is", "'s"], text " a doctor."]}` (the first gap is now a different one, and one gap has two answers)
- **THEN** the response is 200 with the type `gap-fill`, the new payload exactly as sent (replaced, not merged), `version` 2 and the same `position`, and the stored payload has the new segments, so the gap at index 1 now has the answers "is" and "'s"

#### Scenario: item-gap-fill/R1-S6 Editing a gap-fill item follows the gap-fill rules and a bad edit changes nothing
- **GIVEN** a logged-in teacher A with an item of the type `gap-fill` with a valid payload and `version` 1
- **WHEN** teacher A edits it with `version` 1 and the payloads `{"segments": [{"type": "text", "text": "No gap here."}]}` and `{"segments": [{"type": "gap", "answers": []}]}`
- **THEN** both responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.segments", code: "REQUIRED"}]` and `[{field: "payload.segments[0].answers", code: "REQUIRED"}]`, and the item keeps its payload and `version` 1

#### Scenario: item-gap-fill/R1-S7 Another teacher cannot add or edit a gap-fill item
- **GIVEN** a logged-in teacher B, and teacher A with a part and a gap-fill item in it
- **WHEN** teacher B adds a gap-fill item to teacher A's part and edits teacher A's item with a valid payload
- **THEN** both responses are 404, and teacher A's part still has exactly the one item with its payload and `version` unchanged

#### Scenario: item-gap-fill/R1-S8 The student view keeps the text and shows each gap as a bare gap
- **GIVEN** the `gap-fill` type and a payload with the segments `[text "I ", gap ["go", "walk"], text " to school.", gap ["x"]]` (unit level)
- **WHEN** `studentView` is called with the payload
- **THEN** the result is `{"segments": [...]}` with exactly the property `segments` and four segments in the same order: `{type: "text", text: "I "}`, `{type: "gap"}`, `{type: "text", text: " to school."}` and `{type: "gap"}`, a gap has no other property (no answers, no count, no length, no index), and the two gaps with different answer lists give identical views

#### Scenario: item-gap-fill/R1-S9 The serialised student view contains no accepted answer, in English and Russian
- **GIVEN** the `gap-fill` type and two payloads: an English one with the gaps `["goes", "walks"]` and `["brings"]`, and a Russian one with the gaps `["Ёжик", "ёжик", "ежик"]` and `["мышь"]`, each with text segments that do not contain any answer
- **WHEN** each payload's student view is serialised to JSON with the application's JSON mapper
- **THEN** the JSON of each view is an object with the property `segments`, and it contains no accepted answer string as a substring, nor the property name `answers`, and every text segment appears exactly

#### Scenario: item-gap-fill/R1-S10 The student view of corrupt data throws without echoing stored values
- **GIVEN** the `gap-fill` type and payload records built directly (not validated, unit level): (a) a `null` payload (a stored JSON `null`); (b) `segments` `null`; (c) a `null` segment; (d) a segment of the unknown type "secret-type"; (e) a text segment with a `null` `text`; (f) an empty `segments` list
- **WHEN** `studentView` is called with each payload
- **THEN** each call throws `IllegalStateException` with a fixed message (not a `NullPointerException`) and returns no view, the messages of (c), (d), (e) and (f) are identical, and no message contains "secret-type" or any other stored value

### Requirement: R2 A gap-fill payload follows the limits and structure rules
A `gap-fill` payload SHALL follow items R2. Limits (`TOO_LONG`): 51 segments, 25 gaps, 500 characters per text, 5 answers per gap, 100 per answer (UTF-16). A repeated answer is `INVALID_FORMAT`. A repeat is an exact match with an earlier value and is reported at the later one. A gap with no or empty `answers` still counts as a gap; a null, typeless or unknown-type segment does not. A known property in the wrong segment type is reported at its path (`UNKNOWN_FIELD`), an unknown one as `payload`.

#### Scenario: item-gap-fill/R2-S1 A payload at every limit is accepted in both languages
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `gap-fill` with: (a) 26 text segments of 500 English letters ("a") alternating with 25 gaps (51 segments), each gap with the answer "go"; (b) one gap with 5 different answers of 100 Cyrillic letters each ("Я" repeated, then a distinguishing letter at the end of each); (c) a text segment of 500 Cyrillic letters ("Я") and a gap with one answer of 50 emoji "😀" (100 UTF-16 code units); (d) a text segment of 250 emoji "😀" (500 UTF-16 code units) and a gap with the answer "go"
- **THEN** all four responses are 201 with the payload exactly as sent, and the stored payloads equal the sent ones

#### Scenario: item-gap-fill/R2-S2 A text, an answer, an answer list or a segment list over its limit is too long
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `gap-fill` with: (a) a text segment of 501 Cyrillic letters ("Я") and a valid gap; (b) a text segment of 251 emoji "😀" (502 UTF-16 code units) and a valid gap; (c) a gap with an answer of 101 English letters ("a"); (d) a gap with an answer of 51 emoji "😀" (102 UTF-16 code units); (e) a gap with 6 different answers; (f) 52 segments (26 gaps alternating with 26 texts)
- **THEN** all responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.segments[0].text", code: "TOO_LONG"}]` for (a) and (b), `[{field: "payload.segments[0].answers[0]", code: "TOO_LONG"}]` for (c) and (d), `[{field: "payload.segments[0].answers", code: "TOO_LONG"}]` for (e) and `[{field: "payload.segments", code: "TOO_LONG"}]` for (f) (no body contains a `rejectedValue` or the sent text), and the part has no item

#### Scenario: item-gap-fill/R2-S3 More than 25 gaps are too many
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds an item of the type `gap-fill` with 26 adjacent gaps, each with the answer "go" (26 segments, within the segment limit)
- **THEN** the response is 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.segments", code: "TOO_LONG"}]`, and the part has no item

#### Scenario: item-gap-fill/R2-S4 A missing or empty text, and a payload without a gap, are required
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `gap-fill` with the segments: (a) `[gap ["go"], {"type": "text"}]`; (b) `[gap ["go"], {"type": "text", "text": null}]`; (c) `[gap ["go"], text ""]`; (d) only `[text "No gap here."]`; and with the payloads (e) `{"segments": []}`, (f) `{"segments": null}` and (g) `{}`
- **THEN** all responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.segments[1].text", code: "REQUIRED"}]` for (a), (b) and (c), and `[{field: "payload.segments", code: "REQUIRED"}]` for (d), (e), (f) and (g), and the part has no item

#### Scenario: item-gap-fill/R2-S5 A gap needs answers, and every answer must be non-blank
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `gap-fill` with the gap `{"type": "gap"}` (no `answers`), `{"type": "gap", "answers": null}`, `{"type": "gap", "answers": []}`, `{"type": "gap", "answers": ["go", ""]}`, `{"type": "gap", "answers": ["  ", "go"]}` and `{"type": "gap", "answers": ["go", null]}`, each as the second segment after a text segment
- **THEN** the first three responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.segments[1].answers", code: "REQUIRED"}]` (the gap with no answers still counts as a gap, so there is no `payload.segments` error), the next three have `errors` exactly `[{field: "payload.segments[1].answers[1]", code: "REQUIRED"}]`, `[{field: "payload.segments[1].answers[0]", code: "REQUIRED"}]` and `[{field: "payload.segments[1].answers[1]", code: "REQUIRED"}]`, and the part has no item

#### Scenario: item-gap-fill/R2-S6 A repeated answer in a gap is rejected only on an exact match
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds an item of the type `gap-fill` with the gap answers `["go", "walk", "go"]`, then one with `["Ёлка", "ёлка", "елка", "Ёлка"]` (5 answers are the limit, 4 are used), and then one with `["go", "Go", " go", "go "]` and, in another gap of the same item, `["go"]`
- **THEN** the first response is 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.segments[0].answers[2]", code: "INVALID_FORMAT"}]` (the later answer), the second is 400 with `errors` exactly `[{field: "payload.segments[0].answers[3]", code: "INVALID_FORMAT"}]`, the third is 201 with all answers exactly as sent (different case, a leading and a trailing space make different answers; the same answer in two gaps is allowed), and the part has exactly one item

#### Scenario: item-gap-fill/R2-S7 Two adjacent text segments are rejected on the second
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `gap-fill` with the segments `[text "A", text "B", gap ["go"]]` and `[gap ["go"], text "A", text "B", text "C"]`
- **THEN** both responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.segments[1]", code: "INVALID_FORMAT"}]` and `[{field: "payload.segments[2]", code: "INVALID_FORMAT"}, {field: "payload.segments[3]", code: "INVALID_FORMAT"}]`, and the part has no item

#### Scenario: item-gap-fill/R2-S8 A field of the other segment type, or an unknown property, is rejected
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `gap-fill` with: (a) a gap with a `text` ("go"); (b) a text segment with `answers: ["go"]`; (c) a text segment with `answers: []`; (d) a segment `{"type": "text", "text": "Hi", "hint": "x"}`; (e) the payload `{"segments": [...valid...], "caption": "Intro"}`; (f) a gap with `"id": "seg-7731"`
- **THEN** all responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.segments[1].text", code: "UNKNOWN_FIELD"}]` for (a), `[{field: "payload.segments[0].answers", code: "UNKNOWN_FIELD"}]` for (b) and (c) (a known property in the wrong segment type, reported at its path), and `[{field: "payload", code: "UNKNOWN_FIELD"}]` for (d), (e) and (f) (a truly unknown property; the name is not echoed), and the part has no item

#### Scenario: item-gap-fill/R2-S9 A missing, blank or unknown segment type and a null segment are rejected
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `gap-fill` with the segments (each after a valid gap): `[{"text": "Hi"}]`, `[{"type": null, "text": "Hi"}]`, `[{"type": " ", "text": "Hi"}]`, `[{"type": "image", "text": "Hi"}]`, `[{"type": "Gap", "answers": ["go"]}]` and `[null]`
- **THEN** all responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.segments[1].type", code: "REQUIRED"}]` for the first three, `[{field: "payload.segments[1].type", code: "INVALID_FORMAT"}]` for the next two, and `[{field: "payload.segments[1]", code: "REQUIRED"}]` for the last, and the part has no item

#### Scenario: item-gap-fill/R2-S10 A value of the wrong JSON type is rejected with its path
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `gap-fill` with the payloads: `{"segments": "text"}`, `{"segments": {}}`, `{"segments": ["text"]}`, `{"segments": [{"type": 5, "text": "Hi"}]}`, `{"segments": [{"type": "text", "text": ["Привет"]}]}`, `{"segments": [{"type": "gap", "answers": "go"}]}` and `{"segments": [{"type": "gap", "answers": ["go", 5]}]}`
- **THEN** all responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.segments", code: "INVALID_TYPE"}]` for the first two, `[{field: "payload.segments[0]", code: "INVALID_TYPE"}]`, `[{field: "payload.segments[0].type", code: "INVALID_TYPE"}]`, `[{field: "payload.segments[0].text", code: "INVALID_TYPE"}]`, `[{field: "payload.segments[0].answers", code: "INVALID_TYPE"}]` and `[{field: "payload.segments[0].answers[1]", code: "INVALID_TYPE"}]`, no body contains "Привет", and the part has no item

#### Scenario: item-gap-fill/R2-S11 Limits are checked first, the structure rules after, and all structure errors come together
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `gap-fill` with the segments `[text <501 English letters>, gap ["go", "go"]]`, then `[text "A", text "B", gap ["go", "go"], gap ["", "x"]]`, then `[text "A", gap ["go", "go"]]` (the first payload's text shortened to "A"), and then a gap `["go"]` that also carries a `text` of 501 English letters after the text "A"
- **THEN** the first response is 400 with `errors` exactly `[{field: "payload.segments[0].text", code: "TOO_LONG"}]` (the duplicate is not reported yet), the second is 400 with `errors` exactly `[{field: "payload.segments[1]", code: "INVALID_FORMAT"}, {field: "payload.segments[2].answers[1]", code: "INVALID_FORMAT"}, {field: "payload.segments[3].answers[0]", code: "REQUIRED"}]` (sorted by field), the third is 400 with `errors` exactly `[{field: "payload.segments[1].answers[1]", code: "INVALID_FORMAT"}]`, the fourth is 400 with `errors` exactly `[{field: "payload.segments[1].text", code: "TOO_LONG"}]` (Bean Validation runs first, so not `UNKNOWN_FIELD`), and the part has no item

#### Scenario: item-gap-fill/R2-S12 Whitespace-only text between gaps is accepted
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `gap-fill` with the segments `[text "I ", gap ["go"], text " ", gap ["walk"], text " to school."]` (the text " " separates two gaps) and `[gap ["go"], text "\n", gap ["walk"], text "  \n\t"]` (a line break between gaps, a whitespace-only text last)
- **THEN** both responses are 201 with the segments exactly as sent (the whitespace-only texts kept), in the positions 1 and 2

#### Scenario: item-gap-fill/R2-S13 A NUL in an answer and a lone surrogate in a text are rejected as `payload`
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `gap-fill` with the segments `[text "A", gap ["a\u0000b"]]` and `[text "a\ud800b", gap ["go"]]` (JSON escapes: a NUL and a lone high surrogate are characters of the string)
- **THEN** both responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload", code: "INVALID_FORMAT"}]` (no nested path, not 500), no body contains the rejected value, and the part has no item

#### Scenario: item-gap-fill/R2-S14 A payload with exactly 25 adjacent gaps is accepted
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds an item of the type `gap-fill` with 25 adjacent gaps, each with the answer "go" (25 segments)
- **THEN** the response is 201 with the segments exactly as sent, and the part has exactly one item

#### Scenario: item-gap-fill/R2-S15 A null, typeless or unknown-type segment does not count as a gap
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `gap-fill` with the segments `[text "Hi", {"type": "image"}]`, `[text "Hi", null]`, `[text "Hi", {"answers": ["go"]}]`, and with 25 gaps (each with the answer "go") followed by one segment `{"type": "image"}`
- **THEN** all responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.segments", code: "REQUIRED"}, {field: "payload.segments[1].type", code: "INVALID_FORMAT"}]`, `[{field: "payload.segments", code: "REQUIRED"}, {field: "payload.segments[1]", code: "REQUIRED"}]`, `[{field: "payload.segments", code: "REQUIRED"}, {field: "payload.segments[1].type", code: "REQUIRED"}]` and `[{field: "payload.segments[25].type", code: "INVALID_FORMAT"}]` (the unknown-type segment is not the 26th gap, so there is no `TOO_LONG`), and the part has no item

### Requirement: R3 A gap-fill item can ignore punctuation
A gap-fill payload MAY have a boolean `ignorePunctuation` (`null` = absent; R1), omitted by `studentView`. When `true`, as an exception to answers R4's order (only R4-S8's "inner punctuation is not ignored" fails), check and marks add a step on both sides after the R5 rules and NFC: each of `.,;:!?…¿¡"()[]{}‚‹›‒―`, and each `'` or `-` not between two letters, digits or combining marks, SHALL become a space, except in numbers (R3-S6); spaces collapse and strip; no text is emptied.

#### Scenario: item-gap-fill/R3-S1 The flag is added, listed and edited as sent, and null or absent leaves no property
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en") with a part
- **WHEN** teacher A adds four items of the type `gap-fill` with the same segments (one gap) and with `ignorePunctuation` `true`, `false`, `null` and absent, lists the items of the part, then edits the fourth item to `true` and the first item to a payload without the property, and lists them again
- **THEN** the four adds are 201 and the first list holds `ignorePunctuation` `true` for the first item, `false` for the second and no such property for the third and the fourth; both edits are 200 with `version` 2 and the second list shows the fourth item with `true` and the first without the property; each response payload and stored payload has the same properties as the listed one

#### Scenario: item-gap-fill/R3-S2 A flag that is not a boolean, or inside a segment, is rejected, and the limits stay
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `gap-fill` with: a valid gap and `ignorePunctuation` `"true"`, `1`, `""`, `[]` and `{}`; a gap segment that itself has `"ignorePunctuation": true`; `ignorePunctuation` `true` with an accepted answer of 101 letters "a"; and `ignorePunctuation` `true` with the accepted answers `["go.", "go"]`
- **THEN** the first five responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.ignorePunctuation", code: "INVALID_TYPE"}]`; the sixth has `errors` exactly `[{field: "payload", code: "UNKNOWN_FIELD"}]`; the seventh exactly `[{field: "payload.segments[0].answers[0]", code: "TOO_LONG"}]`; the eighth is 201 (a repeat is still only an exact match), and the part has exactly that one item

#### Scenario: item-gap-fill/R3-S3 An English dictation is correct without its punctuation, only on a flagged item
- **GIVEN** a logged-in student with an open lesson in an English course holding three gap-fill items with the gaps ("If it rains, we stay in.") and ("we stay in"), with `ignorePunctuation` `true` on the first, absent on the second and `false` on the third
- **WHEN** the student submits ["if it rains we stay in", "We stay, in."] to all three items, then ["If it rains — we stay in!", "(we stay in)"] and ["if it rains we stay out", "we stay in"] to the first, each as a first answer: the teacher resets the item's answer (answers R16) before the next submit to it
- **THEN** the first item's results are `correct`, `correct` and `wrong` in that order of submits, and the second and third items' results are `wrong`

#### Scenario: item-gap-fill/R3-S4 A Russian dictation ignores commas, guillemets, a dash between words and ё
- **GIVEN** a logged-in student with an open lesson in a course with the instruction language "ru" holding two gap-fill items with the gap ("Он сказал: «Москва — наша ёлка», и ушёл."), the first with `ignorePunctuation` `true`, the second without it
- **WHEN** the student submits ["он сказал москва наша елка и ушел"] and ["Он сказал, Москва – наша ёлка! И ушёл?"] to both, and ["он сказал москва ваша елка и ушел"] to the first, each as a first answer: the teacher resets the item's answer (answers R16) before the next submit to it
- **THEN** the first two submits are `correct` on the first item and `wrong` on the second, and the last one is `wrong`

#### Scenario: item-gap-fill/R3-S5 Apostrophes and hyphens count inside a word and are ignored elsewhere
- **GIVEN** `'` and `-` (after the quote and dash mapping of answers R4) counting only between two letters, digits or combining marks, and a logged-in student with flagged gap-fill items in open lessons: in an English course one with the gaps ("don't"), ("well-known"), ("dogs'"), ("'s"), ("'yes'"), ("rock 'n' roll"), ("q\u0301-tip"), ("-ing") and ("well-"), in a Russian course one with the gaps ("из-за"), ("Москва — столица") and ("5-10")
- **WHEN** the student submits ["don’t", "well–known", "dogs", "s", "yes", "rock n roll", "q\u0301-tip", "ing", "well"] and ["из-за", "москва столица", "5-10"], then the same answers with one gap changed at a time to "dont", "well known", "q\u0301 tip", "из за", "москва-столица" and "5 10", each as a first answer: the teacher resets the item's answer (answers R16) before the next submit to it
- **THEN** the first two submits are `correct` and each of the six others is `wrong`

#### Scenario: item-gap-fill/R3-S6 Numbers keep their signs and separators, and symbols still count
- **GIVEN** `.`, `,` and `:` between two digits being kept (digits of the number rule are `0`-`9`), a number keeping its leading `-`, `.` or `-.` when no letter, digit or `.` stands directly before that sign, and `% / \ @ + № # & * = $ ~` still counting; a logged-in student with flagged gap-fill items in open lessons: in an "en" course one with the gaps ("-5"), (".5"), ("-.5"), ("0.5"), ("1,000"), ("10:30"), ("wait 5") and ("p. 5") and one with a gap ("x<s>y") per symbol s of that list; in a "ru" course one with the gaps ("-5"), ("0,5"), ("№ 5") and ("стр. 5")
- **WHEN** the student submits ["(-5).", "(.5)", "(-.5)", "(0,5),", "1,000!", "«10:30»", "wait...5", "p.5"], the accepted strings "x<s>y" to the symbol item, and ["\u22125.", "0.5;", "(№ 5)", "стр.5"] to the "ru" item; then, one gap changed at a time, "x y" for "x<s>y" for each symbol s, "5" for "-5", "5" for ".5", "-5" for "-.5", "05" for "0.5", "1000" for "1,000", "10 30" for "10:30", and in the "ru" item "5", "05" and "5" for the first three gaps, each as a first answer: the teacher resets the item's answer (answers R16) before the next submit to it
- **THEN** the first submit to each of the three items is `correct`, and every submit with a changed gap is `wrong`

#### Scenario: item-gap-fill/R3-S7 Each ignored character is a space, and a text is never emptied
- **GIVEN** a logged-in student with flagged gap-fill items in an open English lesson with the gaps ("one two"), ("yes,no"), ("e.g."), ("in"), and ("!"), ("?"), ("«»")
- **WHEN** the student submits "one<c>two" for ("one two") for each c of `.,;:!?…¿¡"()[]{}‚‹›‒―«»“”„`; "yes no" and "yes , no" for ("yes,no"); "e g" for ("e.g."); "in ." and "( in )" for ("in"); and ["!", "?", "\"\""] for the last three; and then "yesno", "eg", ["?", "?", "«»"] and ["!", "?", ""], each as a first answer: the teacher resets the item's answer (answers R16) before the next submit to it
- **THEN** every submit before "yesno" is `correct` and the last four are `wrong`

#### Scenario: item-gap-fill/R3-S8 Another teacher cannot add or edit an item with the flag
- **GIVEN** teacher A with a part holding a gap-fill item without the flag, and a logged-in teacher B
- **WHEN** teacher B adds a gap-fill item with `ignorePunctuation` `true` to teacher A's part and edits teacher A's item with the same payload, and then teacher A sends the same two requests
- **THEN** teacher B's responses are 404 and the part still holds only the unchanged item at `version` 1; teacher A's add is 201 and edit 200, both with the flag

#### Scenario: item-gap-fill/R3-S9 The student does not see the flag, and a flag edit keeps the stored result until the next submit
- **GIVEN** teacher A and a student with an open lesson holding a flagged gap-fill item with the gaps ("Yes, sir.") and ("cat")
- **WHEN** the student reads the lesson, submits ["yes sir", "dog"] and reads the answers, submits ["yes sir", "cat"], teacher A edits the flag to `false`, the student and teacher A read the answers, and the student submits ["yes sir", "cat"] again and reads them
- **THEN** the lesson's item payload is exactly `{"segments": [...]}` without answers or `ignorePunctuation`; the first read has the result `wrong`, `marks` ["correct", "wrong"] and `acceptedAnswers` [["Yes, sir."], ["cat"]]; after the edit both reads keep `correct`, `marks` ["correct", "correct"] and `itemChanged` true, and teacher A's `item.payload` has `ignorePunctuation` `true`; the last read has `wrong` and `marks` ["wrong", "correct"]

#### Scenario: item-gap-fill/R3-S10 The flag of one item changes no other item's check
- **GIVEN** a logged-in student with an open English lesson holding a flagged gap-fill item, a gap-fill item without the flag and a `gap-fill-word-box` item, each with the single gap ("wait, stop")
- **WHEN** the student submits ["wait stop"] to all three
- **THEN** the flagged item's result is `correct` and the other two are `wrong`
