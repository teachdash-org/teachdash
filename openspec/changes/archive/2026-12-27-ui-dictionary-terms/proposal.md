# Proposal

## Why

The backend stores terms of courses without a target language (#1290), but the web reads words
only: a student of such a course cannot see or add a term, and a list that held one would fail to
load (#1292). This change is the first of two PRs for the issue: list, dialogs, import, teacher
page and navigation.

## Clarifications

Each decision is "decided by the main agent on the engineer's delegation", or "issue".

| # | Decision | By |
|---|----------|----|
| D1 | Two PRs by the issue's size rule. PR 1 `ui-dictionary-terms`: list, dialogs, import, teacher page, navigation (`web-vocabulary` R12, `web-client` R36). PR 2 `ui-dictionary-term-practice`: practice (adds R13, MODIFIES R6, R7, R8 and R12), started from main after PR 1 is merged, so no requirement is open in two changes. PR 1 says nothing about how terms are practised. | main agent |
| D2 | The list reads `kind=ALL`. Headings cannot be complete across pages without a backend change: terms without a lesson are gathered per course within a page, "Other terms" for a null course. No row is hidden or lost. | main agent |
| D3 | A student with words of one language only sees no change. | issue |
| D4 | Texts follow the kind of the row, and in the dialogs the chosen course. | main agent |
| D5 | A definition is never clamped or cut, at 360 px too. | main agent |
| D6 | `web-vocabulary` R3 (and R8, if its text needs it) is MODIFIED too; R6 only for "Practise" on the dictionary page. R8 needs no change in this PR. | main agent |
| D7 | #1332 stays its own issue. `useVocabularyList.ts` may be edited minimally (#1324 is merged): `found` may also get the rows of the answer. No other rule of the hook changes. | main agent |
| D8 | Between the PRs a student with terms only is not sent to a practice page that says "No words to practise yet": PR 1 hides the link for them, PR 2 shows it. | main agent |
| D9 | "Words only": no course without a target language among the courses read, and no term in the answers. For such a student, and the teacher's page of one, every text, field, request, focus and order is as before, but for `kind=ALL` on the list reads and the teacher's courses read. A student who also has a course without a target language sees new texts. | main agent |
| D10 | The kind of an entry is `kind` of the answer, never derived from the course. A `TERM` with a `translationLanguage`, a `WORD` without one, or another `kind` is a malformed entry (load error). List, row texts and edit dialog follow the entry's kind; add and import follow the chosen course. | main agent |
| D11 | Groups of a page: the lesson groups as received (a group may hold both kinds); "Other words"; one group per course id for lessonless terms, headed by the course title, by first appearance; last "Other terms" for `course` null. Received order inside a group; every row exactly once. Two courses with one title stay two groups. "Other terms" names no course. A heading repeats on each page, without "continued". | main agent |
| D12 | After a delete the focus goes to the next row in the shown order, else the previous. | main agent |
| D13 | Saving an edit sends only changed fields, never `kind`, `courseId` or a language; unchanged sends `{}`. A definition is in the field character by character; the row shows the answer's values (the backend turns a typed line break into a space); the browser changes no character. | main agent |
| D14 | Add dialog: with 2 or more courses none is chosen; a change of course keeps the typed texts and changes only labels and the field; a line break typed in "Definition" becomes a space when the field becomes one-line. Title and header button follow the offered courses, not the choice. | main agent |
| D15 | Import is sent with the course chosen at the submit and shown; none is chosen for the person but a single one at the opening. After a refusal about the course the choice is empty and nothing is sent until the person chooses, also with one course left. A partial import keeps the course. The text is sent unchanged. | main agent |
| D16 | "You can find it under ...": the chosen course's title for a term, "Other words" for a word. | main agent |
| D17 | "Practise" and `W`, "the student is known to have a word": see `design.md` "Practise". Known rest: the practice route by its address still says "No words to practise yet." until PR 2. | main agent |
| D18 | The navigation entry shows with at least one course of any kind, or one saved entry of any kind; with no course the read is `GET /api/student/vocabulary?kind=ALL&page=0&size=1`; a failed read shows it. | issue |
| D19 | Teacher: courses read `?kind=ALL`; deactivated student as before; the translation lead and label are not shown only when the read courses are all without a target language and at least one is read. | main agent |
| D20 | `lang`: term, definition, example carry `sourceLanguage`; in the add dialog the course's `instructionLanguage` where the read has it (the teacher's has none). | main agent |
| D21 | Page-level texts follow the courses (research Q2); count announcements: "words found" for D9, else "entries found"; no match: "Nothing found". While the courses load or after they failed: the word texts. | main agent |
| D22 | A course whose target language equals the native one is still not offered. | main agent |
| D23 | The comment of `useVocabularyCourses.ts` is corrected with the rule. | main agent |
| D24 | `teacherVocabularyReads.test.ts` "a null target throws" is replaced: a null target gives a terms course; a number or a missing key still throws. | main agent |
| D25 | Import: the closing message takes the kind and the course of the last submit. The totals restart when the submitted course is not that of the last answer and either of the two has no target language; between two language courses the sum stays as today. | main agent |
| D26 | A press with no course chosen sends a request without `courseId`; the backend refuses it (400 `REQUIRED`), so nothing is saved, and the choice stays empty until the person makes it. | main agent |
| D27 | "Nothing found" is the announcement and the visible text for a student who is not words-only. The other readings under "Decisions to check" in `design.md` are accepted. | main agent |
| D28 | R12 holds the transitional "Practise" rules, each marked "until `ui-dictionary-term-practice`"; PR 2 MODIFIES R12 too (with R6, R7, R8; it adds R13 and removes the `kind=WORD` read and its hook). | main agent |
| D29 | An open add or import dialog that loses its last course without a target language keeps the texts and fields of the kind it had until it is closed; a remaining course chosen after that sets the fields, and nothing changes before the choice. | main agent |
| D30 | A changed text is sent exactly as typed: leading, trailing and double spaces, a line break, a formula. | main agent |
| D31 | The teacher's duplicate message for a term says only that the student already has this term in this course; the word string stays. | main agent |
| D32 | A page whose courses are all without a target language loses the held blank line once per load: accepted, nothing is built. The word student's and word teacher's pages are as before. | main agent |
| D33 | No issue for `openspec/constitution.md` §9 against terms: the engineer's file, named to the engineer with #1290; one line in "Decisions to check". | main agent |
| D34 | Changes D11 (slice 1): lesson entries and lessonless words keep the received order as today (D3, D9, R4-S3); only lessonless terms are gathered, after them. With the backend's order (lessons first) both read the same; R12-S2 to S4 hold as written. | main agent |
| D35 | R12-S14: a term with practice null has no marker, as a word today; the marker is checked on a second, learned term. | main agent |
| D36 | New Russian strings have a no-break space after one-letter words (`web-client` R15). | main agent |
| D37 | The screen renders "Practise" itself instead of the `extra` prop: the focus handoff needs the search field. | main agent |
| D38 | A term's definition is shown with `white-space: pre-wrap`; a word's translation as before. | main agent |
| D39 | The teacher's edit dialog of a term sets no `lang`, as R12-S12 says, though the entry's `sourceLanguage` is known there. To undo: remove `noTermLang`. | main agent |
| D40 | The "deactivated" alert inside a dialog follows the kind of the dialog's title. | main agent |
| D41 | Numbers in the new strings ("{{count}} terms", "200 characters") have a no-break space after them, as their neighbours (`web-client` R15). | main agent |

Research: one angle, `frontend-researcher` 1 (screens and behaviour). Conclusion: one list with
`kind=ALL` works without a backend change; headings are per page; two PRs.

## What Changes

- The student's and the teacher's dictionary pages list words and terms, terms under their course.
- Add, edit, delete and import work for a course without a target language, with term texts.
- "Practise" is not offered to a student found to have terms and no word.
- The "Dictionary" navigation entry shows with any course or any saved entry.

## What must never happen

| | Never | Scenarios |
|-|-------|-----------|
| a | Words look or behave differently (words-only student, teacher's page of one). | R12-S1 |
| b | Terms of two courses under one heading; an entry hidden, lost or doubled by grouping or paging. | R12-S2, S3, S4 |
| c | A definition cut, or changed by opening and saving, at 360 px too. | R12-S5, S6 |
| d | An edit or import changes kind or course by accident; an import into the wrong course. | R12-S7, S11 |
| e | A terms-only student loses the way to them, or gets a "Practise" that leads to "No words to practise yet.". | web-client/R36-S38, S44; R12-S17, S18, S19 |

## Out of scope

- PR 2 `ui-dictionary-term-practice`: the second practice read (`kind=TERM`), the choice of what
  to practise, "choose the definition" and "type the term", long definitions on cards and buttons,
  the summary for terms, and "Practise" for terms-only students.
- Backend changes, #1332, #1286, #1291 (term list in a lesson), the practice pages.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-vocabulary`: adds R12; modifies R1-R6 and R10 where they become false (R7, R8, R9 stay true). R11 stays true
  as written (its texts for terms are in R12-S12) and is not modified.
- `web-client`: R36, the rule of the "Dictionary" entry (new S44).

## Impact

`frontend/` only: `api/vocabulary.ts`, `api/dictionaryEntry.ts`, the dictionary screen, dialogs,
both pages, i18n `en`/`ru`, tests and e2e specs. No new dependency, no token, no migration.
