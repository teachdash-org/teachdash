# Proposal

## Why

The backend has the item type `wordlist` (`item-wordlist` R1-R3): a lesson can hold a list of words with translations that a student adds to their own dictionary. The client cannot create, show or use it, so such an item reads "Other" for the teacher and is unsupported for the student (issue #500).

## What Changes

- The teacher adds and edits a word list: a translation language and 1 to 50 rows of word and translation, with counters and the backend's errors under their fields. The picker offers the type only for a course with a target language.
- The student sees the words with their translations and adds one word or all words to their dictionary. The teacher's preview shows the same list without the add actions.
- The type catalogue gets a twentieth row, `wordlist`, in the group "Material" after "Embed". It is display-only, so it cannot be put into homework.
- `web-item-wordlist` is added to `FRONTEND_CAPABILITIES` in `scripts/check-scenario-coverage.sh`.

## Capabilities

### New Capabilities

- `web-item-wordlist`: the word list item in the client: R1 editor and catalogue row, R2 student and preview view, R3 add to the dictionary.

### Modified Capabilities

- `web-content-items`: R2 (the exact picker lists are those of a course with no target language), R7 (the registry holds `wordlist`), R12 and R13 (20 types).
- `web-item-photo-answer`: R1 (its entry is no longer the last).
- `web-homework`: R1 (`wordlist` is a display-only type).
- `web-item-word-box`, `web-item-sort`, `web-item-reorder`: R4 (the GIVEN of R4-S1 names a course with no target language).

## Impact

- `frontend/src`: new `items/wordlist/`; `items/catalogue.ts`, `items/registry.ts`, `ui/ItemPicker.tsx`, `pages/LessonPage.tsx`, `pages/StudentLessonPage.tsx`, `api/studentLessons.ts`, `i18n/en.json`, `i18n/ru.json`; existing tests that count the types. No change to `ui/Button.tsx`.
- `frontend/e2e`: a new spec for the type, the type catalogue fixture, the `R4-S1` test of `itemWordBox.spec.ts`, `itemSort.spec.ts` and `itemReorder.spec.ts`.
- `scripts/check-scenario-coverage.sh`.
- No backend, API, database, dependency or design token change.

## Out of scope

- The dictionary page (#498).
- Translation of the words (not planned).
- Showing "In your dictionary" before an add, or after a reload.
- A change of the backend's rule for two rows with the same word.
- Any edit of `.agents/design/`.

## Clarifications

Unattended run. Every item of this section up to "Taken by the spec writer" was decided by the main agent on the engineer's delegation.

Design questions of the research (the recommended answer for each):

1. Names? "Word list" / short "Vocab"; «Список слов» / «Лексика»; description "Words with translations the student can add to the dictionary." / «Слова с переводом, которые ученик может добавить в словарь.» ("Words" is taken by the word box).
2. Icon? Reuse `book`; group "Material", after "Embed".
3. Editor shape? Like matching: a group "Words" with a hint, columns "Word" and "Translation", rows with a `close` "Remove word" (no dialog, disabled at one row), "Add word", "Words: n of 50". No "Up" or "Down".
4. Language select? "Translation language" above the rows, placeholder "Choose a language", no default, every code of `GET /api/languages`, no client check; the course's target language is not hidden.
5. Character counters? A muted counter under a field from 80 of 100 and from 160 of 200 characters, danger with the alert icon when over; no `maxlength`; the hint states the limits.
6. Errors? Under each input and the select; list errors under "Add word"; unplaced paths in the footer banner.
7. Student layout? A list, not a table: "Translation: {language}" with a secondary "Add all" above it; each row word, translation and a quiet "Add". No primary button.
8. A row after the add? "Add" is replaced by the success badge "In your dictionary", for added and skipped words.
9. Focus? After a row's "Add" the badge; after "Add all" the button stays and keeps focus, `aria-disabled` once every row is marked; after a failure "Try again". No move if the student moved focus. (Item F3 below: the busy button is natively disabled, so focus is put back after the answer.)
10. Busy and concurrency? The pressed button reads "Adding…", the other add buttons of the item are disabled; one request per item.
11. Result message? One line under the header, announced: "Added: {n}. Already in your dictionary: {m}.", zero parts left out; own texts for full, not applicable, failure and a changed list, as `design.md` lists them.
12. Hide the buttons when the add is known to fail? No: students always see them and get the 409 message.
13. Enter in a row input? Submits the form, as matching.

Other questions of the research:

14. Order with #1091? Settled, it is merged; `web-homework` R1 is copied from current `main`.
15. Two rows with the same word and different translations? Accept the backend rule: the first row's translation is taken.
16. Keep "In your dictionary" after a reload? No; it appears only after an answer.
17. `web-homework/R1-S5`? It keeps its number of assertions; `wordlist` moves to the disabled list, because the backend holds it as not answerable (`ItemType.answerable()` is false, so `HomeworkRules` refuses it with 409 `ITEM_NOT_ANSWERABLE`).

Scope:

18. Requirements? ADDED `web-item-wordlist` R1-R3; MODIFIED `web-content-items` R7, R12, R13, `web-item-photo-answer` R1, `web-homework` R1. Another approved scenario that becomes false is added and named; a change that would weaken a scenario beyond the new type is asked about.
19. `web-item-wordlist` goes into `FRONTEND_CAPABILITIES`.
20. Every point of the issue counts: the picker only for a course with a target language, the 409 version conflict, the counters, the add result messages, "In your dictionary" after the answer.
21. `.agents/design/`? Not edited; the text a `design-code.md` row would need goes into the PR block "Decisions to check". No new icon library, dependency or token.
22. A hidden word list? The student never gets it and the teacher sees it as every hidden item; nothing new.

Taken by the spec writer, not answered by the decisions (each easy to undo):

- W1. `web-content-items` R2 is MODIFIED too, outside item 18's list: R2-S2 and R2-S20 list the picker entries exactly and their GIVEN named no course, so they are false for a course with a target language. Only their GIVEN (and that of R2-S19) now says "a course with no target language"; no THEN changes and their tests, which already use such a course, stay. R7-S1 gets the same GIVEN for the same reason.
- W2. The browser test of `web-item-word-box/R4-S1`, which counts 19 entries, uses a course with no target language; its assertions stay (the scenario now says it, item F8 below).
- W3. Texts the research did not give: the errors of the list itself and the counter "Characters: n of max" (`design.md`, "Copy").
- W4. The title of `web-content-items/R12-S1` still says "19 codes": `openspec validate` refuses a renamed scenario in a modified requirement. Its THEN lists the 20 codes.
- W5. After an add, the rows marked are those the answer names (item F4 below); the result line also follows a single "Add".

Fix round 1 (the spec critic's findings), each decided by the orchestrator under the unattended delegation; the easiest to undo:

- F1. The preview with no complete row? Checked on a saved item whose rows are cleared; a draft keeps the line of `web-content-items/R15-S2`. "No language chosen" is checked in a View test.
- F2. How is teacher input shown? A closed list: word and translation are plain text in the student row, both teacher views, the outline text and the accessible names of the buttons; a scenario and a shot.
- F3. The busy button? No new mode of the shared `Button`: native `busy` (disabled, as `design-code.md` "States" says), and focus goes back to its target after the answer unless the student moved it.
- F4. Which rows are marked? Those the answer names (`added[].text`, `skipped[].word`), not what was sent; a shown word the answer does not name keeps its "Add", and "Add all" stays enabled while a row is unmarked.
- F5. Russian copy of reused keys? The real strings of `ru.json`; the language name keeps its capital.
- F6. The affected tests? The list is corrected; the icon check is: the `t-*` rows equal the catalogue's icon names without `book`, and `book` is checked on its own row; no assertion is lost.
- F7. Shots? Two crops added.
- F8. Scenarios of word box, sort and reorder whose GIVEN named no course? They are MODIFIED: "a course with no target language" is added to the GIVEN, nothing else.
- F9. Tab order? Checked below 50 rows.
- F10. Between two adds? The start of an add clears the earlier result line and every alert of that list; "Try again" keeps its alert, with the button busy, until the answer. After "not applicable" and "dictionary full" focus goes back to the pressed button.
- F12 (round 2). Two lists, both busy? A later press of an add button in another list counts as a move of focus: only the answer of the list pressed last moves it.
- F11. References in the design rules? The `file#Heading` form.

Code phase, decided by the orchestrator under the unattended delegation:

- C1. The accessible name "Remove word {n}"? `ui/IconButton.tsx` gets an optional prop `accessibleName`; its default name ("label: context") does not change for any other use.
- C2. An error of the list itself (`payload.words`)? The message stands under "Add word" and the shared footer banner is shown too, as for matching (`web-content-items/R7-S13`: no control is marked); R1-S7 now says it.
- C3. No jump when the badge replaces "Add"? A marked row keeps its button in the page, hidden from sight and from assistive technology, to hold the width and height of the action column.
- C4. Which failures offer "Try again"? Every failure other than the two 409 refusals, 400 and 404. A press of "Try again" counts as an add press for the focus rule of F12.
- C5. "Reload" running (code review F1)? The add buttons of that list are disabled until the lesson is read again, so no add is stored without a mark; R3-S7 says it. Another list of the lesson is not held.
- C6. Rows moving at each add (visual review F2)? The student page keeps one line for the result while it is empty; the preview keeps none.
- C7. The list error is not linked to its group for screen readers (code review F7)? The same in the matching and row list editors: issue #1116.
- C8. Text typed in the moment the first Save of a new item answers can be lost? A bug of the shared `pages/useItemDraft.ts` on `main`, found by the browser test of R1-S10: issue #1117, not fixed here. The test now waits for the save itself.

## Research

One angle, agreed by the main agent on the engineer's delegation (`frontend-researcher`): the backend contract, the files a new type touches, the approved scenarios and tests it makes false, and the UI design. Conclusion: the backend is ready and no API work is needed; the change is frontend only; `web-item-wordlist` R1-R3 plus modified requirements; reuse the `book` icon; nothing at load says a word is already in the dictionary. Re-checked against `main` 29d1aebcf.
