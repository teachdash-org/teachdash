# Terms with definitions in the dictionary

## Clarifications

Unattended run. Every point below is decided by the main agent on the engineer's delegation; D1 and D3 partly come from the issue (#1290), marked "issue". Sources: `.agents/reports/dictionary-terms/clarify.md`, `researcher-1.md`, `researcher-2.md`, `spec-critic-1.md`.

- **D1** (issue; decided by the main agent on the engineer's delegation). An entry has a kind, `word` or `term`. A course with a target language has words only, a course without one has terms only. The same term may be saved once per course; words keep today's uniqueness.
- **D2** (decided by the main agent on the engineer's delegation). One migration, next free number, checked again right before the merge. Existing rows get `kind = 'word'` by a column default; no other value of an existing row changes, and today's index for words stays as it is.
- **D3** (issue; decided by the main agent on the engineer's delegation). A deleted course: its terms stay with a null `course_id`, as words do today. `courseId` is required only when a term is added. No constraint may make the deletion of a course fail.
- **D4** (decided by the main agent on the engineer's delegation). An internal column `term_course_id` (no foreign key, never in an API answer) keeps the course a term was added for. Uniqueness and practice groups use it, so the terms of two deleted courses do not mix either.
- **D5** (decided by the main agent on the engineer's delegation). The web client of today throws on a null `translationLanguage`. So list, practice and the course list of the teacher's add form return words only by default, and terms only when the request asks for them. Terms stay invisible in the web until #1291 and #1292.
- **D6** (decided by the main agent on the engineer's delegation). Queries that compare `translation_language` must work for terms: batch add (duplicates, limit) and CHOOSE practice. Each gets a scenario.
- **D7** (decided by the main agent on the engineer's delegation). `vocabulary` R6 and `item-wordlist` R2 also change, although the issue does not name them. R6 is written on top of the text of #1085.
- **D8** (decided by the main agent on the engineer's delegation). Practice comparison of terms is the one of words today (letter case, outer punctuation). Whether "n!" and "n" count as one entry on add was to be checked in the code (answered by D10).
- **D9** (decided by the main agent on the engineer's delegation). One PR unless it passes about 800 production lines; then entries and practice first (`pr-draft --part`), the `wordlist` item second.
- **D10** (decided by the main agent on the engineer's delegation). Add compares only `translate(lower(text), 'ё', 'е')`, no punctuation, so "n!" and "n" are two entries already. But "P" and "p", or "M" and "m", would be one, and a batch add or an import would leave the second out: a lost entry. So for terms the letter case counts and the ё fold stays: the unique index and the batch key of terms use `translate(text, 'ё', 'е')` with Ё folded to Е too. "Function" and "function" may then both be saved in one course: harmless. Words keep the index and key of today. In practice the comparison of typed terms stays as loose as for words.
- **D11** (decided by the main agent on the engineer's delegation). Practice answers of terms take `requestId` as words do; R14 speaks of an entry and does not change.
- **D12** (decided by the main agent on the engineer's delegation). V57 is taken by #1085; take the next free number on main, compared right before the merge.
- **D13** (decided by the main agent on the engineer's delegation). Adding from a `wordlist` item in the web of today is refused with 409 in such a course. After this change the backend saves terms that the web does not show until #1292. Accepted, because the picker hides the word list in such courses until #1291.
- **D14** (decided by the main agent on the engineer's delegation). The term path passes `(source, null)` to `forLanguages`; a null first language would be a 500. TYPE, the CHOOSE answer and the CHOOSE batch each get a scenario with a term.
- **D15** (decided by the main agent on the engineer's delegation). `kind` is added to the entry answers, so the exact property set of the tests changes; R2 names the new field.
- **D16** (decided by the main agent on the engineer's delegation). Next free migration number: V59 at this time. Compare again before the code phase and right before the merge.
- **D17** (decided by the main agent on the engineer's delegation). The API values of `kind` are `WORD` and `TERM`; the column holds `word` and `term`. The kind is never sent on a write: the course decides it.
- **D18** (decided by the main agent on the engineer's delegation). One query parameter `kind` on the three reads, absent or blank = `WORD`, anything else unknown = 400 `INVALID_FORMAT`: the lists of the student and the teacher take `WORD`, `TERM`, `ALL`; the teacher's courses take the same three (a course for terms has `targetLanguage` null and is listed whatever the native language is); practice takes `WORD`, `TERM`. With no `kind` each answer is the one of today, except the new `kind` property of an entry. `total` counts what the filter shows; the cap counts both kinds.
- **D19** (decided by the main agent on the engineer's delegation). Practice with `kind=TERM` has its own answer: `{mode, groups: [{groupId, course: {id, title} | null, total, learned}], groupId, tasks}`; tasks as for words. `course` is null when the course is deleted or not assigned now. `groupId` is an optional request parameter; not a UUID = 400 `INVALID_FORMAT`; a UUID that is no group of the student = 200 with that `groupId`, the student's `groups` and no tasks. None named: the group with most entries, ties by the newest entry, then `groupId`. No terms: `groups` `[]`, `groupId` null, `tasks` `[]`. The language parameters are not read with `TERM`, `groupId` is not read with `WORD`. The answer with `kind=WORD` keeps exactly the properties of today.
- **D20** (decided by the main agent on the engineer's delegation). `groupId` is an opaque, stable UUID derived from the student id and `term_course_id` (for example `UUID.nameUUIDFromBytes`), the same in each answer; nothing is stored for it. Left out: `term_course_id` itself (contradicts D4), an entry id (changes when that entry is deleted).
- **D21** (decided by the main agent on the engineer's delegation). Line breaks: only the definition is changed (`\r\n`, `\r`, `\n`, U+2028, U+2029, U+0085 each become one space), on add, edit, import and add from a word list. The length (500) is checked on the value as sent. The term text and the context stay as sent, and words are not touched. The word list item keeps its payload as sent.
- **D22** (decided by the main agent on the engineer's delegation). A word list item in a course without a target language: `translationLanguage` is not required; absent or null is stored without the property. A valid code is still accepted and stored as sent, and is ignored when the student adds the terms. Blank or unknown code: `INVALID_FORMAT`. The definition limit there is 500 for each such item, with or without the language. In a course with a target language nothing changes. Reason: refusing it would change an existing scenario (R1-S2) and lock existing items.
- **D23** (decided by the main agent on the engineer's delegation). The student view of an item without a language has exactly the key `words`. A null `translationLanguage` is therefore no longer corrupt; in `item-wordlist` R2-S4 case (b) becomes a blank `translationLanguage`. The dictionary add in a course with a target language still treats a null language as corrupt.
- **D24** (decided by the main agent on the engineer's delegation). Scenarios that expect 409 for a course without a target language (`vocabulary` R1-S6, R5-S4, R10-S8, R11-S3, `item-wordlist` R3-S5 case (a)): that case leaves the scenario, a scenario of R12 or R4 holds the new answer; the case "target = native language" stays 409 with every assertion it has. No other assertion is removed. R3-S5: the body-before-language check moves to case (b).
- **D25** (decided by the main agent on the engineer's delegation). A line of a term import, a skipped duplicate and a rejected line are reported as for words. A term that itself has a spaced dash is split at the dash unless a TAB is used, as for words today.
- **D26** (decided by the main agent on the engineer's delegation). An edit of a term follows the rules of add: 409 `DUPLICATE_ENTRY` within `term_course_id`, also for a term whose course is deleted. A change of letter case only is allowed.
- **D27** (decided by the main agent on the engineer's delegation). `CHOOSE`, batch and answer, gets scenarios for the group of a deleted and of an unassigned course; task 4.2 gets the break.
- **D28** (decided by the main agent on the engineer's delegation). The constitution is not edited in this change. Its §9 says vocabulary applies only to courses with a target language; the owner's decision of 2026-12-26 in issue #1290 ("the dictionary stays, and courses of other subjects need the same for their terms") is newer and more specific, and governs here. A ready sentence for §9 goes to "Engineer must look", for the owner to accept.
- **D29** (decided by the main agent on the engineer's delegation). The text of `vocabulary` R13 names the order of the groups and the blank `groupId`; the teacher's list with an unknown `kind` and `{}` to a term list get scenarios.
- **D30** (decided by the main agent on the engineer's delegation). No behaviour change: a list stored with no language can only come from an API client until #1291, whose editor sends no language. The editor of today sends such a list back with a blank language and gets 400 until a language is chosen. Recorded in design and proposal.
- **D31** (decided by the main agent on the engineer's delegation). `vocabulary` R13-S3 also proves the count of 4 on the answer path of a deleted course: after the batches and answers one term of the deleted "Maths" is deleted, and a `CHOOSE` answer there is 409 `NOT_ENOUGH_ENTRIES` with nothing counted, though the other deleted course has enough definitions.
- **D32** (decided by the main agent on the engineer's delegation). `vocabulary` R13 says again that the `groupId` is stable.
- **D33** (run decision on the engineer's delegation, tests phase). The migration is V60, not V59 (corrects D16): the open PR #1336 now adds a V59. Compare again right before the merge.
- **D34** (run decision on the engineer's delegation, tests phase, after the test review). Scenarios get cases for what the requirements and design.md already say; no behaviour changes: `vocabulary` R3-S10 (a word's line breaks stay in an edit, the same definition again changes nothing), R10-S14 (Ё=Е at the cap and in one paste), R13-S2 and R13-S4 (another student with terms in the same course), R13-S7 (a bad `groupId` with an unknown `kind`), and the new `item-wordlist` R1-S14 (an edit in a course with a target language).
- **D35** (decided by the main agent on the engineer's delegation, code phase): the migration is V59 again, not V60 (replaces D33). Main ends at V58. The open PR #1336 also adds a V59, but is a draft in its tests phase, so this change merges first. If ours went in as V60, Flyway would refuse their V59 later; an equal number is seen at their comparison before the merge, and they take the next free one. Compare again right before the merge.
- **D36** (decided by the main agent on the engineer's delegation, after reviewer-5 F58): the kind of a new entry comes from the course and is checked against the translation language before the write; not reachable through the API today, so no scenario.

## Research

Two angles, run with no engineer to agree them (unattended run). `researcher-1`, data, specs, API and size: one migration that rewrites no row works, with a nullable `translation_language`, a `kind` column and an internal `term_course_id`; without care, terms of orphaned courses merge, the web of today fails on a term and two queries match nothing. `researcher-2`, the same on the main branch after #1085: the design holds; the next migration is V59, today's practice code would answer 500 for a term, and the exact-property tests change.

## Why

A course of another subject has no target language, so its dictionary refuses every entry with 409 `TRANSLATION_NOT_APPLICABLE` (#1290). Its students need the same dictionary for terms and their definitions.

## What Changes

- An entry has `kind` `WORD` or `TERM`, set by its course. Add, edit, delete, list, import and practice work for terms.
- A term is unique per course, with letter case counting; a definition is stored in one line.
- The list, practice and teacher-course reads take `kind` and answer with words only by default.
- Practice with `kind=TERM` has one group per course.
- A `wordlist` item in a course without a target language needs no translation language, takes definitions up to 500 characters and adds terms.
- A database migration adds two columns, drops one `not null` and adds a check and an index. No row is updated.
- **BREAKING** for API clients: every entry answer gets the property `kind`; `translationLanguage` is null for a term (only when terms are asked for, or in the answer of a write); the four 409 cases of D24 now succeed.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `vocabulary`: ADDED R12 (terms of a course), R13 (practice of terms); MODIFIED R1, R2, R3, R4 (its scenario lists the properties of an entry), R5, R6, R7, R9, R10, R11.
- `item-wordlist`: ADDED R4 (a list of terms); MODIFIED R1, R2, R3.

## Out of scope

- Any UI (#1291, #1292). Formulas as LaTeX or pictures in a definition. A list shared by all students outside of a lesson. Definitions written by the LLM. Changing the split of an import line. A change of the constitution text.

## Engineer must look

- Terms are invisible in the web until #1291 and #1292: the reads answer with words only unless `kind` asks (D5). A student can already create terms from a `wordlist` item in such a course and will not see them until then (D13).
- Letter case counts for terms, unlike words: "P" and "p" are two terms, and so are "Function" and "function" (D10). Practice stays as loose as for words.
- Assertions removed from approved scenarios: the "no target language" case of `vocabulary` R1-S6, R5-S4, R10-S8, R11-S3 and `item-wordlist` R3-S5 (D24); `item-wordlist` R2-S4 (b) now checks a blank language (D23). Some of these scenario titles still say "No target language"; a title cannot change in a MODIFIED block.
- `courseId` is required only to add or import a term. Edit, delete, list and practice work after the course is unassigned or deleted (D3).
- Until #1291 an API client can store a `wordlist` item with no `translationLanguage`. The editor of today sends it back with a blank language: the teacher gets 400 until a language is chosen (D30).
- Constitution section 9 says that language features ("translation, vocabulary") apply only to courses with a target language. The owner's later and more specific decision in #1290 governs: the other courses get terms in the dictionary (D28). The constitution is not edited here. Ready sentence for the owner, to replace "Language features (translation, vocabulary) apply only to courses with a target language.": "The dictionary holds words with a translation only in courses with a target language, and terms with definitions in the other courses; translation applies only to courses with a target language."

## Impact

- Backend: the `vocabulary` package, the `wordlist` item type, the item payload validator, `ItemController` and `ItemService` (the course kind for the validation), one migration.
- Frontend: none. `GET` answers of today's requests gain only `kind`, which the web ignores.
- No new dependency. One PR (design.md "Size").
