# Spec Delta

## MODIFIED Requirements

### Requirement: R3 A student adds the words of a wordlist item to their dictionary
`POST /api/student/courses/{courseId}/lessons/{lessonId}/items/{itemId}/vocabulary` with `{words: [1-50 stored words]}` or `{all: true}` SHALL add them atomically as entries of the pair (course target, item's `translationLanguage`; unlike vocabulary R1): 200 `{added, skipped: [{word, reason: DUPLICATE}]}` in request/item order. Order: 404 access (student-content R4; teacher-only too), 400 body (read after it), 409 `TRANSLATION_NOT_APPLICABLE`, 409 `VOCABULARY_LIMIT_REACHED`; a 409 adds nothing.

#### Scenario: item-wordlist/R3-S1 The selected words are added with the item's own pair, even when the student's native language differs
- **GIVEN** a student "Anna Smith" with native language "uk" assigned to the course "English B1" (instruction "en", target "en") of teacher A, with a lesson open for her holding the `wordlist` item "Fruit words" (`translationLanguage` "de") with the rows ("apple", "Apfel"), ("pear", "Birne") and ("plum", "Pflaume"), and no entries
- **WHEN** Anna posts `{"words": ["plum", "apple"]}` to the add endpoint
- **THEN** the response is 200 with `no-store`, exactly the properties `added` and `skipped`, `skipped` empty and `added` holding two entries in the request order ("plum", then "apple"), each with the properties of vocabulary R1 (`id`, `text`, `translation`, `context`, `sourceLanguage`, `translationLanguage`, `course`, `lesson`, `itemId`, `addedBy`, `createdAt`, `updatedAt`): `text` and `translation` of the row ("plum", "Pflaume"), `context` null, `sourceLanguage` "en", `translationLanguage` "de" (not "uk"), `course` the course's `id` and `title`, `lesson` the lesson's `id` and `title`, `itemId` the item's id and `addedBy` "STUDENT"; the student's own list holds exactly these two entries, with the owning teacher A, and not "pear"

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
- **GIVEN** a student with native language "en" assigned to (a) the course "Литература 9 класс" (instruction "ru", no target language) with a `wordlist` item with `translationLanguage` "en", (b) the course "English B1" (target "en", the student's native language) with a `wordlist` item with `translationLanguage` "ru", and (c) the course "Русский язык" (target "ru") with a `wordlist` item with `translationLanguage` "ru" (the item's language equals the target; the item was created, R1-S3), each of teacher A with a lesson open for the student, each item with valid rows
- **WHEN** the student posts `{"all": true}` to the item of (a), of (b) and of (c), and then posts the invalid body `{}` to the item of (a)
- **THEN** the first three responses are 409 with code `TRANSLATION_NOT_APPLICABLE`, no `errors` property and no word in the body, the fourth is 400 `REQUIRED` on `words` (the body is checked before the language rule), and the student has no entry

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
