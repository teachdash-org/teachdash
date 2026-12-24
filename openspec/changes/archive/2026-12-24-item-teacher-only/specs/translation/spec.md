# Spec Delta

## MODIFIED Requirements

### Requirement: R1 Only words of an item the caller may read are translated
The student and teacher translate endpoints SHALL accept `{selection, context}` only when, cleaned and compared by words, the context holds the selection contiguously and one translatable string of the item holds the context in order. A selection has at most 10 words and 100 UTF-16 units, a context 120 and 600. Students reach open lessons, not teacher-only items; teachers their own; else 404 `NOT_FOUND`. Checks: CSRF, session, role, ids, body, access, language rule, context against the item.

#### Scenario: translation/R1-S1 A student and a teacher get a translation of an item's words
- **GIVEN** student Anna (native `ru`) with an open lesson of teacher A's `en`/`en` course holding a titled theory item "I like green apples.", teacher A (native `ru`), and teacher B (native `en`) with a `ru`/`ru` course whose lesson is open to nobody and holds an untitled theory item "Я люблю зелёные яблоки."
- **WHEN** Anna posts `{selection: "green apples", context: "I like green apples."}` to the student endpoint, teacher A posts the same to the teacher endpoint of the item, and teacher B posts `{selection: "яблоки", context: "Я люблю зелёные яблоки."}` for the Russian item
- **THEN** each response is 200 with exactly `translation`, `sourceLanguage` and `targetLanguage` (`en` and `ru` for the first two, `ru` and `en` for the third) and `Cache-Control: no-store`

#### Scenario: translation/R1-S2 CSRF, session and role are checked before anything else
- **GIVEN** an item of teacher A (native `ru`) in a lesson of an `en`/`en` course open for a student with native `ru`, and a provider that answers
- **WHEN** both endpoints are called without a CSRF token (with and without a session), with a token and no session, and with a token by the wrong roles: a teacher and the admin on the student endpoint, a student and the admin on the teacher endpoint; then by the student on the student endpoint and teacher A on the teacher endpoint with a token and a valid body
- **THEN** the refused calls answer 403 `CSRF_INVALID`, 401 `UNAUTHENTICATED` and 403 `FORBIDDEN` and reach no provider, and the two allowed calls answer 200

#### Scenario: translation/R1-S3 A malformed id is 404 before the body, and a bad body is 400
- **GIVEN** a student and a teacher with a readable item
- **WHEN** each endpoint is called with each of its ids in turn replaced by `abc` and the body `{`; then with real ids and the body `{`, no body, `{}`, `{"selection": null, "context": null}` and blank values for both
- **THEN** the first answers are 404 `NOT_FOUND`; `{` and no body give 400 `MALFORMED_REQUEST`; the other bodies give 400 `VALIDATION_FAILED` with `errors` `[{field: "context", code: "REQUIRED"}, {field: "selection", code: "REQUIRED"}]`; and the provider got no request

#### Scenario: translation/R1-S4 Lengths of selection and context have borders
- **GIVEN** a readable theory item holding the words used below and, in its text, an unbroken run of 10000 letters
- **WHEN** a student sends, one case each and otherwise valid: a selection of 10 and of 11 words; of 100 and 101 UTF-16 code units; a context of 600 and 601 code units; of 120 and 121 words; a context of 10000 letters with no space; a selection and, in another request, a context of punctuation only; a selection of only a red heart emoji (U+2764 U+FE0F); and a selection of only the invisible characters U+034F U+180B U+180F U+E0100
- **THEN** the values at the border give 200, also with the long run in the item; each value over it, the 10000 letters included, gives 400 `VALIDATION_FAILED` with `TOO_LONG` on its field; and punctuation only, like the emoji and the invisible characters, gives `TOO_SHORT` on its field
- **AND** in every body check a missing, null or blank value is `REQUIRED`, a value over a word or length limit is `TOO_LONG`, a value with no word is `TOO_SHORT`, and the errors of both fields come together
- **AND** lengths count the value as sent, before cleaning, and the words of a value over its length limit are not counted

#### Scenario: translation/R1-S5 A word keeps inner apostrophes, hyphens and stress marks, and comparison ignores form and case
- **GIVEN** an item holding "Don't tell my mother-in-law: it’s 'our' café, and never mine." and an item holding "Молоко́ в стакане." and "exam\u00ADple" (a soft hyphen inside the word)
- **WHEN** the student sends the selections `don't`, `mother-in-law`, `it’s`, `our` and `CAFÉ` (typed with a combining accent) with the sentence as context, and `молоко́` with the Russian sentence; then `don`, `mother` and `молоко` (no stress mark) with the same contexts; then a 10-word selection that counts `mother-in-law` as one word; then `example` with the context "example"
- **THEN** the first group, the 10-word selection and `example` give 200, and `don`, `mother` and `молоко` give 400 `NOT_IN_ITEM` on `selection`
- **AND** in general a word is a run of letters, combining marks and decimal digits, with apostrophes and hyphens kept between letters; words are compared in NFC and without case
- **AND** selection, context and every item string are cleaned the same way before matching, in this order: NFC, then every format character (`\p{Cf}`) and variation selector (U+FE00 to U+FE0F, U+E0100 to U+E01EF, U+180B to U+180D, U+180F) and U+034F is removed and every other code point outside letters, marks, digits and other numbers (`\p{No}`, such as `½`), punctuation, separators, whitespace, math or currency signs, `°` and `№` becomes a space

#### Scenario: translation/R1-S6 The selection must be a contiguous run of the context words
- **GIVEN** a student with an open lesson
- **WHEN** they send the context "one two three" with the selections "one three", "two one" and "four", to a real item and to an unknown item id
- **THEN** every answer is 400 `VALIDATION_FAILED` with `errors` `[{field: "selection", code: "NOT_IN_ITEM"}]`, also for the unknown item, and the provider got no request

#### Scenario: translation/R1-S7 The rendered text of a block matches the stored Markdown
- **GIVEN** a theory item with the stored text "## Go\n\n**Run** [home](https://example.com/a-b) &amp; _rest_,\nthen sleep."
- **WHEN** the student sends the context "Go Run home & rest, then sleep." and then "run rest sleep", each with the selection "rest"
- **THEN** both give 200

#### Scenario: translation/R1-S8 A context that is not in one string of the item is refused
- **GIVEN** an item with two statements "The cat sits." and "The dog runs.", and a theory item with the text "caf&eacute; un*break*able"
- **WHEN** the student sends, with a matching selection: a context over both statements, "sits cat The", a context with a word the item lacks, "café" and "unbreakable"
- **THEN** each answer is 400 `VALIDATION_FAILED` with `errors` `[{field: "context", code: "NOT_IN_ITEM"}]`, and the provider got no request

#### Scenario: translation/R1-S9 The student view and the item title are translatable, technical values and hidden text are not
- **GIVEN** a titled link item, a video item, a wordlist item with a word and its translation, an audio item with a hidden script and one with a shown script, an embed item, a reorder item, a gap-fill item whose text segments hold neither "gap" nor "text", and titles of the lesson and part that occur in no item
- **WHEN** the student, and then the teacher, asks for: the item title, the link note, the wordlist word and its translation, the shown script and words of a gap-fill text segment; then words that occur only in a `url`, `provider`, `videoId`, `embedId` or `translationLanguage` value, the reorder item's `mode` value, the gap-fill segment `type` value "gap", the hidden script, and the lesson and part titles
- **THEN** the first group gives 200 and each of the second 400 `NOT_IN_ITEM` on `context`
- **AND** in general the translatable strings are the item title, when there is one, and every string value at any depth of the item's student view, except the values of the keys `url`, `provider`, `embedId`, `videoId`, `mode`, `type` and `translationLanguage`; keys are never translatable

#### Scenario: translation/R1-S10 A student gets 404 for any item that is not open to them
- **GIVEN** students of teacher A and teacher B, and two courses of teacher A assigned to the student of A: one with two open lessons and a closed lesson, the other with an open lesson
- **WHEN** a student of A asks for an item of the closed lesson, an open item's id under the other open lesson of its course and under the other course with that course's open lesson, and unknown course, lesson and item ids; and a student of B asks for A's open item
- **THEN** each answer is 404 `NOT_FOUND` with no `errors` property, `Cache-Control` containing `no-store` and no title or text of the item, and the provider got no request

#### Scenario: translation/R1-S11 A teacher gets 404 for any item that is not theirs
- **GIVEN** teacher A with an item in a part of a lesson of a course, a second course, lesson and part of A's own, and teacher B who has a share link to A's lesson
- **WHEN** B asks for A's item with A's ids, and A asks with an unknown item id and in turn with the second part, the second lesson or the second course id of A's own, none of which contains the item
- **THEN** each answer is 404 `NOT_FOUND` with no `errors` property, and the provider got no request

#### Scenario: translation/R1-S12 Access is checked before the language rule, and that before the context
- **GIVEN** a course without a target language with an open and a closed lesson
- **WHEN** the student asks with a context that is not in the item, for an item of the closed lesson and for one of the open lesson
- **THEN** the first answer is 404 `NOT_FOUND` and the second 409 `TRANSLATION_NOT_APPLICABLE`

#### Scenario: translation/R1-S13 A teacher-only item is not found for the student and translates for the teacher
- **GIVEN** an open `en`/`en` lesson with a hidden theory item and an open `ru`/`ru` lesson with a hidden theory item
- **WHEN** a student asks for words of each, and the owning teacher asks for the same words on the teacher endpoint
- **THEN** the student gets 404 `NOT_FOUND` with no `errors` property and no provider call for the student; the teacher gets 200
