# Design: ui-item-attempts-editor

## Context

See proposal.md "Why". The backend is ready (items R12, R13): `PUT .../items/{itemId}/attempts` `{maxAttempts}` and `PUT .../hint` `{text}`, `DELETE` with no body, 200 with the whole item, `version` unchanged, no conflict possible, last write wins. `PUT` on a type that is not checked automatically is 400 at `maxAttempts`.

In the frontend `Item` and `toItem` (`api/items.ts`) drop `hint` and `maxAttempts`, and no registry entry says whether its type is checked automatically. The page has one item guard, `useItems.hold()`; the item draft lives in `LessonPage` (`useItemDraft`), and the pane is mounted anew across 64rem.

## Goals / Non-Goals

**Goals:** the behaviour of the delta spec with the existing guard, list calls, gone paths, leave dialog and `ui/` components.

**Non-Goals:** see proposal.md "Out of scope". No refactoring of the guard, the Save, the gone paths or `useItemDraft`.

## Decisions

No new dependency. No Flyway migration. No new token. Frontend only (constitution section 3: the backend checks access). Copy goes through i18n and nothing branches on a language (section 9). No new host (section 10), nothing logged (section 5). Every call names the course, lesson, part and item the page already holds for the signed-in teacher (section 8).

1. **Client.** `Item.hint: string | null` and `Item.maxAttempts: number | null`; `toItem` reads `hint` when it is a string and `maxAttempts` when it is an integer, else `null` (O15). The draft item gets two nulls. `setItemHint(..., text | null)` and `setItemAttempts(..., n | null)` send `PUT`, or `DELETE` for `null`, and return `toItem` of the answer.
2. **Flag.** `autoChecked?: true` on its own line in `EntryCommon` (beside the coming `teacherChecked`, D17), set in the ten entries. A Vitest test compares the codes with the flag with the ten names written in the test. Nothing links it to the backend at build time. Rejected: a required boolean (breaks another PR's entry); a list beside the registry.
3. **State: `useItemSettings(selectedId, item)`** beside `useItemDraft`, fed the same item (the listed one, else the gone state's `shown.item`). Per field: `base`, the typed value, and `unknown`. A clean field follows the listed item; a dirty one keeps its value and base. Changed = `unknown`, or the typed value differs from the base; the hint compares after mapping blank (`/^\p{White_Space}*$/u`) to "no hint" and CRLF or CR to LF. `items/isBlank.ts` is Java's `isWhitespace` and is not used (D14). State is keyed by item id and dropped on a selection change; `drop()` is its own, never part of `dropDraft` (O19). Rejected: state in the form component (lost across 64rem); folding it into `useItemDraft` (Discard, conflict and version logic must not touch it).
4. **Unknown outcome (O7, O24).** After a failed read the field is `unknown` and remembers the listed item object of that moment; any later listed object (a list read or an answer) clears the mark and becomes the base. When a read succeeds and holds another value than sent, the base becomes the listed value and the typed value stays.
5. **The save handler** is in `LessonPage` beside `onHiddenChange`: take `items.hold()` first (no guard: return, nothing changes); clear both errors; nothing changed: release; hint over 500 `.length` units: show the error, release. The values to send are captured at the press. Send the limit, then the hint. A run object holds `left`, set by the same selection effect as `saveRun.left`; before the second call: stop if `left`, unmounted, lesson not found, item gone, or the first answered 401 or 404. After each answer `items.replaceItem`, and the base of that one field is set. After the last call, if any failed with no status, a 5xx or an unreadable 200, read the part's list once with `items.relist(partId, accept, true)` as `onHiddenChange` does: the item missing goes through `takeGoneItem`; a `'stale'` result counts as a failed read. 404 of a call: open item `enterGone(..., 'path')` as `onSave` does; left item as `onSave`'s left 404. `enterGone` also clears the settings errors.
6. **Errors** use `useFieldErrors` in the page, with refs to the select and textarea and `show()` for both fields at once: codes map to `fieldErrors.*`, `text:TOO_LONG` to the hint's own text, everything else to `errors.generic` (O25). `saveErrorsFor` places only `title` and `payload.*`, so it is not used. Errors are tagged by item id and cleared on submit only. `rememberFocus` / `endRequest` return focus after the busy button.
7. **Announcements** go to the page's hidden status (the drawer's while open), emptied at the press: `items.editor.saved` when every sent field was saved and the item is still open and not left, else the first failed field's message.
8. **Leaving and gone.** "Unsaved" for `leaveGuarded`, `keepsGone`, `lastDraft`, `openItemUnsaved`, the picker check of "Add item" and the draft pick of `pickType` is item draft unsaved or settings unsaved (O20). The item footer's note, "Discard" and "Load saved version" keep reading the item draft alone. `openMove` and `openPickerDiscarding` drop the settings. "Select" stays ignored while a settings save runs, as it is during the checkbox call (`onSelect` asks only during the item's Save). Part deletion and own delete need no change.
9. **Form.** New `ui/ItemSettingsForm.tsx`, presentational: a `<form>` with `h3`, `Select` (limit; options `''`, `1`-`10`, plus the base value when outside), `TextArea` (`rows={3}`, course `lang`), secondary `Button` `type="submit"` with `busyLabel`, and the note. **No `<footer>` element** (many tests locate `footer`). It stands after `ItemForm`, both inside a new left-column wrapper, because from 50rem `.column` is a two-column grid and a third child would take the preview's place. No form for a draft or an unknown type; in the gone state the fields stay, with no button and no note. The note line has a reserved height (O18). The button shows busy as "Save" does, also when the same item is opened again before the answer.
10. **Preview.** New `ui/HintPreview.tsx` under the `View` inside `ItemPreview`'s box: the line, the button and the text, both line and button with `lang={i18n.language}`, the text inheriting the box's `lang`, `white-space: pre-wrap`, `overflow-wrap: anywhere`, `tabIndex={-1}`. "Shown" is local state, reset on another item and on a blank hint. It reads the typed values with no debounce. `lessonPreview` is untouched.
11. **Shared files.** `items/registry.ts`: one line in the type. `ui/EditorPane.tsx`: the wrapper and two elements; `keepFieldClear` is not touched (#1103). `en.json` / `ru.json`: a new `items.answering` object beside `items.editor`, nothing reordered.

## Risks / Trade-offs

- [No request timeout: a call that never answers holds the page's guard] -> as every item request; leaving asks and works (O8).
- [An older unheld list answer (`reloadAllItems` after a homework 404) overwrites a row with old values, which clean fields then show] -> accepted, as #486 D24.
- [Last write wins between two tabs: no version on these calls] -> backend behaviour (items R12, R13); only changed fields are sent.
- [The `autoChecked` flag drifts from the backend] -> the 400 shows at the field (R25-S24); the list test forces a look when the registry changes.
- [The item's "Save" is pressed and the teacher thinks the hint is saved] -> its own note reads "Unsaved changes" and leaving asks.
- [Tab lists of other item capabilities are now incomplete] -> one sentence in R25 (O21).
- [#1106, #1103 and i18n edits in open PRs] -> minimal hunks; whoever merges second merges main.

## Migration Plan

Frontend only, no data change; rollback is a revert.

## Existing tests that change

Found by search at 38abfb176 (research 2 section G); lines are of that commit. No assertion is weakened; the PR lists them.

| File and line | Change | Why | Strength kept because |
|---|---|---|---|
| `items/dropdown/Preview.test.tsx:116-117` (used at 151-281) | `selects()` scoped to the preview box | the pane has one more combobox | the same selects are counted and driven |
| `api/items.test.ts:29` | `hint: null, maxAttempts: null` in `valid` | `toEqual` at 53 and 131 | the same equality, two more fields checked |
| `pages/useItemDraft.test.tsx:6`, `pages/useItems.test.tsx:29`, `ui/ItemRows.test.tsx:60`, `ui/EditorPane.test.tsx:27`, `items/gapFill/entry.test.tsx:122` | two nulls in the `Item` factory | new required fields (`tsc`) | no assertion changes |
| `e2e/items.spec.ts:1757,1808`, `itemsPhone.spec.ts:2024`, `itemAudio.spec.ts:1294`, `itemEmbed.spec.ts:270`, `itemVideo.spec.ts:247` | `form` locator gets `.first()` or `form:has(footer)` | a second form in the pane | it names the item form, as before |
| `e2e/items.spec.ts:3012` | `locator('textarea').first()` | a second textarea | the same textarea |
| `e2e/itemsPhone.spec.ts:2352` | `exact: true` on "Save" | "Save hint..." also matches | the same button |
| `e2e/itemFreeText.spec.ts:1273-1279,1335-1338`, `itemDropdown.spec.ts:1067`, `itemEmbed.spec.ts:163-178`, `itemVideo.spec.ts:162-180`, `itemMatching.spec.ts:1646-1660`, `itemNumeric.spec.ts:1524-1533`, `itemTest.spec.ts:1868-1873`, `itemReorder.spec.ts:2671-2679`, `items.spec.ts:2115-2127,8870-8906`, `itemsPhone.spec.ts:2071-2078` | the Tab walk from the footer to the preview gains the new stops | new controls in between | every old stop stays, the new ones are asserted too |
| `e2e/itemsPhone.spec.ts:1752` (`R8-S33`) | the order list also holds the hint field and button | R8-S33 is modified | two more positions asserted |

Other item e2e files (sort, word box, true-false, gap-fill, image, audio, label pictures, photo answer) were not each read for such a walk; a failure there is fixed the same way and added to the list. With no note until something changes, the locators of the text "Saved" stay.

## Test levels

- **Vitest** (component tests with held and failing responses, new `pages/LessonPageSettings.test.tsx`; hook, api and registry tests): R25-S1 to S33 except S8; R33-S1 to S19; R32-S1 to S7 and S9; R29-S1, S4, S5.
- **Playwright** (new `e2e/itemAttempts.spec.ts`, real backend where it can): R25-S8, S9-S11 main path (also in Vitest), R33-S1 main path, S4, S18 (width), R32-S4, S8, R29-S2, S3, S6, S7. R29 and R32-S8 use `widenText` where width matters; no assertion on font widths.
- R8-S1 and R8-S33: the existing e2e tests, extended.

## UI design

### Screens touched

`/teacher/courses/{courseId}/lessons/{lessonId}` (teacher): the editor pane and the phone editor view. No new screen. `.../preview` unchanged.

### Layout (desktop and 360 px)

From a 50rem editor: left column holds the item form and under it the settings form; the preview stays sticky on the right. Narrower and at 360 px: one column, footer, settings, type-name line, preview; fields full width, the button wraps its words, the note on its own line, nothing sticky added. The item form's footer is sticky inside its own form, so it releases where that form ends.

```
[ item form: Title, editor            ]   How students see it
[ Save  Discard  ✓ Saved              ]   [ view            ]
---------------------------------------   [ Attempt 1 of 3  ]
Hint and attempts                         [ (Show hint)     ]
Number of attempts  [No limit v]
Hint for students (optional)
[                                     ]
(Save hint and attempts)  Unsaved changes
```

### States per screen

- Empty: "No limit" and an empty textarea; no note; a blank hint gives no button in the box.
- Error: a `FieldError` under each failed field; the part's reload notice; the gone state (fields stay, no button, no note).
- Loading: button "Saving…", fields editable.
- Disabled: only the busy button.
- Success: note "Saved" with `check`, hidden status "Changes saved.".
- Draft, unknown type: absent.

### Copy (i18n keys and text)

`\u00a0` is U+00A0.

| Key | en | ru |
|---|---|---|
| `items.answering.heading` | Hint and attempts | Подсказка и попытки |
| `items.answering.headingHint` | Hint | Подсказка |
| `items.answering.attempts` | Number of attempts | Число попыток |
| `items.answering.noLimit` | No limit | Без ограничения |
| `items.answering.attemptsHelp` | After the last attempt students see the correct answer. Students who have already used that many attempts cannot send another answer. | После последней попытки ученики видят правильный ответ. Кто уже использовал столько попыток, не\u00a0сможет отправить ответ снова. |
| `items.answering.hint` | Hint for students (optional) | Подсказка для учеников (необязательно) |
| `items.answering.hintHelp` | Up to 500 characters. Leave empty to remove the hint. | До 500\u00a0символов. Пустое поле удаляет подсказку. |
| `items.answering.tooLong` | The hint is longer than 500 characters. Shorten it. | Подсказка длиннее 500\u00a0символов. Сократите её. |
| `items.answering.save` | Save hint and attempts | Сохранить подсказку и\u00a0попытки |
| `items.answering.saveHint` | Save hint | Сохранить подсказку |
| `items.answering.attempt` | Attempt {{n}} of {{max}} | Попытка {{n}} из\u00a0{{max}} |
| `items.answering.showHint` | Show hint | Показать подсказку |

Reused: `items.editor.saving`, `items.editor.note.saved`, `items.editor.note.unsaved`, `items.editor.saved` ("Changes saved."), `errors.generic`, `fieldErrors.*`.

### A11y

- Focus order: ... Title, editor, "Save", "Discard", select, textarea, button, then the box.
- Keyboard: native select, textarea (Enter is a new line) and button.
- Errors: `aria-invalid` and `aria-describedby` (error, then help). Focus goes to the first failed field (R25-S32), and the message is also said by the hidden status.
- Busy: `aria-busy` on the button. Note: plain text, no live region. "Show hint": the button goes and focus moves to the text, never `<body>`.

### Components and tokens

Reused: `Select` (`hint`, `flush`), `TextArea` (`hint`, `lang`, `flush`), `Button` (secondary, `busy`), `FieldError`, `LiveStatus`, `CheckIcon`. New components: `ItemSettingsForm`, `HintPreview`. Tokens reused: `--color-divider`, `--color-text-muted`, `--text-base`, `--text-small`, `--space-adjacent`, `--space-inline`, `--space-block`, `--space-group`. New tokens: none.

### Visual plan

Lesson page editor, saved auto-checked item (desktop and phone editor view)
- Primary: title, editor, "Save". Secondary: preview. Tertiary: "Hint and attempts".
- Own `<form>` after the item footer: `h3` in the preview-heading style (`--text-base`, strong); `Select` "Number of attempts" with hint line; `TextArea` rows 3, course `lang`, "Hint for students (optional)"; secondary `Button` + muted note.
- `--space-inline` heading to fields, `--space-block` between fields, `--space-group` to the button row; a `--color-divider` top edge separates it from the item footer. Parents use `gap` (`flush` fields).
- Select no wider than its content needs, on the field column; no new token intended (if a width is needed, reuse `--search-width` or stretch).
- From a 50rem editor: left column under the item form; preview stays sticky on the right.
Other types: the same without the Select; button "Save hint".
States: busy (button "Saving…", fields stay editable, typed-during-save stays dirty); field error (`FieldError`); request error (under the field, O25); success (note "Saved" with `check`, announced by the existing hidden status); unsaved (note "Unsaved changes"); draft: absent; gone: fields stay, no button.
360 px: one column, fields full width, button wraps its words, note on its own line; nothing sticky added.
Keyboard: … Title, editor, Save, Discard, attempts, hint, button, preview. Enter in the Select submits nothing by itself; Enter in the textarea is a new line. After an answer focus returns to the pressed control; on a field error it goes to that field.
Preview box: under the `View`, muted `--text-small` "Attempt 1 of N", then a secondary "Show hint" button, then the hint text (`white-space: pre-wrap`, `overflow-wrap: anywhere`); the button disappears, focus moving to the text.
Additions: no `<footer>` element in the new form; left-column wrapper; reserved note/error line.

### Live-check items

- `/teacher/courses/{c}/lessons/{l}?item={gapFill}`, teacher, `ru`, 360 px and 320 px: wrap of button and help, no horizontal scroll (phone not shot).
- Same, 1024 and 1920 px, `ru`: the left column of the two-column editor (width not shot).
- Same, keyboard only and screen reader: order, announcement, focus after save and error (not visible in shots).
- Same, rotate or resize across 64rem with a typed hint: it stays.
- Same, `?item={theory}`: hint only; student of the course: nothing shown until #596.
- Same, slow network: two presses send one set of requests; other locale `en`.

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- design-code.md#Direction: "Status is never colour alone: success, neutral and danger always carry an icon and a word."
- design-code.md#Components/Fields: "A field is a label (600), the control, an optional hint (`--text-small`, muted) and an error, with `--space-adjacent` between them; fields in a form are `--space-block` apart." "Select: native `<select>` with `appearance: none`…" "Optional fields get \"(optional)\" in the label".
- design-code.md#Buttons, icons and tooltips/Button roles: "Primary: accent fill, on-accent text; one primary per group. Secondary: surface fill, control border."
- design-code.md#States: "Loading (a request in flight): the button is disabled, its label becomes the progressive form (\"Saving…\"…), `aria-busy=\"true\"`, and its width does not change". "Error: … `aria-invalid=\"true\"` and `aria-describedby`. A form-level error is a banner."
- design-code.md#Components/Banner: "Error banners are `role=\"alert\"`…"; "A banner fills its column or container".
- design-code.md#Space and shape: "Buttons never touch fields, cards or each other"; "Parents lay children out with `gap`".
- design-code.md#Layout and screens: "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping".
- design-code.md#Copy and languages: "neutral, sentence case, second person, no apologies"; "In Russian copy a one-letter word is followed by a non-breaking space"; "a non-breaking space (U+00A0) between a number and its unit"; "A busy label on a button is a noun too".
- design-code.md#Accessibility: "Use native keyboard behavior first"; "After a form request ends… focus returns to the control that had it when the request started"; "When the pressed control disappears, focus moves to a named target, never to `<body>`"; "Content blocks in a lesson carry the course's `lang`; the UI carries the UI language"; sticky bottom bars reserve their height (WCAG 2.4.11).
- project-rules.md#Resolved conflicts: C3 tokens only; C7 native elements first; C9 `--control-height`; C10 "A message says what happened and how to fix it"; C12 focus on error follows web-client R14-S12, R17-S3.
- refactoring-ui-patterns.md#Form design: "Never use a placeholder as the only label"; "One column for simple forms."
- checklist.md#Forms: "Warn before navigation with unsaved changes (`beforeunload` or router guard)"; "Errors inline next to fields".
- critique-rubric.md#Nielsen's 10 heuristics, 5: "constraints that prevent invalid input (native date inputs, selects)"; "work kept when something fails (no wiped form)".
- visual-criteria.md#6. Density: "Do empty, loading and error states keep the layout steady, with no jumps?"

### Shot list

At 1280x800.

1. Full: auto-checked item, limit 3 and a saved hint, `en` (section and preview).
2. Full: theory item, hint only.
3. Crop: the section with the too-long error.
4. Crop: the section unsaved.
5. Crop: the section busy ("Saving…").
6. Crop: preview box after "Show hint" (state of the new control).

Before: one crop of the editor between footer and preview from main.
