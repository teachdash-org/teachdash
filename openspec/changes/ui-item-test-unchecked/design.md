# Design: a multiple-choice item with no right answers

## Context

`item-test` R5 (#1066) is done. The `test` Editor emits `{questions}` only, so a save drops `unchecked`. `teacherChecked` is a per-type flag, and `TestAnswerResult` renders nothing when `marks` is null.

## Goals / Non-Goals

Goals: `web-item-test` R7 and R8. Non-goals: the importer (#1233), check-on-leaving (#1261), any backend change.

## Decisions

No Flyway migration and no new dependency. No change for other item types: each new registry member is optional.

1. **The flag in the editor.** `items/test/Editor.tsx` reads `payload.unchecked === true` directly (no state of its own) and emits `{questions, unchecked}` on every change. Turning on emits every `correct` false. While on it draws no marks, headings, "Clear correct option" or `noCorrect` line, and `describedBy` of the question group returns nothing. Turning on also empties `kept` and `status`, so no "kept" line or status returns after off. `multiple` is never touched. `testErrors` asks for no correct option today, so the check does not change.
2. **Send on every save, compare absent as false (D7).** One optional registry member `normalisePayload?: (payload) => P`; the test entry returns an object payload with `unchecked: payload.unchecked === true`. `pages/useItemDraft.ts` takes a reader of an item's payload (built in `pages/LessonPage.tsx` from the item's entry) and applies it wherever an item enters the draft state: `fromItem`, `resolve`, `saved`, `rebase`, `adopt`. So base and draft both hold the boolean, the dirty check needs no change and `onSave` sends it, a title-only save too. `draftPayload` includes `unchecked: false`. It returns the same output object for the same input object (the input itself when `unchecked` is already a boolean, else one cached in a `WeakMap`): `resolve` calls `fromItem` on each render with no stored edit, and a new object would reschedule `ItemPreview` every time. The import region draft (`pages/useRegionDraft.ts`) is not normalised (D14): the shared Editor shows the checkbox there, and an unedited create has no key, which the backend reads as false.
3. **Attempts controls (D2, D15).** One optional registry member `attemptsApply?: (payload) => boolean`; the test entry returns `payload?.unchecked !== true`. `pages/LessonPage.tsx` asks it for the draft payload and for the listed item's payload and gives `pages/useItemSettings.ts` two booleans: `hidden` (either says no) and `stored` (the listed item says no). While `hidden`, `changed.maxAttempts` is false, whatever the field holds or an unknown outcome left, so the field is not unsaved and `onSettingsSave` does not send it (both read `changed`; nothing else changes there). While `stored`, the field follows the listed `maxAttempts` (base and typed, no `sent` or `unknown` mark), returning the same state object when it already does. `hidden` reaches `ui/EditorPane.tsx` in the settings view: the settings form gets `autoChecked && !hidden` (which also picks the "Hint" heading and "Save hint"), and so does the preview's `HintPreview`. While `hidden` the message of a failed limit save is dropped and not announced, and it does not return with the select; the hint's message is as today.
4. **The confirm and the typed limit (D5, D8).** The limit reaches the test Editor through a React context in `items/attemptLimit.ts` (`{ set: boolean; clear: () => void } | undefined`, default `undefined`), not through `EditorProps`, whose exact shape `web-content-items` R7-S8 fixes (D16). `ui/EditorPane.tsx` provides it around the type's Editor from `view.settings` (`set`: the stored or the typed limit is not null; `clear`: `onMaxAttempts(storedMaxAttempts)`); only the test Editor reads it. A draft and the import region have none. The dialog is `items/rowList/RemoveRowDialog.tsx`, with the checkbox node as `opener` and `fallbackFocus` (Safari does not focus a clicked checkbox). The Editor is not locked while a settings save runs; decision 3 covers a `PUT` that answers after the reset.
5. **The button label (D10).** `teacherChecked?: true | ((content) => boolean)`; `ui/AnswerFrame.tsx` resolves it once and uses it for both labels; the test entry returns `content?.unchecked === true`.
6. **Teacher rows (D6).** `TestAnswerResult`: `marks === null` and `acceptedAnswers === null` with an `answer` array of the content's length draws unmarked rows labelled "Answer per question"; every other input keeps today's rule. `ui/ResultRows.tsx`: `mark` becomes optional; without it the mark slot is empty (text stays aligned) and there is no hidden word.

Rejected: a new switch component (C7); omitting the key when off (the issue); normalising in `onSave` and in the dirty check separately (two places); normalising in `jsonEqual` (changes every type); an optional `attemptLimit` in `EditorProps` (changes the THEN of `web-content-items` R7-S8 and the contract of every type); a flag in `TestContent` from `project` (the frame reads the raw content); a separate teacher component for unchecked rows.

## Existing tests this change edits

Only expected values change; no assertion is dropped.

- `items/test/Editor.test.tsx`: emitted payloads gain `unchecked: false` (R1-S5 and the other exact comparisons).
- `items/test/entry.test.tsx` (R1-S1): `draftPayload` gains `unchecked: false`.
- `frontend/e2e/itemTest.spec.ts` (R1-S14): the `POST` body gains `unchecked: false`.
- `items/test/Editor.test.tsx`, setup only: its stub `test` entry takes the real `normalisePayload` (D17); R2-S11 gains the run `payload.unchecked`.
- `items/registry.test.tsx` (`web-content-items` R7-S8) is not edited: `EditorProps` keeps its shape (D16).
- `web-content-items` R25-S1 and R32 tests keep passing: their test items are not unchecked.
- Any further exact body or payload of a test item found by grep in `frontend/src` and `frontend/e2e`.

## Risks / Trade-offs

- A limit hidden by the draft only keeps its field state: if the stored limit moved meanwhile (a held `PUT`), turning the checkbox off before a Save shows the reset value as unsaved. It is visible then (R7-S18).
- A student page opened before the switch reads "Check" until reload. Harmless (live check).
- #596 and #1261 touch `ui/AnswerFrame.tsx`: merge conflicts are likely.

## UI design

### Screens touched

Lesson page editor of a test item (teacher) with its settings form and preview; student lesson and live lesson (button label); teacher results page, homework review and live answers panel (rows). No new route.

### Layout (desktop and 360 px)

Editor order: Title, checkbox "No right answers" with its muted description, "Questions" group, footer. Same at 360 CSS px; text wraps. While on, an option row is input and Remove (a two-column grid), the inputs on the question text's edge. The dialog is `--dialog-width`, anchored top, buttons stacked when narrow. Teacher rows are the stacked rows in one column.

```
Title [______________________]
[x] No right answers
    Students choose options and you check their answers. ...
Questions
Question 1                         Up  Down  Remove question
[question text                                            ]
[x] Several options can be chosen
[option text                                         ] [x]
[option text                                         ] [x]
+ Add option                                 Options: 2 of 10
```

### States per screen

- Editor: off (as today); on; dialog open; saving, errors and disabled as today. No loading or error state of the dialog (no request).
- Student: before send ("Send"); busy ("Sending…"); after ("Waiting for the teacher"); banners, held and locked as today.
- Teacher rows: unmarked rows; after a verdict; unanswered item, loading and errors as today.

### Copy (i18n keys and text)

In `ru` a one-letter word is followed by U+00A0.

| Key | en | ru |
|---|---|---|
| `items.test.unchecked` | No right answers | Без правильных ответов |
| `items.test.uncheckedDescription` | Students choose options and you check their answers. No option is marked as correct. | Ученики выбирают варианты, а вы проверяете ответы. Ни один вариант не отмечается как правильный. |
| `items.test.uncheckedDialog.title` | Turn on “No right answers”? | Включить «Без правильных ответов»? |
| `items.test.uncheckedDialog.body` (en fixed) | The correct marks and the limit of attempts are removed. Students who already answered may then see the results of their checked answers. | Отметки правильных вариантов и ограничение числа попыток будут удалены. Тогда уже ответившие ученики могут увидеть результаты своих проверенных ответов. |
| `items.test.uncheckedDialog.cancel` / `.confirm` | Cancel / Turn on | Отмена / Включить |
| `items.test.hintUnchecked` | Add {{minQuestions}} to {{maxQuestions}} questions. Each has {{minOptions}} to {{maxOptions}} options. A question is up to {{textLength}} characters, an option up to {{optionLength}}. | Добавьте от {{minQuestions}} до {{maxQuestions}} вопросов. В каждом от {{minOptions}} до {{maxOptions}} вариантов. Длина вопроса до {{textLength}} символов, варианта до {{optionLength}}. |
| `items.test.multipleUnchecked` | Several options can be chosen | Можно выбрать несколько вариантов |
| `items.test.result.perQuestionAnswers` | Answer per question | Ответ по каждому вопросу |

Reused: `studentLesson.send` / `.sending`, `studentLesson.result.unchecked`, `items.test.result.yourAnswer` / `.noAnswer`, `items.answering.headingHint` / `.saveHint`.

### A11y (focus order, keyboard, aria-*)

- Editor focus order: Title, checkbox, question text, "Several options can be chosen", option, Remove, and so on. The checkbox is native; its description is tied with `aria-describedby`.
- Dialog: modal, the body its description, first focus "Cancel"; Cancel, Escape, close and "Turn on" return focus to the checkbox.
- Student: the busy button is `aria-busy="true"` with its width kept; the result is announced once by the frame.
- Teacher rows: an ordered list with its `aria-label`; no hidden mark word on an unmarked row.

### Components and tokens

Reused: `ui/Choice`, `ChoiceHint` (`ui/ChoiceGroup.tsx`), `items/rowList/RemoveRowDialog.tsx` (`ui/Dialog`), `ui/ResultRows`, `ui/ResultLine`, `ui/Button`. No new component and no new token. Spacing `--space-adjacent`, `--space-inline`, `--space-block`; text `--color-text`, `--color-text-muted`, `--text-small`.

### Visual plan per screen and state

**Editor, switch off** (look changes by one control)
- Order: Title, checkbox "No right answers" + muted description, "Questions" group as today, footer. Primary stays "Save"; the checkbox is secondary (regular weight), description tertiary.
- `Choice` + `ChoiceHint`, gap `--space-adjacent`, `--space-block` to the group (as the group's own margin). Same at 360; text wraps.

**Editor, switch on**
- Checkbox checked; hint without "mark the correct ones"; each question: text, "Several options can be chosen", option rows (input + Remove, two-column grid, inputs on the question text's edge), "Add option" + counter. No marks, headings, "Clear correct option", `noCorrect` note.
- Under the footer: heading "Hint", textarea, "Save hint" (no select). Preview: View and "Show hint", no attempt line.
- Focus order: Title, checkbox, question text, "Several…", option, Remove, …

**Confirm dialog** (only if a mark or a limit exists)
- `Dialog` `--dialog-width`, anchored top; title, body in `--color-text` (the description), foot "Cancel" (secondary, first focus) then "Turn on" (danger); stacked when narrow.
- Cancel, Escape, close: checkbox stays off, focus on it. Confirm: checkbox on, focus on it. No loading or error state (no request).

**Student, unchecked item** (lesson, live)
- Before send: View as today; button "Send" (primary). Busy: "Sending…", `aria-busy`, width kept, fieldsets dimmed.
- After: clock + "Waiting for the teacher" (neutral), picks checked in the accent look, no marks or right-answer line, "Send" stays, "Answer again" muted. Banners, disabled and 360 as today.
- Homework: unchanged ("Save").

**Teacher rows** (results, homework review, live panel)
- Heading, result line, then per question: question (600), "Your answer: …" or "No answer"; empty mark slot; `--space-group` between rows; then verdict and comment controls (the primary action).
- Verdict set: same rows, result line "Correct"/"Not correct". Unanswered item, loading and errors: as today.

### Live-check items

- `/teacher/courses/:courseId/lessons/:lessonId?item=…`, teacher, ru, 1280 and 360: switch on, description and dialog wrap, footer and tab bar clear focus (locale and width not shot).
- Same route, en: dialog by keyboard only (Space on checkbox, Escape, Tab, Enter); focus returns to the checkbox in Safari (behaviour, not a picture).
- Same route: switch on with a typed unsaved limit, Save, leave: no leave dialog (flow).
- Same route: Discard after confirm restores marks and the select (flow).
- `/student/courses/:courseId/lessons/:lessonId`, student, ru, 360: "Отправить", "Отправка…", waiting line (locale and width).
- `/student/homework/:homeworkId`, student: unchecked item still "Save" (unchanged look).
- `/teacher/courses/:courseId/students/:studentId/lessons/:lessonId` and `.../homework/:homeworkId`, teacher, ru, 360: rows with long option texts wrap (width).
- `/teacher/live/:sessionId`, teacher: rows in the narrow panel after the student sends (same component as the shot).

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- "One accent, petrol `#155770`, used rarely, for actions and place, never for status" (`design-code.md#Direction`).
- "Status is never colour alone: success, neutral and danger always carry an icon and a word." (`design-code.md#Direction`)
- "Danger: `--color-danger-action` fill and on-accent text, only for the destructive confirmation inside a dialog." (`design-code.md#Buttons, icons and tooltips/Button roles`)
- "The safe choice comes first [...] First focus skips the head close button and goes to the first field, or to the safe choice when there are no fields." (`design-code.md#Components/Dialog`)
- "A confirmation's body text is `--color-text` and is the dialog's description (`aria-describedby`)" (`design-code.md#Components/Dialog`)
- "A dialog that closes returns focus to the element that opened it" (`design-code.md#Accessibility`)
- "Loading (a request in flight): the button is disabled, its label becomes the progressive form [...], `aria-busy=\"true\"`, and its width does not change" (`design-code.md#States`)
- "A field is a label (600), the control, an optional hint (`--text-small`, muted) and an error, with `--space-adjacent` between them; fields in a form are `--space-block` apart." (`design-code.md#Components/Fields`)
- "Result lines are icon + word: right (success), not quite (danger), waiting for the teacher (neutral)." (`design-code.md#Components/Lesson and homework (student)`)
- "Never below `--text-small`. [...] student content is never small." (`design-code.md#Type`)
- "Parents lay children out with `gap`; components do not carry outer margins." (`design-code.md#Space and shape`)
- "UI copy is neutral, sentence case, second person, no apologies" (`design-code.md#Copy and languages`)
- "In Russian copy a one-letter word is followed by a non-breaking space (U+00A0)." (`design-code.md#Copy and languages`)
- "Verb forms: action buttons are verbs in the infinitive [...] The exception: «Отмена»" and "Always write ё" (`design-code.md#Copy and languages`)
- "At 360 every page fits without horizontal scroll" and "layouts absorb it with wrapping [...] not by truncating" (`design-code.md#Layout and screens`)
- "Native elements first" (`project-rules.md#C7`); "Tokens only. Reuse an existing token first" (`project-rules.md#C3`).
- "A button says exactly what happens when it is used" and "Name things by what users understand" (`frontend-design-copy.md#Writing in the interface`)
- "Error prevention [...] constraints that prevent invalid input" (`critique-rubric.md#5. Error prevention`)
- "Remove any element that does not earn its place" in substance: "If it is said elsewhere, do not repeat it here." (`visual-passes.md#Distill`)

### Shot list

en, 1280x800.

Full:
1. Editor, saved unchecked item, switch on, with preview and hint form (main new state); two shots, because it does not fit one viewport.
2. Editor, confirm dialog over an item with a mark and a limit.
3. Student lesson after sending: picks, waiting line, "Send".
4. Teacher results page: unchecked item with two answered and one unanswered question.

Crops:
- Editor, switch on, the end of question 1 and question 2 with "Several options can be chosen" checked: "Add option" and "Options: n of 10".
- Editor top with the switch off, and the same crop "before" from main (the one changed look of a checked item).
- Student answer button "Send" before sending (the changed label; no "before": same component).
- Teacher rows after a verdict "Correct" (the rows stay unmarked beside a verdict).
- Teacher rows "before": the same item on main shows the result line only (shows what the rows add).

No shot: student homework (no shot: unchanged, R7-S12); "Sending…" (component test of the frame); homework review and live panel rows (same component as shot 4; live check); preview without attempt line (in shot 1); dialog cancel focus (component test).
