# Spec Delta

## ADDED Requirements

### Requirement: R14 A repeated practice answer is counted once
R6's `requestId` is optional or null: 8-4-4-4-12 hex digits. Another string: 400 `INVALID_FORMAT` on it; another JSON type: `INVALID_TYPE`. A counted answer with it SHALL keep, per entry and key (case ignored), only its result and a hash of `mode` and `answer`, not the answer; the newest 10. A repeat with the same `mode` and `answer` SHALL get that 200 result, `no-store`, changing nothing, even where `CHOOSE` would now be 409; with others: 409 `REQUEST_ID_REUSED`. A rejected call keeps nothing.

#### Scenario: vocabulary/R14-S1 A repeat gets the first result and writes nothing
- **GIVEN** a student with native language `ru` and the never practised `en` to `ru` entry "apple" / "яблоко", an `en` to `ru` entry "pear" / "груша" with `streak` 2, and a student with native language `en` and a never practised `ru` to `en` entry "Ёлка" / "fir tree"
- **WHEN** a right `TYPE` answer to "apple", a right `TYPE` answer to "pear" and a wrong `TYPE` answer to "Ёлка" are each posted with a `requestId` of their own, the fixture then sets every `last_practised_at` to an older time, and each call is posted again, the one to "apple" with its `requestId` in upper case
- **THEN** each repeat is 200 with `Cache-Control` containing `no-store` and the same body as its first call: (true, "apple", 1, false), (true, "pear", 3, true) and (false, "Ёлка", 0, false)
- **AND** every stored state is unchanged, `last_practised_at` included

#### Scenario: vocabulary/R14-S2 A repeat gets the first result after the state has moved on
- **GIVEN** a student with a never practised entry
- **WHEN** the student posts a right answer with `requestId` K1, a right answer with no `requestId`, a right answer with `requestId` K2, and then the first call again
- **THEN** the last response is 200 with `streak` 1 and `learned` false, like the first
- **AND** the stored state stays `streak` 3 and learned, with the `last_practised_at` of the third call

#### Scenario: vocabulary/R14-S3 A key reused for another answer is refused
- **GIVEN** a student with the `en` to `ru` entry "apple" / "яблоко" in a pair with only that translation, whose right `TYPE` answer "apple" was counted with `requestId` K
- **WHEN** the student posts with K: `TYPE` "banana", `TYPE` "apple " (a space added), `TYPE` "Apple" and `CHOOSE` "apple", and then the first call again
- **THEN** the first four are 409 with code `REQUEST_ID_REUSED` (also the `CHOOSE` one, not `NOT_ENOUGH_ENTRIES`), no `errors` and `Cache-Control` containing `no-store`
- **AND** the last is 200 with the first result, and the stored state is still that of the first call

#### Scenario: vocabulary/R14-S4 Another key, another entry and no key are new answers
- **GIVEN** a student with the never practised entries A, B and C, each with another text
- **WHEN** the student posts right answers: to A with `requestId` K1 and then with K2; to B with K1; to C twice with `requestId` null; and then the first call to A again
- **THEN** the responses of A are `streak` 1 and 2, that of B is 200 with `streak` 1, and those of C are `streak` 1 and 2
- **AND** the last response has `streak` 1 and A's stored `streak` stays 2; no result is kept for C

#### Scenario: vocabulary/R14-S5 Only the hyphenated hex form is a key
- **GIVEN** a student with a never practised entry, and an unknown entry id
- **WHEN** the student posts an otherwise valid body to both ids with `requestId` "", "xyz-secret", "1-1-1-1-1", 32 hex digits without hyphens, a key in braces, a key with a trailing space and a key with the letter "g"; then with 5, `true`, `["x"]` and `{}`
- **THEN** every response is 400 `VALIDATION_FAILED` with `Cache-Control` containing `no-store` and exactly one error on `requestId`: `INVALID_FORMAT` for the seven strings, `INVALID_TYPE` for the other four; no body contains "xyz-secret" or "1-1-1-1-1", and the entry has no state
- **AND** a right answer with `requestId` "00000000-0000-0000-0000-000000000000", posted twice, is 200 with `streak` 1 both times

#### Scenario: vocabulary/R14-S6 A rejected call leaves its key free
- **GIVEN** a student with the never practised entry "apple" / "яблоко" in a pair with fewer than 4 different translations
- **WHEN** the student posts with `requestId` K a blank `answer`, then `CHOOSE` "яблоко", and after the fixture adds translations up to 4, `CHOOSE` "яблоко" with K twice
- **THEN** the responses are 400, 409 `NOT_ENOUGH_ENTRIES`, 200 with `streak` 1 and 200 with the same body
- **AND** the stored `streak` is 1

#### Scenario: vocabulary/R14-S7 A CHOOSE retry is answered when the check would now refuse
- **GIVEN** a student with four `en` to `ru` entries with different translations, and a right `CHOOSE` answer to one of them counted with `requestId` K
- **WHEN** the student deletes another of the four and posts the same call again, and then the same answer with no `requestId`
- **THEN** the repeat is 200 with the first body
- **AND** the call with no `requestId` is 409 `NOT_ENOUGH_ENTRIES`

#### Scenario: vocabulary/R14-S8 A kept result survives an edit and goes with the entry
- **GIVEN** a student whose right `TYPE` answer "apple" to the entry "apple" was counted with `requestId` K
- **WHEN** the student changes the entry's `text` to "pear" and posts the same call again, then deletes the entry and posts it once more
- **THEN** the first repeat is 200 with `correct` true, `expected` "apple" and `streak` 1, and the stored state is unchanged
- **AND** the delete is 204, the second repeat is 404 `NOT_FOUND`, and no result of the entry is kept

#### Scenario: vocabulary/R14-S9 A key gives nothing of another student's entry
- **GIVEN** students X and Y of teacher A and student Z of teacher B, where Y's right `TYPE` answer was counted with `requestId` K
- **WHEN** X and Z post to Y's entry id the same call with K, and one with K and another `answer`
- **THEN** all four responses are 404 `NOT_FOUND` with no `errors`, and no body contains a text or a translation of Y
- **AND** Y's own repeat is then 200 with the first body and Y's stored state is unchanged

#### Scenario: vocabulary/R14-S10 The newest 10 keys of each entry are kept
- **GIVEN** a student with the never practised entries A and B, and a right answer to B counted with `requestId` KB
- **WHEN** the student posts to A right answers with `requestId` K1 to K10 and a wrong answer with K11, then repeats the call of K2, then that of K1, then the call to B
- **THEN** the repeat of K2 is 200 with the first result of K2 (`streak` 2) and A's stored `streak` stays 0
- **AND** the call of K1 is counted again (`streak` 1, stored), and the repeat on B is 200 with `streak` 1 and counts nothing

#### Scenario: vocabulary/R14-S11 The same answer twice at the same moment counts once
- **GIVEN** a never practised entry, and in a second run an entry with `streak` 1
- **WHEN** in each run two identical right answers with one `requestId` are sent while the entry's row is held, and the row is released when both wait
- **THEN** both are 200 with the same body, never 500: `streak` 1 in the first run, 2 in the second
- **AND** the stored `streak` is that value

#### Scenario: vocabulary/R14-S12 Two keys at the same moment both count
- **GIVEN** a never practised entry
- **WHEN** two identical right answers with different `requestId` values are sent while the entry's row is held, and the row is released when both wait
- **THEN** both are 200, with the `streak` values 1 and 2, and the stored `streak` is 2
- **AND** each call posted again gets its own first body, and the stored `streak` stays 2

#### Scenario: vocabulary/R14-S13 No answer is stored, and a repeat logs no word
- **GIVEN** a student with an entry with a distinctive text and translation, and the application's log output captured
- **WHEN** the student posts a distinctive wrong answer with `requestId` K, the same call again, and then another distinctive answer with K
- **THEN** one result is kept, and no column of it holds the first answer, as text or as the hex of its UTF-8 bytes
- **AND** the log output contains no text, translation or answer, and the 409 body contains none of them

## MODIFIED Requirements

### Requirement: R6 A student checks a trainer answer
A student SHALL check `POST /api/student/vocabulary/{id}/practice` `{mode, answer, requestId?}` (`CHOOSE` or `TYPE`; 1-500): `TYPE` against `text`, `CHOOSE` against `translation`, normalised as gap-fill for the entry's pair. 200 `{correct, expected, streak, learned}`, `no-store`. Right adds 1 to the streak, up to 3 (learned). Wrong resets. Only this state and what R14 keeps are stored. Not an own entry: 404. `CHOOSE` with under 4 different translations in the pair: 409 `NOT_ENOUGH_ENTRIES`.

#### Scenario: vocabulary/R6-S1 A right and a wrong answer in both modes have the exact body
- **GIVEN** a student with native language `ru` and the `en` to `ru` entries "apple" / "яблоко", "pear" / "груша", "plum" / "слива" and "fig" / "инжир", and a second student with native language `en` and the `ru` to `en` entries "Ёлка" / "fir tree", "Дом" / "house", "Кот" / "cat" and "Мёд" / "honey", none practised
- **WHEN** the first student posts `TYPE` "apple" for "apple", `TYPE` "banana" for "pear", `CHOOSE` "слива" for "plum" and `CHOOSE` "кот" (no entry's translation) for "fig", and the second posts `TYPE` "Ёлка" for "Ёлка" and `CHOOSE` "house" for "Дом"
- **THEN** every response is 200 with `Cache-Control` containing `no-store` and exactly the properties `correct`, `expected`, `streak` and `learned`
- **AND** the values (`correct`, `expected`, `streak`, `learned`) are, in order: (true, "apple", 1, false), (false, "pear", 0, false), (true, "слива", 1, false), (false, "инжир", 0, false), (true, "Ёлка", 1, false) and (true, "house", 1, false)

#### Scenario: vocabulary/R6-S2 The comparison ignores exactly what gap-fill ignores
- **GIVEN** a student with the `en` to `ru` entries "Don't give up!" / "Не сдавайся!", "the «Sun» – a star" / "Солнце — звезда", "apple" / "яблоко" and "more" / "ещё", and a `ru` to `en` entry "Ещё ёлка" / "one more fir tree"
- **WHEN** the student posts, as JSON strings: `TYPE` "  don’t\u00a0  GIVE up " and `TYPE` "Don't give up?!…" for the first entry and `CHOOSE` "не сдавайся" for it; `TYPE` "the \"sun\" - a star." and `CHOOSE` "солнце - звезда" for the second; `CHOOSE` "Я\u0301БЛОКО." (a stress mark) for "apple"; `CHOOSE` "еще" and `CHOOSE` "еще\u0308" (a decomposed ё) for "more"; `TYPE` "еще елка", "ЕЩЁ ЁЛКА!" and "Ещё ё\u0301лка" for "Ещё ёлка"
- **THEN** every response is 200 with `correct` true
- **AND** each `expected` is the stored `text` (`TYPE`) or `translation` (`CHOOSE`), unchanged

#### Scenario: vocabulary/R6-S3 There is no other leniency, and a language with no settings adds no rule
- **GIVEN** a student with the `en` to `ru` entries "big" / "большой", "large" / "большой", "apple" / "яблоко", "?" / "вопрос" and "milk" / "молоко", and the `en` to `uk` entries (no normalisation settings for `uk`) "milk" / "моло́ко" (with U+0301), "tree" / "ёлка", "cat" / "кіт" and "dog" / "пес", stored by the test fixture
- **WHEN** the student posts `TYPE` "large" for "big"; `TYPE` "aple", "apple,", "an apple" and "?!" for "apple"; `TYPE` "!" and "?!" and then "?" for "?"; `CHOOSE` "моло\u0301ко" for the `ru` "milk"; `CHOOSE` "молоко" for the `uk` "milk"; and `CHOOSE` "елка" and then "ЁЛКА." for "tree"
- **THEN** every response is 200; `correct` is false for "large" (with `expected` "big"), for the four answers to "apple", for "!" and "?!" to "?", for "молоко" to the `uk` "milk" and for "елка" to "tree"
- **AND** `correct` is true for "?" to "?", for the `ru` "milk" and for "ЁЛКА." to "tree"

#### Scenario: vocabulary/R6-S4 Both modes count to one streak, three is learned and a wrong answer resets
- **GIVEN** a student with four `en` to `ru` entries with different translations, among them "apple" / "яблоко", never practised
- **WHEN** the student answers "apple" in order: `TYPE` right, `CHOOSE` right, `TYPE` right, `CHOOSE` right, `CHOOSE` wrong, `TYPE` right
- **THEN** every response is 200 with (`streak`, `learned`), in order: (1, false), (2, false), (3, true), (3, true), (0, false), (1, false)

#### Scenario: vocabulary/R6-S5 A bad body names the field, echoes nothing and changes nothing
- **GIVEN** student X with a `ru` entry answered right once (`streak` 1) in a pair with only that translation, student Y of the same teacher with an entry, and an unknown id
- **WHEN** X posts, for each of the three ids: `{}`; `{"mode":"TYPE"}`; then, with `mode` `TYPE`, `answer` null, "", "  \u00a0", 5, `true`, `["секрет"]`, 501 letters "Ж" and "секрет\u0000"; then, with a valid `answer`, no `mode`, `mode` "", "type", "READ" and 5; then `mode` `CHOOSE` with a blank `answer`; then no body and the body `null`
- **THEN** every response is 400 with `Cache-Control` containing `no-store`; `{}` has code `VALIDATION_FAILED` with `errors` exactly `[{field: "answer", code: "REQUIRED"}, {field: "mode", code: "REQUIRED"}]`; the other `answer` cases have exactly one error on `answer`, in order `REQUIRED` four times, `INVALID_TYPE` three times, `TOO_LONG`, `INVALID_FORMAT`; the `mode` cases exactly one error on `mode`, in order `REQUIRED`, `REQUIRED`, `INVALID_FORMAT`, `INVALID_FORMAT`, `INVALID_TYPE`; the blank `CHOOSE` answer is `answer` `REQUIRED` (not 409); the last two are `MALFORMED_REQUEST`
- **AND** the three ids give the same bodies apart from `instance`, no body contains "секрет", "READ" or "Ж", and X's entry still has `streak` 1
- **AND** 500 letters "Ж" in `TYPE` for X's entry are 200 with `correct` false; an entry whose `translation` is 500 letters "ж", answered with them in `CHOOSE` in a pair of 4 translations, is `correct` true; and a right answer with an extra property `streak` 3 is 200 with `streak` 1

#### Scenario: vocabulary/R6-S6 Another student's, unknown and malformed ids are not found
- **GIVEN** students X and Y of teacher A and student Z of teacher B, each with an entry, Y's and Z's answered right twice
- **WHEN** X posts a valid `TYPE` body with Y's right answer to Y's id, one with Z's to Z's id, one to an unknown id and one to the id "abc", a valid `CHOOSE` body to Y's id, and the body `{}` to "abc"
- **THEN** every response is 404 `NOT_FOUND` with `Cache-Control` containing `no-store` and no `errors`, and no body contains a text or a translation of Y or Z
- **AND** the stored state of Y's and Z's entries is unchanged

#### Scenario: vocabulary/R6-S7 CHOOSE needs four different translations in the pair, TYPE does not
- **GIVEN** a student with the `en` to `ru` entries "apple" / "яблоко" (answered right once in `TYPE`), "apple tree" / "Яблоко.", "pear" / "груша" and "plum" / "слива", and the `ru` to `en` entry "Кот" / "cat"
- **WHEN** the student posts `CHOOSE` answers to "apple" and to "pear", then `TYPE` "pear" to "pear", then, after the test fixture adds "fig" / "инжир" to the `en` to `ru` pair, posts `CHOOSE` "яблоко" to "apple"
- **THEN** the two first responses are 409 with code `NOT_ENOUGH_ENTRIES`, no `errors` and `Cache-Control` containing `no-store`, and neither entry's state changes (`streak` 1 and never practised)
- **AND** the `TYPE` response is 200 with `correct` true, and the last is 200 with `correct` true and `streak` 2

#### Scenario: vocabulary/R6-S8 Parallel answers lose none, and a parallel delete leaves no state
- **GIVEN** a student with one never practised entry, and 10 further entries
- **WHEN** the student sends 3 parallel right `TYPE` answers to the first entry, and for each further entry a right answer in parallel with its `DELETE`
- **THEN** the three responses are 200 with the `streak` values 1, 2 and 3, `learned` true only with 3, and the stored `streak` is 3
- **AND** every delete is 204, every parallel answer is 200 or 404, and neither the further entries nor any state of them is stored

#### Scenario: vocabulary/R6-S9 Only students with an active session answer, before any 400 or 404
- **GIVEN** a logged-in teacher, a logged-in admin, a deactivated student with an old session, a client with no session, and a never practised entry of an active student of that teacher
- **WHEN** each of them posts a valid body and the body `{}` to the entry's id, to "abc" and to an unknown id
- **THEN** the teacher and the admin get 403 `FORBIDDEN`, the others get 401 `UNAUTHENTICATED`, none gets 400 or 404, and the entry has no state
- **AND** the active student's valid request to the entry is 200

#### Scenario: vocabulary/R6-S10 Words and answers are never logged or echoed in an error
- **GIVEN** a student whose entries have distinctive `en` and `ru` texts, translations and contexts, in one pair with 4 translations and one with 1, and the application's log output captured
- **WHEN** the student gets a `CHOOSE` and a `TYPE` batch, posts distinctive right and wrong answers, answers that give 400 (501 characters, a number and an `answer` with a bad `mode`), 404 (another student's id) and 409, and gets a `CHOOSE` batch that is 409
- **THEN** the log output contains no text, translation, context or answer
- **AND** no 400, 404 or 409 body contains any of them
