# Design: ui-item-teacher-only

## Context

See proposal.md "Why". The backend is ready: `PUT` and `DELETE .../parts/{partId}/items/{itemId}/teacher-only`, no body, 200 with the whole item, repeat is 200, 409 `ITEM_IN_HOMEWORK` only when setting (items R8). The call changes `updatedAt` and keeps `version`.

In the frontend `Item` and `toItem` (`api/items.ts`) drop `teacherOnly`. The page has one item guard, `useItems.hold()`; Save, move, delete, create and a part's "Try again" take it, part actions respect it, a row press does not.

## Goals / Non-Goals

**Goals:** the behaviour of the delta spec with the existing guard, list calls, gone paths and `ui/` components.

**Non-Goals:** see proposal.md "Out of scope". No refactoring of the guard, the Save or the gone paths beyond the one extraction of decision 7.

## Decisions

No new dependency. No Flyway migration. No new token. Frontend only (constitution section 3: the backend checks access, the UI shows state). No single-language branch: copy goes through i18n (section 9). No new host (section 10) and nothing logged (section 5). Every call names the course, lesson, part and item the page already holds for the signed-in teacher (section 8).

1. **Client field.** `Item.teacherOnly: boolean`, read in `toItem` as `item.teacherOnly === true`, so an answer or a fixture without it reads as not hidden. The synthetic draft item gets `false`. One client function sends `PUT` or `DELETE` with no body and returns `toItem` of the answer.
2. **A native checkbox (`ui/Choice`) as the last row of the head**, outside the item form, so it is in no Save and no unsaved comparison. Rejected: a word button "Hide from students"/"Show to students" (the issue asks for a switch that names the state); a new `role="switch"` component (new styles and design entry for one use); saving with "Save" (two calls with a partial failure, and the flag has its own endpoint and no version). Shown only for a saved item that is not gone (no `draftNumber`, no `gone`); an unknown type has it (D12). The row is one "settings" block that #487 can extend with its fields.
3. **State and guard.** The handler lives in `LessonPage.tsx` beside `onSave` and takes `items.hold()` first; with no guard it returns, so the controlled box keeps its state (D15, double press). The page keeps `{ itemId, requested }` for the call in flight: the box of that item shows `requested` and "Saving…", every other state (badge, preview line, row, select mode) reads the listed item only. The alert is `{ itemId, message key }`, cleared at the next press of the checkbox or of "Up"/"Down" and when the selection changes (as `saveErrors` is); the press also clears `moveFailedFor` (D13). Keyed by item id, so no state leaks to another item. Rejected: a state inside `EditorPane`, which is remounted on another item and across 64rem and would lose the pending state; an optimistic badge (decision 2 of the proposal). The press also empties the page's hidden status and the drawer's (`setAnnouncement('')`, `setDrawerAnnouncement('')`), so the same sentence for a second item is announced again (D34). "Saving…" stands outside the `Choice` label, so the name never changes. The handler moves no focus (D33): a box pressed by keyboard keeps it, and WebKit gives a clicked one none.
4. **Success.** `items.replaceItem` with the answer. `useItemDraft` compares only title, payload and version, so an unsaved draft and its `base` stay (D16) and no banner is touched. The announcement goes through the page's `LiveStatus` (the drawer's region while the drawer is open, as Save's), only while the item is the open one (`isOpen`, not a "was left" flag: an item opened again counts, D20).
5. **Network failure, 5xx or any other failure not named below.** Under the same guard the part's items are read once. The page needs the placed rows with the "reload failed" notice on failure (`reload`), the list itself and a look at it before it is placed (the `accept` of `relist`); `useItems` gets the small addition that gives these, with the "gone" notice on request. Listed state equals requested: handled as success. Listed state differs: the box follows the list, generic alert. List failed: the box follows the unchanged row, generic alert, the part's reload notice. List 404: `reloadPartsFor`, as after a move. Item not listed, open or left (D26, D31): the shared gone function of decision 7 runs as the answer arrives, before the list is placed, while the part still holds the old rows. So the row order for the focus is the order held before the list, and the target is the nearest of those rows still listed: next, else previous, else "Add item". The list just read is then placed with the "gone" notice: no second request, no alert of the checkbox. This focus move follows the item being gone, not the failure (D33).
6. **401 and 403.** `api/client` runs the session handlers before the call rejects. 401: return with no alert. 403: generic alert, no list read.
7. **The item is gone.** The block of `onMoveItem` that acts on a gone item (the row removed with the gone notice, gone state or cleared selection, focus by the neighbour rule read from the rows held before) becomes one function. The move's 404, the call's 404 and the list without the item (decision 5) call it. After a 404 the list reload and `reloadPartsFor` follow as today. Rejected: a copy, which would drift from R3-S13, R3-S28 to R3-S30.
8. **Leaving.** As every handler: after the answer return early, releasing the guard, when the page is unmounted or the lesson is not found (web-content-structure R9-S44). The pending call is no unsaved change: no leave question.
9. **Select mode.** `SelectItemRow` disables a row when the item is hidden or its type is display-only; the hidden reason wins (D21). `selectedIds` leaves hidden items out, so a tick made before a re-read stops counting. `nothingSelectable` treats a hidden row as it treats a display-only one (a disabled row cannot be added), so a lesson with only such rows says "Nothing here can be added to homework."
10. **Preview.** The preview page drops items with `teacherOnly` before rendering, so a part with only hidden items falls into the existing empty branch. No new request.
11. **Text-only badge (D29).** No new icon: `web-client` R21 allows none outside the design-code icon table, which is not edited. The `icon` prop of `ui/StatusBadge` becomes optional; with none it draws no SVG. Both badges pass `wrapLabelOnNarrow`. This departs from design-code Badge ("Icon + word"); the status is still said in words, never by colour alone. Rejected: an `eye-off` ahead of the table, which would make R21 false.

### Proposed text for design-code.md (PR block "Decisions to check" only; the file is not edited)

- `#Buttons, icons and tooltips/Icons`, table row after `eye`: "| eye-off | `M2.5 10s2.8-5 7.5-5 7.5 5 7.5 5-2.8 5-7.5 5-7.5-5-7.5-5z` + circle cx 10 cy 10 r 2.25 + `M3.5 16.5l13-13` |"; in "Meanings are fixed" add: "`eye-off` is \"Hidden from students\"."
- `#Components/Badge`, append: "An item hidden from students carries a neutral badge \"Hidden from students\" (ru «Скрыт от учеников»); its words wrap below 64rem when they do not fit. With `eye-off` in the icon table the badge takes it."
- `#Components/Builder`, "Item row", append: "A hidden item's row has that badge on its own line under the text, and its accessible name ends with the badge's words." "Editor", after the head sentence, append: "Under the head a saved item has the checkbox \"Hidden from students\", which saves at once, outside the Save form; the badge sits under the position line."

## Risks / Trade-offs

- [A Save and the switch answer in the wrong order and the older row overwrites the flag] -> one guard; tests with held responses fail without it.
- [The change committed but the answer was lost] -> the list is read again (decision 5).
- [D24: a list request of the part started before the press answers after it and puts the old state back] -> accepted; only select mode's re-read after a 404 runs outside the guard, and Save has the same limit.
- [A call that never answers holds the page's guard] -> accepted as for every item request; leaving the page is not blocked (D24).
- [A failure for an item left while the call ran is dropped] -> accepted (D20); the teacher sees it from the missing badge.
- [A badge with no icon departs from design-code Badge] -> the words carry the status; listed under "Engineer must look" (D29).
- [The marker inside the row button is not heard] -> the row's `aria-label` carries the words.
- [#1080 edits `LessonPage.tsx`, `LessonPage.test.tsx` and `items.spec.ts`; #1047 and #1076 edit the i18n files] -> minimal edits there; whoever merges second merges main.

## Migration Plan

Frontend only, no data change; rollback is a revert.

## UI design

### Screens touched

`/teacher/courses/{courseId}/lessons/{lessonId}` (teacher): the editor head, the item rows, select mode. `.../preview`: hidden items absent. No new screen.

### Layout (desktop and 360 px)

Desktop: the head block is head (title, position line, badge; buttons as now), then the checkbox row, then the notice; in the two-column editor it spans both columns. The checkbox label starts at the head's left edge and the box sits inset by the label's own padding, with no negative margin (D35). 360 px: the badge's line stands under the title block and "Delete" over the full width of the head (D44), the checkbox is below the "Up Down Move" line, the label wraps beside the box, "Saving…" wraps below it, the badge's words wrap when they do not fit.

```
[icon] Title                       Up Down Delete Move
       Item 2 of 3 in "Vocabulary"
       [Hidden from students]
[x] Hidden from students   Saving…
[ alert ]
```

### States per screen

- Empty: preview part with only hidden items: "Nothing in this part yet."; select mode with no row that can be ticked: "Nothing here can be added to homework."
- Error: 409 alert, generic alert, reload alert of the part, gone states (R23-S13 to S23, S32).
- Loading: "Saving…" beside the box; no new page loading state.
- Disabled: only hidden rows of select mode. The checkbox is never disabled while saving.
- Success: badge in head and row, preview line, hidden status text.
- Draft and gone state: no checkbox, no badge in the head, no preview line.

### Copy (i18n keys and text)

`en` / `ru`; `\u00a0` is U+00A0.

| Key | en | ru |
|---|---|---|
| `items.hidden.label` | Hidden from students | Скрыт от учеников |
| `items.editor.saving` (reused) | Saving… | Сохранение… |
| `items.hidden.inHomework` | This item is in a homework that is not completed, so it cannot be hidden. You can hide it once the homework is completed. | Этот элемент входит в\u00a0незавершённое домашнее задание, поэтому скрыть его нельзя. Его можно будет скрыть, когда задание будет завершено. |
| `items.hidden.done` | The item is hidden from students. | Элемент скрыт от учеников. |
| `items.hidden.undone` | The item is no longer hidden. | Элемент больше не скрыт. |
| `items.hidden.preview` | Students do not see this item while it is hidden. | Пока элемент скрыт, ученики его не видят. |
| `homeworkSelect.hidden` | Cannot be added: it is hidden from students. | Нельзя добавить: элемент скрыт от учеников. |
| `errors.generic` (reused) | Something went wrong. Please try again. | Что-то пошло не так. Попробуйте ещё раз. |

### A11y

- Focus order: head buttons, checkbox, Title (phone: "Delete", "Up", "Down", "Move", checkbox, Title).
- Keyboard: native checkbox, Space; pressed by keyboard it keeps focus while saving and after every answer that keeps the item shown. The page moves no focus on a success, 409, 5xx or network failure (D33).
- `aria-describedby` from the checkbox to its alert; the alert is `role="alert"` (`StatusMessage`); success is said by the existing hidden status region, emptied at the press; "Saving…" is outside the label and not announced.
- Row `aria-label`: "{type}, {text}, Hidden from students" (the type alone before the words for an item with no text). Select rows keep "{type}, {text}" and link the reason by `aria-describedby`.
- The badge has no icon; its words say the status, never colour alone.

### Components and tokens

Reused: `Choice` (as it is), `StatusBadge` (tone neutral, no icon, `wrapLabelOnNarrow`; its `icon` prop becomes optional), `StatusMessage`, `LiveStatus`, the `.reason` line of select rows. New component or icon: none. Tokens reused: `--color-neutral-background`, `--color-neutral-text`, `--color-text-muted`, `--text-small`, `--text-base`, `--space-adjacent`, `--space-inline`, `--row-action-size`. New tokens: none.

### Visual plan

Lesson page, saved visible item (1280 and the phone editor view)
- Primary: item title and form; secondary: preview; tertiary: the checkbox, one quiet line under the head.
- `Choice` (reused), `--text-base`; gap above `--space-inline` (the head block's). Unticked: no badge, but its line under the position line stays free, so the checkbox does not move when the badge comes or goes (D42); the item rows as today. In the phone layout that line has the full width of the head, not of the title column (D44).

Saved hidden item
- Head: neutral text-only `StatusBadge` under the position line; checkbox ticked; muted note under "How students see it".
- Row: badge on its own line from column 2 to the end (under the type and the text), at most as wide as that space, not stretched, `--space-adjacent` above (as `.reason`); its words wrap below 64rem when they do not fit; the selected row keeps fill and bar.
- Tokens: `--color-neutral-background/-text`, `--color-text-muted`, `--text-small`, `--space-adjacent`, `--space-inline`.

Saving: muted `--text-small` "Saving…" after the label; it wraps below at 360; no layout jump above it.
Error (409, other): danger `StatusMessage` under the checkbox, full column width, `--space-inline` above.
Select mode: a hidden row disabled as a material row, reason line in muted `--text-small`.
Draft, gone state: no checkbox, no badge.
Preview page: no new element; hidden items absent; an emptied part shows the existing muted text.
360 px: checkbox below the "Up Down Move" line, label wraps beside the box; row and head badge wrap their words when they do not fit (`wrapLabelOnNarrow`).

### Live-check items

- `/teacher/courses/{c}/lessons/{l}?item={i}`, teacher, `ru`, 360 px: tick and untick, badge in the outline after Back; the phone is not shot.
- Same, 320 px, `ru`: row badge inside the row, shown in full (its words wrap when they do not fit), no horizontal scroll.
- Same, 1024 and 1920 px, `ru`: checkbox and badge in the head (50rem two columns); width not shot.
- Same, `ru`, a homework item, by keyboard: the refusal text and focus still on the checkbox; other locale.
- Same, keyboard and a screen reader: the row name ends with the words; the checkbox name is unchanged while saving; a second hidden item is announced again; not visible in a shot.
- `/teacher/courses/{c}/lessons/{l}/preview`, teacher, `en` and `ru`: hidden item absent, emptied part text; no look change.
- Student of the course, `/student/courses/{c}/lessons/{l}`: the item is gone and returns after unhiding; backend behaviour.
- Slow network: two quick presses send one request.

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- design-code.md#Direction: "Status is never colour alone: success, neutral and danger always carry an icon and a word." "The 3px bar is reserved for these two meanings."
- design-code.md#Components/Badge: "Icon (`--icon-size-small`) + word, `--text-small`, weight 600, padding `--space-adjacent` by `--space-inline`, `--radius`, no wrapping. Tones: neutral, success, danger."
- design-code.md#Buttons, icons and tooltips/Icons: "viewBox `0 0 20 20`, `fill=\"none\"`, `stroke=\"currentColor\"`, `stroke-width=\"1.75\"`, round caps and joins"; "Decorative icons carry `aria-hidden=\"true\"` and `focusable=\"false\"`." "Meanings are fixed."
- design-code.md#States: "Loading (a request in flight): the button is disabled, its label becomes the progressive form (\"Saving…\"…)". "Error: ... A form-level error is a banner." Focus-keeping exception: "`aria-disabled=\"true\"` and no native `disabled`, so focus stays on it".
- design-code.md#Components/Banner: "Error banners are `role=\"alert\"`, success and neutral banners are `role=\"status\"`... A banner fills its column or container."
- design-code.md#Accessibility: "Use native keyboard behavior first"; "When the pressed control disappears, focus moves to a named target, never to `<body>`"; "Icons that carry no information are `aria-hidden`."
- design-code.md#Space and shape: "Parents lay children out with `gap`; components do not carry outer margins." "Buttons never touch fields, cards or each other."
- design-code.md#Type: "Never below `--text-small`."
- design-code.md#Components/Builder: "Item row: a `button` row (no buttons inside)... The text wraps and is never clamped."
- design-code.md#Layout and screens: "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping and fixed per-language widths".
- design-code.md#Copy and languages: "UI copy is neutral, sentence case, second person, no apologies"; "In Russian copy a one-letter word is followed by a non-breaking space (U+00A0)." "Always write ё."
- project-rules.md#Resolved conflicts: C7 "Native elements first"; C9 "The touch target floor is 24 CSS px"; C11 "Quotes follow each language's typography"; C16 "Icons are inline SVG components in `src/ui/`".
- accessibility.md#Live regions (4.1.3): "Use live regions to announce dynamic content changes without moving focus."
- checklist.md#Accessibility: "Async updates (toasts, validation) need `aria-live=\"polite\"`".
- frontend-design-copy.md#Writing in the interface: "Say what went wrong and how to fix it (C10)."
- visual-criteria.md#6. Density: "Do empty, loading and error states keep the layout steady, with no jumps?"

### Shot list

At 1280x800.

1. Full: lesson page, a hidden item selected, `en` (row badge, head badge, ticked box inset from the head's left edge, preview note): the marker everywhere at once.
2. Full: lesson page, a visible item selected among a hidden one (unticked box and its inset, contrast of the rows).
3. Full: select mode with a hidden row disabled with its reason.
4. Crop: the editor head while saving (pending state).
5. Crop: the editor head with the `ITEM_IN_HOMEWORK` alert.

Before: one crop of the editor head of a saved item from main (the look changes).
