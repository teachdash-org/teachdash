# Design

## Context

See `proposal.md`. The endpoints exist (#591, `vocabulary` R10, R11). Both dictionary pages are `pages/VocabularyScreen.tsx` with `useVocabularyList`, `useVocabularyCourses`, `VocabularyDialogs.tsx` and `api/vocabulary.ts` (`vocabularyApi(base)`).

## Goals / Non-Goals

- Goal: one import dialog for both roles; the browser's counts equal the backend's.
- Non-goal: parsing a line in the browser, a request timeout, keeping pasted text across a session end or browser Back.

## Decisions

### One dialog in the shared screen

`pages/VocabularyImportDialog.tsx`, opened by `VocabularyScreen` for both pages; the role differences in texts and the deactivated hint come from `VocabularyTexts`, the translation language from the courses read. Rejected: two dialogs, which would duplicate the result logic. The header button reuses `canAdd`, `addHint` and `hintId`. The teacher page's `errors` overrides and `inOwnWords` do not apply to the import: it has its own limit text.

### API

`vocabularyApi(base)` gets `importWords({courseId?, text})`: `POST {base}/import`, returning `{added, skipped, rejected}`; of `added` and `skipped` only the number is used. A malformed body throws, as the other reads do.

### Counting and cutting

One pure function, unit-testable:

- lines are `value.split(/\r?\n/)`; a lone CR is not a break;
- a line counts unless it matches `/^\p{White_Space}*$/u` (not `trim()`, which differs on U+0085 and U+FEFF);
- characters are `value.length` (UTF-16 units).

A textarea's `value` has LF breaks only, so it is sent as it is and its line numbers equal the backend's. The dialog keeps the sent string: the rejected lines are `sent.split(/\r?\n/)[line - 1]`, joined with LF into the textarea. The controls are locked while busy, so nothing typed is overwritten.

### Result, errors and focus

- On every 200 with a valid report the list is read again. A 200 that is not a report and a lost answer are failures: no list read; pressing the primary again is safe (duplicates are skipped) and its report reads the list. With `rejected` empty the dialog closes and the page sets the message from the sums of `added` and `skipped` of all the dialog's answers.
- The page-1 change is a new method of `useVocabularyList` (as the past-the-end replace: `ownChange` and `pastEnd`, `replace`, no announcement, `onViewChange` not called, `OWN_QUERY_CHANGE` state). On page 1 it is a plain `reload()`. It works on the current URL, not on that of the submit, so a browser Back during the request keeps its view's `q`; a page announcement still waiting is dropped. Either way one list request is sent.
- The refusal recovery of `AddWordDialog` (404 and 409 `TRANSLATION_NOT_APPLICABLE`) is shared by both dialogs; the import prefixes "Nothing was added." to the 409 text.
- "Try again" is set by an `ApiError` with no status or a status of 500 or more, and cleared at the next submit.
- The pressed button is disabled while busy and focus falls to the body, so it is moved after the answer: to the textarea on a partial result or its field error, to "Course" or "Cancel" after a recovery, else to the primary.
- Only the browser's own count disables "Import". A 400 `text` `TOO_LONG` shows the counter as the field error with "Import" enabled; editing the text brings back the muted counter unless the count itself is over.
- The partial banner is a neutral `StatusMessage`, always rendered in the dialog and emptied at submit, so a repeated result is announced. The over-limit announcement has its own `LiveStatus`, separate from the banner's status region and inside the dialog (content outside a modal dialog is inert). It is written when the browser's count crosses a limit and emptied when the text is back within the limits, so a second crossing is announced again.
- A rejected line is one string (`rejectedLine`: number, reason, quoted line), so `FieldErrors` is used as it is.

### Changes in `ui/`

- `Dialog`: an opt-in prop for full screen below 64rem (full width and height, no radius, `overscroll-behavior: contain`), used only here. Other dialogs are unchanged.
- `TextArea`: `hint` takes a node (the example has `lang` parts) and `spellCheck` can be turned off.
- A map of one sample word per content language of `languages.*`, the word for "apple" (`de` "Apfel", `en` "apple", `es` "manzana", `fr` "pomme", `it` "mela", `pl` "jabłko", `pt` "maçã", `ru` "яблоко", `sr` "јабука", `uk` "яблуко"; Serbian in Cyrillic, the default script of `lang="sr"`). The example is "<target word> — <native word>"; a language missing from the map gives no example.

The textarea and the quoted lines have no `lang`: each line mixes two languages and the browser does not split it. This departs from the issue's decision that words and translations carry their language as `lang`.

### `holdLead` comment

The comment on `holdLead` in `VocabularyScreen.tsx` says the page under the header does not move when the language line comes. It is corrected: that holds at widths where the line fits on one line; at 360 it wraps and the list moves by one line, which is accepted.

No new dependency. No Flyway migration.

## Changed existing tests

Each checks as much as before.

| File | Test | Change |
|---|---|---|
| `pages/VocabularyPage.test.tsx` | [web-vocabulary/R3-S1] | "Import" in the order list |
| `pages/TeacherVocabularyPage.test.tsx` | [web-vocabulary/R5-S1] | "Import" in the order list |
| `pages/TeacherVocabularyPage.test.tsx` | [web-vocabulary/R4-S2] | header text `Smith3Add word` becomes `Smith3ImportAdd word`; the scenario is unchanged |
| `i18n/copyRules.test.ts` | [web-client/R15-S5] | the list of keys with a number and its unit gains `vocabulary.import.reasons.longWord` and `longTranslation` (stricter) |
| `i18n/busyLabels.test.ts` | [web-client/R29-S5] | the list of busy labels gains `vocabulary.import.submitting` (stricter) |
| `pages/TeacherVocabularyPage.test.tsx` | [web-vocabulary/R4-S8], [web-vocabulary/R5-S24] | split into one test per run, every assertion kept: R5-S24 passed the 5 s limit on Linux |
| `pages/VocabularyPage.test.tsx` | [web-vocabulary/R1-S19], [web-vocabulary/R3-S17] | split the same way |

## Text for `design-code.md` (not edited; PR block "Decisions to check")

In `#Components/Dialog`, after "Form dialogs stay centred, their errors above the footer.", add:

"One exception to the width: the dialog that imports words fills the screen below `64rem` (full width and height, no `--radius`), because a pasted list needs the room; it scrolls inside itself and its buttons are stacked as in any narrow dialog. From `64rem` it is a dialog like the others."

It also departs from `refactoring-ui-patterns.md#Dialogs` (a dialog keeps a margin) and, for the disabled "Import", from `checklist.md#Forms` ("Submit button stays enabled").

## Risks / Trade-offs

- [A JS count with `trim()` or code points disagrees with the backend at a limit] → the rules above, with scenarios R10-S3 and R10-S4.
- [No request timeout: a hung `POST` leaves a dialog that cannot be closed] → as the other dialogs.
- [A lost answer or a 200 that is not a report reads no list, so the list may be stale after "Cancel"] → the next read shows the words. Pressing the primary again is safe (duplicates are skipped, only the counts differ, "0 added") and its report reads the list.
- [Imported words sit under "Other words", maybe not on page 1, or filtered out by `q`] → the message points there; `q` is kept, as after an add.
- [The words of one import share one creation time, so their order in the list is by id] → backend behaviour.
- [The iOS keyboard over a full-screen dialog is not tried] → live check.
- [Open PRs change `en.json` and `ru.json`] → keys next to their own section, nothing reordered.

## UI design

### Screens touched

`/student/vocabulary` and `/teacher/students/{studentId}/vocabulary`: the header and the new import dialog.

### Layout

```
1280                                                   360 (dialog, full screen)
Dictionary 3        [Practise] [+ Import] [+ Add word]   Import words            [x]
                 +------------------------------+        Course   [English B1   v]
                 | Import words             [x] |        English – Russian
                 | Course  [English B1       v] |        Words
                 | English – Russian            |        +----------------------+
                 | Words                        |        |                      |
                 | [ 10 rows                  ] |        +----------------------+
                 | hint / apple — яблоко        |        hint / example
                 | Lines: 0 of 300. ...         |        counter
                 |            [Cancel] [Import] |        [ Cancel              ]
                 +------------------------------+        [ Import              ]
```

### States per screen

- Header: "Import" follows "Add word" (no suitable course, courses loading or failed, teacher: deactivated), described by the same single hint.
- Dialog, ready: as in the sketch; the pair line and example once a course is chosen; before a course is chosen their two lines are held blank, so the dialog does not grow.
- Empty text: counter at zero, "Import" disabled.
- Over limit: the counter becomes the field error (alert icon, danger text, 2px border), "Import" disabled.
- Server `TOO_LONG` (the browser's count within limits): the counter is shown as the field error, "Import" enabled; editing brings the muted counter back.
- Busy: "Importing…", `aria-busy`, width kept; course, textarea, "Cancel" and close disabled; Escape stopped.
- Success (nothing rejected): dialog closed, focus on "Import", success banner under the header, list from page 1.
- Partial: neutral banner above the textarea; textarea holds the rejected lines, `aria-invalid`; the numbered list under the counter, one string per line; same footer.
- Error: danger banner above the footer, or the field error; text kept; "Try again" after a network or 5xx failure.
- Deactivated found during the dialog: the hint as the dialog's alert, no primary. Student gone: the not-found page.

### Copy

Keys under `vocabulary.import` (teacher's own under `teacherVocabulary.import`), next to their sections.

| Key | en | ru |
|---|---|---|
| `action` (page button and primary) | Import | Импортировать |
| `title` | Import words | Импорт слов |
| `text` | Words | Слова |
| `submitting` | Importing… | Импорт… |
| `hint` | One word per line: word — translation, with a dash that has a space on each side, or a tab. | По одному слову в строке: слово — перевод. Тире с пробелами вокруг или табуляция. |
| `counter` | Lines: {{lines}} of 300. Characters: {{chars}} of 60,000. | Строк: {{lines}} из 300. Символов: {{chars}} из 60 000. |
| `overLimit` (after the counter) | Import fewer lines at once. | Импортируйте меньше строк за раз. |
| `added` | {{count}} word added / words added | Добавлено {{count}} слово / слова / слов / слова |
| `skipped` | {{count}} already in your dictionary | {{count}} уже в словаре |
| `rejected` | {{count}} line not imported / lines not imported | {{count}} строка не импортирована / строки не импортированы / строк не импортировано / строки не импортировано |
| `otherWords` | You can find the new words under “Other words”. | Ищите в разделе «Другие слова». |
| `rejectedLine` | Line {{number}}: {{reason}} “{{line}}” | Строка {{number}}: {{reason}} «{{line}}» |
| `reasons.format` | No tab and no dash with spaces around it. | Нет табуляции или тире с пробелами вокруг. |
| `reasons.noWord` | The word is missing. | Нет слова. |
| `reasons.noTranslation` | The translation is missing. | Нет перевода. |
| `reasons.longWord` | The word is longer than 200 characters. | Слово длиннее 200 символов. |
| `reasons.longTranslation` | The translation is longer than 500 characters. | Перевод длиннее 500 символов. |
| `reasons.unknown` | This line could not be imported. | Эту строку не удалось импортировать. |
| `nothingAdded` (before the pair refusal) | Nothing was added. | Ничего не добавлено. |
| `full` | Nothing was added: these words would take the dictionary over its limit. Import fewer lines or delete words. | Ничего не добавлено: с этими словами словарь превысил бы лимит. Импортируйте меньше строк или удалите слова. |
| teacher `added` | {{count}} word added to {{name}}'s dictionary / words added to … | Добавлено {{count}} слово / слова / слов / слова |
| teacher `skipped` | {{count}} already there | {{count}} уже в словаре |
| teacher `full` | Nothing was added: these words would take the student's dictionary over its limit. Import fewer lines or delete words. | Ничего не добавлено: с этими словами словарь ученика превысил бы лимит. Импортируйте меньше строк или удалите слова. |

The counts are one sentence, parts joined by ", " and ended with "."; `skipped` and `rejected` are left out at zero, `added` never; `otherWords` follows the page message only, and only when a word was added. The teacher's `ru` sentence starts «Словарь ученика: {{name}}. ». Numbers are formatted for the UI language and joined to their word by a no-break space, as in the existing keys.

Reused: `vocabulary.cancel`, `vocabulary.form.course`, `vocabulary.form.coursePlaceholder`, `vocabulary.errors.courseGone`, `vocabulary.errors.courseRequired`, `teacherVocabulary.hint.*`, `errors.TRANSLATION_NOT_APPLICABLE`, `fieldErrors.*`, `ui.tryAgain`, `languages.*`.

### A11y

Tab in the dialog: close, course, textarea (Tab leaves it), "Cancel", "Import" (with a blank text "Import" is disabled and Tab ends on "Cancel"); first focus on "Course"; no key handlers added. The dialog is labelled by its title; the textarea is described by the error (when there is one), hint, counter, then the banner and the list; a counter shown as the error stands in place of the muted counter. The banner's status region is always rendered and emptied at submit; the over-limit `LiveStatus` is a second region, emptied when the text is back within the limits. Focus returns to the page's "Import", or to the search field when it is disabled. Icons are decorative.

### Components and tokens

Reused: `Dialog`, `DialogActions`, `Form`, `Select`, `TextArea`, `FieldErrors`, `StatusMessage`, `LiveStatus`, `Button`, `ButtonRow`, `PageHeader`, `languagePair`. Changed: `Dialog`, `TextArea`. New tokens: none.

### Visual plan

- Header, both pages. Primary "Add word"; secondary quiet "Import" (`plus`); quiet "Practise" first (student). 1280: right of title and count. 360: under the title bar beside the count, wrapping with `--space-button-gap`.
- Dialog, ready. h2 "Import words"; "Course" select; muted pair line; textarea "Words", 10 rows, `spellCheck` off; hint and example line; counter (tabular); footer "Cancel", primary "Import". Density as the add dialog, `--space-block` between fields.
- Over limit. Counter as the field error; "Import" disabled.
- Busy. "Importing…", controls disabled.
- Partial. Neutral banner above the textarea; below the counter the list; same footer. Each item is one wrapping text block "Line 4: <reason> “<quoted line>”" in the danger colour of field errors (the `FieldErrors` row), `overflow-wrap: anywhere`; white space of the quoted line may collapse visually.
- Request error. Danger banner above the footer.
- All imported. Success banner under the header.
- Teacher dialog. Same, with the pair to the student's native language.
- 360. Dialog full screen, scrolls inside; buttons stacked full width; long lines wrap (`overflow-wrap: anywhere`).
- Width from 64rem: `--dialog-width`.

### Live-check items

- `/student/vocabulary` (student, ru and en) 360: three header buttons wrap, no horizontal scroll (phone width and locale).
- Same route, dialog 360, en/ru: full screen, on-screen keyboard open, buttons reachable (real device behaviour).
- Same route, dialog on a phone: a scroll past the end of the full-screen dialog does not move the page behind it (real device behaviour).
- Same route 360 and ru 1280: partial result with a long line without spaces and 30+ rejected lines (overflow, locale).
- Same route, student, the dialog with long lines at 768 and 1000 px: full screen, line length of the textarea and the stacked buttons (widths between the two checked).
- Same route, student: the "Try again" primary after a network failure, and the 409 pair alert (states no shot covers).
- Same route: paste from a spreadsheet (tabs) and CRLF text; counter equals backend at 300 and 301 lines (real clipboard).
- Same route: 20+ lesson words, then import: message points to "Other words" on a later page (state).
- `/teacher/students/<id>/vocabulary` (teacher, ru) 360 and 1280: name in messages, pair with the student's language (locale, phone).
- Same route: remove the student while the dialog is open, press "Import": not-found page (seeded state). A deactivated student cannot be made on a live stand; the tests and shot (j) cover it.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- `design-code.md#Buttons, icons and tooltips/Button roles`: "Primary: accent fill, on-accent text; one primary per group." "Create and page-level quiet actions are icon + word in text colour ... Their icon is `plus`."
- `design-code.md#Components/Page header`: "The action is the accent primary ... and a quiet button may sit beside it in a `ButtonRow`"; "Below `64rem` the action sits under the title bar next to the count and wraps under it when long."
- `design-code.md#Components/Dialog`: "width `min(var(--dialog-width), 100% - 2 * var(--space-group))`"; "foot: buttons right-aligned ... stacked in a column when narrow. The safe choice comes first"; "First focus skips the head close button and goes to the first field"; "Form dialogs stay centred, their errors above the footer"; "a load error's \"Try again\" takes the primary's place in the foot."
- `design-code.md#Components/Fields`: "A field is a label (600), the control, an optional hint (`--text-small`, muted) and an error"; "textarea: padding `--space-inline` and `--space-group`, vertical resize."
- `design-code.md#Components/Banner`: "Error banners are `role=\"alert\"`; success and neutral banners are `role=\"status\"`."
- `design-code.md#States`: busy "the button is disabled, its label becomes the progressive form ... `aria-busy=\"true\"`, and its width does not change"; error "an alert icon ... and the message below it in danger text at `--text-small`; `aria-invalid=\"true\"` and `aria-describedby`"; "outline: none is never used."
- `design-code.md#Type`: "Numbers in columns and counters use `font-variant-numeric: tabular-nums`"; "Never below `--text-small`."
- `design-code.md#Accessibility`: "A dialog that closes returns focus to the element that opened it"; "A pending request keeps the dialog open"; "When the pressed control disappears, focus moves to a named target, never to `<body>`"; "Content blocks in a lesson carry the course's `lang`."
- `design-code.md#Layout and screens`: "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping."
- `design-code.md#Copy and languages`: "neutral, sentence case, second person, no apologies"; "action buttons are verbs in the infinitive"; "A busy label on a button is a noun too"; "A name stays in the base case through a colon form"; «вы», ё, «», no «пожалуйста».
- `design-code.md#Buttons, icons and tooltips/Icons`: "Never emoji (C16)"; decorative icons `aria-hidden="true"`.
- `project-rules.md#Base rules`: tokens only; "pages in `frontend/src/pages/` import no CSS and set no `className`"; "Buttons never touch fields, cards or each other."
- `project-rules.md#Resolved conflicts` C7: "Native elements first ... `<textarea>`/`<dialog>`: no key handlers added"; C10: "A message says what happened and how to fix it."
- `checklist.md#Forms`: "Never block paste"; "Errors inline next to fields".
- `accessibility.md#Live regions (4.1.3)`: "Use live regions to announce dynamic content changes without moving focus."
- `visual-criteria.md#1. Hierarchy`: "Is there one clearly primary element per screen".

### Shot list (desktop 1280x800)

Full: (1) student dictionary with "Import" in the header; (2) the dialog, filled, course and pair shown; (3) partial result with banner and rejected list.

Crops: (a) the header "before" and (b) after (the look changes); (c) over-limit counter with disabled "Import"; (d) limit error banner; (e) busy footer; (f) success message; (g) teacher dialog top with the student's pair; (h) header with "Import" and "Add word" disabled and the hint (student with no course); (i) empty dialog with two courses and none chosen, "Import" disabled, no pair or example (their lines blank); (j) teacher dialog after the student is found deactivated: the alert and no primary. Reason: one per new or changed state. (c) also stands for the look of a 400 field error under the textarea or "Course" (`TOO_LONG` differs only in the enabled "Import"); (d) also for the other request banners above the footer. The "Try again" label is in the live check.
