# Design: ui-lesson-page-leftovers-2

## Context

See proposal.md "Why". All seven points are still present on main 7b340ff4a (read in the code, none reproduced; every task proves its bug with a failing test first). Unless said, the code is `frontend/src/pages/LessonPage.tsx`.

| Point | Status | Cause as traced now |
|---|---|---|
| #953 | there, item and part | The effect for an unknown selected id gets a neighbour only from a rename, move or delete 404 (`goneNeighbour`); a row or part removed by a list answer has none, so "Close item" focuses "Add item" or "Add part". Variant: after a Save 404 the gone state stays while a list answer removes the row, then `onCloseGone` computes index -1 and focuses the first row |
| #954 | there | `onSave` returns on a left Save (`!open`) before the 404 branch, so the row stays until another list request |
| #955 | there | `append` in `pages/useItems.ts` keeps the part entry's `notice`; any successful list request already replaces it |
| #962 | there, wider than the issue | `pickType`, `saveFirst`, `onSave`, `listAfterConflict` and `onMoveItem` do not check the not-found state; `onDeleted` and `onPartGone` change `?item` through `dropSelectionOf` after an await and call `reloadParts`, as `onMove` does; its 404 shows the not-found state again and pulls focus to the `h1` |
| #963 | there, both directions | `EditorPane` is rendered in the `editor` slot of `Page` from 64rem and inside the builder body below it, so it is unmounted and mounted again; nothing restores the focus |
| #964 | there | `reloadPartsFor` on a first load moves focus only from inside `[data-part-id]` or from the list's "Try again"; the tree's part link is in neither |
| #957 | there, `h1` only | `pages/LessonPreviewPage.tsx` takes the router-state title first for the `h1`, the loaded one first for the back label and the parent line |

## Goals / Non-Goals

**Goals:** the behaviour of the delta specs, with three small shared mechanisms and two local fixes.

**Non-Goals:** see proposal.md "Out of scope". Also out of scope: the rows that other list answers remove under focus or keep stale, as the list after a left Save's 409 does (#1030). No refactoring of the gone paths, the guard or the layout.

## Decisions

No new dependency and no Flyway migration. Frontend only (constitution section 3); no new string, and nothing names a language (section 9); no request, host or log changes.

1. **Next surviving neighbour (#953, #964).** One helper: given the old order, the gone id and "is it still here", return the next surviving id, else the previous surviving one, else none (then "Add item", "Add part", or "Cancel selection" where the existing part code already falls back to it). For #953 the order of rows and parts last shown while the item was found is kept (with the draft, or at entering the gone state) and the target is resolved when "Close item" is pressed, so several rows gone at once, a neighbour gone later and the path close with index -1 (row already removed) are all covered. A path close whose part has already left the page (proposal decision 26) closes as the `'part'` close does: no request, no alert, and the kept row is marked closed, so the effect that reads a left gone item's list again does not run. For a part, `focusAfterGone` skips parts that are gone too and prefers the latest list order over the order of the first render. Alternative: compute one neighbour in the effect; smaller, but misses the variant and a neighbour that leaves later.
2. **"The focused element left the page with this render" (#964, #954).** Read `document.activeElement` before the change; if it is not `<body>` or `main`, after the render move to the target only when that element is no longer connected. For #964 this replaces the `[data-part-id]` check of a first load; the branch for the list's "Try again" ("Add part", web-content-structure R12-S11) stays and comes first; a retry and the reload after a move keep their present behaviour. When the drawer is open the target is the current lesson's link in it (decision 9 of the proposal), since a modal dialog makes the heads inert. Rejected: always calling `focusAfterGone`, which would pull focus to a head on a plain first load.
3. **Late 404 of a left Save (#954).** Before the `!open` return: on a 404 while the item is not the open one, note whether the focused element is its row, remove the row with `items.remove(partId, itemId, false)` (no notice), and only if it was focused set the delete focus target (next, previous, "Add item"), as `onMoveItem` does. In select mode the focused element is the row's checkbox (the row is a `label`), and the target is the next enabled checkbox of the part, else the previous enabled one, else "Cancel selection" (proposal decision 24); the "Selected: N" count follows the removal. If the item is open again, nothing happens. Only that row goes, even when the whole part was deleted; the 404 does not say which. No request is sent. Alternative: read the items list again; it can change the selection, move focus and adds a request.
4. **Notice lifetime (#955).** `append` drops the notice `'gone'` and keeps `'reloadFailed'` (web-content-items R2-S28). The list-answer half needs no change: a successful request replaces the entry, the gone path's own request passes `gone` and keeps the notice, and a failed one replaces it with the reload alert.
5. **Not-found check after an answer (#962).** Every late part or item answer (create, save, move, delete, rename). Right after each awaited answer: `if (notFoundShown.current)`, release the guard or the part lock, clear the run state (first Save, Save run, saving item), return; before any further request (`reloadParts`, `reloadPartsFor`, list reload, list after a conflict) and before any announcement, navigation or focus move. `onMoveItem` checks after the move answer and again after its list reload; `onMove` checks after the move answer. `onCreated`, `onRenamed`, `onDeleted` and `onPartGone` (and so `dropSelectionOf` from the part dialogs, which the not-found state has closed but whose requests still answer) check it first, so `onDeleted` and `onPartGone` take no lock. The release before an early return is not observable on the not-found page, so no test claims it.
   `reloadPartsFor` itself also returns `true` at once when `notFoundShown.current` is set, so the late 404 of a list read (items "Try again", the kept-row reload, the homework reload) sends no parts request and does not move focus back to the `h1` (decided by the main agent on the engineer's delegation, spec-writer-2 O1). Task 2 proves it with a unit test in `LessonPage.test.tsx`: an items "Try again" that answers 404 after the not-found state.
6. **What the mechanisms must not touch:** the item guard and the sequence numbers of `useItems` requests; the eligibility rules of `keepGoneOfPart` and `keepsGone`; the path close of web-content-items R8-S20 apart from its focus target and the case of a part already gone (decision 1); the status choice of `dropGone`; the signatures of `append` and `finishItemDelete` (PR #1020 builds on both).
7. **Focus across 64rem (#963): save and restore.** The page holds one "held focus" ref. A layout effect of `EditorPane` records, in its cleanup, the focused control when it is inside the pane: a key, and `selectionStart`, `selectionEnd` and `selectionDirection` where the control has them. The new pane's layout effect restores only when focus is on `<body>` or `main`; the page clears the ref at each commit, and only the layout switch with the same open item restores. The key of a control: the Nth element of the pane with the same tag, type and accessible name (ids are new after a remount; the order of the form is the same in both layouts). One key serves the head buttons, the heading, "Close item" and the fields, so no button needs a key of its own. Focus in the editor's own removal dialog ("Remove row?" and its likes), which sits in the pane and which the switch closes with nothing removed, gets no key, so it takes the fallback (proposal decision 23). Dialogs of the page are outside the pane, stay open and keep their focus. A missing or disabled target gives the Title field, else the heading; the heading fallback is a guard that no current item type reaches, so it has a unit test and no scenario run of its own. Layout-effect cleanups run while the old nodes are still attached; the first Vitest run proves it.
   **Rejected:** one mount position (a portal into a host node that is moved). Moving the node still blurs it, the head buttons and footer banner are new nodes anyway, an open modal dialog drops out of the top layer, iframes reload and audio pauses (`Element.moveBefore` would avoid that, Safari lacks it), and it costs more code in files #1020 edits.
8. **What the switch still loses (#695), unchanged by this change:** half-typed gap, dropdown and word-box markup is rewritten from the payload, empty lines in the word box's extra words and in the sort words are dropped, a running upload is cancelled without a message, and undo history, the pane's scroll, an opened "Replace", an open "Remove row?" dialog (closed with nothing removed; its focus goes to the Title field as decision 7 says) and answers typed in "How students see it" are lost. No scenario and no copy claims that any of these survives.
9. **Preview title (#957).** `heading = notFound ? fallback : lessonName`. The loaded title exists only once course, lessons and parts have all settled; until then the router-state title shows. **This reverses decision 7 of the archived `ui-lesson-preview` design for the teacher's preview** (`h1`: router state first). The student lesson page keeps that order (web-student-content R3-S7). No announcement.

## Risks / Trade-offs

- [The key by position and name picks the wrong control if the two layouts differ] -> the name is compared, the form order is shared, and tests cover a repeated row label.
- [A held focus restored after an unrelated remount] -> restore only for the layout switch with the same item, cleared at every commit.
- [A #962 early return leaves the guard held] -> release first; review checks each return.
- [Late 404 removes a focused row on a phone] -> the delete focus rule, never `<body>` (proposal decision 8).
- [jsdom does not model inertness] -> the drawer run of R1-S38 is a Playwright test.

## Overlaps with open work

- PR #1020 (`ui-item-move`) will edit `LessonPage.tsx` and `EditorPane.tsx`. It adds "Move" to the editor head: the general key of decision 7 covers it with no change; whoever merges second checks it with a test. Its move submit is one more late-answer path that needs decision 5. It reuses `finishItemDelete` and `append`. Its delta modifies web-content-items R3 and web-content-structure R21, not the requirements of this change.
- PR #1019 modifies web-content-items R2, R7, R12 and R13 and adds an item type; no requirement in common.
- PR #1021 touches nothing in the frontend.
- #612 (pending focus tied to a render) stays separate.

## UI design

### Screens touched

`/teacher/courses/{courseId}/lessons/{lessonId}` (teacher) and its `/preview`. No new screen.

### Layout (desktop and 360 px)

No change at any width: no new component, token, copy or layout.

### States per screen

- Empty: the part text of web-content-items R1-S7 after its last row is removed.
- Error: the part alert "This item no longer exists" now leaves (R1-S44, R1-S45); the reload alert is as now.
- Loading: the preview `h1` shows the router-state title, else "Lesson".
- Disabled and success: unchanged.
- Not found: unchanged; late answers add nothing.

### Copy

No new or changed i18n key.

### A11y

- Focus targets: R1-S38, R1-S43, R1-S46 to R1-S49, R8-S38; never `<body>` where this change moves focus.
- No announcement for a removed notice, a removed row (in select mode the "Selected: N" count may be said) or a changed preview heading; no new live region or `aria-*`.
- Ring: the global `:focus-visible`. After the switch below 64rem a restored text field is scrolled clear of the sticky footer and tab bar (`scroll-padding`).

### Components and tokens

Reused: `EditorPane`, `StatusMessage`, the outline rows, the tree and drawer. New components: none. New tokens: none.

### Visual plan

- Lesson page, part notice "item gone": primary stays the rows; the alert (`StatusMessage tone="danger"`) sits above them and now leaves after the next create or list answer; rows move up by its height. Tokens unchanged.
- Lesson page, late 404 removal: the row leaves; the counts follow. No banner. Desktop and 360 px alike.
- Lesson page, gone editor state: unchanged; only the target of "Close item" differs.
- Lesson page, part leaves under tree focus: focus ring on the next part head, or on the current lesson's link in the drawer.
- Lesson page, not-found state: unchanged.
- Lesson page, editor across 64rem: hierarchy unchanged (item title, fields, Save); the ring is on the same control, else the Title field, else the `h2`; in the gone state on "Close item" (secondary, under the danger banner). No animation.
- Preview page, loading: `h1` = router-state title, else "Lesson". Loaded: `h1`, back link and phone back button name the loaded title; parent line = course title. Failed with the list answered: loaded title; list failed: state title, else "Lesson". Not found: "Lesson". Tokens and density unchanged.

### Live-check items

1. `/teacher/courses/{c}/lessons/{l}?item={i}`, teacher, en, 360 px: delete the item in another tab, hold or slow the Save, leave with "Discard changes"; the row goes and focus is on the neighbour row.
2. Same route, teacher, en, 72rem with the drawer open: focus a part link while that part's first items request answers 404 (part deleted elsewhere, slow request).
3. Same route, teacher, ru, 1280: the notice leaves after a create with no jump of focus.
4. Same route, teacher, en, Chrome and Safari, window about 1100 px, zoom in and out across 64rem: focus and caret in "Title" and in a matching row field.
5. Same route, teacher, ru, a narrow result of about 390 CSS px: the restored field and its ring are not under the footer.
6. `/teacher/courses/{c}/lessons/{l}?item={i}`, teacher, ru, tablet rotation 1024 <-> 768 (or device emulation): a theory item open, focus in "Title" with the on-screen keyboard open.
7. `.../lessons/{l}/preview`, teacher, ru, 360 px: rename in another tab, reload: `h1` and back button show the new title.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- `design-code.md#Accessibility`: "An item delete moves focus to the next item row in the same part, else the previous item row, else that part's "Add item"; a part delete moves focus to the next part's head (its name heading, `tabindex="-1"`), else the previous part's head, else "Add part"."
- `design-code.md#Accessibility`: "When the pressed control disappears, focus moves to a named target, never to `<body>`"; "nothing is restored when the person moved focus to another control during the request."
- `design-code.md#Accessibility`: "Error banners `role="alert"`, success and neutral `role="status"`."
- `design-code.md#Accessibility`: "A dialog that closes returns focus to the element that opened it, unless the confirmed action removed that element; then the delete rule applies."
- `design-code.md#Accessibility`: "a view change focuses the new view's heading unless a rule names another target" (a resize is not a view change).
- `design-code.md#Accessibility`: "Every sticky or fixed bottom bar (phone tab bar, homework action bar, builder editor footer) reserves its height on the scrolling container with `scroll-padding-bottom`, at every width and pointer type (WCAG 2.4.11)."
- `design-code.md#Components/Banner`: "A block with the tone's fill and text, padding `--space-group`, `--radius`, icon at `--icon-size` and text side by side, no shadow."
- `design-code.md#Components/Builder`: "Below `64rem` there is no drawer. The builder is two views, the outline and the editor".
- `design-code.md#States`: "Empty: text that says what is missing and, where there is one, a `src/ui/` action"; "`:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`, on every interactive element; `outline: none` is never used."
- `project-rules.md#Resolved conflicts`: C3 "Tokens only"; C10 "A message says what happened and how to fix it."
- `critique-rubric.md#4. Deliberate stress tester: "Riley"`: "two tabs at once"; report "Does anything look like it worked but didn't?"

### Shot list

Nothing looks different, so fewer than 3 full screens.

1. Full 1280x800, lesson page after a late 404 removal (row gone, no banner, another item open): the changed result.
2. Crop, a part with the notice "This item no longer exists" (before) and the same part after a create (rows, no notice).
3. Crop at 1280x800, the editor's "Title" field with the focus ring after 1000 -> 1280: the only visible result of #963.

No shot for #957: only the text differs; a Vitest asserts it.
