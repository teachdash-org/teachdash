# Design: the list of terms (ui-term-list)

## Context

The backend (#1290, on main) stores a `wordlist` item of a course without a target language with no `translationLanguage` and definitions up to 500, and saves its rows as terms (`item-wordlist` R1, R4; `vocabulary` R12). The web hides the type there (`needsTargetLanguage`), the Editor and the View do not know the course, and no auto-growing textarea exists. See proposal.md for the decisions (D1-D25).

## Goals / Non-Goals

**Goals:** one item type and one editor with two sets of texts; no change for a course with a target language; no remount when the course answer arrives.

**Non-Goals:** as proposal.md "Out of scope". No backend, API, migration, dependency or token.

## Decisions

1. **One provider for the fact and the types (D1, D20).** A helper in `items/wordlist/` gives both: the item types with the `wordlist` entry mapped to a term entry (`{...wordlistEntry, names, needsTargetLanguage: false, draftPayload}`; its names are not the catalogue's, the exception `web-content-items` R12 names, D10b), and a context value the Editor and the View read (decision 3). `LessonPage` (which also reads the types itself), `StudentLessonPage`, `StudentLivePage`, `LessonPreviewPage` and `LiveTeacherPage` use it. Homework excludes material items and the import page offers no word list: nothing there. Rejected: a new context read by picker, rows, headings and dialogs (more places to forget); deriving the case from the payload (a new draft and a stored list with a language look alike).
2. **Same component identity (D15).** `Editor` and `View` of the term entry are the very same components. The provider is always rendered at the same place and changes only its values. The mapped list and entry are stable (module constant or memo), else every render remounts the Editor. The Editor keeps its rows, but the word list's translation `<input>` becomes a `TextArea`, so React drops that node and focus would fall to the body (D24). One kind of row is not remounted (D25): while the course is unknown, a row whose translation holds a line break when the Editor makes or re-derives it gets a mark (kept with the row, never sent) and stands in the `TextArea` from the start, so no break is dropped by an `<input>` and the answer, of either kind, leaves that node, its focus and its selection alone. Rows without a break change as before. On the render that turns it into the term case, while the old nodes are still in the document, the Editor notes which of its own controls has the focus: for a row's translation input the row and the selection start and end, for the "Translation language" field (the select, or the "Try again" of its failed list) only the fact. In a layout effect after that change it focuses the same row's definition field and sets that selection, or focuses the first row's term field. It moves no other focus. A word list's field is otherwise an `<input>`; in a course already known to have a target language it always is.
3. **What the Editor and the View learn about the course.** One of three values: unknown (loading, a failed request, a course list without the course; also with no provider), a target language, no target language. Only the last changes types, texts, limits, `lang`, `data-lines` and the View; unknown differs from a target language only in the row mark of decision 2. Every page passes the course's target language (undefined while unknown). The course counts as one without a language only on an answer that holds it and has no target language. On the student's pages the answer must be of the current `courseId` (`useStudentLesson` keeps the previous course until the new one answers). On the lesson page a failed re-read after such an answer keeps it (decision 4).
4. **A known answer holds on the lesson page (D14, D22).** `LessonPage` keeps the fact (a target language or none) and the content language together from a fulfilled answer of the current course and resets neither on a failed re-read, so `lang` of the rows, fields and views does not fall back to the UI language. Reachable with an open editor at 80rem and wider when only the lessons request had failed: the editor pane stands beside "Try again" (R4-S11). The preview and live pages are not reworked: after a failed re-read they show the list as in an unknown course, read-only.
5. **Payload (D8, D17, D23).** One rule, on the payload the Editor was given (the draft): while it has no `translationLanguage` key and no language was chosen, the Editor emits `{words}`, in the word list case too; a payload that has the key is emitted as today by the word list Editor (a new word draft has `''`). The term Editor emits the key only when that payload has a non-empty string there, unchanged, and never `''` or `null`; a language chosen while the course was unknown is such a string (R4-S12). Nothing is emitted on mount, as today. In a course with a target language every payload has the key, so its "Choose the translation language." (the backend's 400 at Save) is as before; the backend answers a missing and a blank language alike (`REQUIRED`). A 400 at `payload.translationLanguage` marks no control in the term Editor, so the footer banner of `web-content-items` R7-S13 shows.
6. **Limits and messages (D6, D19, D25).** Definition 500, counter from 400; term as a word (100, from 80). `wordlistMessages` takes the case and picks the keys and the limit. A course not known to have no target language keeps 200 and 160, also in a row that stands in the growing field.
7. **Growing field (D4).** `ui/TextArea` gets `autoGrow`: `field-sizing: content` under `@supports`, `rows={3}` with the vertical resize where the browser does not know it, no maximum height, no JavaScript.
8. **Language and line breaks (D16, D18, D21).** A definition, in the field and in the view, has `lang` of the language in the payload or content when there is one, else the course's content language. The stored language is never shown as text. The View of a term list puts the attribute `data-lines` on the definition's element, and `white-space: pre-line` is set by a selector on that attribute only, never on the class a translation shares. Vitest sees the attribute (present on a term list, absent on a word list and in an unknown course) and the full text; the CSS itself and any clipping (ellipsis, clamp, fixed height with hidden overflow) only a browser sees: R4-S14, the shot `student-filled` and the live-check items.
9. **Keys.** New names under `items.types.termList`, never inside `items.types.wordlist` (R1-S1 holds its three values); texts under `items.wordlist.terms`, each block added next to its section, nothing reordered.

## Flyway migrations

None.

## Risks / Trade-offs

- A student adds terms and finds nothing in the dictionary until #1292 (D11); at the cap "Delete words you no longer need" cannot free terms there. Accepted: #1292 is the next issue of this lane.
- #1280 merged later could prefill a language in a new term list: it would be stored and nobody would see it. The PR block names the rule (D12).
- In a course known to have a target language a stored translation with a line break still loses it when that row is edited, as on main (not filed).
- A textarea turns a stored `\r\n` into `\n` in the field the teacher edits; an untouched row is sent as stored.
- The e2e specs are written but not run in this change, so before the merge only the shots and the live check prove that line breaks show and nothing of a definition is cut (D21).
- A browser without `field-sizing` shows three rows with a scroll for a long definition; nothing is cut.

## UI design

### Screens touched

Lesson editor (picker, outline row, editor, "How students see it", delete and move dialogs), lesson preview page, teacher live page, student lesson page, student live page. All only in a course known to have no target language.

### Layout (desktop and 360 px)

Editor and view alike: from a container width of 30rem the term takes `minmax(0,1fr)`, the definition `minmax(0,2fr)`, the action `auto`; below it they stack. No sideways scroll at 360 px.

```
Editor, from 30rem                          Editor, below 30rem
Title (optional) [______________________]   Title (optional) [__________]
Terms                                       Terms
Up to 50 terms. A term is ...               Term 1      [____________]
Term          Definition                    Definition 1[____________]
[_________]   [______________________] x                [____________]
              [______________________]                              x
                  Characters: 420 of 500    ----------------------------
+ Add term    Terms: 1 of 50                + Add term   Terms: 1 of 50

Student view, from 30rem
                                                              [Add all]
Force        A push or a pull that changes                     + Add
             the motion of a body.
             Unit: newton.
```

### States per screen

| Screen | Empty | Loading | Error | Disabled | Success |
|---|---|---|---|---|---|
| Editor | draft: one empty row | as today | field errors, list error with banner, counter over 500 | "Remove term" with one row, "Add term" with 50 | footer "Saved" |
| Student view | `items.editor.preview.empty` | "Adding…" | failed (terms text), full, changed with "Reload" | other add buttons while one runs | badge "In your dictionary", result line |
| Preview, "How students see it", live | `items.editor.preview.empty`; draft: "Appears here after you save the item." | as today | as today | none | the list, no actions |

A course not known to have no target language looks as today in every state, except that in an unknown course a translation with a line break stands in the growing field (D25).

### Copy (i18n keys and text)

In Russian copy a one-letter word is followed by U+00A0 (as «в словарь» below).

| Key | en | ru |
|---|---|---|
| `items.types.termList.short` | Terms | Термины |
| `items.types.termList.full` | Term list | Список терминов |
| `items.types.termList.description` | Terms with definitions the student can add to the dictionary. | Термины с определениями, которые ученик может добавить в словарь. |
| `items.wordlist.terms.rows` | Terms | Термины |
| `items.wordlist.terms.hint` | Up to {{words}} terms. A term is up to {{word}} characters, a definition up to {{translation}}. | До {{words}} терминов. Термин — до {{word}} символов, определение — до {{translation}}. |
| `items.wordlist.terms.term` / `.definition` | Term / Definition | Термин / Определение |
| `items.wordlist.terms.termN` / `.definitionN` | Term {{n}} / Definition {{n}} | Термин {{n}} / Определение {{n}} |
| `items.wordlist.terms.remove` / `.removeN` | Remove term / Remove term {{n}} | Удалить термин / Удалить термин {{n}} |
| `items.wordlist.terms.add` / `.count` | Add term / Terms: {{n}} of {{max}} | Добавить термин / Терминов: {{n}} из {{max}} |
| `items.wordlist.terms.errors.termRequired` / `.termTooLong` | Enter the term. / The term is longer than {{max}} characters. Shorten it. | Введите термин. / Термин длиннее {{max}} символов. Сократите его. |
| `items.wordlist.terms.errors.definitionRequired` / `.definitionTooLong` | Enter the definition. / The definition is longer than {{max}} characters. Shorten it. | Введите определение. / Определение длиннее {{max}} символов. Сократите его. |
| `items.wordlist.terms.errors.rowsRequired` / `.rowsTooLong` | Add at least one term. / A list holds at most {{max}} terms. Remove some. | Добавьте хотя бы один термин. / В списке не больше {{max}} терминов. Удалите лишние. |
| `items.wordlist.terms.failed` | The terms could not be added. Try again. | Не удалось добавить термины. Попробуйте ещё раз. |

Reused unchanged: `characters`, `view.add`, `addName`, `addAll`, `adding`, `added`, `resultAdded`, `resultSkipped`, `changed`, `errors.VOCABULARY_LIMIT_REACHED`.

### a11y (focus order, keyboard, aria-*)

As the word list without the select: a draft focuses Title; Tab goes Title, term 1, definition 1, "Remove term", ..., "Add term", footer. "Add term" focuses the new term input; a removal focuses the term input that took its place. Enter in the term saves; Enter in the definition makes a line (native, no key handler); Tab leaves the textarea. Errors: `aria-invalid="true"`, `aria-describedby`, focus on the first. A shown counter describes its field. Each term and definition carries its content `lang`. The student's focus rules of R3 are unchanged. When a late answer turns an open word list Editor into the term list's, focus never goes to the body: from a row's translation to the same row's definition with its caret (a row already in the growing field keeps its element, D25), from "Translation language" to term 1, any other focus is not moved (decision 2, D24).

### Components and tokens

Reused: `TextInput`, `TextArea` (new prop `autoGrow`), `Button`, `IconButton`, `StatusBadge`, `StatusMessage`, `ErrorWithRetry`, `FieldError`, `FieldErrors`. No new component and no new token.

### Visual plan per screen and state

No new token.

**Picker, term course.** "Term list" in group "Material", last, `book` icon, description muted `--text-small`. Same place and look as "Word list"; the inline panel at 360 wraps the description.

**Outline row and editor head.** Short name "Terms" / «Термины» in `--type-label-width`; heading "Term list" when untitled. Unchanged layout.

**Editor, filled.** Primary: the terms and definitions. Secondary: legend "Terms" (600), column headings (`--text-small` muted 600). Tertiary: hint, counters, count. The primary button stays the footer "Save"; "Add term" is quiet with `plus`.
Layout: no select, the group follows the Title field. From container 30rem: `minmax(0,1fr) minmax(0,2fr) auto`, heading row, rows top-aligned, "Remove" centred on one control height, `--space-inline` gaps. Below: Term, Definition, Remove stacked, `--space-group`, `--color-divider` between rows.
Definition: field look, padding `--space-inline` `--space-group`, one line at least `--control-height` high (its own padding makes it 41 px), grows with text, vertical resize, never scrolls sideways; counter under it from 400.

**Editor, states.** Draft: one empty row, "Remove term" disabled; 50 rows: "Add term" disabled. Errors: strong danger border, `FieldError` under the field, focus on the first (`design-code.md#States`). Over limit: counter in danger with alert icon.

**Student view.** Primary: the term (600, `--text-reading`); secondary: definition (regular, `--color-text`, line breaks kept); tertiary: quiet "Add". "Add all" secondary button alone at the end of the head line (no translation line).
Layout from 30rem: `1fr 2fr auto`, baseline aligned (a long definition hangs down from a short term); below: stacked term, definition, "Add", divider between rows. `overflow-wrap: anywhere`.
States: adding (busy "Adding…"), "In your dictionary" badge, result line, failed alert with "Try again", full banner, changed with "Reload": all as today.

**Preview page / "How students see it".** Same two columns, no head line, no actions; sunken box in the editor. Empty: `items.editor.preview.empty`; draft: "Appears here after you save the item."

### Live-check items

"Whole" below: every definition reads to its last words, with no ellipsis and no clipped line, and its line breaks show.

- `/teacher/courses/:c/lessons/:l`, teacher, ru, 360: picker entry «Список терминов» and the term editor with a 500-character definition and an unbroken 100-character term (phone width is not shot).
- Same route, teacher, en, 1280: "How students see it", scrolled to below the editor: whole.
- Same route, teacher, en, about 96rem (1536 CSS px; editor and preview side by side, each column about 24rem): the term rows and the preview stack without overflow (other width).
- `/student/courses/:c/lessons/:l`, student, ru, 360 and 320: long definition next to a short term, whole; a 100-character term and a 500-character definition, both without a space: no horizontal scroll, no covered button; all button states (phone, locale).
- `/teacher/courses/:c/lessons/:l/preview`, teacher, ru, 360: the two columns stack, whole (phone).
- `/teacher/live/:sessionId`, teacher, en, 1280 and 360: terms and definitions whole, no add action (a touched screen, not shot).
- `/student/live`, student, en, 360: a term list with the same look and actions, whole (same component, not shot).
- A word list of a course with the target language `en`, `/student/courses/:c/lessons/:l`, student, en, 1280: its columns stay 1:1 and a translation with a line break reads with a space (shared CSS, R2-S6).
- `/teacher/courses/:c/lessons/:l`, teacher, en, in a browser without `field-sizing`, if one is at hand: three-row field that can be resized (not reachable by zshots on Chromium).

### Design rules in play

(valid for this change only; on a conflict `design-code.md` wins)

- "A field is a label (600), the control, an optional hint (`--text-small`, muted) and an error, with `--space-adjacent` between them" (design-code.md#Components/Fields)
- "Input, textarea and select: height `--control-height` (textarea: padding `--space-inline` and `--space-group`, vertical resize)... placeholder muted." (design-code.md#Components/Fields)
- "Error: an input gets a `--border-width-strong` `--color-danger-text` border..., an alert icon... and the message below it...; `aria-invalid="true"` and `aria-describedby`." (design-code.md#States)
- "Loading...: the button is disabled, its label becomes the progressive form..., and its width does not change" (design-code.md#States)
- "`:focus-visible` shows a `--border-width-strong` outline... `outline: none` is never used." (design-code.md#States)
- "Primary: accent fill...; one primary per group... Create and page-level quiet actions are icon + word" (design-code.md#Buttons, icons and tooltips/Button roles)
- "At 360 px, use an icon-only button only for close, chevrons, ... and 'Remove option ×' when the option's text sits next to it." (design-code.md#Buttons, icons and tooltips/Tooltips and icon-only buttons)
- "Never below `--text-small`... student content is never small." "Student reading text...: `--text-reading` with `--line-height-reading`." (design-code.md#Type)
- "Parents lay children out with `gap`; components do not carry outer margins." (design-code.md#Space and shape)
- "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping... not by truncating." "At 360 every page fits without horizontal scroll" (design-code.md#Layout and screens)
- "Content blocks in a lesson carry the course's `lang`; the UI carries the UI language" (design-code.md#Accessibility)
- "Native elements first... Never add key handlers to a `<button>`" (project-rules.md C7)
- "All colours, fonts, sizes, spacing, radii and shadows are tokens"; ".ts and .tsx files have no inline styles"; "pages ... import no CSS and set no `className`" (project-rules.md#Base rules)
- "Copy is neutral, in the second person, with no apologies. A message says what happened and how to fix it." (project-rules.md C10)
- "Match input width to the expected content" (refactoring-ui-patterns.md#Input sizing)
- "Don't truncate: body text, important information..." (refactoring-ui-patterns.md#Text wrapping and truncation)
- "Flex children need `min-width: 0`"; "User-generated content: anticipate short, average, and very long inputs" (checklist.md#Content Handling)
- "The words of an interface are its signposts; consistency is how people learn their way around." (frontend-design-copy.md#Writing in the interface)

### Shot list

Desktop 1280x800, by `.agents/zshots.md`; `before/` is taken before the first production change.

1. Picker, term course: `picker-term-list`, crop of the "Material" group; `picker-before`, the same crop in `before/`.
2. Outline row and editor head: no shot: in the full shot `editor-filled`.
3. Editor, filled: `editor-filled`, full, teacher, en: three terms, one definition of 500 characters with a line break.
4. Editor, draft: no shot: component test (R4-S1).
5. Editor, 50 rows: no shot: component test (R4-S2).
6. Editor, field errors and over limit: `editor-errors`, crop: term required, definition over 500 with counter.
7. Student view, filled: `student-filled`, full, student, en: the same list with "Add all"; the long definition whole with its line break, one other definition holding `**b**` markup.
8. Student view, adding: no shot: busy button unchanged (R3-S3).
9. Student view, added badge and result line: `student-added`, crop after "Add all" with one skipped.
10. Student view, failed alert: no shot: unchanged component, text in a component test (R4-S8).
11. Student view, full banner: no shot: unchanged (`Add.test.tsx`).
12. Student view, changed with "Reload": no shot: unchanged (`Add.test.tsx`).
13. Preview page, filled: `preview-page`, full, teacher, en: no actions.
14. "How students see it", filled: no shot: same component as `preview-page` (at 1280 the editor pane is 37rem, so it stands below the editor in the scrolling pane).
15. Preview, empty: no shot: unchanged line (R2-S3).
16. Preview, draft: no shot: unchanged line (`web-content-items` R15-S2).
17. Teacher live page, filled: no shot: same View as `preview-page` (R4-S9, live check).
18. Editor, course unknown, a translation with a line break: no shot: the growing field of `editor-filled`, measured at 1280 and 360 (live check).

No shot of 360 px and ru (live check, e2e) or of hover and focus (shared components unchanged).

## Text for design-code.md (PR block, not edited)

- In "Components", "Fields", after "Input, textarea and select: height ... placeholder muted.": "A textarea may grow with its text (`field-sizing: content`, one line when empty, no maximum height; three rows where the browser does not know it); the vertical resize stays."
- In "Copy and languages", the item type catalogue: after "Photo answer / Photo." add "Word list / Vocab; in a course without a target language the same type is Term list / Terms." and after "Ответ фотографией / Фото." add "Список слов / Лексика; в курсе без изучаемого языка — Список терминов / Термины."

## Decisions to check

Engineer must look:

- D10, D10a and D10b: scope beyond the issue. `web-content-items` R12 gets an exception: the term entry's names are not the catalogue's. `web-content-items` R2 (R2-S2, R2-S19, R2-S20) and R7 (R7-S1) change, since they list the picker of a course with no target language; R7's text is shortened.
- D11: terms a student adds are not visible in the dictionary until #1292.

Routine (decided on the engineer's delegation):

- D2 "Term list" everywhere in such a course.
- D3 columns 1fr and 2fr from 30rem, stacked below.
- D4 the definition grows with its text; D5 Enter is allowed there and the student sees the line breaks.
- D6 counter from 400 of 500.
- D7 "Add" and "Add all" unchanged, a "failed" text for terms, the shared "dictionary is full" text.
- D23 the word list editor adds no empty language to a payload that has none; D22 the content language is kept with the known answer, on the lesson page only; D21 `data-lines` marks a term definition.
- D8 and D17 a stored language is kept, unseen; its 400 shows as the footer banner.
- D9 a term saved before is known only after "Add".
- D14, D15, D19 a course not known stays a word list; any known answer, with or without a target language, holds on the lesson page; a late answer changes the look without a remount.
- D24 when a late answer swaps the translation input for the definition field, focus and caret follow to the same row, from the removed select to term 1; word lists get no textarea, except as D25 says.
- D25, D25a while the course is unknown, a row whose translation holds a line break stands in the growing field and stays there, so no edit drops the break; a course known to have a target language is as today.
- D16 `lang` of a definition; D18 line breaks only in a term list; D20 one provider.
- D12, for #1280: its rule "start with the instruction language" must leave out courses without a target language; #1280 is not touched.
- The two texts for `design-code.md` above.
