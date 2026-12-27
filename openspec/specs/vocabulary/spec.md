# vocabulary Specification

## Purpose
A student's personal dictionary: words and phrases of a course's target language saved with a translation into the student's native language and an optional context sentence, listed, searched, edited and deleted by the student and by the student's teacher. In a course without a target language the student saves terms instead: a term with its definition, both in the instruction language, kept apart per course. Words and terms are also imported from pasted lines and practised, words by language pair and terms by course.

## Requirements

### Requirement: R1 A student adds an entry
A student SHALL add entries with `POST /api/student/vocabulary`: `courseId`, `text` (1-200), `translation` (1-500), optional `context` (max 1000), `lessonId`, `itemId` (needs `lessonId`): 201, texts as sent (but R12). Course assigned; teacher-only item: 404. With a target language: a word, pair (it, native language) set at create; equal: 409 `TRANSLATION_NOT_APPLICABLE`; same pair, `text` ignoring case, ё=е: 409 `DUPLICATE_ENTRY`. Else a term (R12). Over 2000: 409 `VOCABULARY_LIMIT_REACHED`.

#### Scenario: vocabulary/R1-S1 An entry is added with the exact properties, texts as sent and a blank context as null
- **GIVEN** a student with native language `ru` and a course with target language `en` of teacher A assigned to the student, and a second assigned course with target language `ru` for a student with native language `en` (a second student)
- **WHEN** the student adds the entry `text` "  apple ", `translation` "яблоко", `context` "An apple a day." for the first course, and the second student adds the entry `text` "Ёлка", `translation` "fir tree", `context` "   " and then the entry `text` "Дом", `translation` "house" with no `context`
- **THEN** the first response is 201 with `Cache-Control` containing `no-store` and exactly the properties `id`, `kind`, `text`, `translation`, `context`, `sourceLanguage`, `translationLanguage`, `course`, `lesson`, `itemId`, `addedBy`, `createdAt` and `updatedAt`, with `kind` "WORD", `text` "  apple " as sent, `sourceLanguage` "en", `translationLanguage` "ru", `course` the course's `id` and `title`, `lesson` null, `itemId` null, `addedBy` "STUDENT" and `updatedAt` equal to `createdAt`
- **AND** the stored row has the student as owner and teacher A as `teacher_id`
- **AND** the second student's responses are 201, "Ёлка" keeps its ё with `sourceLanguage` "ru" and `translationLanguage` "en", and both have `context` null

#### Scenario: vocabulary/R1-S2 An entry can name the lesson and the item it came from
- **GIVEN** a student, an assigned course with target language `en`, a lesson of that course open for the student with an item in one of its parts, and a second item in another lesson of the course
- **WHEN** the student adds an entry with that `lessonId` and the first item's `itemId` and a `context` that is not in the item's text
- **THEN** the response is 201 with `lesson` the lesson's `id` and `title`, `itemId` the item's id and the `context` as sent
- **AND** an entry with the same `lessonId` and the second item's id is 404
- **AND** an entry with only that `lessonId` and no `itemId` is 201 with `lesson` the lesson's `id` and `title` and `itemId` null

#### Scenario: vocabulary/R1-S3 A course that is not assigned is not found
- **GIVEN** a student, a course of the student's teacher that is not assigned to the student, a course of teacher B, an unknown course id, and a course the teacher removed the student from
- **WHEN** the student adds an entry for each of the four courses
- **THEN** every response is 404 with `Cache-Control` containing `no-store`, no entry is stored, and the body names neither the course nor its title

#### Scenario: vocabulary/R1-S4 A lesson or item the student cannot reach is not found
- **GIVEN** a student, an assigned course with target language `en`, a lesson of the course that is closed for the student, an open lesson of another assigned course, an unknown lesson id, and an open lesson with an item of a different lesson
- **WHEN** the student adds an entry with each of these `lessonId` values, and one with the open lesson and the other lesson's `itemId`
- **THEN** every response is 404 and no entry is stored

#### Scenario: vocabulary/R1-S5 Bad fields name the failing field without echoing the value
- **GIVEN** a student and an assigned course with target language `ru`, and an item of one of its lessons
- **WHEN** the student adds entries with a blank `text`, a `translation` of 501 Cyrillic letters ("Ж"), a `context` of 1001 Latin letters ("a"), a `text` of 201 Cyrillic letters ("Я"), no `courseId`, that `itemId` and no `lessonId`, a `text` that is the number 5, a `context` that is `true`, and a `text` containing NUL
- **THEN** every response is 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "text", code: "REQUIRED"}]`, `[{field: "translation", code: "TOO_LONG"}]`, `[{field: "context", code: "TOO_LONG"}]`, `[{field: "text", code: "TOO_LONG"}]`, `[{field: "courseId", code: "REQUIRED"}]`, `[{field: "lessonId", code: "REQUIRED"}]`, `[{field: "text", code: "INVALID_TYPE"}]`, `[{field: "context", code: "INVALID_TYPE"}]` and `[{field: "text", code: "INVALID_FORMAT"}]` in that order, no body contains "Ж", "Я" or the NUL text, and no entry is stored
- **AND** a `text` of 200 and a `translation` of 500 Cyrillic letters and a `context` of 1000 are accepted

#### Scenario: vocabulary/R1-S6 No target language or equal languages give no translation
- **GIVEN** a student with native language `ru`, an assigned course with target language `ru`, and a course of teacher B with no target language that is not assigned to the student
- **WHEN** the student adds an entry for each of the two courses
- **THEN** the first response is 409 with code `TRANSLATION_NOT_APPLICABLE` and no `errors`, the second is 404, no entry is stored, and each response carries `Cache-Control` containing `no-store`

#### Scenario: vocabulary/R1-S7 The same word again is a duplicate, ignoring case and ё only
- **GIVEN** a student with native language `en`, two assigned courses with target language `ru`, and the entry `text` "Ёлка" in the first course
- **WHEN** the student adds `text` "елка", then "ЁЛКА", then "Ёлка" for the second course with a different `translation`
- **THEN** every response is 409 with code `DUPLICATE_ENTRY` and no `errors`, the body does not contain the text, and the student still has exactly one entry

#### Scenario: vocabulary/R1-S8 Other cases, pairs, students and padded texts are not duplicates
- **GIVEN** students X and Y with native language `ru` of teacher A, an assigned course with target language `en`, and X's entry "Apple"
- **WHEN** X adds "APPLE", Y adds "apple", X adds " Apple" (a leading space), and, after X's native language is set to `de` by a direct update of the user row in the test fixture (a fixture shortcut; the teacher's `PATCH /api/teacher/students/{id}` also changes it), X adds "apple" again
- **THEN** X's first answer is 409 `DUPLICATE_ENTRY`, Y's is 201, X's padded text is 201 as a different word with the text as sent, and X's last answer is 201 with `translationLanguage` "de" while X's first entry still has `translationLanguage` "ru"

#### Scenario: vocabulary/R1-S9 Parallel requests cannot create a duplicate
- **GIVEN** a student and an assigned course with target language `ru`
- **WHEN** the student sends 5 parallel requests that add "Ёлка", "елка", "ЁЛКА", "ЕЛКА" and "ёлка"
- **THEN** exactly one response is 201, the others are 409 `DUPLICATE_ENTRY`, and the student has exactly one entry

#### Scenario: vocabulary/R1-S10 The per-student limit counts all of the student's entries
- **GIVEN** `teachdash.vocabulary.max-per-student` set to 2, student X with one entry in a pair `en` to `ru` and one in a pair `ru` to `en`, and student Y with no entries
- **WHEN** X adds a new word, X adds a word that is also a duplicate of one of X's entries, Y adds a word, and X deletes one entry and adds the new word again
- **THEN** X's first two answers are 409 `VOCABULARY_LIMIT_REACHED` with no `errors` (the limit comes before the duplicate check), Y's is 201, and X's last answers are 204 and 201

#### Scenario: vocabulary/R1-S11 Parallel requests at the limit cannot pass it
- **GIVEN** `teachdash.vocabulary.max-per-student` set to 2, a student with one entry and an assigned course with target language `ru`
- **WHEN** the student sends 4 parallel requests that add four different words
- **THEN** exactly one response is 201, the others are 409 `VOCABULARY_LIMIT_REACHED`, and the student has exactly 2 entries

#### Scenario: vocabulary/R1-S12 Only students with an active session add entries
- **GIVEN** a logged-in teacher, a logged-in admin, a deactivated student with an old session, a client with no session, and an invalid body and a course the user cannot reach in each request
- **WHEN** each of them posts an entry
- **THEN** the teacher and the admin get 403 `FORBIDDEN`, the others get 401 `UNAUTHENTICATED`, each before any 400 or 404, and no entry is stored

#### Scenario: vocabulary/R1-S13 An entry cannot name a teacher-only item
- **GIVEN** a student with an open English lesson with a hidden item
- **WHEN** the student adds an entry with that `itemId`; then, in two runs, the flag `PUT` of another item and the add naming it are sent in both orders while the test holds the teacher row `FOR UPDATE`
- **THEN** the first add is 404 `NOT_FOUND` and stores nothing; with the flag first the add is 404; with the add first it is 201, the flag `PUT` is 200 and the student's list gives that entry `itemId` null

### Requirement: R2 A student lists their own entries
A student SHALL list their entries with `GET /api/student/vocabulary`: `{items, total}`, `no-store`. `page`, `size`, `q` follow list-paging R1; `courseId`, `lessonId` filter stored ids; `kind`: `WORD` (also absent or blank), `TERM`, `ALL`, else 400. A lesson's entries stay together (lessons by newest entry first), then the rest; ties by `id`. `course`, `lesson`: `{id, title}`, null if deleted or the course unassigned; `itemId` null if `lesson` is, or, for the student, the item is teacher-only.

#### Scenario: vocabulary/R2-S1 The list has the exact properties and the total
- **GIVEN** a student with a course entry, a lesson entry with an item, and an entry in Cyrillic ("Ёлка", `ru` course)
- **WHEN** the student lists their entries
- **THEN** the response is 200 with `Cache-Control` containing `no-store`, `total` 3 and 3 items, each with exactly the properties of an R1 response and `practice`, null, the lesson entry with `lesson` `{id, title}` and `itemId`, the others with `lesson` null, and "Ёлка" unchanged

#### Scenario: vocabulary/R2-S2 Paging and the search length follow list-paging R1
- **GIVEN** a student with 25 entries
- **WHEN** the student lists with `size` 10 and `page` 0, 1, 2 and 5, with no `page` and no `size`, with `page` -1, `size` 0, `size` 101, `size` 1.5, `page` abc, with `size` 100, and with `q` of 201 Cyrillic letters ("Ж") and then of 200
- **THEN** the first four responses are 200 with 10, 10, 5 and 0 items and `total` 25, the 25 items are all different, the list with no parameters has 20 items and `total` 25, the `size` 100 list is 200, the five bad parameters are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "page", code: "INVALID_FORMAT"}]`, `[{field: "size", code: "INVALID_FORMAT"}]`, `[{field: "size", code: "INVALID_FORMAT"}]`, `[{field: "size", code: "INVALID_TYPE"}]` and `[{field: "page", code: "INVALID_TYPE"}]` in that order, the `q` of 201 is 400 with `[{field: "q", code: "TOO_LONG"}]`, the `q` of 200 is 200 with empty `items` and `total` 0, and no body contains "abc" or "Ж"

#### Scenario: vocabulary/R2-S3 A search is a trimmed substring match on text, translation and context
- **GIVEN** a student with the entries "apple" / "яблоко", "pineapple" / "ананас" with context "A sweet fruit", and "Дом" / "house" with context "Мой дом большой"
- **WHEN** the student lists with `q` "  APPLE  ", with `q` "ананас", with `q` "sweet", with `q` "БОЛЬШОЙ", with `q` of three spaces, with `q` "" and with no `q`
- **THEN** the responses have `items` "apple" and "pineapple" (`total` 2), "pineapple" only, "pineapple" only, "Дом" only, and then the last three have all 3 entries with `total` 3

#### Scenario: vocabulary/R2-S4 Search treats ё and е as equal, and wildcards match themselves
- **GIVEN** a student with the entries "Ёлка", "ЕЛЬ", "100% sure", "a_b", "AxB" and "C:\dir"
- **WHEN** the student lists with `q` "елка", with `q` "ЁЛ", with `q` "%", with `q` "a_b" and with `q` "\"
- **THEN** the responses have `items` "Ёлка" only, "Ёлка" and "ЕЛЬ", "100% sure" only, "a_b" only and "C:\dir" only, each with the matching `total`

#### Scenario: vocabulary/R2-S5 Lesson groups stay together, lessons by newest entry, then entries with no lesson
- **GIVEN** a student with the entries, from oldest to newest, L1-a, no-lesson N1, L2-a, L1-b, N2, L2-b, L3-a, where the lessons L1, L2, L3 are open lessons of an assigned course, and two no-lesson entries N0a and N0b with the same `createdAt` older than all of these
- **WHEN** the student lists with `size` 3, page 0, 1 and 2
- **THEN** the items in order are L3-a, L2-b, L2-a, L1-b, L1-a, N2, N1, then N0a and N0b in order of their `id`, and the pages cut that one sequence, so a lesson's entries are never reordered across pages

#### Scenario: vocabulary/R2-S6 A deleted source or a lost assignment gives null and a closed lesson keeps its title
- **GIVEN** a student with entries from lesson A (open), lesson B (closed after the entry, with an item of B), lesson C (deleted by the teacher), and a course that is unassigned from the student with an entry in lesson D and an item of it, whose `lesson_id` and `item_id` are still set
- **WHEN** the student lists their entries, and again after the course is assigned again
- **THEN** the first list has A and B with `lesson` `{id, title}` (B keeps its title and its `itemId`), C with `lesson` null and `course` set, and the unassigned course's entry with `course` null, `lesson` null and `itemId` null in the no-lesson group, and no body contains the title of the unassigned course or of lesson D
- **AND** the second list shows `course`, `lesson` and `itemId` of D again

#### Scenario: vocabulary/R2-S7 Filters match the stored ids and another student's entries are never returned
- **GIVEN** students X and Y of teacher A with entries in course P (X: two in lesson L, one with no lesson) and in course Q, a student Z of teacher B with entries in a course of teacher B
- **WHEN** X lists with `courseId` P, with `lessonId` L, with both and `q` of one of L's words, with a `courseId` of a course not assigned to X, with the course of teacher B, with `q` of one of Z's words, with `courseId` "abc", and with no filter, and Y and Z list with no filter
- **THEN** the first three responses are 200 with X's own matching entries and the matching `total`, the next three are 200 with empty `items` and `total` 0, the `courseId` "abc" is 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "courseId", code: "INVALID_TYPE"}]`, and each unfiltered list holds only that student's entries with that student's `total`

#### Scenario: vocabulary/R2-S8 Only students with an active session list entries, before any 400
- **GIVEN** a logged-in teacher, a logged-in admin, a deactivated student with an old session and a client with no session
- **WHEN** each lists with `size` 0
- **THEN** the teacher and the admin get 403 `FORBIDDEN`, the others get 401 `UNAUTHENTICATED`, and none gets 400

#### Scenario: vocabulary/R2-S9 An older entry of a hidden item keeps its texts without the item id
- **GIVEN** a student with an English and a Russian entry, each added from an item that is then hidden
- **WHEN** the student lists their entries and edits one, the teacher lists the student's entries (R4), and the flag is then cleared and the student lists again
- **THEN** the student's list and edit response give `itemId` null with `lesson` and the texts unchanged; the teacher's list gives the `itemId`; after clearing the student gets it again

#### Scenario: vocabulary/R2-S10 With no kind the list holds words only, each with its kind
- **GIVEN** a student with native language `ru`, assigned courses "English B1" (target `en`), "Физика" (instruction `ru`, no target) and "Maths" (instruction `en`, no target), the words "apple" / "яблоко" (pair `en` to `ru`) and "Ёлка" / "fir tree" (pair `ru` to `en`), and the terms "Сила" / "F = m·a" and "function" / "a rule x → y", all stored by the test fixture, "Ёлка" and "Сила" with equal `createdAt`
- **WHEN** the student lists with no `kind`, with `kind` "", with `kind` "  " and with `kind` "WORD", and gets a `TYPE` practice batch with no `kind`
- **THEN** all four responses are 200 with the two words only and `total` 2, each item with exactly the properties `id`, `kind`, `text`, `translation`, `context`, `sourceLanguage`, `translationLanguage`, `course`, `lesson`, `itemId`, `addedBy`, `createdAt`, `updatedAt` and `practice`, `kind` "WORD" and `translationLanguage` not null
- **AND** the batch is 200 with `pairs` of the two word pairs only, and no body contains a term or a definition

#### Scenario: vocabulary/R2-S11 The kind filter shows terms or both, and search, paging and total follow it
- **GIVEN** the student of R2-S10
- **WHEN** the student lists with `kind` "TERM", with `kind` "ALL", with `kind` "TERM" and `q` "СИЛА", with `q` "f = m" and no `kind`, with `kind` "ALL" and `size` 1, with `kind` "TERM" and the `courseId` of "Физика", and with `kind` "term", "WORDS" and "секрет"
- **THEN** `TERM` gives the two terms with `total` 2, each with `kind` "TERM", `translationLanguage` null, `sourceLanguage` the course's instruction language and `course` the course; `ALL` gives all four with `total` 4
- **AND** the search gives "Сила" only, the search with no `kind` gives nothing with `total` 0, `size` 1 gives one item with `total` 4, the `courseId` gives "Сила" only
- **AND** the last three are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "kind", code: "INVALID_FORMAT"}]`, and no body contains "секрет"

#### Scenario: vocabulary/R2-S12 A student who has only terms sees empty answers with no null language
- **GIVEN** a student of teacher A with native language `ru`, one assigned course with no target language, and the terms "Сила" / "F = m·a" and "set" / "a collection"
- **WHEN** the student lists with no parameters and gets a `TYPE` and a `CHOOSE` batch with no `kind`, and A lists the student's entries and reads the courses with no `kind`
- **THEN** every response is 200: both lists have `items` `[]` and `total` 0, both batches have `sourceLanguage` null, `translationLanguage` null, `pairs` `[]` and `tasks` `[]`, and the courses are `[]`

### Requirement: R3 A student edits and deletes their own entries
A student SHALL edit an entry with `PATCH /api/student/vocabulary/{id}` (create rules; its kind stays) and delete it with `DELETE` (204). Absent or null keeps a value, a blank `text` or `translation` is 400 `REQUIRED`, a blank `context` clears it, unknown properties are ignored. A missing or `null` body is 400 for any id; another student's, unknown or malformed id is 404. Entries outlive a closed lesson and a removed student, go with the student or teacher, and lose ids of deleted sources.

#### Scenario: vocabulary/R3-S1 An edit changes the given fields only, and a delete removes the entry
- **GIVEN** a student with the entry "apple" / "яблоко" with context "An apple a day." in a lesson, the entry "Ёлка" / "fir tree" and a course for each language
- **WHEN** the student patches the first with `translation` "яблочко" only, then with `context` null and `text` null, then with `context` "  " and `text` "Pear", then with `{}`, then with only `foo` 1, `courseId` of another course and `sourceLanguage` "de", and patches the second with `text` "Ёж" and `translation` "hedgehog" and `context` "Мой ёж"; then deletes "Pear", lists, deletes it again, patches it, and adds "pear" again
- **THEN** every patch is 200 with `Cache-Control` containing `no-store` and the entry, the first changes only `translation`, the null patch changes nothing, the third clears `context` and sets `text` "Pear", the `{}` and the unknown-property patches change nothing (the course, lesson, languages and `itemId` are as before), the last has the Cyrillic texts as sent, and `id`, `course`, `lesson`, `itemId`, languages, `addedBy` and `createdAt` never change while `updatedAt` moves on each change of a value
- **AND** the first delete is 204 with `Cache-Control` containing `no-store`, the list holds "Ёж" only with `total` 1, the second delete and the patch are 404, and the new entry is 201

#### Scenario: vocabulary/R3-S2 A bad edit changes nothing
- **GIVEN** a student with one entry
- **WHEN** the student patches with a blank `text`, with `translation` "  ", with `text` of 201 characters, with `context` of 1001 characters, with `text` 5, with `context` `true`, and with a `translation` containing NUL
- **THEN** the responses are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "text", code: "REQUIRED"}]`, `[{field: "translation", code: "REQUIRED"}]`, `[{field: "text", code: "TOO_LONG"}]`, `[{field: "context", code: "TOO_LONG"}]`, `[{field: "text", code: "INVALID_TYPE"}]`, `[{field: "context", code: "INVALID_TYPE"}]` and `[{field: "translation", code: "INVALID_FORMAT"}]`, no body contains the rejected values, and the entry is unchanged

#### Scenario: vocabulary/R3-S3 An edit cannot make a duplicate, and the entry itself is not one
- **GIVEN** a student with the entries "Ёлка" / "fir tree" and "Дом" / "house" (pair `ru` to `en`)
- **WHEN** the student patches "Дом" with `text` "елка", then patches "Ёлка" with `text` "ЁЛКА", then with `text` "Ёлка" and a new `translation`
- **THEN** the first response is 409 `DUPLICATE_ENTRY` with no `errors` and "Дом" is unchanged, and the others are 200

#### Scenario: vocabulary/R3-S4 Parallel edits cannot make a duplicate
- **GIVEN** a student with the entries "apple" / "яблоко", "pear" / "груша" and "plum" / "слива", all in the same pair
- **WHEN** the student sends two parallel patches that set "pear" and "plum" to the text "Fig" and "fig"
- **THEN** exactly one response is 200, the other is 409 `DUPLICATE_ENTRY`, and exactly one of the two entries has the text "Fig" or "fig"

#### Scenario: vocabulary/R3-S5 Another student's, unknown and malformed ids are not found
- **GIVEN** students X and Y of teacher A with entries, student Z of teacher B with an entry, and the entry ids of Y and Z
- **WHEN** X patches and deletes the ids of Y and of Z, an unknown id and the id "abc", each with a valid body, and once with an invalid body for Y's id
- **THEN** every response is 404 with `Cache-Control` containing `no-store`, none of these requests is 400, and the entries of Y and Z are unchanged and still listed for their owners
- **AND** a PATCH with no body and one with the body `null`, for Y's id and for an unknown id, are 400 with the same body for both ids

#### Scenario: vocabulary/R3-S6 Only students with an active session edit, and a role or session error comes first
- **GIVEN** a logged-in teacher, a logged-in admin, a deactivated student with an old session, a client with no session, and an entry
- **WHEN** each patches and deletes the entry's id, the id "abc" and an unknown id
- **THEN** the teacher and the admin get 403 `FORBIDDEN`, the others get 401 `UNAUTHENTICATED`, never 404, and the entry is unchanged

#### Scenario: vocabulary/R3-S7 Entries stay when a lesson is closed or the student is removed from the course
- **GIVEN** a student with entries from an open lesson of an assigned course of teacher A
- **WHEN** the teacher closes the lesson, and then removes the student from the course (`DELETE /api/teacher/courses/{courseId}/students/{studentId}`, the same call as unassigning)
- **THEN** after each step the student's list still holds every entry (after the removal with `course` and `lesson` null), the student can still patch and delete them, and the stored `teacher_id` is unchanged

#### Scenario: vocabulary/R3-S8 Entries are deleted with the student and with the owning teacher
- **GIVEN** students X and Y of teacher A with entries in A's course, and student Z of teacher B with entries in B's course
- **WHEN** X's user row is deleted and later teacher A's user row is deleted, each by a direct delete in the test fixture (no endpoint on main deletes a user; admin can only deactivate)
- **THEN** after the first deletion X's entries are gone and Y's and Z's remain, and after the second Y's entries are gone and Z's remain

#### Scenario: vocabulary/R3-S9 Deleting the source keeps the entry and clears the source ids
- **GIVEN** a student with the entries "apple" (`en` course) and "Ёлка" (`ru` course), each with a lesson and an item
- **WHEN** the item, then the lesson, then the course of each entry is deleted by the teacher
- **THEN** after the item the entry has `itemId` null and its lesson, after the lesson `lesson` null and its course, and after the course `course` null; the entry stays listed with its text, translation, context, languages and `createdAt`, and the stored `course_id`, `lesson_id` and `item_id` are null

#### Scenario: vocabulary/R3-S10 An edit of a term follows the rules of terms
- **GIVEN** a student with the terms "P" / "power", "M" / "mass", "ёж" / "зверь" and "n!" / "factorial" of one course with no target language, "p" / "pressure" of another, and the word "apple" / "яблоко"
- **WHEN** the student patches "M" with `text` "P", with `translation` "масса\r\nтела\u2028в кг" and `context` "a\nb", sends that `translation` of "M" again, patches "P" with `text` "p", "ёж" with `text` "еж", "n!" with `text` "ёж" and with `text` "n", with `translation` of 501 "Ж" and with `kind` "WORD", and the word with `translation` "яблоко\nплод"
- **THEN** `text` "P" for "M" is 409 `DUPLICATE_ENTRY` with no `errors` and "M" is unchanged; the second patch is 200 with `translation` "масса тела в кг" and `context` "a\nb" as sent, and the same `translation` sent again is 200 and leaves `updatedAt` as it was
- **AND** "P" to "p" is 200 (no other "p" in its course), "ёж" to "еж" is 200, "n!" to "ёж" is 409 (ё=е), "n!" to "n" is 200, the 501 is 400 `TOO_LONG` on `translation`, and the `kind` patch is 200 with `kind` "TERM" still
- **AND** the word is 200 and keeps "яблоко\nплод" as sent

### Requirement: R4 A teacher lists the entries of an own student
A teacher SHALL list an own student's entries with `GET /api/teacher/students/{studentId}/vocabulary`: `{items, total}`, `page`, `size`, `q`, filters and order as in R2, `Cache-Control: no-store`. Another teacher's, unknown or malformed `studentId` is 404 `NOT_FOUND`, before any 400 on the parameters; a deactivated student stays theirs. Only entries with the teacher's `teacher_id` are visible, listed and counted. Admin and student get 403 `FORBIDDEN`, no session 401, before any 400 or 404.

#### Scenario: vocabulary/R4-S1 The list shows the student's and the teacher's own entries with the exact properties
- **GIVEN** teacher A, a student of A with native language `ru`, a course of A with target language `en` and a course of A with target language `ru` for a second student of A with native language `en`, an entry "apple" / "яблоко" added by the first student, an entry "pear" / "груша" added by A, and for the second student an entry "Ёлка" / "fir tree" added by A
- **WHEN** A lists the entries of each student
- **THEN** both responses are 200 with `Cache-Control` containing `no-store`; the first has `total` 2 and 2 items, "apple" with `addedBy` "STUDENT" and "pear" with `addedBy` "TEACHER", each with exactly the properties of an R1 response (`id`, `kind`, `text`, `translation`, `context`, `sourceLanguage`, `translationLanguage`, `course`, `lesson`, `itemId`, `addedBy`, `createdAt`, `updatedAt`) and `practice`, null; the second has `total` 1, "Ёлка" unchanged, `sourceLanguage` "ru" and `translationLanguage` "en"

#### Scenario: vocabulary/R4-S2 Paging, search, filters and order follow R2
- **GIVEN** a student of teacher A with 25 entries, among them the entries "pineapple" / "ананас" with context "A sweet fruit", "Ёлка" and "ЕЛЬ", and entries of two lessons of an assigned course in the groups and with the ties of R2-S5
- **WHEN** A lists with `size` 10 and `page` 0, 1 and 2, with no parameters, with `page` -1, `size` 101 and `courseId` "abc", with `q` "  ананас  ", with `q` "SWEET", with `q` "елка", with `courseId` and `lessonId` of the groups, and with `q` of 201 Cyrillic letters ("Ж")
- **THEN** the pages have 10, 10 and 5 items and `total` 25 with all items different, the list with no parameters has 20 items, the three bad parameters are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "page", code: "INVALID_FORMAT"}]`, `[{field: "size", code: "INVALID_FORMAT"}]` and `[{field: "courseId", code: "INVALID_TYPE"}]` in that order, the searches match as in R2-S3 and R2-S4 ("Ёлка" is found by "елка"), the filtered lists hold only matching entries in the order of R2-S5, the `q` of 201 is 400 `TOO_LONG` on `q` and no body contains "Ж"

#### Scenario: vocabulary/R4-S3 Another teacher's student and another teacher's entries are not visible
- **GIVEN** teachers A and B, a student X of A with an entry made while X had the course of A (`teacher_id` A) and an entry in a course of B (`teacher_id` B, stored directly in the fixture), and a student Z of B with an entry
- **WHEN** A lists X's entries, lists X's entries with `q` of the text of B's entry, lists Z's entries, lists the entries of an unknown student id and of the id "abc", and B lists X's entries
- **THEN** A's first list is 200 with only the entry with `teacher_id` A and `total` 1, the search is 200 with empty `items` and `total` 0, the other three are 404 `NOT_FOUND` with `Cache-Control` containing `no-store` and a body that names no student, and B's list of X is 404 because X is not B's student

#### Scenario: vocabulary/R4-S4 Only a teacher with an active session lists, before any 400 or 404
- **GIVEN** a logged-in teacher, a logged-in admin, a student with an active session, a deactivated teacher with an old session and a client with no session, and a student id that the teacher does not own
- **WHEN** each lists that student's entries with `size` 0
- **THEN** the admin and the student get 403 `FORBIDDEN`, the deactivated teacher and the client get 401 `UNAUTHENTICATED`, none of these four gets 400 or 404, and the teacher gets 404 `NOT_FOUND` (not 400) because the student check comes before the paging check

#### Scenario: vocabulary/R4-S5 A student removed from the teacher is not found by any teacher endpoint
- **GIVEN** a student of teacher A with an entry added by A, a course of A assigned to the student, and A removing the student (`DELETE /api/teacher/students/{studentId}`, the same call as in student-enrolment)
- **WHEN** A lists the entries, lists the courses, adds an entry, and patches and deletes the entry
- **THEN** every response is 404 `NOT_FOUND`, none is 400 even for an invalid body, the entry is unchanged and is still in the student's own list

#### Scenario: vocabulary/R4-S6 An entry of a course that is no longer assigned is listed with no course
- **GIVEN** a student of teacher A with an entry in an assigned course of A, and A then unassigns the course from the student
- **WHEN** A lists the entries of the student
- **THEN** the entry is listed with `course` null, `lesson` null and `itemId` null, and the body contains no title of the course

### Requirement: R5 A teacher adds, edits and deletes entries of an own student
A teacher SHALL `POST` (201), `PATCH` or `DELETE` (204) entries of an own student at `/api/teacher/students/{studentId}/vocabulary[/{id}]`; edit and delete reach any R4-visible entry. `courseId` is an own course assigned to the student, else 404; a deactivated student is 404 on POST; both re-checked under locks. R1, R3, R12 rules; `addedBy` `TEACHER`; `lessonId`, `itemId` ignored. Order: student 404, missing body 400, then POST field 400, course 404, 409; PATCH entry 404, field 400, 409.

#### Scenario: vocabulary/R5-S1 A teacher adds an entry with the exact properties and texts as sent
- **GIVEN** teacher A, a student of A with native language `ru`, a course of A with target language `en` assigned to the student, and a second student of A with native language `en` and a course of A with target language `ru` assigned to them
- **WHEN** A adds the entry `text` "  apple ", `translation` "яблоко", `context` "An apple a day." for the first student, with a valid `lessonId` and `itemId` in the body, and adds "Ёлка" / "fir tree" with `context` "   " for the second student, and adds "pear" / "груша" for the first student with `lessonId` "abc" and `itemId` 5, and "plum" / "слива" with an `itemId` and no `lessonId`
- **THEN** the first response is 201 with `Cache-Control` containing `no-store` and exactly the properties of an R1 response, `text` "  apple " as sent, `sourceLanguage` "en", `translationLanguage` "ru", `course` the course's `id` and `title`, `lesson` null, `itemId` null, `addedBy` "TEACHER" and `updatedAt` equal to `createdAt`; the stored row has the student as owner and A as `teacher_id`
- **AND** the second response is 201 with "Ёлка" keeping its ё, `sourceLanguage` "ru", `translationLanguage` "en" and `context` null
- **AND** "pear" and "plum" are 201 with `lesson` and `itemId` null (malformed or lone ids are ignored, never 400)

#### Scenario: vocabulary/R5-S2 A course that is foreign, unknown or not assigned is not found
- **GIVEN** a student of teacher A, a course of A assigned to the student, a course of A not assigned to the student, a course of teacher B assigned to a student of B, a course of B, an unknown course id, and a course of A the student was removed from
- **WHEN** A adds an entry for each of the five other courses
- **THEN** every response is 404 with `Cache-Control` containing `no-store`, no entry is stored and the body names neither the course nor its title
- **AND** with a valid body for the student of B, A gets 404 for the student, not for the course

#### Scenario: vocabulary/R5-S3 Bad fields name the failing field and the student is checked first
- **GIVEN** a student of teacher A, an assigned course of A with target language `ru`, and a student of teacher B
- **WHEN** A adds entries for the student of A with a blank `text`, a `translation` of 501 Cyrillic letters ("Ж"), a `context` of 1001 letters, a `text` of 201 letters ("Я"), no `courseId`, a `text` that is the number 5, a `text` containing NUL, and a `courseId` "abc", and adds an entry with a blank `text` and an unknown `courseId` for the student of A, and with a blank `text` for the student of B
- **THEN** the first eight responses are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "text", code: "REQUIRED"}]`, `[{field: "translation", code: "TOO_LONG"}]`, `[{field: "context", code: "TOO_LONG"}]`, `[{field: "text", code: "TOO_LONG"}]`, `[{field: "courseId", code: "REQUIRED"}]`, `[{field: "text", code: "INVALID_TYPE"}]`, `[{field: "text", code: "INVALID_FORMAT"}]` and `[{field: "courseId", code: "INVALID_FORMAT"}]` in that order (the last is 400, not 404), the entry with the blank `text` and the unknown course is 400 `REQUIRED` on `text` (not 404), the one for the student of B is 404, no body contains "Ж", "Я" or the NUL text, and no entry is stored
- **AND** a `text` of 200 and a `translation` of 500 Cyrillic letters and a `context` of 1000 are accepted

#### Scenario: vocabulary/R5-S4 No target language or equal languages give no translation
- **GIVEN** a student of teacher A with native language `ru` and an assigned course of A with target language `ru`
- **WHEN** A adds an entry for the course
- **THEN** the response is 409 `TRANSLATION_NOT_APPLICABLE` with no `errors` and `Cache-Control` containing `no-store`, and no entry is stored

#### Scenario: vocabulary/R5-S5 The same word is a duplicate, also when the other entry is the student's or another teacher's
- **GIVEN** a student of teacher A with native language `en`, an assigned course of A with target language `ru`, the entry "Ёлка" added by the student, and the entry "Дом" with `teacher_id` of teacher B stored directly in the fixture
- **WHEN** A adds "елка", then "ЁЛКА", then "дом", then "Ёж", then " Ёж" (a leading space)
- **THEN** the first three responses are 409 `DUPLICATE_ENTRY` with no `errors` and bodies that do not contain the text, "Ёж" is 201, the padded " Ёж" is 201 as a different word, and the student has exactly 4 entries

#### Scenario: vocabulary/R5-S6 The limit counts all of the student's entries and comes before the duplicate check
- **GIVEN** `teachdash.vocabulary.max-per-student` set to 2, a student X of teacher A with one entry of their own and one entry with `teacher_id` of teacher B, a student Y of A with no entries, and an assigned course of A for both
- **WHEN** A adds a new word for X, adds a word that is also a duplicate for X, adds a word for Y, deletes the student's own entry of X and adds the new word for X again
- **THEN** A's first two answers are 409 `VOCABULARY_LIMIT_REACHED` with no `errors`, Y's is 201, and the last two answers are 204 and 201

#### Scenario: vocabulary/R5-S7 Parallel adds cannot make a duplicate or pass the limit
- **GIVEN** a student of teacher A with an assigned course with target language `ru`; and, in a second run, `teachdash.vocabulary.max-per-student` set to 2 with one entry of the student
- **WHEN** A sends 5 parallel requests that add "Ёлка", "елка", "ЁЛКА", "ЕЛКА" and "ёлка"; and in the second run 4 parallel requests that add four different words
- **THEN** in the first run exactly one response is 201, the others are 409 `DUPLICATE_ENTRY` and the student has one entry; in the second exactly one is 201, the others are 409 `VOCABULARY_LIMIT_REACHED` and the student has 2 entries

#### Scenario: vocabulary/R5-S8 A teacher edits and deletes the student's entries and their own
- **GIVEN** a student of teacher A with the entry "apple" / "яблоко" with context "An apple a day." added by the student, and the entry "Ёлка" / "fir tree" added by A
- **WHEN** A patches the first with `translation` "яблочко" only, then with `context` "  " and `text` "Pear", then with `{}`, then with only `foo` 1 and `courseId` of another course, patches the second with `text` "Ёж" and `translation` "hedgehog" and `context` "Мой ёж", then deletes "Pear", lists, deletes it again and patches it
- **THEN** every patch is 200 with `Cache-Control` containing `no-store` and the entry as in R3-S1 (changed fields only, `context` cleared by the blank value, the `{}` and unknown-property patches change nothing, Cyrillic texts as sent, `addedBy`, `teacher_id`, course and `createdAt` unchanged, `updatedAt` moved on each change); the first delete is 204 with `Cache-Control` containing `no-store`, the list holds "Ёж" only with `total` 1, and the second delete and the patch are 404
- **AND** the student's own list shows the same changes

#### Scenario: vocabulary/R5-S9 An entry of another teacher or student, an unknown or malformed id is not found
- **GIVEN** teachers A and B, a student X of A with an entry E1 with `teacher_id` A and an entry E2 with `teacher_id` B stored directly in the fixture, a student Z of B with an entry E3, and a student Y of A with an entry E4
- **WHEN** A patches and deletes E2 and E4 for X, E3 for X, E1 for Y, E3 for Z, an unknown id and the id "abc", each with a valid body, and once E2 with an invalid body, and B patches and deletes E1 and E2 for X
- **THEN** every response is 404 with `Cache-Control` containing `no-store`, none is 400, no body names an entry text (B's answers are 404 because X is not B's student), and E1 to E4 are unchanged and still listed for their owners
- **AND** a PATCH of E1 with no body and one with the body `null` are 400 `VALIDATION_FAILED` for E1 and for an unknown id alike, and the same two PATCHes for a student of B are 404

#### Scenario: vocabulary/R5-S10 A bad edit changes nothing, and an edit cannot make a duplicate
- **GIVEN** a student of teacher A with the entries "Ёлка" / "fir tree" and "Дом" / "house" (pair `ru` to `en`) added by the student and by A
- **WHEN** A patches "Дом" with a blank `text`, with `translation` "  ", with `text` of 201 characters, with `context` of 1001 characters, with `text` 5, with a `translation` containing NUL, with `text` "елка", then patches "Ёлка" with `text` "ЁЛКА"
- **THEN** the first six responses are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "text", code: "REQUIRED"}]`, `[{field: "translation", code: "REQUIRED"}]`, `[{field: "text", code: "TOO_LONG"}]`, `[{field: "context", code: "TOO_LONG"}]`, `[{field: "text", code: "INVALID_TYPE"}]` and `[{field: "translation", code: "INVALID_FORMAT"}]` in that order, no body contains the rejected values, "елка" is 409 `DUPLICATE_ENTRY` with no `errors`, "Дом" is unchanged, and the last patch is 200

#### Scenario: vocabulary/R5-S11 Only a teacher with an active session writes, and a role or session error comes first
- **GIVEN** a logged-in admin, a student with an active session, a deactivated teacher with an old session, a client with no session, an entry and a student id the caller does not own
- **WHEN** each posts an invalid body and no body, patches (with a valid body and with no body) and deletes the entry's id, the id "abc" and an unknown id
- **THEN** the admin and the student get 403 `FORBIDDEN`, the deactivated teacher and the client get 401 `UNAUTHENTICATED`, never 400 or 404, and the entry is unchanged and no entry is stored

#### Scenario: vocabulary/R5-S12 The student works with a teacher-added entry through the student endpoints
- **GIVEN** a student of teacher A with an entry "pear" / "груша" added by A in an assigned course
- **WHEN** the student lists their entries, patches the entry with `translation` "груша садовая", and deletes it, and A then lists the student's entries
- **THEN** the list shows the entry with `addedBy` "TEACHER", the patch is 200 with `addedBy` "TEACHER" still and the new translation, the delete is 204, and A's list is empty with `total` 0

#### Scenario: vocabulary/R5-S13 A deactivated student of the teacher can be read, edited and cleaned, but gets no new entry
- **GIVEN** a deactivated student of teacher A with an entry "Ёлка" / "fir tree" added by A, an assigned course of A with target language `en` and native language `ru` of the student
- **WHEN** A lists the entries, reads the courses, patches the entry with `translation` "ель", adds "apple" / "яблоко", and deletes the entry
- **THEN** the list is 200 with the entry, the courses are 200 with the course, the patch is 200, the delete is 204, the add is 404 `NOT_FOUND` with `Cache-Control` containing `no-store` and no entry is stored; no response is 401

#### Scenario: vocabulary/R5-S14 A removal or an unassignment racing an add leaves no entry
- **GIVEN** a student of teacher A with one assigned course of A, run twice with a fresh fixture each time
- **WHEN** in the first run A removes the student (`DELETE /api/teacher/students/{studentId}`) and in the second A unassigns the course, each in parallel with an add of "Ёлка" through `Parallel`
- **THEN** in each run the removal or unassignment is 204, the add is 201 or 404 and never 500, the number of stored entries equals the number of 201 responses (0 or 1, so a 404 add stores nothing), and a further add after both calls finished is 404

#### Scenario: vocabulary/R5-S15 A teacher adds, lists, edits and deletes the terms of an own student
- **GIVEN** teacher A, a student of A with native language `ru` and assigned courses of A "Физика" (instruction `ru`, no target) and "Maths" (instruction `en`, no target), a course of A with no target not assigned to the student, a course of teacher B with no target, a student of B with a term, and teacher B
- **WHEN** A adds "Сила" / "F = m·a\nньютон" to "Физика" and "function" / "a rule" to "Maths", adds "Сила" again, adds to the unassigned course, to B's course and, for the student of B, to "Физика"; lists with `kind` "TERM" and with none, and with `kind` "x" for the student and for the student of B; patches "function" with `translation` "a map"; deletes it; B lists, patches and deletes "Сила"; A then removes the student and adds, patches and deletes "Сила"
- **THEN** the two adds are 201 with exactly the properties of an R1 response, `kind` "TERM", `addedBy` "TEACHER", `translationLanguage` null, `sourceLanguage` "ru" and "en", and `translation` "F = m·a ньютон" for "Сила"; the repeat is 409 `DUPLICATE_ENTRY`
- **AND** the three other adds are 404, the `TERM` list has both terms and the list with no `kind` is empty, the patch is 200 and the delete 204
- **AND** the list with `kind` "x" is 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "kind", code: "INVALID_FORMAT"}]` for the student and 404 `NOT_FOUND`, not 400, for the student of B
- **AND** every call of B and every call after the removal is 404 `NOT_FOUND`, and "Сила" is unchanged

### Requirement: R9 A teacher reads the courses where entries for an own student are allowed
A teacher SHALL read an own student's courses for adding with `GET /api/teacher/students/{studentId}/vocabulary/courses`: `{nativeLanguage, courses: [{id, title, targetLanguage}]}`, unpaged, by `title` (`und-x-icu`, then `id`), `no-store`. Listed: the teacher's, assigned; `kind` `WORD` (also absent, blank): target language set, not the native one; `TERM`: no target language (null); `ALL`: both; else 400. The cap does not filter. Scoping and errors as in R4.

#### Scenario: vocabulary/R9-S1 The courses are the teacher's own, assigned, with a usable pair, by title
- **GIVEN** a student of teacher A with native language `ru`, assigned courses of A "Beta" (target `en`), "Alpha a" (target `en`), "alpha b" (target `de`) and "Ёж" (target `en`), assigned courses of A with target `ru` and with no target language, an unassigned course of A with target `en`, and a course of teacher B with target `en`, assigned to a student of B
- **WHEN** A reads the courses of the student
- **THEN** the response is 200 with `Cache-Control` containing `no-store`, `nativeLanguage` "ru" and `courses` exactly "Alpha a", "alpha b", "Beta", "Ёж" (`und-x-icu` order: case does not decide before the letters do, Cyrillic after Latin), each with exactly `id`, `title` and `targetLanguage`, and no body contains the title of an excluded course

#### Scenario: vocabulary/R9-S2 No usable course gives an empty list, and a full dictionary does not hide a course
- **GIVEN** a student of teacher A with native language `en` and only a course of A with target language `en` assigned, and a second student of A with the cap `teachdash.vocabulary.max-per-student` set to 1 and one entry, and an assigned course of A with target `ru`
- **WHEN** A reads the courses of each student
- **THEN** both responses are 200, the first has `nativeLanguage` "en" and `courses` `[]`, and the second lists the course with `nativeLanguage` "en"

#### Scenario: vocabulary/R9-S3 Another teacher's student, a removed student and every role or session error
- **GIVEN** teachers A and B, a student of B, a student of A that A has removed, an unknown student id, the id "abc", a logged-in admin, a student with an active session, a deactivated teacher with an old session and a client with no session
- **WHEN** A reads the courses of the student of B, of the removed student, of the unknown id and of "abc", B reads the courses of a student of A, and the admin, the student, the deactivated teacher and the client each read the courses of a student of A
- **THEN** A's four responses and B's are 404 `NOT_FOUND` with `Cache-Control` containing `no-store`, the admin and the student get 403 `FORBIDDEN`, and the deactivated teacher and the client get 401 `UNAUTHENTICATED`

#### Scenario: vocabulary/R9-S4 The kind parameter lists the courses for terms, for words or for both
- **GIVEN** a student of teacher A with native language `ru`, assigned courses of A "English B1" (target `en`), "Русский" (target `ru`), "Физика" (instruction `ru`, no target) and "Maths" (instruction `en`, no target), an unassigned course of A with no target, a course of teacher B, and a student of B
- **WHEN** A reads the courses with no `kind`, with `kind` "", "WORD", "TERM", "ALL", "term" and "секрет", and with `kind` "x" for the student of B
- **THEN** no `kind`, "" and "WORD" give "English B1" only; "TERM" gives "Maths" and "Физика" in title order, each with exactly `id`, `title` and `targetLanguage` null, although `ru` is the student's native language; "ALL" gives "English B1", "Maths", "Физика"
- **AND** "term" and "секрет" are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "kind", code: "INVALID_FORMAT"}]` with no "секрет" in the body, and the student of B is 404, not 400

### Requirement: R10 A student imports entries from pasted lines
A student SHALL import with `POST /api/student/vocabulary/import` `{courseId, text}`: one entry per line, split at the first TAB, else at the first spaced hyphen, en or em dash, parts trimmed (`text` 1-200, `translation` 1-500). Course, kind and pair as in R1. `text`: up to 60000 characters, 1-300 non-blank lines. Valid lines are added together, others reported by line number, duplicates (R1, R12) skipped; over the per-student cap nothing is added. 200 `{added, skipped, rejected}`, `no-store`.

#### Scenario: vocabulary/R10-S1 An import answers with the exact shape and stores the entries of the student
- **GIVEN** a student with native language `ru` and an assigned course of teacher A with target language `en`, and a second student with native language `en` and an assigned course with target language `ru`
- **WHEN** the first student posts `text` "apple - яблоко\npear - груша" with that `courseId`, and the second posts "Ёлка - fir tree" with theirs
- **THEN** both responses are 200 with `Cache-Control` containing `no-store` and exactly the properties `added`, `skipped` and `rejected`; the first has `skipped` `[]`, `rejected` `[]` and `added` "apple" / "яблоко" then "pear" / "груша", each with exactly the properties `id`, `kind`, `text`, `translation`, `context`, `sourceLanguage`, `translationLanguage`, `course`, `lesson`, `itemId`, `addedBy`, `createdAt` and `updatedAt`, with `kind` "WORD", `sourceLanguage` "en", `translationLanguage` "ru", `course` the course's `id` and `title`, `context`, `lesson` and `itemId` null, `addedBy` "STUDENT" and `updatedAt` equal to `createdAt`
- **AND** each stored row has the student as owner, teacher A as `teacher_id` and no context, lesson or item
- **AND** the second response adds "Ёлка" / "fir tree" with its ё, `sourceLanguage` "ru" and `translationLanguage` "en"

#### Scenario: vocabulary/R10-S2 A line is split at the first TAB, else at the first spaced dash, and both parts are trimmed
- **GIVEN** a student with native language `ru` and an assigned course with target language `en`
- **WHEN** the student imports the `text` (a JSON string) "apple\tяблоко\n  well-known — известный  \nice-cream - мороженое\npear – груша\nplum\u00a0\u2014\u00a0слива\ndog - собака - пёс\nblack - and - white\tчёрно-белый\ncat\t - кот\t(домашний)\n\u00a0lemon - лимон\u00a0"
- **THEN** the response is 200 with `rejected` `[]`, `skipped` `[]` and `added` in this order as (`text`, `translation`): ("apple", "яблоко"), ("well-known", "известный"), ("ice-cream", "мороженое"), ("pear", "груша"), ("plum", "слива"), ("dog", "собака - пёс"), ("black - and - white", "чёрно-белый"), ("cat", "- кот\t(домашний)"), ("lemon", "лимон")
- **AND** the stored texts and translations are equal to these, with no leading or trailing white space

#### Scenario: vocabulary/R10-S3 Line numbers count all lines, and blank lines are ignored
- **GIVEN** a student with native language `ru` and an assigned course with target language `en`
- **WHEN** the student imports "apple - яблоко\r\n\r\n \t\u00a0\r\nbroken\r\npear - груша\r\n", and then "plum - слива\rfig - инжир"
- **THEN** the first response is 200 with `added` "apple" and "pear", `skipped` `[]` and `rejected` exactly `[{line: 4, field: "line", code: "INVALID_FORMAT"}]` (lines 2 and 3 and the trailing line break give nothing)
- **AND** the second is 200 with one entry, `text` "plum" and `translation` "слива\rfig - инжир" (a lone CR is not a line break)

#### Scenario: vocabulary/R10-S4 Each bad line is rejected once with its field and code, and no marker is stripped
- **GIVEN** a student with native language `ru` and an assigned course with target language `en`
- **WHEN** the student imports the lines, in order, "apple", "pear -груша", "plum- слива", "fig - ", " - инжир", "kiwi\t", "\tкиви", "lime -", "- лайм", " - ", "1. apple — яблоко" and "• dog — собака"
- **THEN** the response is 200 with `skipped` `[]` and `rejected` exactly, as (`line`, `field`, `code`): (1, "line", "INVALID_FORMAT"), (2, "line", "INVALID_FORMAT"), (3, "line", "INVALID_FORMAT"), (4, "translation", "REQUIRED"), (5, "text", "REQUIRED"), (6, "translation", "REQUIRED"), (7, "text", "REQUIRED"), (8, "line", "INVALID_FORMAT"), (9, "line", "INVALID_FORMAT"), (10, "text", "REQUIRED"), each item with exactly these three properties
- **AND** `added` is exactly ("1. apple", "яблоко") and ("• dog", "собака"), and nothing else is stored

#### Scenario: vocabulary/R10-S5 A word takes 200 characters and a translation 500, counted after the trim
- **GIVEN** a student with native language `ru` and an assigned course with target language `en`
- **WHEN** the student imports the lines, in order: a word of 200 letters "a" with a translation of 500 letters "Ж"; a word of 201 letters "Я" with "x"; "w3" with a translation of 501 "Ж"; a word of 201 "Я" with a translation of 501 "Ж"; an empty word with a translation of 501 "Ж" (separated by a TAB); and, with 3 spaces on each side of both parts, a word of 200 letters "b" with a translation of 500 letters "б"
- **THEN** the response is 200 with `added` the entries of lines 1 and 6 at their full trimmed lengths, `skipped` `[]` and `rejected` exactly (2, "text", "TOO_LONG"), (3, "translation", "TOO_LONG"), (4, "text", "TOO_LONG"), (5, "text", "REQUIRED")
- **AND** the body contains neither "Я" nor a run of 501 "Ж"

#### Scenario: vocabulary/R10-S6 A duplicate is skipped, in the dictionary or earlier in the paste
- **GIVEN** a student with native language `en`, two assigned courses with target language `ru`, the entries "Ёлка" (first course) and "Дом" (second course), and an entry " груша" with a leading space, added with R1's endpoint
- **WHEN** the student imports for the first course the lines "елка - spruce", "ЁЛКА - x", "ёж - hedgehog", "Еж - urchin", "кот - ", "Кот - cat", "кот - tomcat", "дом - house", "груша - pear", and then imports the same `text` again
- **THEN** the first response is 200 with `added` "ёж", "Кот" and "груша", `skipped` exactly lines 1, 2, 4, 7 and 8, each `{line, reason: "DUPLICATE"}` with those two properties only, and `rejected` exactly `[{line: 5, field: "translation", code: "REQUIRED"}]`
- **AND** the rejected line 5 does not count as the first "кот", and the padded " груша" is another word than "груша"
- **AND** the second is 200 with `added` `[]`, `skipped` lines 1, 2, 3, 4, 6, 7, 8 and 9 and the same `rejected`; the dictionary has 6 entries

#### Scenario: vocabulary/R10-S7 A bad body names the field, echoes nothing and adds nothing
- **GIVEN** a student with native language `ru` and an assigned course with target language `en`
- **WHEN** the student posts, with the `courseId`: no `text`, `text` null, `text` "", `text` " \n\u00a0\n\t\r\n", `text` 5, `text` ["секрет - secret"], `text` "секрет - secret\u0000", `text` of 60001 characters, `text` of 301 non-blank lines; then "секрет - secret" with no `courseId` and with `courseId` "abc"; then `{}`; then 301 non-blank lines with an unknown `courseId`; then a request with no body
- **THEN** every response is 400 with `Cache-Control` containing `no-store`; the first thirteen have code `VALIDATION_FAILED` with `errors` exactly, in order: `text` `REQUIRED` four times; `text` `INVALID_TYPE` twice; `text` `INVALID_FORMAT`; `text` `TOO_LONG` twice; `courseId` `REQUIRED`; `courseId` `INVALID_FORMAT`; `courseId` `REQUIRED` then `text` `REQUIRED`; `text` `TOO_LONG` (not 404); the request with no body is `MALFORMED_REQUEST`
- **AND** no body contains "секрет" or "secret", and no entry is stored
- **AND** 300 different words with blank lines between them are 200 with 300 entries added, and a `text` of exactly 60000 characters (one line and then blank lines) is 200 with one entry added

#### Scenario: vocabulary/R10-S8 The course is checked before the language pair, and the pair before any line
- **GIVEN** a student with native language `ru`, an assigned course with target language `ru`, a course of the student's teacher that is not assigned, a course of teacher B with no target language, an unknown course id, and a course the teacher removed the student from
- **WHEN** the student imports the `text` "broken\nещё одна" for the first, and "apple - яблоко" for each of the other four
- **THEN** the first response is 409 `TRANSLATION_NOT_APPLICABLE` with no `errors` and no `added`, `skipped` or `rejected`, and the other four are 404 `NOT_FOUND` with a body that names no course
- **AND** every response carries `Cache-Control` containing `no-store`, and no entry is stored

#### Scenario: vocabulary/R10-S9 The cap is all or nothing and counts only the lines to be added
- **GIVEN** `teachdash.vocabulary.max-per-student` set to 3, a student with native language `ru` with one entry "apple" and an assigned course with target language `en`
- **WHEN** the student imports the lines "pear - груша", "plum - слива", "fig - инжир"; then "apple - яблоко", "pear - груша", "plum - слива", "broken"; then "apple - яблоко", "PEAR - груша", "bad"; then "apple - яблоко", "kiwi - киви"
- **THEN** the first response is 409 `VOCABULARY_LIMIT_REACHED` with no `errors` and nothing is added; the second is 200 with "pear" and "plum" added, line 1 skipped and line 4 rejected (3 entries, exactly the cap); the third is 200 with `added` `[]`, lines 1 and 2 skipped and line 3 rejected; the fourth is 409 and "kiwi" is not stored

#### Scenario: vocabulary/R10-S10 Parallel imports neither duplicate a word nor pass the cap
- **GIVEN** `teachdash.vocabulary.max-per-student` set to 3, a student X and a student Y with native language `en`, each with an assigned course with target language `ru`, and Y with one entry
- **WHEN** X sends 4 parallel imports of "Ёлка - fir tree\nДом - house", and Y sends 4 parallel imports of two words each, all 8 words different
- **THEN** all of X's responses are 200, together they add each word exactly once and skip the other 6 lines, and X has 2 entries
- **AND** exactly one of Y's responses is 200 with 2 entries added, the other three are 409 `VOCABULARY_LIMIT_REACHED`, and Y has 3 entries

#### Scenario: vocabulary/R10-S11 Only an active student imports, and only into the own dictionary
- **GIVEN** students X and Y of teacher A with native language `ru` and an assigned course with target language `en`, Y with the entry "apple", a logged-in teacher, a logged-in admin, a deactivated student with an old session and a client with no session
- **WHEN** the last four each post an invalid body and a valid body with an unknown `courseId`, and X posts `text` "apple - яблоко" with the extra properties `studentId` (Y's id), `addedBy` "TEACHER", `lessonId` and `itemId`
- **THEN** the teacher and the admin get 403 `FORBIDDEN`, the deactivated student and the client get 401 `UNAUTHENTICATED`, never 400 or 404
- **AND** X's response is 200 with "apple" added to X's dictionary with `addedBy` "STUDENT" and `lesson` and `itemId` null, and Y's dictionary is unchanged

#### Scenario: vocabulary/R10-S12 The pasted text never reaches the logs
- **GIVEN** a student with native language `ru`, an assigned course with target language `en` and the captured application log
- **WHEN** the student imports distinctive words and translations with a duplicate line and a line with no separator, and then sends a `text` that is too long and one that contains NUL
- **THEN** the captured log contains none of the words, translations or lines, and the line of the successful import holds the student id and the counts of added, skipped and rejected lines

#### Scenario: vocabulary/R10-S13 A term import loses no line: every line is added, skipped or rejected
- **GIVEN** a student with assigned courses "Physics" (instruction `en`, no target) and "Физика" (instruction `ru`, no target), and the term "P" / "power" in "Physics"
- **WHEN** the student imports into "Physics" the lines "P - x", "p - pressure", "M - molar mass", "m - mass", "n!\tfactorial", "n - a number", "a - b - c", "broken", "F - force\u2028of a body" and "m - again"; and into "Физика" "ёлка - дерево", "елка - x", "Елка - y", "P - мощность" and "вода - H₂O\rжидкость"
- **THEN** the first is 200 with `added` "p", "M", "m", "n!", "n", "a" / "b - c" and "F" / "force of a body", all `kind` "TERM" with `translationLanguage` null, `skipped` lines 1 and 10 (`reason` "DUPLICATE") and `rejected` line 8 (`line`, "INVALID_FORMAT")
- **AND** the second is 200 with `added` "ёлка", "Елка" (another letter case), "P" (another course) and "вода" / "H₂O жидкость", and `skipped` line 2 only
- **AND** in both, `added`, `skipped` and `rejected` together name each line once

#### Scenario: vocabulary/R10-S14 The limits, the cap and parallel imports of terms
- **GIVEN** `teachdash.vocabulary.max-per-student` set to 3, a student with one word and the term "Δ" / "delta" of a course with no target language, and a second student with such a course and no entries
- **WHEN** the first imports "Δ - delta", "Σ - sum", "σ - deviation"; then "Δ - delta", "Σ - sum"; then "Δ - x", "Σ - y"; the second imports, with a term of 200 "a" and a definition of 500 "Ж", a term of 201, and a definition of 501; then sends 4 parallel imports of "Ёж - зверь", then imports "Ёлка - дерево" and "Елка - x" together, and then "Еж - y"
- **THEN** the first is 409 `VOCABULARY_LIMIT_REACHED` and adds nothing; the second is 200 with "Σ" added and line 1 skipped; the third, at the cap, is 200 with both lines skipped, not 409
- **AND** the second student's import adds line 1 and rejects `text` `TOO_LONG` and `translation` `TOO_LONG`; the 4 parallel ones are all 200 and store "Ёж" once
- **AND** "Ёлка" is added as the third entry with line 2 skipped, and "Еж", at the cap, is 200 with its line skipped (Ё=Е), neither 409

### Requirement: R11 A teacher imports entries for an own student
A teacher SHALL import for an own student with `POST /api/teacher/students/{studentId}/vocabulary/import` `{courseId, text}`: lines, limits, cap and answer as in R10; scoping, course, kind and pair as in R5; entries have `addedBy` `TEACHER` and the teacher's `teacher_id`. Order: 401/403, student 404, body and field 400, course 404 (also a deactivated student), 409 pair, lines, 409 cap. Another teacher's, removed, unknown or malformed `studentId` is 404 `NOT_FOUND`. `Cache-Control: no-store`.

#### Scenario: vocabulary/R11-S1 A teacher imports words for an own student
- **GIVEN** teacher A, a student of A with native language `ru` and an assigned course of A with target language `en`, a second student of A with native language `en` and an assigned course of A with target language `ru`, and for the second student the entry "Дом" with `teacher_id` of teacher B stored directly in the fixture
- **WHEN** A imports "apple - яблоко\nbroken" for the first student and "Ёлка - fir tree\nдом - house" for the second
- **THEN** both responses are 200 with `Cache-Control` containing `no-store` and exactly the properties `added`, `skipped` and `rejected`; the first adds "apple" / "яблоко" with `sourceLanguage` "en", `translationLanguage` "ru", `addedBy` "TEACHER" and `lesson` and `itemId` null, and rejects line 2 as `line` `INVALID_FORMAT`; the second adds "Ёлка" / "fir tree" and skips line 2 as `DUPLICATE`
- **AND** each added row has the student as owner and A as `teacher_id`

#### Scenario: vocabulary/R11-S2 Another teacher's, a removed or an unknown student is not found
- **GIVEN** teachers A and B, a student of B, a student of A that A has removed, an unknown student id, the id "abc", and a deactivated student of A with an assigned course of A
- **WHEN** A posts, for each of the first four, a valid body, a body with a blank `text` and no body, and for the deactivated student a body with a blank `text`, no body and a valid body
- **THEN** all twelve responses for the first four are 404 `NOT_FOUND`, never 400
- **AND** the deactivated student's are 400 `REQUIRED` on `text`, 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "body", code: "REQUIRED"}]` and 404 `NOT_FOUND`
- **AND** every response carries `Cache-Control` containing `no-store`, no body names a student or a word, and no entry is stored

#### Scenario: vocabulary/R11-S3 The course must be own and assigned, fields come before it and the pair before the lines
- **GIVEN** a student of teacher A with native language `ru`, a course of A not assigned to the student, a course of A the student was removed from, a course of teacher B assigned to a student of B, an unknown course id and an assigned course of A with target language `ru`
- **WHEN** A imports "apple - яблоко" for each of the first four, then 301 non-blank lines for the course of B, and then "broken" for the last
- **THEN** the first four responses are 404 `NOT_FOUND` with a body that names no course, the next is 400 with `errors` exactly `[{field: "text", code: "TOO_LONG"}]`, and the last is 409 `TRANSLATION_NOT_APPLICABLE` with no `errors` and no `rejected`
- **AND** every response carries `Cache-Control` containing `no-store`, and no entry is stored

#### Scenario: vocabulary/R11-S4 The cap counts all of the student's entries and is all or nothing
- **GIVEN** `teachdash.vocabulary.max-per-student` set to 3, a student of teacher A with native language `ru`, one entry of their own and one entry with `teacher_id` of teacher B, and an assigned course of A with target language `en`
- **WHEN** A imports two new words, and then one new word together with the word of B's entry
- **THEN** the first response is 409 `VOCABULARY_LIMIT_REACHED` with no `errors` and nothing is added
- **AND** the second is 200 with one entry added and line 2 skipped as `DUPLICATE`, and the student has 3 entries

#### Scenario: vocabulary/R11-S5 Only a teacher with an active session imports, and a role or session error comes first
- **GIVEN** a logged-in admin, a student with an active session, a deactivated teacher with an old session, a client with no session, a logged-in teacher A, and a student id of teacher B's student
- **WHEN** each posts to the teacher's import endpoint a valid body, an invalid body and no body, for that id and for the id "abc"
- **THEN** the admin and the student get 403 `FORBIDDEN`, the deactivated teacher and the client get 401 `UNAUTHENTICATED`, never 400 or 404
- **AND** teacher A gets 404 `NOT_FOUND` for all six, never 400, and no entry is stored

#### Scenario: vocabulary/R11-S6 A removal or an unassignment racing an import leaves no entry
- **GIVEN** a student of teacher A with native language `en` and one assigned course of A with target language `ru`, run twice with a fresh fixture each time
- **WHEN** in the first run A removes the student (`DELETE /api/teacher/students/{studentId}`) and in the second A unassigns the course, each in parallel with an import of the lines "Ёлка - fir tree" and "Дом - house"
- **THEN** in each run the removal or unassignment is 204 and the import is 200 or 404, never 500; after a 200 both entries are stored and after a 404 none
- **AND** a further import after both calls finished is 404

#### Scenario: vocabulary/R11-S7 A teacher imports terms for an own student
- **GIVEN** a student of teacher A with native language `ru`, assigned courses of A with no target language (instruction `ru`) and (instruction `en`), a course of A with no target not assigned, and teacher B
- **WHEN** A imports "Сила - F = m·a\nсила - force" into the first and "set - a collection\nbroken" into the second, imports into the unassigned course, and B imports into the first
- **THEN** the two are 200 with `added` terms of `kind` "TERM" and `addedBy` "TEACHER" ("Сила" and "сила" both; "set"), `skipped` `[]` and line 2 of the second rejected
- **AND** the unassigned course and B's call are 404 `NOT_FOUND` and store nothing

### Requirement: R6 A student checks a trainer answer
A student SHALL check `POST /api/student/vocabulary/{id}/practice` `{mode, answer, requestId?}` (`CHOOSE`, `TYPE`; 1-500): `TYPE` against `text`, `CHOOSE` against `translation`, gap-fill normalised for the pair (term: instruction language). 200 `{correct, expected, streak, learned}`, `no-store`. Right: streak +1, up to 3 (learned); wrong: 0. Only this and R14's data is stored. Not own: 404. `CHOOSE` under 4 different translations in the pair (term: R13 group): 409 `NOT_ENOUGH_ENTRIES`.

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

### Requirement: R7 A student gets the next trainer batch
A student SHALL `GET /api/student/vocabulary/practice` (`mode` `CHOOSE`/`TYPE`; `size` 1-20, default 10; the two languages both or none): 200 `{mode, sourceLanguage, translationLanguage, pairs, tasks}`, `no-store`, words only. No pair named: the one with most entries. Tasks, unlearned: never practised (newest first), last wrong, rest (both oldest practice first). `CHOOSE` offers 4 different pair translations, one right; under 4 with a task: 409 `NOT_ENOUGH_ENTRIES`. Nothing is stored.

#### Scenario: vocabulary/R7-S1 A batch has the exact shape for each mode
- **GIVEN** a student with four never practised `en` to `ru` entries, from newest to oldest "  apple " / "Яблоко.", "pear" / "груша", "plum" / "слива" and "fig" / "инжир", each with a context, and a second student with a `ru` to `en` entry "Ёлка" / "fir tree"
- **WHEN** the first student gets a `CHOOSE` and a `TYPE` batch, and the second gets a `TYPE` batch
- **THEN** each response is 200 with `Cache-Control` containing `no-store` and exactly the properties `mode`, `sourceLanguage`, `translationLanguage`, `pairs` and `tasks`; for the first student `mode` is as asked, the languages are "en" and "ru" and `pairs` is exactly `[{sourceLanguage: "en", translationLanguage: "ru", total: 4, learned: 0}]`
- **AND** each `CHOOSE` task has exactly `entryId`, `prompt` and `options`, the tasks are the four entries newest first, `prompt` is the stored `text`, and `options` are the four stored translations, each once
- **AND** each `TYPE` task has exactly `entryId` and `prompt`, `prompt` being the stored `translation`, and the body contains no entry `text`; neither body contains a context
- **AND** the second student's task has `prompt` "fir tree", `sourceLanguage` "ru" and `translationLanguage` "en", and the body does not contain "Ёлка"

#### Scenario: vocabulary/R7-S2 Never practised first, then wrong, then the rest, and the same again
- **GIVEN** a student with entries of one pair, with states and times set by the test fixture: two never practised N1 (older) and N2 (newer), two never practised T1 and T2 with equal `createdAt` older than N1; wrong W1 and W2 and W3, where W1 was practised before W2 and W2 and W3 at the same time; correct and not learned C1 (streak 2) practised before every W, C2 (streak 1) after; and a learned entry L practised before C1; the fixture gives W1 the highest `id` of the three W
- **WHEN** the student gets a `TYPE` batch with `size` 20 twice, then one with `size` 3 and one with `size` 8, and a `CHOOSE` batch with `size` 20
- **THEN** the tasks are N2, N1, T1 and T2 in ascending order of their `id` in canonical lower-case form, W1, then W2 and W3 in ascending order of `id`, C1, C2, and not L
- **AND** the second `TYPE` batch and the `CHOOSE` batch have the same entries in the same order (only `options` may differ), the `size` 3 batch is the first three and the `size` 8 batch the first eight, ending with C1

#### Scenario: vocabulary/R7-S3 The size has a default and bounds, and bad parameters are named
- **GIVEN** a student with 25 never practised entries of one pair
- **WHEN** the student gets `TYPE` batches with no `size`, `size` 1 and `size` 20; with `size` 0, 21, "abc" and "1.5"; with no `mode`, `mode` "", "choose" and "READ"; and with no `mode`, `size` 0 and `sourceLanguage` "en" alone
- **THEN** the first three are 200 with 10, 1 and 20 tasks
- **AND** every other response is 400 `VALIDATION_FAILED` with `errors` exactly, in order: `size` `INVALID_FORMAT`, `size` `INVALID_FORMAT`, `size` `INVALID_TYPE`, `size` `INVALID_TYPE`, `mode` `REQUIRED`, `mode` `REQUIRED`, `mode` `INVALID_FORMAT`, `mode` `INVALID_FORMAT`, and for the last `[{field: "mode", code: "REQUIRED"}, {field: "size", code: "INVALID_FORMAT"}, {field: "translationLanguage", code: "INVALID_FORMAT"}]`
- **AND** no body contains "abc" or "READ"

#### Scenario: vocabulary/R7-S4 With no pair the batch takes the pair with most entries
- **GIVEN** student X with 3 learned `en` to `ru` entries, 2 `ru` to `en` entries and 2 `en` to `de` entries, the newest of the four being a `ru` to `en` one; and student Y with one entry in each of `en` to `ru`, `en` to `de` and `de` to `ru`, all with equal `createdAt`
- **WHEN** X and Y get a `TYPE` batch with no languages
- **THEN** X's batch is `en` to `ru` with `tasks` `[]` and `pairs` in the order `en`/`ru` (total 3, learned 3), `ru`/`en` (total 2, learned 0), `en`/`de` (total 2, learned 0): learned entries count, and a tie goes to the pair with the newest entry
- **AND** Y's batch is `de` to `ru` and `pairs` are in the order `de`/`ru`, `en`/`de`, `en`/`ru`: a full tie goes by `sourceLanguage`, then `translationLanguage`

#### Scenario: vocabulary/R7-S5 A named pair is used, and both languages go together
- **GIVEN** a student with 3 `en` to `ru` entries and 1 `en` to `de` entry
- **WHEN** the student gets `TYPE` batches with the languages `en` and `de`; with only `sourceLanguage` "en"; with only `translationLanguage` "de"; with `sourceLanguage` "en" and `translationLanguage` " "; with both ""; with `sourceLanguage` "EN" and `translationLanguage` "ru"; with "eng" and "r1"; and, in both modes, with `fr` and `ru`
- **THEN** the first is 200 with the one `en` to `de` task and `pairs` with both pairs; the next three are 400 `VALIDATION_FAILED` with one `INVALID_FORMAT` error, on `translationLanguage`, `sourceLanguage` and `translationLanguage` in that order; the request with both "" gives the default `en` to `ru` batch
- **AND** "EN" is 400 with `INVALID_FORMAT` on `sourceLanguage`, and "eng" with "r1" is 400 with `errors` exactly `[{field: "sourceLanguage", code: "INVALID_FORMAT"}, {field: "translationLanguage", code: "INVALID_FORMAT"}]`
- **AND** both `fr` to `ru` batches are 200 with `sourceLanguage` "fr", `translationLanguage` "ru", `tasks` `[]` and the student's `pairs`

#### Scenario: vocabulary/R7-S6 An empty dictionary and a fully learned pair give no tasks
- **GIVEN** a student with no entries, and a second student with 2 `ru` to `en` entries, both answered right three times
- **WHEN** the first gets `CHOOSE` and `TYPE` batches with no languages and a `CHOOSE` batch with `en` and `ru`, and the second gets a `CHOOSE` and a `TYPE` batch
- **THEN** every response is 200; the first two have `sourceLanguage` null, `translationLanguage` null, `pairs` `[]` and `tasks` `[]`; the third has "en", "ru", `pairs` `[]` and `tasks` `[]`
- **AND** the second student's batches have `tasks` `[]` and `pairs` with `total` 2 and `learned` 2, although the pair has fewer than 4 translations

#### Scenario: vocabulary/R7-S7 CHOOSE needs four different translations, learned entries included
- **GIVEN** a student with the never practised `en` to `ru` entries "apple" / "яблоко", "apples" / "Яблоко!", "pear" / "груша", "pears" / "ГРУША" and "plum" / "слива", and a `ru` to `en` entry "Кот" / "cat"
- **WHEN** the student gets a `CHOOSE` and a `TYPE` batch for `en` to `ru`, then gets a `CHOOSE` batch again after "fig" / "инжир" is added as a learned entry and every other `en` to `ru` entry but "plum" is made learned
- **THEN** the first `CHOOSE` answer is 409 `NOT_ENOUGH_ENTRIES` with no `errors` and `Cache-Control` containing `no-store`, and the `TYPE` batch is 200 with 5 tasks
- **AND** the last is 200 with the one task "plum", whose `options` are "слива", "инжир", one of "яблоко" and "Яблоко!", and one of "груша" and "ГРУША"

#### Scenario: vocabulary/R7-S8 Options come from the student's own pair, are different and vary
- **GIVEN** student X with 8 `en` to `ru` entries of different translations, some learned, the newest "apple" / "яблоко" never practised, further entries with the translations "Яблоко." and "Груша!" (beside "груша"), and `en` to `de` entries; and student Y of the same teacher and student Z of another teacher with `en` to `ru` entries, each with distinct translations
- **WHEN** X gets 50 `CHOOSE` batches with `size` 1 for `en` to `ru`, and one with `size` 20, and a `TYPE` batch with `size` 20
- **THEN** every `CHOOSE` task has 4 `options` that differ after normalisation, holds the entry's stored `translation` exactly once, and every option is a stored translation of one of X's `en` to `ru` entries
- **AND** no task, option or prompt of X's batches is from Y's or Z's entries, no task is from X's `de` pair, and `pairs` counts only X's entries
- **AND** over the 50 batches the right option is seen at more than one position and more than one set of options occurs

#### Scenario: vocabulary/R7-S9 Entries whose source is gone or closed are practised like the others
- **GIVEN** a student with never practised entries from a closed lesson, a deleted lesson, a course unassigned from the student, a deleted course and a course of a teacher who then removed the student
- **WHEN** the student gets a `TYPE` batch and answers each task right
- **THEN** the batch has all five entries and every answer is 200 with `correct` true and `streak` 1

#### Scenario: vocabulary/R7-S10 Only students with an active session get a batch, before any 400
- **GIVEN** a logged-in teacher, a logged-in admin, a deactivated student with an old session and a client with no session
- **WHEN** each gets a batch with no `mode`, `size` 0 and only `sourceLanguage`
- **THEN** the teacher and the admin get 403 `FORBIDDEN`, the others get 401 `UNAUTHENTICATED`, and none gets 400
- **AND** an active student's `TYPE` batch is 200

#### Scenario: vocabulary/R7-S11 Answers through the endpoint decide the next batch
- **GIVEN** a student with six never practised `en` to `ru` entries A to F, whose states come only by answers, `TYPE` posts with the test clock moved forward before each
- **WHEN** the student answers B wrong, A right, D wrong and then right, E right and then wrong, and C right three times, gets a `TYPE` batch, then answers C wrong and gets another
- **THEN** the first batch is F, B, E, A, D, without the learned C
- **AND** the second is F, B, E, C, A, D: the learned entry answered wrong is back

### Requirement: R8 The dictionary lists show the learning state
Every item of the student's (R2) and the teacher's (R4) dictionary list SHALL have `practice`: `{streak, learned, lastPractisedAt}`, or null when the entry was never practised. The teacher sees it only for entries R4 shows, read only. An edit keeps the state; it goes with its entry. Answers of create, edit, import and wordlist add have no `practice`. Practising changes no `updatedAt`, order or filter of a list.

#### Scenario: vocabulary/R8-S1 Both lists show null, then the state after answers
- **GIVEN** a student of teacher A with the entries "apple" / "яблоко", "pear" / "груша", "plum" / "слива" and "Ёлка" / "fir tree" with `teacher_id` A, and an entry "fig" / "инжир" with `teacher_id` B, stored by the test fixture
- **WHEN** the student and A list the entries, the student answers "pear" right twice, "plum" wrong once, "Ёлка" right three times and "fig" right once, the last answer to each at a known time of the test clock, and both list again
- **THEN** in the first lists every item has exactly the properties of an R1 response and `practice`, and `practice` is null
- **AND** in the second lists `practice` has exactly `streak`, `learned` and `lastPractisedAt`: "apple" null, "pear" (2, false), "plum" (0, false), "Ёлка" (3, true), each with the time of its last answer
- **AND** the student's "fig" has (1, false), and A's list has no "fig" and `total` 4

#### Scenario: vocabulary/R8-S2 An edit keeps the state, and a delete removes it
- **GIVEN** a student of teacher A with three entries of A, each answered right twice
- **WHEN** the student edits `text` and `translation` of the first, A edits `translation` of the second, the student deletes the third and adds the same word again, and the student and A list; then the student's user row, and for another student the teacher's user row, are deleted by the test fixture
- **THEN** the first two entries have the same `practice` as before the edit in both lists, and the new third entry has `practice` null
- **AND** after each user deletion neither the entries nor their state is stored

#### Scenario: vocabulary/R8-S3 Create, edit and import answers have no practice
- **GIVEN** a student of teacher A with an assigned course of A and a practised entry
- **WHEN** the student and A each add an entry, edit the practised entry and import a line
- **THEN** every answer is 201 or 200, and every entry in them has exactly the properties of an R1 response, with no `practice`
- **AND** the practised entry's item in both lists has `practice` not null

#### Scenario: vocabulary/R8-S4 Practising changes no order, filter or update time of a list
- **GIVEN** a student of teacher A with entries in two lessons and with no lesson, in the order of R2-S5
- **WHEN** the student and A list with no parameters, with `q`, with `courseId` and with `lessonId`, the student then answers some entries right and others wrong, and the same lists are requested again
- **THEN** each list after the answers has the same items in the same order with the same `total` as before, and every property but `practice` is unchanged, `updatedAt` included
- **AND** `practice` is not null exactly for the answered entries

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

### Requirement: R12 A course without a target language has terms
An entry SHALL have `kind` `WORD` (course with a target language) or `TERM` (without), set by the course. A term is added by R1, R5, R10, R11; `translation` is its definition, `sourceLanguage` the instruction language, `translationLanguage` null. Each line break in a definition becomes a space. Once per course the term was added for, also after its deletion: `text` equal in letter case, ё=е, else 409 `DUPLICATE_ENTRY`. The cap counts both kinds.

#### Scenario: vocabulary/R12-S1 A term is added with the exact properties, texts as sent
- **GIVEN** a student with native language `ru`, assigned courses "Физика" (instruction `ru`, no target) and "Maths" (instruction `en`, no target), and an open lesson of "Физика" with an item
- **WHEN** the student adds "  Ускорение " / "a = Δv/Δt, м/с²" with `context` "Ещё ёж.", that `lessonId` and `itemId` and `kind` "WORD" to "Физика", and "x²" / "x^2, a square $x \\cdot x$" to "Maths"
- **THEN** both are 201 with exactly the properties of an R1 response, `kind` "TERM", `translationLanguage` null, `sourceLanguage` "ru" and "en", and the texts, the spaces, ё and the formulas as sent
- **AND** the first has the course, lesson and `itemId`, and no body and no list has a property for the course the term was added for other than `course`

#### Scenario: vocabulary/R12-S2 Letter case and punctuation keep terms apart, ё and е do not
- **GIVEN** a student with a course with no target language
- **WHEN** the student adds "P", "p", "M", "m", "n!", "n", "Функция", "функция", "ёлка", then "елка", and then "Ёлка" and "Елка"
- **THEN** all up to "ёлка" are 201 and "елка" is 409 `DUPLICATE_ENTRY` with no `errors` and no text in the body
- **AND** "Ёлка" is 201 and "Елка" is 409

#### Scenario: vocabulary/R12-S3 The same term may be saved in each course and also as a word
- **GIVEN** a student with native language `ru` and assigned courses "Maths" and "Programming" (instruction `en`, no target), "Алгебра" (instruction `ru`, no target) and "English B1" (target `en`)
- **WHEN** the student adds "function" to "Maths", "Programming" and "English B1", "Функция" to "Алгебра" and "Maths", and then "function" to "Maths" again
- **THEN** the first five are 201, the one in "English B1" with `kind` "WORD", and the last is 409 `DUPLICATE_ENTRY`

#### Scenario: vocabulary/R12-S4 Line breaks of a definition become spaces, those of a term and a context stay, and words do not change
- **GIVEN** a student with native language `ru`, a course with no target language and a course with target language `en`
- **WHEN** the student adds the term "a\nb" with `translation` "1\r\n2\r3\n4\u20285\u20296\u00857" and `context` "Ё\r\nж", and the word "apple" with `translation` "яблоко\nплод"
- **THEN** the term has `translation` "1 2 3 4 5 6 7", `text` "a\nb" and `context` "Ё\r\nж"
- **AND** the word keeps "яблоко\nплод"

#### Scenario: vocabulary/R12-S5 A term takes 200 characters and a definition 500, counted as sent
- **GIVEN** a student with a course with no target language
- **WHEN** the student adds a term of 200 "Я" with a definition of 500 "Ж", a term of 201, a definition of 501, and a definition of 499 "a" followed by "\r\n"
- **THEN** the first is 201, the others are 400 `VALIDATION_FAILED` with one `TOO_LONG` on `text`, `translation` and `translation`, no body contains the value, and one entry is stored

#### Scenario: vocabulary/R12-S6 The cap counts words and terms together, also in parallel
- **GIVEN** `teachdash.vocabulary.max-per-student` set to 2, a student with one word and a course with no target language
- **WHEN** the student sends 4 parallel adds of four different terms, then adds a word
- **THEN** exactly one of the four is 201 and three are 409 `VOCABULARY_LIMIT_REACHED`, the word is 409 too, and the student has 2 entries

#### Scenario: vocabulary/R12-S7 Parallel adds cannot store a term twice
- **GIVEN** a student and a course with no target language
- **WHEN** the student sends 5 parallel requests that add "ёлка", "елка", "ёлка", "елка" and "ёлка"
- **THEN** exactly one response is 201, the others are 409 `DUPLICATE_ENTRY`, and one entry is stored

#### Scenario: vocabulary/R12-S8 Another student's term, an unassigned course and a teacher-only item are not found
- **GIVEN** students X and Y of teacher A, Y with a term, a course with no target language of A not assigned to X, one of teacher B, an assigned one with a teacher-only item in an open lesson, and X's cap reached
- **WHEN** X patches, deletes and practises Y's term, adds a term to the unassigned course and to B's course, and one with the teacher-only item
- **THEN** every response is 404 `NOT_FOUND`, never 409, nothing is stored and Y's term is unchanged

#### Scenario: vocabulary/R12-S9 Terms stay after their course, lesson or item is deleted
- **GIVEN** a student with the terms "set" / "a collection" and "map" / "a function" in each of two courses with no target language (instruction `en`), and of a third (instruction `ru`) "Сила" / "F = m·a" from a lesson and its item and "Масса" from a second lesson and item
- **WHEN** the teacher deletes, through the delete endpoints, the item of "Сила", then its lesson, the lesson of "Масса" with its items, and then all three courses
- **THEN** every deletion is 204, the list with `kind` "TERM" holds all six terms with `course` null, `lesson` null, `itemId` null and `kind` "TERM", both "set" among them
- **AND** a patch of "map" to "set" is 409 `DUPLICATE_ENTRY` in each of the first two, a patch of a definition is 200, a `TYPE` answer is 200 and a delete 204

#### Scenario: vocabulary/R12-S10 Terms go with their student and their teacher
- **GIVEN** students X and Y of teacher A with terms
- **WHEN** X's user row and later A's user row are deleted by a direct delete in the test fixture (no endpoint deletes a user)
- **THEN** after the first only Y's terms remain, and after the second none, and neither deletion fails

#### Scenario: vocabulary/R12-S11 A row stored without a kind is read as a word with every value the same
- **GIVEN** a student with a row inserted by the test fixture that names no `kind`, as rows before this change: "Ёлка" / "fir tree" with a context, pair `ru` to `en`, a course, a lesson, an item and fixed times
- **WHEN** the student lists with no `kind`
- **THEN** the item has `kind` "WORD" and every other property equal to the stored value

#### Scenario: vocabulary/R12-S12 No answer and no log names the course of a deleted course's term
- **GIVEN** a student with a term whose course the teacher then deleted, and the application's log output captured after the deletion
- **WHEN** the student lists with `kind` "ALL", patches the term, adds a term with the same text in another course, gets a `TYPE` batch with `kind` "TERM", answers and deletes
- **THEN** no response body and no log line contains the deleted course's id
- **AND** no log line contains a term, a definition or a context

### Requirement: R13 A student practises terms by course
`GET /api/student/vocabulary/practice` with `kind=TERM` SHALL answer `{mode, groups: [{groupId, course, total, learned}], groupId, tasks}`, `no-store`: a group per course the terms were added for (stable `groupId`; `course` null if deleted or unassigned), by `total`, newest entry (both descending), then `groupId`. A `groupId` names one (not a UUID: 400); absent or blank: the first. Tasks, size, order, 409 as R7; they and R6 stay in the group. `kind` other than `WORD`, `TERM` or blank: 400.

#### Scenario: vocabulary/R13-S1 A term batch has the exact shape for each mode
- **GIVEN** a student with an assigned course "Физика" (instruction `ru`, no target) with four never practised terms "Сила" / "F = m·a", "Масса" / "мера инертности", "Ёж" / "зверь с иглами" and "Путь" / "s = v·t", and an assigned course "Maths" (instruction `en`) with one term "set" / "a collection"
- **WHEN** the student gets `CHOOSE` and `TYPE` batches with `kind` "TERM", one of them with `sourceLanguage` "eng" and `translationLanguage` "r1"
- **THEN** each is 200 with `Cache-Control` containing `no-store` and exactly `mode`, `groups`, `groupId` and `tasks`; `groups` is "Физика" (`total` 4, `learned` 0) then "Maths" (1, 0), each with exactly `groupId`, `course` `{id, title}`, `total` and `learned`, and `groupId` is that of "Физика"
- **AND** a `CHOOSE` task has `entryId`, `prompt` the term and `options` the four definitions of "Физика"; a `TYPE` task has `entryId` and `prompt` the definition only; "set" and "a collection" are in no task or option
- **AND** no body contains a course id other than in `course`

#### Scenario: vocabulary/R13-S2 Terms of two courses never mix in options or in the count of four
- **GIVEN** a student with a course "Химия" holding three terms with different definitions, one of them "моль", and a course "Biology" holding six terms, among them "моль", with six other definitions, both with no target language, and a second student with a term of "Химия" with a fourth definition
- **WHEN** the student gets `CHOOSE` batches for each group, answers "моль" of each in `CHOOSE` with its right definition, answers "моль" of "Химия" in `TYPE`, and gets 50 `CHOOSE` batches with `size` 1 for "Biology"
- **THEN** the batch and the `CHOOSE` answer of "Химия" are 409 `NOT_ENOUGH_ENTRIES` and change nothing, the `TYPE` answer is 200 and right
- **AND** the batch and the answer of "Biology" are 200, and no option of the 50 batches is a definition of "Химия"

#### Scenario: vocabulary/R13-S3 The groups of deleted and unassigned courses stay apart and keep their id
- **GIVEN** a student with courses with no target language "Maths" and "Sets" (instruction `en`) and "Физика" (instruction `ru`), each with four terms with four different definitions, no definition in two courses, "set" in both "Maths" and "Sets" and "Сила" in "Физика", each group with its `groupId` read before
- **WHEN** the teacher deletes "Maths" and "Sets" and unassigns "Физика", the student gets `TYPE` and `CHOOSE` batches with `kind` "TERM" for each `groupId`, answers in each group one term in `CHOOSE` with its right definition and one with another definition of its group, then, with the courses still deleted, deletes one term of the "Maths" group and answers another term of it in `CHOOSE` with its right definition, and "Физика" is then assigned again
- **THEN** after the deletion and unassignment there are three groups with `course` null, each with the `groupId` it had, which is not the id of its course, and no body contains "Физика"
- **AND** each batch has the four terms of its group only, both "set" apart, and the `options` of every `CHOOSE` task are exactly the four definitions of that group
- **AND** every `CHOOSE` answer before that term is deleted is 200, never 409: correct for the right definition, wrong for the other
- **AND** the answer after it is 409 `NOT_ENOUGH_ENTRIES` ("Maths" has three definitions, "Sets" still four), and the answered term's `streak` and `learned` and the group's `learned` are as before it
- **AND** after assigning again "Физика" has the same `groupId` and its `course`, and adding "Сила" to it again is 409 `DUPLICATE_ENTRY`

#### Scenario: vocabulary/R13-S4 With no groupId the fullest group is served, and a named group is used
- **GIVEN** a student with three groups of equal `total` with equal `createdAt`, a fourth with one term more than each of them, all learned, and another student with a term in one of the three equal courses
- **WHEN** the student gets `TYPE` batches with `kind` "TERM" with no `groupId`, with `groupId` "", with one of the three, with the other student's `groupId`, with an unknown UUID, and with "abc" and "1-1-1-1-1"
- **THEN** the first two serve the fourth group (learned terms count, `tasks` `[]`) and list it first, the three equal ones by `groupId` as text
- **AND** the named group is served; the other student's and the unknown id are 200 with that `groupId`, the student's own `groups` and no tasks, and the other student's `groupId` is none of the student's
- **AND** "abc" and "1-1-1-1-1" are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "groupId", code: "INVALID_FORMAT"}]`

#### Scenario: vocabulary/R13-S5 The newest term breaks a tie, and words and terms do not mix
- **GIVEN** a student with two groups of one term each, "Физика" older than "Maths", and no words; and a second student with words only
- **WHEN** the first gets `TYPE` batches with `kind` "TERM" and with no `kind`, and the second with `kind` "TERM", with and without a `groupId` that is no group of theirs
- **THEN** the first student's term batch serves "Maths", the batch with no `kind` is 200 with `pairs` `[]`, null languages and `tasks` `[]`
- **AND** the second student's are 200 with `groups` `[]` and `tasks` `[]`, `groupId` null when none was named and the named one otherwise

#### Scenario: vocabulary/R13-S6 Term answers are checked in both modes, right and wrong, and a repeat counts once
- **GIVEN** a student with four terms of a course "Физика" (instruction `ru`), among them "P" / "мощность" and "Ёмкость" / "C = q/U", and four of a course with instruction `en`
- **WHEN** the student answers `TYPE` "p" to "P", `TYPE` "емкость." to "Ёмкость", `TYPE` "сила" to "P", `CHOOSE` "мощность" to "P" and `CHOOSE` "C = q/U" to "P", `TYPE` and `CHOOSE` once right in the `en` course, and repeats one call with its `requestId`
- **THEN** every response is 200 with exactly `correct`, `expected`, `streak` and `learned`; the two loose answers and the right choices are correct, "сила" and "C = q/U" to "P" are wrong
- **AND** `expected` is the stored term (`TYPE`) or definition (`CHOOSE`), and the repeat gets the first body and counts nothing

#### Scenario: vocabulary/R13-S7 The kind parameter of practice
- **GIVEN** a student with four words of one pair and four terms of one course
- **WHEN** the student gets `TYPE` batches with `kind` "", "WORD", "ALL", "term" and "секрет", and with `kind` "ALL", `sourceLanguage` "eng", `groupId` "abc" and no `mode`; and with `kind` "WORD" and `groupId` "abc"
- **THEN** "" and "WORD" are 200 with exactly `mode`, `sourceLanguage`, `translationLanguage`, `pairs` and `tasks`, words only, and so is the `WORD` one with `groupId` "abc"
- **AND** the next three are 400 `VALIDATION_FAILED` with `errors` exactly `[{field: "kind", code: "INVALID_FORMAT"}]`, the one with no `mode` has that and `mode` `REQUIRED`, and no body contains "секрет"
