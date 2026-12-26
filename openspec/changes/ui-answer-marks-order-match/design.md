# Design

## Context

See proposal.md "Why". Part 1 (`ui-answer-marks-in-place`) built the mechanism: `ui/AnswerFrame.tsx` passes `checked` (`{answer, marks, acceptedAnswers}`) to a `View` whose entry has `marksInView`, and draws no `AnswerResult` for it. It passes none for a partial result or an `itemChanged` entry, and there is no stored entry after a removal or a restart. `ui/UnitMark.tsx` has `MarkIcon` and `MarkDescription`; `items/resultUnits.ts` has `unitMarks(checked, value, count)`, which never throws. Teacher pages draw `AnswerResult` through `AnswerResultItem`; previews mount a `View` with no `checked`.

The server marks one unit per left item (matching), per entry (reorder) and per placed word, column by column in the sent order (sort). All three are auto-checked.

None of the three Views has drag or an arrow-key handler: `items/{matching,reorder,sort}/entry.tsx` hold no `onKeyDown`, `onDrag`, `draggable` or pointer handler. Units move by a press of a native button only.

## Goals / Non-Goals

**Goals:** the three Views mark in place with the parts of part 1; the public props of `AnswerFrame`, `LessonItemView`, `StudentLessonParts` and `ViewProps` stay as they are.

**Non-Goals:** no change of `items/registry.ts`, `ui/AnswerFrame.tsx`, `ui/UnitMark.tsx`, `ui/ResultRows.tsx` or any `AnswerResult`; no API, token, key, dependency or Flyway migration.

## Decisions

Numbers are those of proposal.md "Clarifications".

| # | Decision | Rejected | Undo |
|---|---|---|---|
| 1, 2 | Matching marks the left button; the right answer below it | marking both buttons (two icons for one result) | move the mark in the View |
| 3, 4 | Reorder marks the answer box | a client comparison per position (a second checker) | per-unit marks need server marks first |
| 5 | Sort marks the word, the right column under it | a list under the columns (brings the rows back) | move one element |
| 6, 7 | The look and the dimming of part 1 | new tokens | CSS only |
| 9 | `Translatable` on the single stored right answers | keeping rows for Translate | remove the wrappers |
| O2 | Word map for sort | `unitMarks` by index (marks the wrong word after any move) | not wanted |
| - | Scenario titles of main are kept although some say "row", "Send" or "the buttons carry no marks": `openspec validate --strict` matches a MODIFIED scenario by its title. The steps govern | renaming (refused at archive) | - |

### Implementation notes

- Each entry sets `marksInView: true` and types its `View` with `MarkedViewProps`. Keep `AnswerResult`.
- **Matching.** `unitMarks(checked, answer, left.length)` with the raw `answer` prop, so the helper agrees with `sameAnswer`. `own = messages[at].length > 0 ? undefined : units[at]`. `Item` takes the mark and the right answer (`accepted[0]` of a wrong unit, when present): `MarkIcon` inside the button after the label, `MarkDescription below` as a sibling in the `li`, the button's `aria-describedby` naming it. A wrong item's `li` gets the spacing of a marked one.
- **Reorder.** `unitMarks(checked, answer, entries.length)`, and no mark unless `checked.answer[at]` is a non-empty list of texts (`isOrder`; decision D: on mount the raw value may still be the stored `null`). No mark with a message on the entry. The box gets the status class, `MarkIcon` as a last child (the `ol` and its buttons do not remount) and `aria-describedby` on the `role="group"`; `MarkDescription below` stands where `UnitMessages` stands (never both). The right order is `orderOf(accepted, mode, lang)`: words by a space, letters by none, sentences each on a line and `Translatable`; an empty list gives no right answer.
- **Sort.** A helper beside `placedWords` in `items/sort/answer.ts`: from `placedWords(checked.answer, titles.length)`, `isMarkList` and `isAcceptedList` over its length, a map `word -> {mark, column, right title}`; a word placed twice in the checked answer is removed from the map. A placed word shows its mark when its column in `live` equals the checked column and `columnCodes(column)` is empty. A blank or missing right title gives no right-answer text (Q-B). Bank words are never marked. A wrong word's `li` is a column: button, then the description, with `align-items: flex-start`, so the button stays content-sized and is not stretched to the line. The word list of a column also takes `align-items: flex-start` (always, so the alignment is the same before and after a check; the bank keeps its stretch): a neighbour of a wrong word keeps its own height.
- No helper may throw: a `View` throw drops the whole item.
- The marked rule of each CSS module must win over its hover rule (`.item:not(…):not(…):not(:disabled):hover`, the same for `.word`): exclude marked buttons from the hover selector or give the marked selector at least the same specificity. A matching item that is pressed and marked (a stored `null` only) keeps the accent fill and takes the status border, as the error look does.

### Public props

No change is needed to `AnswerFrame`, `LessonItemView`, `StudentLessonParts` or `ViewProps`: `MarkedViewProps` and `marksInView` exist.

### An answer that no longer fits the item

| Case | Guard |
|---|---|
| The teacher edited after the answer | the server says `itemChanged`; the frame passes no `checked` (all pages, all three types) |
| The homework page after an edit | a re-read brings content and answers in one response |
| The live page after an edit | a re-read of the answers brings `itemChanged` |
| Lists or marks that do not line up | `unitMarks` or the word map returns nothing |
| Stored values the View cannot show | the fitted value differs from the checked one, so that unit has no mark; reorder also needs a list of texts; sort is matched by word |
| The teacher edited after the page read and before the send | **no guard**: the server marks against the new item, `itemChanged` is false, and the lesson and live pages keep the old content (the frame re-reads answers only). The server refuses a send whose values do not fit the new item (another pair or column count, an unknown text, other units in an entry), not one whose pairs or columns were only put in another order. Today's rows and the six types of part 1 behave the same. Accepted (Q-A in proposal.md "Clarifications"); the follow-up is a comment on issue #1051 |

### Existing tests that change

Read in the tree at `ae6ecaea5`. Each keeps its ID. No assertion is only deleted: each is replaced by the one named. A "no rows" count of 0 that would pass without testing anything gets "no mark" beside it. "Teacher run" means the same check moved to the teacher's results page in the same test.

E2e (`frontend/e2e`; written, run only on `main`):

| File:line | Test or helper | Replacement assertion |
|---|---|---|
| `itemMatchingAnswer.spec.ts:137` | helper `rowsOf` | kept for teacher runs; student waits use a mark (the left button's description) |
| `itemMatchingAnswer.spec.ts:413` | R5-S2 (Tab, Enter, Space) | the left item's description holds the result word |
| `itemMatchingAnswer.spec.ts:446` | R5-S2 (right texts in left order) | the same |
| `itemMatchingAnswer.spec.ts:594` (621, 630) | R5-S5 busy | each button's border read before each send; the badge located by its text, as a marked button has two `aria-hidden` spans; marks stay while disabled |
| `itemMatchingAnswer.spec.ts:903` | R6-S1 | no list; three marked buttons, icon size; teacher run: the row checks |
| `itemMatchingAnswer.spec.ts:949` | R6-S2 en, ru | marks and right answers under buttons, `lang`; teacher run: the rows with "Not paired" |
| `itemMatchingAnswer.spec.ts:1012` | R6-S2 literal text | literal text on buttons and right answers, no element; teacher run: the rows |
| `itemMatchingAnswer.spec.ts:1052` (1063-1100) | R6-S3 | marks of changed items gone, others kept, restored; `:1078` `svg` count 0 becomes "none on changed items"; `[aria-busy="true"]:has(ol)` becomes the busy result block |
| `itemMatchingAnswer.spec.ts:1163`, `:1170` | R6-S5 | three correct, "dog" wrong with its right answer; second item: no mark |
| `itemMatchingAnswer.spec.ts:1211`, `:1238` | R6-S6 reworded | wait by the result line; no list and no mark |
| `itemMatchingAnswer.spec.ts:1272`, `:1305` | R6-S6 pair added, removed | no list and no mark |
| `itemMatchingAnswer.spec.ts:1408` | R6-S7 360, 320 en, ru | marks and right answers fit; teacher run: the row wrap, clip and spacing checks at 360 and 320 |
| `itemReorderAnswer.spec.ts:115` | helper `rowsOf` | kept for teacher runs; student waits use the box's mark |
| `itemReorderAnswer.spec.ts:331`, `:346` | R5-S2 | the box of each exercise has its description |
| `itemReorderAnswer.spec.ts:590` | R5-S5 | the box is marked |
| `itemReorderAnswer.spec.ts:695`, `:699`, `:718`, `:726` | R6-S6 | both boxes marked after reload; second item no mark |
| `itemReorderAnswer.spec.ts:776` | R6-S7 | no list and no mark |
| `itemReorderAnswer.spec.ts:818` (835) | R6-S3 1280, 360 | the right order's sentences under the box; teacher run: both orders |
| `itemReorderAnswer.spec.ts:1039` (1070) | R6-S9 360, 320 | boxes and right orders fit; teacher run: the three lines per row |
| `itemSortAnswer.spec.ts:124` | helper `rowsOf` | kept for teacher runs |
| `itemSortAnswer.spec.ts:146` | helper `openLesson`, `form ol` | wait for a marked word's description |
| `itemSortAnswer.spec.ts:386` | R5-S3 (one list per column) | four marked words |
| `itemSortAnswer.spec.ts:497` | R5-S3 (keys and Tab) | a placed word has its description |
| `itemSortAnswer.spec.ts:644` (663) | R5-S6 busy | each word's border read before each send; marks stay while disabled |
| `itemSortAnswer.spec.ts:785` | R6-S1 1280 | student: the icon inside the word's button, on its line; teacher run: the one-line row |
| `itemSortAnswer.spec.ts:838` (851-878) | R6-S6 | four marked words; second item no mark |
| `itemSortAnswer.spec.ts:887` (900, 917) | R6-S7 | four marked words before the edit; after it no list and no mark |
| `itemSortAnswer.spec.ts:1000` (1061) | R5-S10 | wait for a marked word before the stubbed 400; the words of the named column have no mark |
| `itemSortAnswer.spec.ts:1079` | R6-S8 360, 320 | marks and right lines fit inside columns; teacher run: the row checks |
| `answerResultLayout.spec.ts:230-233` | web-student-content/R4-S19 (right answers: no send row) | `form ol[aria-label]` count 1 becomes 0, and in `page.locator('form').nth(2)` (matching) `button[aria-describedby]` has count 3, each `toHaveAccessibleDescription(en.studentLesson.result.correct)`: the wait that the marked View is drawn, before `settle`. The count of 3 result lines, of 0 submit buttons and the `--space-block` loop stay; the comment at `:230` names matching with the types that draw no list |
| `answerResultLayout.spec.ts:337` | web-student-content/R5-S9 | lesson page `[8]` becomes `[]` (no list), with the matching items shown marked; results page `[4, 4, 8]` unchanged |
| `answerResultLayout.spec.ts:466` | web-student-content/R6-S2 | the matching block `['DIV','OL','DIV']` becomes `['DIV','DIV']` with marked left items |
| `itemLabelPicturesAnswer.spec.ts:1148` | web-item-label-pictures/R7-S4 | adds: on the teacher's results page the rows of the gap-fill item have no `container-type`; the existing checks stay |

Vitest (`frontend/src`):

| File:line | Test or helper | Replacement assertion |
|---|---|---|
| `items/matching/Result.test.tsx:173` | helper `resultRows` | a helper of the marked buttons and their descriptions |
| `items/matching/Result.test.tsx:218` (236-247) | R6-S1 | three marks, no list; the "visible once" filter excludes the hidden word by its `lang`, not by `closest('ol')` |
| `items/matching/Result.test.tsx:250` (278-314) | R6-S3 | marks by item through undo, pair, restore and send; busy block without `ol` |
| `items/matching/Result.test.tsx:324` (364, 372) | R6-S5 | marks of the stored pairs; second item none |
| `items/matching/Result.test.tsx:396` (405) | R6-S5 no stored answer | no list and no mark |
| `items/matching/Result.test.tsx:419` (443-505) | R6-S6 | no list and no mark in each run; the line found without `closest('ol')` |
| `items/reorder/Result.test.tsx:186-200` | helpers `resultList`, `resultRows`, `itemLine` | box-mark helpers; kept for the teacher test; `itemLine` excludes the hidden word by `lang` |
| `items/reorder/Result.test.tsx:205` (221) | R6-S1 en, ru | marked boxes, no list |
| `items/reorder/Result.test.tsx:233` | R6-S4 | mark goes and returns per exercise, units unmarked, busy block |
| `items/reorder/Result.test.tsx:301`, `:345` | R6-S6 | box marks; none without an answer |
| `items/reorder/Result.test.tsx:376`, `:425` | R6-S7 | no list and no mark |
| `items/sort/Result.test.tsx:201` | helpers `rows`, `rowTexts` | a helper of marked words and descriptions |
| `items/sort/Result.test.tsx:211` (234) | R6-S1 | four marked words, no list; `ol [tabindex], ol button` becomes no extra tab stop |
| `items/sort/Result.test.tsx:237` | R6-S3 | "apple" marked alone; second run no mark |
| `items/sort/Result.test.tsx:268` | R6-S4 | the moved-word steps by word |
| `items/sort/Result.test.tsx:332` (347-372) | R6-S6 | marks by the answer's order; second item and empty runs none |
| `items/sort/Result.test.tsx:389` (426-456) | R6-S7 | no mark; after the new send four marks |
| `items/translateMarks.test.tsx:335` | web-translate/R1-S8 | picture-labels cases stay under R1-S8. The matching, sort and reorder cases check the teacher's component: same strings, retitled to the teacher rows' scenarios (web-item-matching/R6-S8, web-item-sort/R6-S9, web-item-reorder/R6-S8). New cases on the `View` with `checked` under R1-S27 (and its R1-S9 clause) expect marked texts: the right answers that S27 offers, plus the hint and column titles of R1-S7; no string inside a button (`cat`, a sent match, `pear`) is offered |
| `items/registry.test.tsx:72` | web-content-items/R7-S8 | adds the `checked` and `marksInView` type assertions |
| `ui/ResultRows.test.tsx` (R7-S4, second test) | containment expression | `/container-type\|container-name\|container:\|@container\|@media/` |

Checked, no change:

| Files | Reason |
|---|---|
| `items/{matching,reorder,sort}/AnswerResult.test.tsx`, `ui/AnswerResultItem.test.tsx` | the teacher's component stays; they carry the row checks (texts, hidden word, literal text, malformed data) |
| `items/reorder/Result.test.tsx:444` (R6-S8), `pages/StudentResultsPage*.test.tsx`, `pages/TeacherHomeworkReviewPage.test.tsx`, `e2e/studentResults*.spec.ts`, `e2e/homeworkReview.spec.ts` | teacher pages |
| `items/{matching,reorder,sort}` `Marks`, `Answer`, `ControlledView`, `StudentPage`, `entry`, `registered`, `Preview`, `LessonPreview` tests | no stored result, or no assertion on rows or on unmarked items after a result; `matching/Marks.test.tsx` R5-S5 asserts, after a stored result, only that items are enabled and that a pressed one reads pressed |
| `pages/StudentLessonPage.test.tsx` R6-S2 (`:4607`) | its rows run uses a stub type `Rows`, which still shows rows; it must stay. `R7-S3` and the other tests use gap fill or stubs |
| `pages/StudentLivePage.test.tsx`, `pages/StudentHomeworkDoPage.test.tsx`, `ui/AnswerFrame.test.tsx`, `ruPages.test.tsx`, `ui/TranslateProvider.test.tsx` | no result of these three types (matching appears only unchecked) |
| `e2e/studentLesson.spec.ts:1990`, `:2831` (`form ol`) | gap-fill items |
| `e2e/russianFit.spec.ts`, `translate.spec.ts`, `liveLesson.spec.ts`, `studentHomework*.spec.ts`, `answerButton.spec.ts`, `practice.spec.ts` | no checked matching, reorder or sort result |
| `e2e/itemMatching.spec.ts`, `itemReorder.spec.ts`, `itemSort.spec.ts`, `items*.spec.ts`, `lessonPreview.spec.ts` | view, editor and preview; no result read |
| `li > button`, `li button`, `p > span` locators of the three answer specs | each button stays a direct child of its `li`; the hidden word is not a child of a `p` |

### New e2e tests for the dimming

jsdom applies no CSS module opacity, so the dimming clauses are proven in the browser, against a stored wrong answer with the `PUT` held after "Check". "Not dimmed" means computed `opacity` `1` on the element and on every ancestor up to the form.

| Test (title) | File | Asserts |
|---|---|---|
| `[web-item-matching/R6-S11] A held send dims the marked buttons and not the right answers` | `itemMatchingAnswer.spec.ts` | each marked left button has `opacity` `--opacity-disabled`; each "Right answer" line is not dimmed |
| `[web-item-reorder/R6-S12] A held send dims the units and not the marked box or the right order` | `itemReorderAnswer.spec.ts` | each unit button has `--opacity-disabled`; the marked box, its icon and the right order are not dimmed |
| `[web-item-sort/R6-S12] A held send dims the marked words and not the right column lines` | `itemSortAnswer.spec.ts` | each marked word button has `--opacity-disabled`; each "Right answer" line is not dimmed |

### Open pull requests

PR #1212 edits `e2e/itemReorder.spec.ts`, `itemSort.spec.ts`, `studentSetup.ts` and `en/ru.json`: this change edits none of them. #1209 and #1214 share no requirement.

## UI design

### Screens touched

The student lesson, live and homework pages: one answer frame, for matching, reorder and sort. The teacher's results page, homework review, lesson preview and editor preview are unchanged.

### Layout (desktop and 360 px)

No new column or container. The rows block under the result line is gone.

- Matching: `[number] text … icon` in the left button; "Right answer: x" under it, inset as a unit message. Two lists from 28rem of the View, stacked below.
- Reorder: the box holds the line and, at its top end, the icon; the right order under the box and hint.
- Sort: the icon after the word inside its button; "Right answer: title" under the button, inside the column. Words on one line are top-aligned, and no button grows to a neighbour's height or a line's width.
- At 360 and 320 px the same order; long words, titles and Russian lines wrap; no horizontal scroll.

### States per screen

| State | Look |
|---|---|
| Empty, not checked | as today without rows; no marks |
| Success, all right | every unit marked correct, no right answer, no "Check", result line "Correct" |
| Mixed or wrong | each unit marked; wrong ones with the right answer |
| Unit changed after a check | that unit plain, right answer gone, no reserved space; "Result of your previous answer" |
| Unit error (check or 400) | the error look and message only |
| Loading (send in flight) | the View disabled, marks of unchanged units stay |
| Error (banner) | as today plus the marks of unchanged units |
| Disabled (locked homework, ended live session) | marked buttons dimmed whole; the reorder box border and icon and the right-answer lines not dimmed |
| Held (answers failed to load) | disabled; no answer, so no mark |
| Held-back marks, partial result, `itemChanged`, removed answer, misaligned data | no marks |
| Teacher pages | rows as today; previews no marks |

### Copy

No new key. Hidden words `studentLesson.result.correct` / `wrong` ("Correct" / «Верно», "Not correct" / «Неверно»). Right answers: `items.matching.result.rightAnswer`, `items.reorder.result.rightAnswer`, `items.sort.result.rightAnswer`.

### a11y

Focus order and keyboard are unchanged: a mark adds no tab stop and no key handler. Icons are `aria-hidden`. Names are unchanged. `aria-describedby` names the hidden word and, when wrong, the right answer: on the left item button, the sort word button and the reorder `role="group"` box. No `aria-invalid`, no `role="alert"`, no live region; the frame's region says the result word once. The hidden word and "Right answer" carry the UI language as `lang`, the answers the content `lang`. Some screen readers do not read a group's description: the text is in reading order (live check).

### Components and tokens

Reused: `ui/UnitMark.tsx` (`MarkIcon`, `MarkDescription`), `items/resultUnits.ts`, `Translatable`, `PlainText`, `UnitMessages`. Changed: the CSS modules of the three types. Tokens, all existing: `--color-success-background`, `--color-success-text`, `--color-danger-background`, `--color-danger-text`, `--color-text-muted`, `--text-base`, `--border-width`, `--border-width-strong`, `--space-adjacent`, `--space-inline`, `--space-group`, `--icon-size-small`, `--radius`, `--opacity-disabled`. New: none.

### Visual plan

Hierarchy on every screen: the student's own answer first; status (border, fill, icon) second; right answer third (`--text-base`, `--color-text-muted`); then "Check", result word.

**Matching**
- Marked left button: `[number] text … icon`; strong status border, subtle fill; text does not move. Right buttons and badges as before.
- Wrong: "Right answer: x" under the button, inset as a unit message; next item `--space-group` below, as the error case.
- Two lists from 28rem of the View, stacked below; at 360 px text wraps, icon stays at the button's end, on the first line.
- Correct all: every left item marked, no right answer. Density: the rows block goes.

**Reorder**
- Marked box: strong status border and subtle fill; unit buttons keep surface and control border; icon at the top end of the box, never wrapping to a line of its own.
- Wrong: under box and hint "Right answer: …" (words joined by space, letters by none, sentences each on a line).
- Several exercises: each box on its own; caption "Exercise n" as before. Empty bank height and "Start again" unchanged.
- 360 px: units wrap inside the narrower line; long unit wraps anywhere; no horizontal scroll.

**Sort**
- Marked placed word: strong status border, subtle fill, icon after the text inside the button.
- Wrong: "Right answer: title" under its button, wraps within the column; a long title must not widen the column.
- Start alignment in a column's word list and in a wrong word's item: a correct word beside a wrong one keeps its height, the wrong button keeps its content width.
- Correct words add only the icon. Bank, column boxes, counts, "Put here" unchanged.
- 360 px: columns stacked; a word with its line stays inside the column.

**States (all three)**

| State | Look |
|---|---|
| Not checked, held-back marks, partial, `itemChanged`, misaligned data | as today without rows; no marks |
| Unit changed after a check | that unit plain, right answer gone, no reserved space; "Result of your previous answer" |
| Unit error (check or 400) | error look and message only |
| Send in flight | View disabled, marks of unchanged units stay |
| Locked / held, ended live session | disabled; marked buttons dimmed whole; right-answer lines not dimmed |
| Teacher pages | rows as today; previews no marks |

### Live-check items

Student `/student/courses/:c/lessons/:l`, account student (and homework `/student/homework/:id` for the locked state); none of these is a shot because of width, locale or assistive technology.

- Matching, reorder (words, sentences, letters), sort, right and wrong, at 360 and 320 px, `en` and `ru`, with 100-letter values with and without spaces, 100-letter column title; 200% zoom.
- `ru` UI with `en` content and the reverse: «Правильный ответ: …», `lang` of the answer.
- Keyboard: after "Check" focus on the button or result line; pressing a marked item undoes and focus behaves as R3 says.
- VoiceOver (macOS, iOS): marked left item, sort word, reorder box: name, description, group description read or not.
- Forced colours: status readable by icon and border. Safari: hover keeps the status border.
- Locked homework item with marks: dimmed but readable. Item with attempts left: no marks.
- Translate on a right answer under a unit (mouse and touch), and drag-selecting it does not press the button above.
- Teacher `/teacher/courses/:c/students/:s/lessons/:l` and homework review: rows unchanged.
- `/student/live`, student: matching, reorder, sort checked during a running session, then the session ends (marks dimmed but readable). Not a shot: needs a live session, same component as the lesson page.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- `design-code.md#Direction`: "Status is never colour alone: success, neutral and danger always carry an icon and a word."
- `design-code.md#Colour`: "The accent is for actions and place, never for status. Success is green and danger is red".
- `design-code.md#Tokens/Colour`: `--color-success-background` / `-text` "success"; `--color-danger-background` / `-text` "danger badge, banner, error text and error border".
- `design-code.md#States`: "an input gets a `--border-width-strong` `--color-danger-text` border (padding reduced by one border width so the text does not move)".
- `design-code.md#States`: "`:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset` … `outline: none` is never used."
- `design-code.md#States`: "Hover is applied only under `@media (hover: hover)`".
- `design-code.md#Space and shape`: "`--space-adjacent` inside a thing"; "Parents lay children out with `gap`; components do not carry outer margins."; "Disabled = `--opacity-disabled`, `cursor: not-allowed` and the native `disabled` attribute".
- `design-code.md#Buttons, icons and tooltips/Icons`: "`right`, `wrong`, `clock` are answer results"; "Decorative icons carry `aria-hidden="true"` and `focusable="false"`".
- `design-code.md#Components/Lesson and homework (student)`: "Result lines are icon + word: right (success), not quite (danger), waiting for the teacher (neutral)."
- `design-code.md#Type`: "student content is never small."
- `design-code.md#Layout and screens`: "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping … not by truncating."
- `design-code.md#Accessibility`: "Content blocks in a lesson carry the course's `lang`; the UI carries the UI language"; focus never goes to `<body>`.
- `project-rules.md#Base rules`: tokens only; "Buttons never touch fields, cards or each other."; C3 (no new token unless none fits), C7 (no key handlers on a `<button>`), C16 (icons from `src/ui/`).
- `accessibility.md#Color contrast (1.4.3, 1.4.11)`: "Don't rely on color alone"; "UI components and graphics (borders, focus indicators, icons) | 3:1".
- `checklist.md#Animation`: "Never `transition: all`"; `#Content Handling`: long content wraps, flex children need `min-width: 0`.
- `refactoring-ui.md#1. Visual hierarchy`: de-emphasise secondary content with `--color-text-muted`.
- `visual-criteria.md#6. Density`: "Does the screen show only what the task needs, with nothing that could be removed?"
- `frontend-design-principles.md#Design principles`: "Visual structure is information."

### Shot list (desktop 1280x800)

| # | Shot | Reason |
|---|---|---|
| 1 | full: matching, mixed | two lists with marks and right matches |
| 2 | full: reorder, words, two exercises, one right one wrong | box marks and right order |
| 3 | full: sort, mixed, two columns | word marks and right column lines |
| 4 | crop: reorder sentences, wrong | multi-line right order |
| 5 | crop: sort word with a long title | wrapping inside the column |
| 6 | crop: locked matching item with marks | dimmed marks |
| 7 | crop: one item after a change | the mark gone, previous-answer line |
| 8 | crop: reorder letters, marked box, keyboard focus on a unit in it | icon beside letter tiles; focus ring inside a marked box |
| 9 | crop: sort, one column named by a stubbed 400, the other marked | a unit error beside marks |
| 10 | crop: locked reorder exercise with a wrong mark | dimmed units; box border, icon and right order not dimmed |
| 14 | crop: locked sort item with marks (homework) | marked words dimmed, right column lines not |
| 11-13 | "before" crops of the three result blocks (from `main`) | the look changes: rows to marks |

## Risks / Trade-offs

- [Older content under newer marks on the lesson and live pages] → accepted (Q-A), follow-up on #1051; a reload corrects it.
- [Reorder does not say which unit is wrong] → the right order stands under the box (3).
- [Sent values inside buttons offer no Translate any more] → the right answers do (9).
- [A locked item dims marked buttons] → the right-answer lines are not dimmed (7).
- [A sort word put back behind another restores every mark while "previous answer" stays] → the frame compares the order, the mark compares the column (O2); accepted, in web-item-sort/R6-S4.
- [A marked word or unit line is wider by the icon and rows rewrap] → accepted: buttons are content-sized and wrap, the text inset of a button stays the same, but a unit or word can go to the next line at a check and the reorder box can get one row taller. No width is reserved before a check, so an unchecked item looks as today.
- [A wrong mark and a validation error both use a strong danger border] → fill, icon, message and `aria-invalid` differ.

## Proposed design-code.md text (not applied)

None new. The "marked in place" paragraph proposed by part 1 covers these three types; it is not applied either.
