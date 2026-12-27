# item-wordlist Specification

## Purpose
A teacher adds and edits content items of the type `wordlist`: up to 50 words with translations and a translation language, or, in a course without a target language, terms with definitions and no translation language needed, stored as structured JSON. The student reads the item as stored, in order, and adds selected or all of its words to their own dictionary in one transaction, as words in the language pair of the course target language and the item's translation language, or as terms of the course when it has no target language. There is no answer.

## Requirements

### Requirement: R1 A teacher adds and edits a wordlist item with a translation language and words
The type `wordlist` SHALL have the content-only payload `{translationLanguage?, words: [{word, translation}]}`, handled by the item endpoints (items R1, R4) in any course, stored as sent. `translationLanguage`: a `languages` code, else `INVALID_FORMAT`; `REQUIRED` only in a course with a target language. `words`: 1-50 (`REQUIRED`, `TOO_LONG`), no null row, duplicates allowed; `word` 1-100, `translation` 1-200 with a target language, else 1-500, not blank (items R5). Errors: items R2.

#### Scenario: item-wordlist/R1-S1 Add an English wordlist item, it is stored and listed exactly
- **GIVEN** a logged-in teacher A with the course "English B1" (instruction "en", target "en") with a part
- **WHEN** teacher A adds an item of the type `wordlist` with the payload `{"translationLanguage": "ru", "words": [{"word": "apple", "translation": "яблоко"}, {"word": "to give up", "translation": "сдаваться"}]}` and then lists the items of the part
- **THEN** the add response is 201 with the type `wordlist`, `position` 1, `version` 1 and a payload with exactly the properties `translationLanguage` and `words`, equal to the sent ones in the sent order, and the stored payload and the listed payload equal the sent one

#### Scenario: item-wordlist/R1-S2 Add a Russian wordlist item in a course with no target language, Cyrillic is kept exactly
- **GIVEN** a logged-in teacher A with the course "Литература 9 класс" (instruction "ru", no target language) with a part
- **WHEN** teacher A adds an item of the type `wordlist` with the payload `{"translationLanguage": "en", "words": [{"word": "Ёлка", "translation": "fir tree"}, {"word": "елка", "translation": "Christmas tree"}, {"word": "Ёлка", "translation": "spruce"}]}`
- **THEN** the response is 201 with the payload equal to the sent one character by character, all three rows kept in order (duplicate words and the ё and е rows are allowed), and the stored payload equals the response

#### Scenario: item-wordlist/R1-S3 The values are stored raw, with no trim, case change or normalisation, and any listed language is accepted
- **GIVEN** a logged-in teacher A with a part of the course "English B1" (instruction "en", target "en")
- **WHEN** teacher A adds items of the type `wordlist` with the payloads `{"translationLanguage": "uk", "words": [{"word": "  Spaced   Word ", "translation": "<b>x</b> $x^2$"}]}`, `{"translationLanguage": "de", "words": [{"word": "Apple", "translation": "Apfel"}]}` and `{"translationLanguage": "en", "words": [{"word": "same", "translation": "same"}]}` (the language of the course's target is allowed)
- **THEN** all three responses are 201, in the positions 1, 2 and 3, each payload exactly as sent (the spaces, the case, the HTML and the `$` signs untouched), and the stored payloads equal the responses

#### Scenario: item-wordlist/R1-S4 Edit a wordlist item: the payload is replaced, and a bad edit changes nothing
- **GIVEN** a logged-in teacher A with an item of the type `wordlist` with the payload `{"translationLanguage": "ru", "words": [{"word": "cat", "translation": "кот"}, {"word": "dog", "translation": "собака"}]}` and `version` 1
- **WHEN** teacher A edits it with `version` 1 and the payload `{"translationLanguage": "en", "words": [{"word": "дом", "translation": "house"}]}`, and then, as separate requests with `version` 2, with the payload `{"translationLanguage": "xx", "words": [{"word": "a", "translation": "b"}]}` and the payload `{"translationLanguage": "ru", "words": [{"word": "a", "translation": "b"}], "answer": "x"}` (`answer` is a property of no wordlist payload)
- **THEN** the first response is 200 with the new payload exactly as sent (replaced, not merged), `version` 2 and the same `position`; the second is 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.translationLanguage", code: "INVALID_FORMAT"}]`; the third is 400 with `errors` exactly `[{field: "payload", code: "UNKNOWN_FIELD"}]`; and after each of the two bad edits the item keeps the first edit's payload and `version` 2

#### Scenario: item-wordlist/R1-S5 A wordlist item is moved, deleted and copied with its lesson by the existing endpoints
- **GIVEN** a logged-in teacher A with a lesson with a part holding a theory item and a `wordlist` item with the payload `{"translationLanguage": "ru", "words": [{"word": "apple", "translation": "яблоко"}, {"word": "груша", "translation": "pear"}]}`
- **WHEN** teacher A moves the `wordlist` item to position 1, copies the lesson with the existing copy endpoint, and then deletes the `wordlist` item of the original
- **THEN** the move is 200 and the listed positions are `wordlist` 1, theory 2; the copy is 201 and its `wordlist` item has a payload equal to the original's (the same rows in the same order); the delete is 204 and the original part has only the theory item, while the copy still holds its `wordlist` item

#### Scenario: item-wordlist/R1-S6 Another teacher cannot add, edit or read a wordlist item
- **GIVEN** a logged-in teacher B, and teacher A with a part and a `wordlist` item in it
- **WHEN** teacher B adds a `wordlist` item to teacher A's part, edits teacher A's item with a valid payload, and lists the items of teacher A's part
- **THEN** all three responses are 404 with code `NOT_FOUND` and no `errors` property, no body contains a word or translation of teacher A's item, and teacher A's part still has exactly the one item with its payload and `version` unchanged

#### Scenario: item-wordlist/R1-S7 A missing, null, blank or unknown translation language is rejected
- **GIVEN** a logged-in teacher A with a part of a course with target language "en"
- **WHEN** teacher A adds items of the type `wordlist` with one valid word and the `translationLanguage` missing, `null`, `""`, `"   "`, `"xx"`, `"EN"`, `"eng"` and `"ёё"`
- **THEN** the first four responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.translationLanguage", code: "REQUIRED"}]`, the last four with `errors` exactly `[{field: "payload.translationLanguage", code: "INVALID_FORMAT"}]`, no body contains a `rejectedValue`, and the part has no item

#### Scenario: item-wordlist/R1-S8 The word list has 1 to 50 rows, at the limit it is accepted in both languages
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `wordlist` with the `words` missing, `null` and `[]`, then with 51 rows, then with 50 English rows (`"word 1"` to `"word 50"` with a Russian translation), and then with 50 Russian rows (`"слово 1"` to `"слово 50"` with an English translation)
- **THEN** the first three responses are 400 with `errors` exactly `[{field: "payload.words", code: "REQUIRED"}]`, the fourth is 400 with `errors` exactly `[{field: "payload.words", code: "TOO_LONG"}]`, the last two are 201 with the rows exactly as sent and in order, and the part has exactly the last two items

#### Scenario: item-wordlist/R1-S9 A word or translation is required, not blank, and within its length
- **GIVEN** a logged-in teacher A with a part of a course with target language "en"
- **WHEN** teacher A adds items of the type `wordlist` with the rows (a) `{"translation": "b"}`, (b) `{"word": "  ", "translation": "b"}`, (c) `{"word": "a", "translation": null}`, (d) `{"word": "a", "translation": "\n\t"}` as the second row, (e) a `word` of 101 characters, (f) a `translation` of 201 characters, (g) the `words` `[null]` and (h) `[{"word": "a", "translation": "b"}, null]`, (i) a row `{"word": "a", "translation": "b", "note": "x"}` (`note` is a property of no row), and then with a `word` of 100 and a `translation` of 200 English characters, and with the same lengths in Cyrillic "я" and in emoji "😀" (50 and 100, which are 100 and 200 UTF-16 units)
- **THEN** (a) and (c) are 400 with `errors` exactly `[{field: "payload.words[0].word", code: "REQUIRED"}]` and `[{field: "payload.words[0].translation", code: "REQUIRED"}]`, (b) is `REQUIRED` on `payload.words[0].word`, (d) is `REQUIRED` on `payload.words[1].translation`, (e) is `TOO_LONG` on `payload.words[0].word` and (f) `TOO_LONG` on `payload.words[0].translation`, (g) is `REQUIRED` on `payload.words[0]`, (h) `REQUIRED` on `payload.words[1]`, (i) 400 with `errors` exactly `[{field: "payload", code: "UNKNOWN_FIELD"}]`, the three at-limit items are 201 with the rows exactly as sent, and the part has exactly those three items

#### Scenario: item-wordlist/R1-S10 In a course without a target language the item needs no translation language
- **GIVEN** a logged-in teacher A with parts of the courses "Физика" (instruction "ru", no target) and "Maths" (instruction "en", no target)
- **WHEN** A adds `wordlist` items with `words` [("Сила", "F = m·a\nньютон")] with no `translationLanguage`, with `null`, and [("set", "a collection")] with none, then edits the first with no `translationLanguage`, and lists
- **THEN** the adds are 201 and the edit 200, each stored and listed payload has exactly `words`, with the line break as sent
- **AND** `translationLanguage` "", "  ", "xx" and "EN" are each 400 with `errors` exactly `[{field: "payload.translationLanguage", code: "INVALID_FORMAT"}]`

#### Scenario: item-wordlist/R1-S11 A definition takes 500 characters and a word 100
- **GIVEN** a logged-in teacher A with a part of a course with no target language
- **WHEN** A adds items with a `translation` of 500 "Ж" and of 501 "Ж", with and without a `translationLanguage`, and with a `word` of 101 characters; and edits a stored item to a `translation` of 501
- **THEN** the two with 500 are 201, the two with 501 and the edit are 400 `TOO_LONG` on `payload.words[0].translation`, the 101 is `TOO_LONG` on `payload.words[0].word`, and no body contains the value

#### Scenario: item-wordlist/R1-S12 An existing item with a translation language is read, edited and copied as before
- **GIVEN** a course "Литература" with no target language with a `wordlist` item stored with `translationLanguage` "en" and the rows ("Ёлка", "fir tree")
- **WHEN** teacher A lists the items, edits it with the same payload, copies its lesson, copies the course by its share link as another teacher, and the student reads the lesson
- **THEN** all succeed, and every payload, the copies' and the student view's too, has `translationLanguage` "en" and the rows unchanged

#### Scenario: item-wordlist/R1-S13 A foreign course is not told apart from an unknown one
- **GIVEN** teacher B, and teacher A with a part of a course with no target language
- **WHEN** B adds a `wordlist` item with no `translationLanguage` to A's part, and to a part path with an unknown course id
- **THEN** both are 400 with `errors` exactly `[{field: "payload.translationLanguage", code: "REQUIRED"}]`, and A's part has no item

#### Scenario: item-wordlist/R1-S14 In a course with a target language an edit keeps the language and the limits
- **GIVEN** a logged-in teacher A with a stored `wordlist` item with `translationLanguage` "ru" and the row ("cat", "кот") in a course with target language "en"
- **WHEN** A edits it with no `translationLanguage`, with "  ", and with "ru" and a `translation` of 201 "Ж", and adds an item with no `translationLanguage` and a `word` of 101 "a"
- **THEN** the edits are 400, with `payload.translationLanguage` `REQUIRED` for the first two and `payload.words[0].translation` `TOO_LONG` for the third, and the stored payload and version are unchanged
- **AND** the add is 400 with both `payload.translationLanguage` `REQUIRED` and `payload.words[0].word` `TOO_LONG` in one answer, and adds nothing

### Requirement: R2 A student reads a wordlist item as stored, in order, with nothing hidden
The student view of a `wordlist` item SHALL be the allowlist `{translationLanguage?, words: [{word, translation}]}` in stored order, nothing hidden or shuffled, delivered as `content` in the student lesson read (student-content R3, unchanged). With no stored `translationLanguage` the property is absent. Corrupt data, a blank `translationLanguage` included, throws `IllegalStateException`, no stored value in its message.

#### Scenario: item-wordlist/R2-S1 An English lesson shows the wordlist exactly as stored
- **GIVEN** a logged-in student "Anna Smith" (native language "ru") assigned to the course "English B1" (instruction "en", target "en") of teacher A, with the lesson "Fruit" open for her holding a theory item and a `wordlist` item "Fruit words" with the payload `{"translationLanguage": "ru", "words": [{"word": "pear", "translation": "груша"}, {"word": "apple", "translation": "яблоко"}, {"word": "pear", "translation": "бергамот"}]}`
- **WHEN** Anna reads the lesson (`GET /api/student/courses/{courseId}/lessons/{lessonId}`)
- **THEN** the response is 200 with `no-store`; the `wordlist` item has exactly the properties `id`, `type`, `title`, `hint`, `maxAttempts` and `content`, with `hint` and `maxAttempts` null and `content` exactly `{"translationLanguage": "ru", "words": [...]}` holding the three rows in the stored order (not sorted, not shuffled, the repeated "pear" kept), each row with exactly `word` and `translation`

#### Scenario: item-wordlist/R2-S2 A Russian lesson shows Cyrillic words unchanged
- **GIVEN** a logged-in student "Анна Иванова" (native language "en") assigned to the course "Русский язык" (instruction "ru", target "ru") of teacher A, with a lesson open for her holding a `wordlist` item with the payload `{"translationLanguage": "en", "words": [{"word": "Ёлка", "translation": "fir tree"}, {"word": "Щётка", "translation": "brush"}]}`
- **WHEN** "Анна Иванова" reads the lesson
- **THEN** the response is 200 and the `content` equals the stored payload character by character (the "Ё" and the "щ" unchanged), readable as UTF-8, with the rows in the stored order

#### Scenario: item-wordlist/R2-S3 The view is an allowlist and the serialised keys are exactly the allowed ones
- **GIVEN** the `wordlist` type and the payloads (unit level) `{translationLanguage: "ru", words: [("apple", "яблоко"), ("pear", "груша")]}` and `{translationLanguage: "en", words: [("Ёлка", "fir tree")]}`
- **WHEN** `studentView` is called with each payload and each view is serialised to JSON with the application's JSON mapper
- **THEN** each view is an instance of the allowlist record whose record components are exactly `[translationLanguage, words]` (a field added to the payload and not to the view is not in it), its row records have exactly `[word, translation]`, the JSON objects have exactly the keys `translationLanguage` and `words` (each row exactly `word` and `translation`), and the values and the order equal the stored ones

#### Scenario: item-wordlist/R2-S4 The student view of corrupt data throws without echoing stored values
- **GIVEN** the `wordlist` type and payload records built directly (not validated, unit level): (a) a `null` payload; (b) a payload with a blank `translationLanguage` and a row ("Secret-word-777", "Secret-tr-888"); (c) a payload with the `translationLanguage` "ru" and `null` `words`; (d) a payload with a row whose `word` is `null` and whose translation is "Secret-tr-999"
- **WHEN** `studentView` is called with each payload
- **THEN** each call throws `IllegalStateException` (not a `NullPointerException`) and returns no view, and no message contains a stored value, such as "777", "888" or "999"

#### Scenario: item-wordlist/R2-S5 A list of terms shows exactly the words
- **GIVEN** a student assigned to the courses "Физика" (instruction "ru", no target) and "Maths" (instruction "en", no target), each with an open lesson with a `wordlist` item with no `translationLanguage`: [("Сила", "F = m·a")] and [("set", "a collection")]
- **WHEN** the student reads both lessons
- **THEN** both are 200, and each `content` has exactly the key `words`, the rows as stored

### Requirement: R3 A student adds the words of a wordlist item to their dictionary
`POST /api/student/courses/{courseId}/lessons/{lessonId}/items/{itemId}/vocabulary` `{words: [1-50 stored words]}` or `{all: true}` SHALL add them atomically (terms: R4; words: pair (course target, item's `translationLanguage`, unlike vocabulary R1)): 200 `{added, skipped: [{word, reason: DUPLICATE}]}` in request/item order. Order: 404 access (student-content R4; teacher-only too), 400 body (read after it), 409 `TRANSLATION_NOT_APPLICABLE`, 409 `VOCABULARY_LIMIT_REACHED`; a 409 adds nothing.

#### Scenario: item-wordlist/R3-S1 The selected words are added with the item's own pair, even when the student's native language differs
- **GIVEN** a student "Anna Smith" with native language "uk" assigned to the course "English B1" (instruction "en", target "en") of teacher A, with a lesson open for her holding the `wordlist` item "Fruit words" (`translationLanguage` "de") with the rows ("apple", "Apfel"), ("pear", "Birne") and ("plum", "Pflaume"), and no entries
- **WHEN** Anna posts `{"words": ["plum", "apple"]}` to the add endpoint
- **THEN** the response is 200 with `no-store`, exactly the properties `added` and `skipped`, `skipped` empty and `added` holding two entries in the request order ("plum", then "apple"), each with the properties of vocabulary R1 (`id`, `kind`, `text`, `translation`, `context`, `sourceLanguage`, `translationLanguage`, `course`, `lesson`, `itemId`, `addedBy`, `createdAt`, `updatedAt`): `text` and `translation` of the row ("plum", "Pflaume"), `kind` "WORD", `context` null, `sourceLanguage` "en", `translationLanguage` "de" (not "uk"), `course` the course's `id` and `title`, `lesson` the lesson's `id` and `title`, `itemId` the item's id and `addedBy` "STUDENT"; the student's own list holds exactly these two entries, with the owning teacher A, and not "pear"

#### Scenario: item-wordlist/R3-S2 Add all the words of a Russian wordlist, the first of repeated rows is used
- **GIVEN** a student "Анна Иванова" with native language "en" assigned to the course "Русский язык" (instruction "ru", target "ru") of teacher A, with a lesson open for her holding the `wordlist` item with `translationLanguage` "en" and the rows ("Ёлка", "fir tree"), ("щётка", "brush"), ("Ёлка", "spruce") and ("дом", "house"), and no entries
- **WHEN** she posts `{"all": true}` to the add endpoint
- **THEN** the response is 200; `added` holds three entries in item order with the texts "Ёлка" ("fir tree"), "щётка" ("brush") and "дом" ("house"), each with `sourceLanguage` "ru" and `translationLanguage` "en", `skipped` is exactly `[{word: "Ёлка", reason: "DUPLICATE"}]` (the third row, with exactly the properties `word` and `reason`), and her list holds exactly the three entries with the translation "fir tree" for "Ёлка"

#### Scenario: item-wordlist/R3-S3 Words the student already has are skipped, in any case and with ё or е, and a repeated requested word is added once
- **GIVEN** a student with native language "uk" assigned to the course "Русский язык" (instruction "ru", target "ru") of teacher A with a `wordlist` item with `translationLanguage` "en" and the rows ("ёлка", "fir tree"), ("Дом", "house"), ("кот", "cat"), and the student's existing entries "ЕЛКА" (pair "ru" to "en") and "дом" (pair "ru" to "de", a different pair)
- **WHEN** the student posts `{"words": ["ёлка", "Дом", "кот", "кот"]}`
- **THEN** the response is 200; `added` holds two entries, "Дом" and "кот", `skipped` is exactly `[{word: "ёлка", reason: "DUPLICATE"}, {word: "кот", reason: "DUPLICATE"}]` (the second "кот" is the repeat; the "дом" entry of another pair does not block "Дом"), the existing entries are unchanged, and a post of the same body again is 200 with `added` empty and all four words skipped, not an error

#### Scenario: item-wordlist/R3-S4 The body must have exactly one of words or all, and each word must be a stored word
- **GIVEN** a student with the item of R3-S1 open (rows "apple", "pear", "plum"), and no entries
- **WHEN** the student posts: (a) `{}`, `{"words": null}`, `{"all": null}` and `{"words": null, "all": null}`; (b) `{"words": []}`; (c) `{"words": ["apple"], "all": true}`, `{"words": [], "all": true}` and `{"words": ["apple"], "all": false}`; (d) `{"all": false}`, `{"all": "true"}` and `{"all": 1}`; (e) `{"words": ["apple", "Pear"]}`; (f) `{"words": ["apple", " pear"]}`; (g) `{"words": "apple"}`, `{"words": {"0": "apple"}}`; (h) `{"words": [null]}`, `{"words": ["apple", 1]}` and `{"words": [["apple"]]}`; (i) `{"words": [...]}` with 51 strings, none of them a stored word
- **THEN** (a) and (b) are 400 with `errors` exactly `[{field: "words", code: "REQUIRED"}]`, (c) and (d) are 400 with `errors` exactly `[{field: "all", code: "INVALID_FORMAT"}]`, (e) and (f) are 400 with `[{field: "words[1]", code: "INVALID_FORMAT"}]`, (g) is 400 with `[{field: "words", code: "INVALID_FORMAT"}]`, (h) is 400 with `[{field: "words[0]", code: "INVALID_FORMAT"}]`, `[{field: "words[1]", code: "INVALID_FORMAT"}]` and `[{field: "words[0]", code: "INVALID_FORMAT"}]` (a number or a nested value is not coerced to a string), (i) is 400 with exactly `[{field: "words", code: "TOO_LONG"}]` (the count error alone, no `words[i]` errors), no body contains a sent word or a `rejectedValue`, and the student has no entry

#### Scenario: item-wordlist/R3-S5 Without a usable language pair the add is 409 TRANSLATION_NOT_APPLICABLE and nothing is added
- **GIVEN** a student with native language "en" assigned to (b) the course "English B1" (target "en", the student's native language) with a `wordlist` item with `translationLanguage` "ru", and (c) the course "Русский язык" (target "ru") with a `wordlist` item with `translationLanguage` "ru" (the item's language equals the target; the item was created, R1-S3), each of teacher A with a lesson open for the student, each item with valid rows
- **WHEN** the student posts `{"all": true}` to the item of (b) and of (c), and then posts the invalid body `{}` to the item of (b)
- **THEN** the first two responses are 409 with code `TRANSLATION_NOT_APPLICABLE`, no `errors` property and no word in the body, the third is 400 `REQUIRED` on `words` (the body is checked before the language rule), and the student has no entry

#### Scenario: item-wordlist/R3-S6 The cap counts only new entries; over it nothing is added, at it everything is
- **GIVEN** a student with `teachdash.vocabulary.max-per-student` set to 5, assigned to a course with target "en" of teacher A, with a lesson open holding a `wordlist` item (`translationLanguage` "ru") with the rows w1 to w6 and native language "uk", and 2 existing entries: "w1" (pair "en" to "ru") and "x"
- **WHEN** the student posts `{"words": ["w2", "w3", "w4"]}` (total 5, at the cap), then `{"words": ["w5"]}` (total would be 6), then `{"words": ["w1", "w2"]}`
- **THEN** the first response is 200 with three entries added, the second is 409 with code `VOCABULARY_LIMIT_REACHED`, no `errors` property and no word in the body, and "w5" is not added, and the third is 200 with `added` empty and both words skipped (a duplicate does not count toward the cap, even at it)

#### Scenario: item-wordlist/R3-S7 Two parallel adds near the cap never exceed it
- **GIVEN** a student with native language "uk", `teachdash.vocabulary.max-per-student` set to 5 and 3 existing entries, and two `wordlist` items open for her, one with the new words a1, a2 and one with b1, b2
- **WHEN** two requests post `{"all": true}` at the same time, one to each item
- **THEN** exactly one response is 200 and the other is 409 `VOCABULARY_LIMIT_REACHED`, and the student has exactly 5 entries: the 3 existing ones and the 2 words of the item that answered 200

#### Scenario: item-wordlist/R3-S8 A 409 over the cap adds nothing, not even the words that would fit
- **GIVEN** a student with native language "uk", the cap set to 4 and 3 existing entries, a lesson open holding a `wordlist` item with 3 new rows "n1", "n2", "n3"
- **WHEN** the student posts `{"all": true}`, and then `{"words": ["n1"]}`
- **THEN** the first response is 409 `VOCABULARY_LIMIT_REACHED` and the student still has exactly the 3 entries (not even "n1", which would have fitted, was added), and the second is 200 with the one entry "n1" added

#### Scenario: item-wordlist/R3-S9 Auth: no session, teacher and admin, and a deactivated student are refused before anything is read
- **GIVEN** a student assigned to the course of the item of R3-S1, a teacher, an admin, and a deactivated student with a session older than the deactivation
- **WHEN** a request without a session, the teacher, the admin, and the deactivated student post `{"all": true}` to the add endpoint; and each posts an invalid body `{}` as well
- **THEN** the unauthenticated request is 401 with code `UNAUTHENTICATED`, the teacher's and the admin's are 403 with code `FORBIDDEN`, the deactivated student's is 401 `UNAUTHENTICATED`, for the valid and the invalid body alike (not 400 and not 404), and no entry exists

#### Scenario: item-wordlist/R3-S10 Another teacher's student, an unassigned course, a lesson not open, a wrong item or a deactivated teacher is 404, before the body and the languages are checked
- **GIVEN** teacher A with the course of R3-S1 and a `wordlist` item, a student X of teacher B, a student Y of teacher A not assigned to the course, a student Z assigned with the lesson not open for Z, a student W assigned with the lesson open for W, holding also a theory item, and a `wordlist` item in another open lesson of the course, a `wordlist` item of teacher B's lesson, and a student of teacher A2 with a course and a `wordlist` item, A2 then deactivated through the admin deactivation endpoint (which ends the assignments; a direct update of the active flag would leave the course reachable)
- **WHEN** each posts `{"all": true}`, and X and W also post the invalid body `{}`: X to the item of A's course; Y; Z; W to an unknown item id, to the theory item, to the `wordlist` item of the other lesson, to the `wordlist` item of teacher B's lesson (with W's own course and lesson ids in the path) and to a malformed `itemId`; the student of A2 to A2's item
- **THEN** every response is 404 with code `NOT_FOUND` and no `errors` property (never 400 or 409), and no entry exists

#### Scenario: item-wordlist/R3-S11 The words never reach the logs, traces or metrics
- **GIVEN** a student with the item of R3-S1 open, a `wordlist` item with distinctive words and translations, and the log output being captured
- **WHEN** the student adds words (a success, a duplicate skip and a 409 over the cap)
- **THEN** the captured log output contains none of the words or translations, and the log lines carry only ids, counts and outcome codes

#### Scenario: item-wordlist/R3-S12 Null equals absent, and unknown top-level fields are ignored
- **GIVEN** a student with native language "uk" and the item of R3-S1 open (rows "apple", "pear", "plum"), and no entries
- **WHEN** the student posts `{"words": ["apple"], "extra": 1}`, then `{"words": null, "all": true}`, then `{"words": ["plum"], "all": null}`
- **THEN** the first response is 200 with "apple" added and no error for `extra`, the second is 200 with `added` "pear" and "plum" and `skipped` exactly `[{word: "apple", reason: "DUPLICATE"}]` (`null` for `words` equals absent, so `all` alone is valid), the third is 200 with `added` empty and `skipped` exactly `[{word: "plum", reason: "DUPLICATE"}]` (`null` for `all` equals absent), and the student has exactly the three entries

#### Scenario: item-wordlist/R3-S13 The body is read after the access checks: a broken body to a hidden item is 404
- **GIVEN** a student W assigned to the course of R3-S1 with the lesson open, the `wordlist` item of that lesson, a student Y of teacher A not assigned to the course, and a student Z with the lesson not open
- **WHEN** Y, Z and W (to an unknown item id) post the broken JSON `{"words":`, the JSON with trailing tokens `{"all":true} xyz`, an empty body, `{"all": 5}` and `{"words": "x"}`; and W posts the broken JSON, the trailing tokens, an empty body and the non-object bodies `null`, `[]` and `"x"` to the `wordlist` item
- **THEN** every response to the hidden items is 404 `NOT_FOUND` with no `errors` property (never 400), the six to the `wordlist` item are 400 `MALFORMED_REQUEST` with no `errors` property (as api-errors R1-S8), and no entry exists

#### Scenario: item-wordlist/R3-S14 The words of a teacher-only wordlist cannot be added
- **GIVEN** a student with an open lesson with a hidden Russian wordlist and a visible one
- **WHEN** the student adds all words of the hidden one, also with the body `{`; then, in two runs, hiding the visible one and adding its words are sent in both orders while the test holds the teacher row `FOR UPDATE`
- **THEN** the first calls are 404 `NOT_FOUND` and add nothing; with the flag first the add is 404; with the add first it is 200 and the entries stay

### Requirement: R4 A word list of a course without a target language adds terms
In such a course the add of R3 SHALL save terms (vocabulary R12): `text` the row's `word`, `translation` its definition with each line break as a space, `kind` `TERM`, `sourceLanguage` the instruction language, `translationLanguage` null; a `translationLanguage` of the item is ignored. Duplicates, by vocabulary R12, are reported in `skipped`; the cap counts words and terms. Access, body and cap rules and order are those of R3; there is no 409 for languages.

#### Scenario: item-wordlist/R4-S1 All rows of a Russian list with no translation language become terms
- **GIVEN** a student with native language "ru" assigned to the course "Физика" (instruction "ru", no target) with an open lesson with a `wordlist` item with no `translationLanguage` and the rows ("Сила", "F = m·a\r\nв ньютонах"), ("ёмкость", "C = q/U"), ("емкость", "x") and ("Путь", "s = v·t")
- **WHEN** the student posts `{"all": true}`
- **THEN** the response is 200 with `added` "Сила", "ёмкость" and "Путь", each with exactly the properties of vocabulary R1, `kind` "TERM", `sourceLanguage` "ru", `translationLanguage` null, `context` null, the course, lesson and `itemId` of the item, "Сила" with `translation` "F = m·a в ньютонах"
- **AND** `skipped` is exactly `[{word: "емкость", reason: "DUPLICATE"}]` and the item's stored payload is unchanged

#### Scenario: item-wordlist/R4-S2 An item with a translation language adds terms, and letter case keeps them apart
- **GIVEN** a student with native language "en" assigned to the course "Physics" (instruction "en", no target) with a `wordlist` item with `translationLanguage` "en" and the rows ("P", "power"), ("p", "pressure"), ("n!", "factorial"), ("n", "a number"), and the word "P" in the student's dictionary
- **WHEN** the student posts `{"words": ["p", "P", "n!", "n"]}`, and then the same again
- **THEN** the first is 200 with four terms in the request order and `skipped` `[]`, never 409 `TRANSLATION_NOT_APPLICABLE`
- **AND** the second is 200 with `added` `[]` and the four words skipped

#### Scenario: item-wordlist/R4-S3 The cap counts words and terms, a repeat at the cap is skipped, and parallel adds stay under it
- **GIVEN** `teachdash.vocabulary.max-per-student` set to 3, students X and Y with one word each, and a course with no target language with `wordlist` items holding the rows ("a", "1"), ("b", "2"), ("c", "3"), and ("d", "4"), ("e", "5")
- **WHEN** X posts `{"words": ["a", "b", "c"]}`, then `{"words": ["a", "b"]}`, then the same again; and Y posts `{"words": ["a", "b"]}` to the first item and `{"all": true}` to the second at the same time
- **THEN** X gets 409 `VOCABULARY_LIMIT_REACHED` with nothing added, then 200 with two terms added, then 200 with both skipped
- **AND** exactly one of Y's responses is 200 and the other 409 `VOCABULARY_LIMIT_REACHED`, and Y has 3 entries

#### Scenario: item-wordlist/R4-S4 The add of terms keeps the access checks and logs no word
- **GIVEN** a course with no target language of teacher A, a student not assigned to it, a student assigned with the lesson open, a teacher-only and a visible `wordlist` item in that lesson, and the log output captured
- **WHEN** the first student posts `{"all": true}` and `{}`, the second posts both to the teacher-only item, then `{}` and then `{"all": true}` to the visible item
- **THEN** the first four are 404 `NOT_FOUND`, the fifth is 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "words", code: "REQUIRED"}]`, none of the five adds anything, and the last is 200
- **AND** the log holds no word and no definition
