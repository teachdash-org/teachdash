# Design

## Context

`vocabulary_entries` (V34) has `translation_language not null` and one unique index on (student, source, translation language, folded lower-case text). Practice state (V38) and kept results (V57) hang on the entry id. Every course has an instruction language; a target language is optional and never changes. See proposal.md for the decisions (D1-D30) and the specs for behaviour.

## Goals / Non-Goals

**Goals:** no stored word changes; terms of two courses never meet in one query; no term is dropped silently; every request the web sends today gets an answer it can read.

**Non-Goals:** a second entry model or table; a stored group id; any change of the words path.

## Migration

`V59__vocabulary_terms.sql`. Main ends at V58, and the open PR #1336 adds a V59 too but is a draft in its tests phase, so this change merges first (D35); compare again right before the merge.

```sql
alter table vocabulary_entries add column kind varchar(4) not null default 'word';
alter table vocabulary_entries add column term_course_id uuid;
alter table vocabulary_entries alter column translation_language drop not null;
alter table vocabulary_entries add constraint vocabulary_entries_kind_check check (
    (kind = 'word' and translation_language is not null and term_course_id is null)
    or (kind = 'term' and translation_language is null and term_course_id is not null
        and (course_id is null or course_id = term_course_id)));
create unique index vocabulary_entries_term_uq
    on vocabulary_entries (student_id, term_course_id, translate(text, 'Ёё', 'Ее'))
    where kind = 'term';
```

- The letters in `translate` are Cyrillic: `Ё` U+0401, `ё` U+0451, `Е` U+0415, `е` U+0435. A decomposed ё is not folded, as for words today.
- No `update`: existing rows read `kind = 'word'` through the default, and every other value, `updated_at` included, is as before. The old unique index is unchanged; a term never collides in it, because its `translation_language` is null and nulls are distinct.
- `term_course_id` has no foreign key: it must outlive the course (D4).
- Deleting a course sets `course_id` to null on its entries. The check allows that for a term (`course_id is null`). It must never require `course_id`. Lesson and item deletions touch columns the check does not name; teacher and student deletions remove the rows.
- Locks: the column with a constant default and `drop not null` change the catalog only; adding the check scans the table under `ACCESS EXCLUSIVE`, held until the migration commits; the new index is partial and empty. The table is small (at most 2000 rows per student).

**During a deploy and on rollback:** an old backend works with the new schema for words (its inserts get the default). It cannot read a term (null `translationLanguage` in the list, 500 in practice), so after terms exist, roll forward, do not roll back.

## Decisions

### The course decides the kind

`VocabularyRepository.findAssignedCourse` and `findOwnAssignedCourse` also read `instruction_language`. A null `target_language` means a term: `sourceLanguage` = instruction language, `translationLanguage` null, `term_course_id` = the course, `kind` = `term`. No request field. Alternative left out: a fake translation language on terms, which would be a lie in the data.

### How a term reaches each query and service

| File | Change |
|---|---|
| `VocabularyEntry`, `VocabularyEntryResponse`, both row mappers, `VIEW_COLUMNS`, `WordlistRepository.readBack` | carry `kind` (`WORD`/`TERM` in the API) |
| `VocabularyRepository.insert`, `WordlistRepository.insertAll` | write `kind` and `term_course_id` from the `term` flag, which the caller takes from the course; `requireKind` throws before the SQL (for a batch before its keys query) when it does not agree with a null translation language (D36) |
| `VocabularyService.insertChecked` | term path instead of 409 when there is no target language; definition in one line |
| `VocabularyService.edit`, `findForUpdate` | read `kind`; definition of a term in one line before the "did it change" comparison; a duplicate comes from the index as today |
| `VocabularyRepository.findPage`, `countFiltered`, `FILTER` | a `kind` filter; `count` (the cap) stays over both kinds |
| `VocabularyRepository.findCoursesForEntries` | the three `kind` conditions of R9 |
| `VocabularyImportService` | term path instead of 409; line splitting unchanged |
| `VocabularyBatch`, `WordlistRepository.keys` | for terms: key and existing check `translate(text, 'Ёё', 'Ее')`, filtered by `kind = 'term'` and `term_course_id`; `seen` follows the key; definitions in one line here, for import and word list alike |
| `WordlistAddService` | term path: ignore the item's language, no 409; a null language is corrupt only in a course with a target language |
| `VocabularyPracticeRepository` | `entriesInServingOrder` takes the kind and, for terms, returns `term_course_id` and the assigned course; a second distractor query by `term_course_id`; `lockEntry` returns `term_course_id` (set for terms only, so it says the kind too) |
| `VocabularyPracticeService` | words unchanged; terms grouped by `term_course_id`; same `TranslationGroups`, over definitions |
| controllers | `kind` on the two lists, the teacher's courses and practice; `groupId` on practice |

One helper turns line breaks into spaces: `\r\n|[\r\n\u2028\u2029\u0085]`, each match one space, applied after the length checks.

### Readers of a null `translationLanguage`

| Reader | With null today | Fix | Scenario |
|---|---|---|---|
| `VocabularyPracticeService.normalisation` (answer, CHOOSE batch) | `forLanguages(null, source)` throws NPE, 500 | terms call `forLanguages(source, null)` | R13-S1, R13-S6 |
| `VocabularyPracticeService.PAIR_ORDER` | NPE on a tie of total, newest and source | the words read filters `kind = 'word'` | R2-S10 |
| `VocabularyPracticeRepository.pairTranslations` | `= null` matches nothing, every CHOOSE 409 | the answer check (all this query serves today) takes a second query by `term_course_id`; the batch groups the entries in memory, for terms by `term_course_id`; both also when the course is deleted (`course_id` null) | R13-S2, R13-S3, R13-S6 |
| `WordlistRepository.keys` | nothing is "existing": repeats count, false `VOCABULARY_LIMIT_REACHED` | term branch | R10-S14, R4-S3 |
| `WordlistItemType.studentView` | throws | omit the property; blank is corrupt | R2-S4, R2-S5 |
| `WordlistAddService.payload` and the pair check | "Corrupt wordlist payload", or 409 | term path | R4-S1 |
| `WordlistPayload` `@NotBlank` | 400 `REQUIRED` | course-aware check | R1-S10 |
| `VocabularyService.insertChecked`, `VocabularyImportService.add` | 409 for a course with no target | term path | R12-S1, R10-S13 |
| `StudentVocabularyPracticeController` | two language codes cannot name a term group | `groupId` | R13-S4 |
| `findCoursesForEntries` | the course is left out | `kind` condition | R9-S4 |
| `VocabularyEntryResponse`, `PracticeBatchResponse`, row mappers | pass null on | none | R12-S1 |
| `frontend/src/api/vocabulary.ts` (list, practice, courses) | throws | words only by default (D5) | R2-S12 |

### Practice of terms

`groupId` = `UUID.nameUUIDFromBytes((studentId + ":" + termCourseId).getBytes(UTF_8))`, computed on each read; a requested `groupId` is matched against the computed ids of the student's groups. Ties in the group order go by the canonical text of the id (`UUID.compareTo` orders differently). The response is a second record; the words record stays as it is. A blank `groupId` counts as not named, as blank language parameters do; a `groupId` named by a student with no terms is returned as sent. With an unknown `kind` neither the languages nor `groupId` is checked. `groupId` takes the canonical lower-case form, as the other UUIDs of this feature do.

### The item validation learns the course

`WordlistPayload` loses `@NotBlank` and its word translation limit becomes 500; `@NativeLanguage` stays with `blankIsRequired = false` (null passes, blank and unknown are `INVALID_FORMAT`; its default reports a blank value as `REQUIRED`). `ItemType` gets `courseChecks(payload, targetCourse)`, empty by default; only the wordlist type overrides it: in a course with a target language, a null or blank language is `REQUIRED` and a translation over 200 is `TOO_LONG`. `ItemPayloadValidator` reports them together with the bean violations in one `ApiException.fields`, which keeps one code per field (`REQUIRED` wins over `INVALID_FORMAT`) and the path order, so answers in such a course are as today.

- `ItemController.create` asks for the course's target language, scoped by the teacher, before validating; a course that is unknown or another teacher's counts as one with a target language, so nothing leaks and the answer is today's (R1-S13). `ItemService.edit` reads it after it has locked the course. Course languages never change, so no lock is needed for the read.
- `PageSaver` and `RegionExtractor` make no word lists and keep the strict default.
- Move, lesson copy and share copy keep the language pair, so a payload stays valid for its course.

## Size

Production lines, estimated from the code read: migration 20; entries (kind in records and rows, add, edit, import, batch, filters, courses) 230; practice (queries, groups, response, parameters) 180; word list item (payload, validator, controller, view, dictionary add) 90. About 520, under 800: **one PR** (D9).

## Invisible until #1291 and #1292

No screen lists, practises or adds terms. The reads of the web carry no `kind`, so it sees words only (D5). "Add to my dictionary" on a `wordlist` item of a course with no target language now saves terms the web does not show (D13).

Until #1291 only an API client can store a `wordlist` item with no `translationLanguage`. The editor of today sends such a list back with a blank language and gets 400 `INVALID_FORMAT` until the teacher chooses one. No rule changes for it (D30); the editor of #1291 sends no language.

## Risks / Trade-offs

- [A query forgets the `kind` filter] → the words read of practice and list filters it; R2-S10 holds it with a tie.
- [Old backend after terms exist] → roll forward.
- [A definition of only U+2028 or U+0085 passes "not blank" and is stored as a space] → as for words with such a value today; not handled.
- [`courseId` list filter does not find terms of a deleted course] → as for words.
- [`groupId` can be computed by someone who knows both ids] → it grants nothing: it only selects among the caller's own groups.
