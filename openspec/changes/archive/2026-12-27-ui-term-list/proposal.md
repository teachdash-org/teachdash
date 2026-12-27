# Proposal: the list of terms (ui-term-list, #1291)

## Clarifications

No question was asked in this unattended run. The decisions, as given:

- **D1** (the issue). One item type, one editor, two sets of texts. In a course known to have no target language the `wordlist` entry of the item types is replaced through `ItemTypesContext`, so picker, rows, headings and dialogs follow. A course whose request failed offers neither list, as today.
- **D2** (decided by the main agent on the engineer's delegation). "Term list" («Список терминов») everywhere in such a course: picker, row, heading, dialogs.
- **D3** (decided by the main agent on the engineer's delegation). Columns: term 1fr, definition 2fr from 30rem; below that stacked. No sideways scroll at 360 px.
- **D4** (decided by the main agent on the engineer's delegation). The definition grows with its text (`field-sizing: content`, three rows where the browser does not know it), no maximum height. `autoGrow` on `ui/TextArea`. If design-code.md needs a line for it, its text goes to the PR block "Decisions to check"; the file is not edited.
- **D5** (decided by the main agent on the engineer's delegation). Enter is allowed in the definition; the student sees the line breaks; the dictionary turns them into spaces (backend D21). A Vitest case holds that the item keeps them.
- **D6** (decided by the main agent on the engineer's delegation). Counter of the definition from 400 of 500, by the pattern of R1-S6.
- **D7** (the "Add" texts: the issue; the rest decided by the main agent on the engineer's delegation). "Add" and "Add all" keep their texts (issue). The "failed" message has a variant for terms. The shared "dictionary is full" text stays.
- **D8** (decided by the main agent on the engineer's delegation). A list that has a language in such a course (backend D22): shown as a term list, the language is kept as it is and not shown; saving sends it back unchanged. A list without one saves without one.
- **D9** (decided by the main agent on the engineer's delegation). A term saved before is known only after "Add" (the answer's `skipped`), as for words today.
- **D10** (decided by the main agent on the engineer's delegation). `web-content-items` R7-S1 changes too, although the issue names only `web-item-wordlist`. Under "Engineer must look", together with D11.
- **D11** (decided by the main agent on the engineer's delegation). Added terms are not visible in the dictionary until #1292. Shipped anyway: #1292 is the next issue of this lane. The PR says it.
- **D12** (decided by the main agent on the engineer's delegation). The rule of #1280 ("start with the instruction language") must leave out courses without a target language: one line in the PR block, #1280 is not touched.
- **D13** (decided by the main agent on the engineer's delegation). R4 of `web-item-wordlist` is free; compare again. Merge only after #1290.
- **D10a** (decided by the main agent on the engineer's delegation). `web-content-items` R2-S2 (the popover of "a course with no target language") lists the "Material" group without "Term list", so it is wrong after this change, as R7-S1 is. Both requirements (R2, R7) are MODIFIED. R7's text is 531 characters: `--strict` needs it below 500, shortened with no behaviour change. Any other scenario of `web-content-items` that says what the picker of such a course holds follows too. Engineer must look, with D10.
- **D14** (decided by the main agent on the engineer's delegation). A later failed read of the course on the lesson page (`LessonPage.load` on "Try again" sets `{failed: true}`) does not undo a known answer "no target language": the open term editor, the rows and the picker stay as they are, typed text and focus included. A course that never answered stays unknown. Any known answer is kept, with or without a target language: a course with a target language keeps "Word list" offered and its content language after a failed re-read.
- **D15** (decided by the main agent on the engineer's delegation). On the student's pages the course arrives in its own request (`listMyCourses` in `useStudentLesson`), so it can answer after the list is shown, or fail. Until it answers, and when it fails or does not hold the course, the list looks as today. When the answer "no target language" arrives, the list changes to the term look without a remount: row marks, the result line, a running add and focus stay (in the Editor, where the focused element is replaced, focus moves as D24 says). So the Editor and the View are the same component in both cases and learn the case from context (or an equal means that keeps the component identity); two different wrapper components are not allowed.
- **D16** (decided by the main agent on the engineer's delegation). `lang` of a definition, in the editor field and in the view: the stored language when the list has one (its text is in that language), else the course's content language. This replaces the researcher's "always the course language". The stored language is still never shown as text.
- **D17** (decided by the main agent on the engineer's delegation). The term editor emits `translationLanguage` only when the stored payload has a non-empty string there, unchanged; it never emits `''` or `null`. A 400 at `payload.translationLanguage` has no field in the term editor, so it must not be swallowed: the footer banner of web-content-items R7-S13 shows.
- **D18** (decided by the main agent on the engineer's delegation). The line breaks (`white-space: pre-line`) apply only to a definition of a term list; a translation of a word list keeps today's look.
- **D19** (decided by the main agent on the engineer's delegation). The limit 500 and the counter from 400 apply only in a course known to have no target language. An unknown course keeps the word list's 200 and 160 in hint, counter and messages.
- **D20** (decided by the main agent on the engineer's delegation). Two sources of the "term course" fact are not allowed: one provider (or helper) gives the item types and the flag for `LessonPage`, `StudentLessonPage`, `StudentLivePage`, `LessonPreviewPage` and `LiveTeacherPage`. Homework excludes material items, so its pages need nothing. The import page offers no word list.
- **D10b** (decided by the main agent). `web-content-items` R12 is MODIFIED too: the names of the term entry are an exception to "a type's registry entry takes them from the catalogue". Engineer must look, with D10.
- **D21** (decided by the main agent). A Then that jsdom cannot see is no proof. "Nothing of a definition is cut" and "the line breaks show" each get something that can turn red: a marker (class or attribute) in Vitest, and the visual claim in the browser test plus a shot or a live-check item.
- **D22** (decided by the main agent). On the lesson page the content language is kept together with the known "no target language". The sentence "a known answer holds" is limited to the lesson page; the preview and live pages are not reworked: after a failed re-read they show the list as in an unknown course, read-only.
- **D23** (decided by the change-orchestrator on the engineer's delegation). The word list editor, used while the course is unknown, today turns a stored list without a language into one with `translationLanguage: ''` at the first row edit. After a late answer "no target language" a Save with no further edit would send `''` and get 400 at a field that is not there. So the Editor in every case leaves the key out while the payload it was given has none and no language was chosen; a payload that has the key (the draft of a word list has `''`) is emitted as today. A language the teacher chose in the select while the course was unknown is in the draft, is sent and kept (D8). D17 reads "the payload the Editor was given (the draft)" in place of "the stored payload". A course with a target language stores no list without a language, so nothing changes there.
- **D24** (decided by the main agent). When a late "no target language" answer changes the Editor, the focus never goes to the body. When a row's translation input had the focus, the Editor puts the focus and the caret (selection start and end) on the same row's definition field. When a control of the "Translation language" field had it (the select, or the "Try again" of its failed list), the focus goes to the first row's term field. Any other focus (a term input, the page's "Try again", a control outside the Editor) is not moved. The word list's field stays an `<input>`: no textarea for word lists, except as D25 says.
- **D25** (decided by the main agent on the engineer's delegation). While the course is unknown (loading, failed, or not in the answer), a row whose stored translation holds a line break (`\n` or `\r`) when the Editor makes the row is shown in the growing textarea, and stays one until the Editor goes, whatever the answer is. Nothing is remounted for that row at the answer, no line break is dropped, the focus stays. Every other row keeps its `<input>`; a course already known to have a target language is exactly as today. Limit, counter and messages of the row stay those of the course as known (D19). Rejected: a textarea for all rows while unknown (it would flash in every language course while loading and lose the focus at the answer).
- **D25a** (decided by the main agent on the engineer's delegation). "Makes the row" includes the rows that "Discard changes" and "Load saved version" derive again: a break that arrives that way while the course is unknown makes the row a textarea too. A row that is one stays one.

## Research angles

- One angle, the UI (`frontend-researcher`): keep one item type and one editor, and in a course known to have no target language swap the `wordlist` entry through `ItemTypesContext`; picker, rows, dialogs and views follow. About 250 production lines. Outside the issue it found: added terms are invisible until #1292, and #1280 must not prefill a language in a term list. Where a decision above differs from the research (D10a, D15, D16), the decision wins.

## Why

In a course without a target language the word list is hidden from the item picker, so a maths or history lesson cannot give its terms to the student. The backend already stores such a list and saves its rows as terms (#1290).

## What Changes

- In a course known to have no target language the picker offers "Term list" («Список терминов») in the place of "Word list"; rows, headings and dialogs follow.
- The editor has the columns "Term" and "Definition" and no language select. The definition grows with its text and takes 500 characters, counted from 400.
- The student sees terms with definitions, line breaks kept, and adds one or all to the dictionary as in a word list. The live page and both previews show the same without add actions.
- A stored list with a translation language keeps it, unseen and unchanged; a list without one stays without one.
- A course whose request failed or has not answered is never treated as one without a language; on the lesson page a known answer and the content language are not undone by a later failure.
- The word list editor adds no empty `translationLanguage` to a payload that has none while no language is chosen.
- While the course is not known, a stored translation with a line break stands in the growing field, so an edit keeps the break (D25).
- A word list of a course with a target language does not change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-item-wordlist`: ADDED R4 (the only new requirement); MODIFIED R1, R2, R3. Its Purpose grows at the archive.
- `web-content-items`: MODIFIED R2 (R2-S2, R2-S19, R2-S20: the picker of a course with no target language holds "Term list") and R7 (R7-S1; the text is shortened below 500 characters, its last sentence being held by R7-S1) and R12 (the term entry's names are not the catalogue's).

## Out of scope

- The dictionary page and practice of terms (#1292).
- Terms found automatically in a lesson or an imported page; formulas in a definition.
- A Translate button in a course without a target language.
- The backend, the API and the database: no change.
- #1280 (the instruction language as a new list's start); it is not touched.
- The shared "dictionary is full" text.

## Impact

- `frontend/` only: the word list's entry, Editor, View and messages, `ui/TextArea`, the pages that provide the item types (lesson, student lesson, student live, preview, teacher live), `en.json` and `ru.json` (new keys). No dependency, no token.
- Added terms are not visible in the dictionary until #1292 (D11).
- Constitution section 9 says vocabulary applies only to courses with a target language; the owner's later decision in #1290 governs (D28 of `dictionary-terms`), and the constitution is not edited here.
- #1280 changes the same editor: whichever merges later rebases. #1324 edits `en.json` and `ru.json` in other sections.
