# Design

## Context

The page is `frontend/src/pages/StudentLessonsPage.tsx` with `api/lessonAccess.ts` (single-lesson calls only). The backend (`lesson-access` R4-R6) already has:

- `PUT|DELETE /api/teacher/courses/{c}/students/{s}/lessons/access` and `PUT|DELETE /api/teacher/courses/{c}/lessons/{l}/access`: 204, no body, one transaction, idempotent, an existing `openedAt` is kept, answers are kept on close. 404 `NOT_FOUND` for an unassigned student or a lesson or course that is gone; a lesson-for-all call still answers 204 when one student has just been unassigned.
- `GET /api/teacher/courses/{c}/lessons/{l}/students`: `{id, name, open, openedAt}` ordered by name, `no-store`.

## Goals / Non-Goals

Goals: R12 and R13 of the spec delta. Non-goals: the proposal's "Out of scope".

## Decisions

The product decisions D1-D9 are in the proposal. Technical ones:

- **API.** `lessonAccess.ts` gains `openAllLessons`, `closeAllLessons`, `openLessonForAll`, `closeLessonForAll` and `listLessonStudents`. The last validates each entry (id, string name, boolean open) and throws otherwise, so a malformed answer is the load error.
- **One lock.** Every bulk action takes the page's existing `actionLock` ref and sets `busy`, and holds both until the re-read settles. So a row press, a second bulk press or opening a dialog during a call or its re-read is ignored. The stale state ("saved but not reloaded") also keeps the buttons `aria-disabled` and ignores presses, without clearing the alert.
- **One sequence.** The re-read calls `listStudentLessons` directly with a new `++loadSeq.current`, as `reloadAfterGone` does, and drops its answer when stale or unmounted. It does not call `load`, `loadProgress`, `setProgress`, `setRetrying` or `setLoadError`, and keeps the old rows until the answer.
  - `load` is not reused: its failure sets `loadError`, which hides the table (the old rows are lost, against the issue), and its retry path moves focus by the rules of a first load.
  - The list's "Try again" handler is not reused: it sets the progress to loading, which flashes "Loading progress…", removes the counts and sends a progress request.
- **Outcome of the re-read.** 200 with lessons: set rows. 200 `[]`: empty state, status cleared, focus `h1`. 404: not-assigned state, focus `h1`. Other failure after a 204: the "saved but not reloaded" alert. A success status is set only when the re-read succeeded as part of the action; a later "Try again" of the re-read shows none (as R1-S10).
- **Retry.** The page's bulk alert is one `ErrorWithRetry` (secondary, `busy`) between the status line and the table. Its retry either re-sends "Open all" (failed call) or only re-reads (failed re-read). It keeps the alert while it runs, with no pending status. A status and this alert never show together; the next press, or opening a dialog, clears a failed-call alert.
- **404.** A 404 of a per-student bulk call means the student or course is gone: the not-assigned state at once. A 404 of a lesson-for-all call or of the dialog's `GET` is ambiguous (lesson, course), so the list is read again and decides, as R3-S10 does for one lesson. For a 404 of the call the dialog stays locked until that read answers; for a 404 of the `GET` it closes first and the page holds the lock while reading.
- **Two sibling dialogs, one mounted.** `pages/AllStudentsDialog.tsx` holds the students and a step (`list` or `confirm`) and renders exactly one `Dialog`. So the confirmation replaces the list (never stacked), its title is announced, and "Keep open" shows the list again without a new request, with `initialFocus` on "Close for all". `pages/CloseAllLessonsDialog.tsx` is a plain confirmation like `UnassignStudentDialog`. When one `Dialog` unmounts and the other mounts in one commit, the old cleanup runs before the new effect.
- **Focus trap.** `ui/Dialog` returns focus to `returnFocusTo` in a `useEffect` cleanup. A focus move to the `h1` in the same render (a layout effect, which is what `focusRequest` is) runs earlier and is overwritten, and `focusRequest` moves focus only from `<body>`, while the opener holds it. So the dialog closes only after the re-read, the rows, the status and the closing are committed together, and a page `useEffect` (it runs after the child's cleanup) does `if (focusUnmoved(opener)) target.focus()`, where the target is the `h1`, or the "Try again" button after a failed re-read. `returnFocusTo` does not change while a dialog is open, or the effect would close and reopen it. React's effect order is relied on, so the focus scenarios are tested.
- **Long list.** `ui/Dialog` scrolls as a whole, and focus on the foot's "Cancel" would scroll a long dialog to the bottom. The new `src/ui` list bounds its height (`max-block-size: 30dvh`), has `overflow-y: auto`, `overscroll-behavior: contain`, `tabindex="0"` and a name. If lint refuses `dvh`, use `vh`.
  - The bound at 360x640: the dialog is at most 640 - 2 x 12 = 616px high. Fixed parts: padding 2 x 20 = 40, title of up to 5 lines x 26 = 130, gap below the head 12, gap above the foot 20, three stacked buttons 3 x 44 + 2 x 12 = 156; together 358px, which leaves 258px for the list. 30dvh = 192px, so the dialog is 550px and does not scroll (66px spare, two more title lines). The title needs to break a word without spaces.
  - At 640x400 (1280x800 at 200% zoom) the list is 120px and the fixed parts do not fit beside it in 376px: the dialog scrolls as a whole, with no horizontal scroll.
- **No new dependency, no migration.**

## Existing tests the new controls change

- `frontend/src/pages/StudentLessonsPage.test.tsx`: R3-S12 (buttons in `main` outside the table: 1 becomes 3); R3-S1 (row texts now end with "All students"; buttons in `main`: 3 becomes 8; the header pair is asserted); R5-S1 (add the third control); R3-S10 and R11-S6 (`expect(rowButtons()).toHaveLength(3)` becomes 6, as `rowButtons()` is every button in the table).
- `frontend/e2e/studentLessonsFit.spec.ts`: R4-S2 (the third control fits), R4-S3 (`rowOrder` 6 becomes 9 entries, the offsets after it, the header pair before the rows). R4-S4 covers the new buttons as it is.
- `frontend/e2e/studentResultsRow.spec.ts`: R5-S13 (both buttons share the row line with the link); R5-S14 (the expected table labels include "All students: {title}").
- `frontend/e2e/studentLessonsProgress.spec.ts` (web-student-content R13-S3): the row order slice includes the third control.

## Risks / Trade-offs

- Stale rows after a failed re-read: the buttons stay locked until a re-read succeeds; leaving the page is always possible.
- Two "Try again" buttons at once: each stands under its own message; one `retryLabel` changes that later.
- Two students with the same name look the same in the dialog: accepted.
- Focus on iOS Safari is engine-specific: a live-check item.

## UI design

### Screens touched

The student's lessons page `/teacher/courses/{courseId}/students/{studentId}` and three dialogs on it ("Close all" confirmation, "All students" list, "Close for all" confirmation).

### Layout (desktop and 360 px)

```
Lessons for Anna Smith                        [Open all] [Close all]
Total for the course  Correct 4  Not correct 1 ...
<status line>
<bulk alert> [Try again]
 1 Greetings [Closed]                Results  Open   All students
   Correct 2 ...
```

```
+ All students: Greetings                                  [x] +
| Anna Smith                                              Open |
| Boris Ivanov                                        [Closed] |
|                   [Cancel] [Close for all] [Open for all]    |
+--------------------------------------------------------------+
```

At 360 px the header pair is a line under the title bar, the row controls take their own line, and dialog foot buttons are stacked with the safe choice first.

### States per screen

| Screen, state | What shows |
|---|---|
| Page, loading | As today; no header buttons, their height kept below 64rem |
| Page, load error, empty, not assigned | As today; no header buttons, no kept height |
| Page, bulk pending ("Open all") | Neutral status; header, row and "All students" buttons `aria-disabled`; rows, counts, total unchanged |
| Page, bulk success | Success status |
| Page, failed "Open all" | Danger alert with "Try again" between status line and table; buttons usable |
| Page, retry running | Alert stays, its button `aria-disabled` |
| Page, saved but not reloaded | Old rows; alert with "Try again"; buttons `aria-disabled`; "Results" live |
| Confirmation, idle | Title, body, "Keep open", danger button |
| Confirmation, busy | Busy label; other controls disabled |
| Confirmation, failed call | Danger banner above the foot |
| List, loading | "Loading…"; both actions disabled |
| List, load error | Danger banner; Cancel and "Try again" |
| List, empty | Text; Cancel only |
| List, ready | List; Cancel, Close for all, Open for all |
| List, busy | "Opening…"; other controls disabled |
| List, failed call | Danger banner above the foot |

### Copy (i18n keys and text)

All under `lessonAccess`; in `ru.json` a one-letter word is followed by U+00A0 ("К курсу"). Errors reuse `errorMessage` and `lessons.errors.gone`; the state words reuse `lessonAccess.state.open` and `.closed`; "Try again" reuses `ui.tryAgain`, loading `ui.loading`.

| key | en | ru |
|---|---|---|
| openAll.action | Open all | Открыть все |
| openAll.pending | Opening all lessons… | Открытие всех уроков… |
| openAll.done | All lessons are open. | Все уроки открыты. |
| closeAll.action | Close all | Закрыть все |
| closeAll.done | All lessons are closed. | Все уроки закрыты. |
| closeAll.title | Close all lessons for {{name}}? | Закрыть все уроки для ученика: {{name}}? |
| closeAll.body | The student stops seeing these lessons. Their answers are kept. | Ученик перестанет видеть эти уроки. Его ответы сохранятся. |
| closeAll.keep | Keep open | Оставить открытыми |
| closeAll.confirm | Close all lessons | Закрыть все уроки |
| closeAll.confirming | Closing… | Закрытие… |
| reloadFailed | Your change is saved, but the list could not be reloaded. | Изменение сохранено, но обновить список не удалось. |
| allStudents.action | All students | Все ученики |
| allStudents.actionFor (also the dialog title) | All students: {{title}} | Все ученики: {{title}} |
| allStudents.listLabel | Students of the course | Ученики курса |
| allStudents.loadFailed | The students could not be loaded. | Не удалось загрузить учеников. |
| allStudents.empty | No students are assigned to this course. | К курсу не прикреплён ни один ученик. |
| allStudents.cancel | Cancel | Отмена |
| allStudents.open | Open for all | Открыть всем |
| allStudents.close | Close for all | Закрыть всем |
| allStudents.opening | Opening… | Открытие… |
| allStudents.closing | Closing… | Закрытие… |
| allStudents.confirm.title | Close {{title}} for all students? | Закрыть урок для всех учеников: {{title}}? |
| allStudents.confirm.body | No student of the course sees this lesson. Their answers are kept. | Ни один ученик курса не будет видеть этот урок. Ответы сохранятся. |
| allStudents.confirm.keep | Keep open | Оставить открытым |
| allStudents.opened | {{title}} is open for all students. | Урок открыт всем ученикам: {{title}}. |
| allStudents.closed | {{title}} is closed for all students. | Урок закрыт для всех учеников: {{title}}. |

### Accessibility (focus order, keyboard, aria-*)

- Page order: app frame controls (below 64rem the back button), "Open all", "Close all", the progress "Try again", the bulk "Try again", then per row "Results", "Open"/"Close", "All students", then the tab bar.
- Dialog order: close control, list (ready list only), safe choice, other actions. First focus: the safe choice.
- Page buttons are locked with `aria-disabled`, never native `disabled`. Dialog buttons follow the dialog rule: native `disabled`, the pressed one busy with `aria-busy`; Escape is blocked.
- "Open all" calls `button.focus()` on press (Safari). Focus targets after actions are in the scenarios; focus never ends on `<body>`.
- Status line `role="status"`; error banners `role="alert"`. The list has an accessible name; "All students" buttons are named with the lesson title. "Open"/"Closed" are text, never colour alone.

### Components and tokens

Reused: `PageHeader` (`action`, `reserveAction`), `ButtonRow`, `Button` (secondary, muted, primary, danger), `Dialog`, `DialogActions`, `StatusMessage`, `ErrorWithRetry`, `StatusBadge`, `Text`. New: one list component in `src/ui` (name, state, dividers, scroll area) with its CSS module; `DataTable` does not fit (page gutters, viewport media) and `List` draws a card per item. No new token, radius, shadow or icon.

### Visual plan

Lessons page, ready, wide (1280, main 1200px)

- Hierarchy: h1; then the table (title, counts); total line above it; header pair and row controls tertiary (secondary in header, muted words in rows).
- Layout: `PageHeader` action = `ButtonRow flush` "Open all", "Close all" at the right, wraps below a long title. Then total, status line, table. Rows: title + badge, counts under it; Results, Open/Close, All students beside (EN and RU).
- At 1024 RU the three controls take their own line under title and counts; EN stays beside (counts may wrap).
- Tokens: existing only (`--space-button-gap`, `--space-block`, `--space-group`, Button variants). Density as today.

Lessons page, narrow (360)

- Title bar, header pair on one line, total (label above items), status line, rows: title, counts (2-3 lines), then the controls on their own line; RU wraps "Все ученики" to a second line.

Bulk pending / success / failure

- Pending: neutral status; header and row buttons aria-disabled, no spinner; rows, counts and total unchanged. Success: success status.
- Failure of "Open all" or of a re-read: `ErrorWithRetry` (secondary) between status line and table, old rows kept; progress block unaffected.
- Retry running: alert stays, its button aria-disabled.
- Loading, load error, empty, not assigned: unchanged, no header buttons (height reserved only while loading).

"All students" dialog

- `Dialog` (28rem): title "All students: {title}", list, foot. Primary: the list, then "Open for all".
- List: new `src/ui` list, one `li` per student: name left (wraps), muted "Open" or neutral `lock` badge "Closed" right; `--space-group` padding, `--color-divider` rules, no card; own scroll area, bounded height.
- Foot: Cancel, Close for all (secondary), Open for all (primary); stacked below 64rem.
- Loading: "Loading…", actions disabled. Load error: danger banner, Cancel + "Try again". Empty: text + Cancel.
- Busy (until the re-read answers): pressed button shows the busy label, others disabled. Failure of the call: danger banner above the foot.

Confirmation dialogs ("Close all", "Close for all")

- Title, one body paragraph, "Keep open" (secondary, first focus), danger confirm. As `UnassignStudentDialog`.

### Live-check items

- `/teacher/courses/{c}/students/{s}`, teacher, `ru`, 360: header pair, total, counts and three row controls wrapping, long name and title (phone and locale).
- Same, `ru`, 1280 and 1024: controls beside (1280) or under (1024) title and counts (locale, width).
- Same, `en`, 1024: counts wrap beside the three controls without squeeze (width).
- Same, any locale: progress error and a failed "Open all" together; two alerts, order, both retries (overflow of the shot list).
- "All students" dialog, teacher, `ru`, 30+ students: at 360x640 title, list scroll and all three actions in view on open with focus on "Cancel"; at 640x400 title, list and actions reachable by scroll and keyboard, no horizontal scroll (overflow).
- Confirm dialog, `ru`, 360: long title wraps, buttons stack (phone).
- Same page, `en`, iOS Safari: focus on h1 after "Close all" (engine-specific focus).

### Design rules in play

Excerpt valid for this change only; on a conflict `design-code.md` wins.

- "Primary: accent fill ...; one primary per group. Secondary: surface fill, control border. ... Danger: `--color-danger-action` fill and on-accent text, only for the destructive confirmation inside a dialog." (design-code.md#Buttons, icons and tooltips/Button roles)
- "Create and page-level quiet actions are icon + word in text colour" (same)
- "Do not append arrows to button text." and "Form buttons, primary buttons, dialog footer buttons ... keep their text." (design-code.md#Buttons, icons and tooltips)
- "The action is the accent primary ..., and a quiet button may sit beside it in a `ButtonRow`. ... A page whose count or action arrives after loading keeps its line below `64rem`" (design-code.md#Components/Page header)
- "width `min(var(--dialog-width), 100% - 2 * var(--space-group))` ... foot: buttons right-aligned, `--space-button-gap` apart, stacked in a column when narrow. The safe choice comes first ... First focus skips the head close button and goes to the first field, or to the safe choice when there are no fields." (design-code.md#Components/Dialog)
- "a load error's 'Try again' takes the primary's place in the foot." (same)
- "Long content | `--content-width` | Scrolls inside, with `overscroll-behavior: contain`" (refactoring-ui-patterns.md#Dialogs; width: `--dialog-width` wins)
- "A pending request keeps the dialog open." (design-code.md#Accessibility)
- "A dialog that closes returns focus to the element that opened it, unless the confirmed action removed that element" and "nothing is restored when the person moved focus to another control during the request. When the pressed control disappears, focus moves to a named target, never to `<body>`" (design-code.md#Accessibility)
- "Loading (a request in flight): the button is disabled, its label becomes the progressive form ... `aria-busy=\"true\"`, and its width does not change ... Page loading is the text \"Loading…\"" (design-code.md#States)
- "the focus-keeping pending retry ... `aria-disabled=\"true\"` and no native `disabled`, so focus stays on it" (design-code.md#States)
- "Error: ... A form-level error is a banner." "Empty: text that says what is missing" (design-code.md#States)
- "Error banners are `role=\"alert\"`; success and neutral banners are `role=\"status\"`." (design-code.md#Components/Banner)
- "Status is never colour alone" (design-code.md#Direction); "Icon (`--icon-size-small`) + word ... Tones: neutral, success, danger" (design-code.md#Components/Badge)
- "A box is a surface fill plus a divider; a card is not wrapped around everything." "Shadow only on overlays" (design-code.md#Space and shape)
- "`:focus-visible` shows a `--border-width-strong` outline ... on every interactive element" (design-code.md#States)
- "At 360 every page fits without horizontal scroll" "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ..., not by truncating." (design-code.md#Layout and screens)
- "action buttons are verbs in the infinitive"; "A busy label on a button is a noun too"; "A name stays in the base case through a colon form"; "a one-letter word is followed by a non-breaking space" (design-code.md#Copy and languages)
- "An action keeps the same name through the whole flow" (frontend-design-copy.md#Writing in the interface)
- "Destructive actions need a confirmation in a native `<dialog>`" "`overscroll-behavior: contain` in modals" (checklist.md#Rules)
- "Is there enough space ... Do empty, loading and error states keep the layout steady, with no jumps?" (visual-criteria.md#6. Density)
- "Tokens only. Reuse an existing token first" (project-rules.md#Resolved conflicts, C3)

### Shot list

Desktop 1280x800, `en`, seeded with answers so counts and total show.

1. Before and after, full page of the lessons page: header buttons and the third row control change the look.
2. Full page after "Close all": status, closed rows, counts unchanged.
3. Full "All students" dialog with mixed states: the new dialog.
4. Crop: "Close all" confirmation.
5. Crop: "Close for all" confirmation.
6. Crop: dialog load error.
7. Crop: dialog empty.
8. Crop: page alert with "Try again" between total and table after a failed "Open all".
9. Crop: header pair and a row while "Open all" is pending: the `aria-disabled` look of the changed buttons.
10. Crop: "saved but not reloaded" alert with the locked header and row buttons: a new state of the page.
11. Crop: dialog list loading: disabled actions beside "Loading…".
12. Crop: dialog list busy: busy label on the pressed button, the others disabled.
13. Crop: dialog list with a failed-call banner: the banner between the list and the foot.
14. Crop: "Close all" confirmation busy: busy label and disabled controls.
15. Crop: "Close all" confirmation with a failed-call banner: the banner between the body and the foot.
16. Crop: dialog list with 6 or more students, scrolled part-way, with its focus outline and a failed-call banner: the gap between a cut row and the banner.

## Decisions to check (for the PR)

- **Engineer must look:** D4. A failed dialog action is retried with the same button in the dialog, not with a button named "Try again".
- **Engineer must look:** D5. Focus goes to the `h1` after "Close all", "Open for all" and "Close for all", and stays on "Open all".
- D1 departs from the page header rule of `design-code.md` (two secondary page actions, no primary).
- Proposed `design-code.md` wording (not applied):
  - "Components/Page header", after "...next to \"Add student\").": "A page with no main action may hold one or two secondary word buttons in that `ButtonRow`, with no primary."
  - "Accessibility", after the rule that a closing dialog returns focus to its opener: "A confirmed bulk action that changes many rows moves focus to the page's `h1` once the new rows are shown."
- A repeat of a failed re-read that succeeds shows no success status (as R1-S10), and an empty list after a bulk call shows no status.
