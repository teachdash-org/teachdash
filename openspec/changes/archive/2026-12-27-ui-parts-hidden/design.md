## Context

See proposal.md, "Why". `api/parts.ts` `Part` has no `hidden` (`toPart` drops it), so every teacher
screen ignores it. The student `LessonPart` (`api/studentLessons.ts`) is a separate type. Endpoints:
`PUT` / `DELETE .../parts/{partId}/hidden` (200 with the part, also on a repeat; 409
`ITEM_IN_HOMEWORK` on hide; 404), `POST .../parts/show-all` (200 with all parts).

## Goals / Non-Goals

**Goals:** the requirements of the spec deltas, with no typed text and no newer list change lost.

**Non-Goals:** polling or `content-changed` handling of visibility; new tokens, components, icons;
changes to `LessonItemView`, the student pages or the tree of another lesson beyond the mark.

## Decisions

1. **`hidden` is lenient.** `toPart` sets `hidden: item.hidden === true` (as `api/items.ts` does for
   `teacherOnly`); the type stays optional enough that existing mocks and fixtures need no edit
   (O1). Add `setPartHidden(courseId, lessonId, partId, hidden)` and
   `showAllParts(courseId, lessonId)`. A forgotten `toPart` field fails silently, so a test reads it.
2. **Show, hide, show all in `LessonPage`, under `lock.current = 'move'`.** Refuse while
   `lock.current` is set or `items.busy()`; `reveal.markAction` at a part press; `setStatus(undefined)`.
   On an answer: `setParts(current => ...)` merging **only** `hidden` and `updatedAt` by id (never
   the answered part or list), `partsSeq.current++` (drops an older read in flight), then
   `reloadParts()` and `void releaseLock('move')`, as `onMove` does. Every path releases the lock,
   also not-found and unmount. Why: a show-all answer is a snapshot that may be older than a rename,
   an add or a delete the page has read since. While the lock is held the items "Try again" is
   refused (`items.hold`), but the list alert's "Try again" and the parts read after an items 404
   still run: these are the overlaps the scenarios use.
3. **Failures.** Every failure other than a 404 and other than the ended session (401, left to the
   session-ended flow) sets an alert and reads the parts again, as `onMove` does: a 409, a 403, a
   500, and a network failure or time out after which the server may have applied the call. The
   alert stays. The lock is released on every path, so a new press is accepted. A part's 404 goes to
   `reloadPartsFor(partId)`, **not** `onPartGone` (it clears `lastDraft` and `?item` and drops typed
   text of a saved item); if the part is still listed, also because that read failed (then the list
   alert shows too), the part alert is shown. A show-all 404 is the lesson: `showGone()`.
4. **Focus.** The pressed button uses `ariaDisabled` (label unchanged; "Show all" shows "Showing…"
   with reserved width), so focus stays. A focus move happens only when the teacher has not moved
   focus during the request (`aria-disabled` lets Tab leave the button). "Show all": `h1` after
   success, and also when a re-read after a failure finds nothing hidden (the button is gone). A
   404 of a part: the next head, as `focusAfterGone`.
5. **Reveal and place.** `revealed={reveal.isRevealed(id, notReady || empty || part.hidden)}`; no
   CSS change, so a hidden part never counts to the three. The "Show all" row appears or leaves
   above the list, and a new label may wrap the action line, so the pressed button is held with
   `holdPosition` of `useRevealedParts`. Today its layout effect runs only for a change of the
   selected item or of the action source, `holdPosition` takes only an element inside a part, and a
   measurement older than 500 ms is dropped. So: the hook also takes the parts' hidden state (for
   example the ids of the hidden parts) as a trigger of that effect, and the 200 of show or hide
   calls `holdPosition(pressed button)` right before the merge, not only at the press. The time the
   answer takes therefore does not matter, also above 500 ms. The button is also held at the press
   itself, with a count of the presses in the trigger (D29): the press removes a status banner above
   the list, and Safari gives a clicked button no focus, so `markAction` alone holds nothing. The "Show all" button itself leaves:
   focus goes to the `h1` and nothing is held (it is outside every part). The re-read after a failed
   call holds nothing.
6. **Outline and tree.** `PartHead` takes the badge (in `.identity`, after the count) and ties it to
   the `h2` with `aria-describedby`; `TreePart` gets `hidden` and the link a muted line, outside the
   `.reserved > span` rule that stacks spans in one cell. Leave room beside the badge for #1239,
   which adds a second mark to the item rows.
7. **Select mode.** `selectedIds`, `nothingSelectable` and the row (`ItemRows`) treat an item of a
   hidden part as `teacherOnly`. The row badge and the editor are unchanged.
8. **Homework dialog.** On 409 `ITEM_TEACHER_ONLY` (and on 404, with the items as today) the page
   also reads the parts with `rereadVisibility` and merges only `hidden` and `updatedAt` by id, as
   after a refused move (decision 9), not with `reloadParts` (D30). A newer read of the list wins,
   and a read that fails changes nothing and says nothing: the dialog already shows the refusal. `homeworkRefusal.ts` is not changed: #1321, merged to
   `main`, gives `ITEM_TEACHER_ONLY` a text that also covers a hidden part (D24).
9. **Move dialog.** `MoveItemDialog` shows its notice for 409 `ITEM_IN_HOMEWORK`, as it does for
   `ITEM_LIMIT_REACHED`, and then has the page read the parts and merge only `hidden` and
   `updatedAt` by id (D23). Targets in hidden parts stay offered; while the chosen target is hidden
   (`hidden` of the dialog's own parts read), the "Part" select has the mark's text as its `hint`,
   also for a part chosen by itself (D26). The existing hint "no parts" never applies then.
    The select reserves the hint's line (`reserveHint`) only when the lesson of the dialog has a
    hidden part, so the dialog's buttons do not move; the empty line describes nothing (D32).
10. **Preview.** Filter `part.hidden` in `LessonPreviewPage`, not in `useLessonPreview` or
    `LessonParts`, which the live page uses. The items requests stay one per part (R22-S1).
11. **Live page.** `LessonParts` renders for a hidden part only its heading and `partExtra`;
    `LiveTeacherPage` puts the mark there, and the alert of D10, instead of the follow row.
    `useLessonPreview` gets a function that reads the parts and merges only `hidden`;
    `useLiveFollow` calls it on `PART_HIDDEN` and `ITEM_TEACHER_ONLY` (the latter keeps its state
    read). The refusal is said as soon as the parts read answers "hidden": the alert, the focus and
   the end of the write do not wait for the state read, which is applied when it answers (its 404
   still ends the lesson) unless an event or another press came meanwhile; it never removes or sets
   the alert again (D34). The alert is part level, because the pressed button leaves; focus goes to the heading
    unless the teacher moved it. When the read says "not hidden", `PART_HIDDEN` shows the generic
    message of a failed press under the button (D19). Either alert goes at the next follow press.
12. **Counts.** The counted items (`numberItems`) leave out those of hidden parts: the item
    counters, participant rows, announcements, the panel's summary and `numbers`, and the enabling
    of `useLiveAnswers` use them, so an answer of a hidden part has no number (D21). With none
    counted there is no read of answers and no "Answers" button (D27, web-live-lesson R7). The
    panel's grouping keeps `parts`, hidden ones included, so with a visible answerable item it
    still lists a hidden item's answer under its part's heading.
    A refused follow can leave nothing counted while a participant's panel is open (D28): the
    panel stays with the answers it has and `LiveStudentAnswers` renders no summary.
    `useLiveAnswers` starts no read on `answer-saved` or a reconnect once every part's items have
    settled and none is counted (not on bare `enabled`, also false while a part's items load);
    when something counts again, every listed student is read once, so an event of the time between
    is not lost (D35). "Try again" and the re-read after a
    review are the teacher's own presses and stay. The row has no "Answers" button, so "Back to
    students" puts focus on the list's "Students" heading, as `LiveParticipants` does today for a
    row without its opener.
13. **"Show all" and a running draft.** It shows what is hidden on the server at that moment, also a
    page added after this page was read (`parts` R7); the message names no number. A page added
    after the answer starts hidden and is marked at the next read (D25).

## UI design

### Screens touched

Lesson page (outline, tree, drawer, select mode, homework and move dialogs), lesson preview, live
teacher page, import dialog and draft result.

### Layout (desktop and 360 px)

No new screen and no significant layout change: see the visual plan.

### States per screen

- Lesson page: hidden and visible part; busy (button `aria-disabled`, "Showing…" for show all);
  success (hidden status; banner for show all); failure (alert in the part; page banner for show
  all); 404; select mode.
- Move dialog: a hidden part chosen (hint).
- Preview: some hidden, all hidden, none hidden; loading and error as today.
- Live page: hidden part; refused follow or focus.
- Import dialog and result: new text only.

### Visual plan

Tokens only, none new. Components reused: `StatusBadge`, `Button` (muted, secondary; the four head buttons with its new `compact` side padding, D31),
`StatusMessage`, `LiveStatus`, `Text`, `ButtonRow`.

**Lesson page, hidden part head (outline, 64rem, 80rem, 360)**
- Primary: part name (600). Secondary: neutral badge "Hidden from students", item count muted.
  Tertiary: muted word actions.
- Line 1: name, count, badge (wraps in this order under a long name); "Delete" right. Line 2:
  Rename, Up, Down, Show to students; wraps (`--space-adjacent`). From 64rem these four buttons
  have the compact side padding `--space-inline` and the row starts and ends further out by
  `--space-inline` plus `--border-width`, so that the English line fits in the outline on macOS;
  another font or Russian may still wrap it. Below 64rem the padding is as before (D31).
- Actions always shown, also when items exist; does not count to the limit of three. No dimming of
  the part or rows. Room beside the badge for #1239.
- Visible part: the same head by the reveal rule, last button "Hide from students".
- 360 px: all heads show actions already; ru line 2 wraps to two or three lines; no horizontal
  scroll.
- Busy: pressed button `aria-disabled`, dimmed label. Error: danger banner in the part under
  line 2; the 409 only on a visible head (a hidden part cannot be hidden again), the generic one
  on either.
- Select mode: badge stays, no actions.

**Lesson page, "Show all hidden parts"**
- Secondary button, own left-aligned row above the list, `--space-block` below; only with a hidden
  part; ru about 265px, fits 336px.
- Busy: `aria-disabled`, "Showing…", width reserved. Success: button gone, green banner at the top,
  focus on h1. Failure: danger banner, button stays.

**Tree (80rem in place) and drawer (64rem)**
- Part name as now; under it a muted `--text-small` line "Hidden from students", inside the link,
  `--line-height-small`; current part keeps name 600 and the 3px bar over both lines; mark stays
  muted regular.

**Preview page**
- Notice banner, then muted `Text` "Hidden parts are not shown here.", then visible parts. All
  hidden: line, then "This lesson has no content yet." No line when nothing is hidden.

**Import dialog and draft result**
- Same layout; new text only. Dialog: neutral banner, four lines longer at 360. Result:
  `checkItems` paragraph under "Open the lesson".

**Live page and dialogs** (added from D9, D10, D12, D21, D26; not in the research report)
- Hidden part: the `h2`, the neutral badge where the follow row stands, no items. After a refused
  press: a danger banner under the badge.
- Participant row when only hidden parts have answerable items: no answer block and no "Answers"
  button, as with no answerable item (D27).
- Move dialog: the message as the dialog's notice, like the item limit notice. A hidden part
  chosen: the muted hint "Hidden from students" under the "Part" select.

### Copy (i18n)

| key | en | ru |
|---|---|---|
| `parts.hidden.mark` | Hidden from students | Скрыто от учеников |
| `parts.visibility.show` / `showFor` | Show to students / Show to students: {{title}} | Открыть ученикам / Открыть ученикам: {{title}} |
| `parts.visibility.hide` / `hideFor` | Hide from students / Hide from students: {{title}} | Скрыть от учеников / Скрыть от учеников: {{title}} |
| `parts.visibility.shown` | Part “{{title}}” is shown to students. | Часть «{{title}}» открыта ученикам. |
| `parts.visibility.hiddenDone` | Part “{{title}}” is hidden from students. | Часть «{{title}}» скрыта от учеников. |
| `parts.visibility.showAll` | Show all hidden parts | Открыть все скрытые части |
| `parts.visibility.showingAll` | Showing… | Открытие… |
| `parts.visibility.allShown` | All parts are shown to students. | Все части открыты ученикам. |
| `parts.visibility.inHomework` | An item of this part is in a homework that is not finished. | Задание из этой части есть в незавершённой домашней работе. |
| `lessonPreview.hiddenParts` | Hidden parts are not shown here. | Скрытые части здесь не показаны. |
| `imports.pages.notice` | Added pages are hidden from students. Check them, then show them on the lesson page. Exercises that could not be read are added as images, which can show printed answers. | Добавленные страницы скрыты от учеников. Проверьте их и откройте на странице урока. Упражнения, которые не удалось распознать, добавляются картинками, на них могут быть напечатаны ответы. |
| `imports.pages.checkItems` | Check the new items and their answers, then show the pages to students. You can rename the pages before you show them. | Проверьте новые элементы и ответы, затем откройте страницы ученикам. До этого страницы можно переименовать. |
| `live.follow.partHidden` | This part is hidden from students. | Эта часть скрыта от учеников. |
| `items.moveTo.inHomework` | An item in a homework that is not finished cannot be moved into a hidden part. | Элемент из незавершённого домашнего задания нельзя переместить в скрытую часть. |

In the `ru` JSON a one-letter word is followed by U+00A0. Keys go next to their section; nothing is
reordered. Generic failures use `errors.generic`.

### A11y

- Order inside a head: Delete, Rename, Up, Down, show or hide. "Show all" comes before the list.
- The part `h2` keeps its name and is described by the mark; the tree link's name includes it.
- No `aria-pressed`: the label changes.
- A part's failure is `role="alert"`, tied to the button by `aria-describedby`. Success of show and
  hide: hidden live status. The preview line has no role.

### Components and tokens

Reused only (see the visual plan). New tokens: none.

### Live-check items

- `/teacher/courses/:c/lessons/:l`, teacher, ru, 360: hidden part with a 200-letter Cyrillic name,
  badge and four actions wrap, no scroll (phone width).
- Same, teacher, en and ru, 1024 touch: drawer with the tree mark; hidden part's actions shown
  without selecting (width, input).
- Same, teacher, ru, 1280 and 360: "Открыть все скрытые части" busy and banner (locale).
- Same, teacher, keyboard only: focus stays on the pressed button, h1 after show all, what
  VoiceOver says (not testable by shot).
- Same, Safari 1280: press Show/Hide on a low part; nothing jumps.
- `/teacher/courses/:c/lessons/:l/preview`, teacher, ru, 360: line with all parts hidden (locale,
  width).
- `/teacher/imports/:id`, teacher, ru, 360: dialog notice and result text (length).
- `/teacher/live/<sessionId>`, teacher, ru, 360 and desktop, a running lesson with a hidden part and
  a part hidden in another tab after the load: the heading with the badge, and after "Привести
  учеников сюда" the banner under it (layout).

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins.

- "Status is never colour alone: success, neutral and danger always carry an icon and a word."
  `design-code.md#Direction` (the item badge has no icon today; see D4)
- "Icon (`--icon-size-small`) + word, `--text-small`, weight 600 ... `--radius`, no wrapping. Tones:
  neutral, success, danger" `design-code.md#Components/Badge`
- "Edit actions on part and item heads (Rename, Up, Down, Delete) are words only, in muted text
  colour (hover: text colour)." `design-code.md#Buttons, icons and tooltips/Button roles`
- "Primary: accent fill ...; one primary per group. Secondary: surface fill, control border. Quiet:
  transparent" `design-code.md#Buttons, icons and tooltips/Button roles`
- "Meanings are fixed: ... `eye` is \"Preview as student\""
  `design-code.md#Buttons, icons and tooltips/Icons`
- "A part head: the part name (600) with its item count (`--text-small`, muted) ... \"Rename\",
  \"Up\", \"Down\" (muted words) on a second line." `design-code.md#Components/Builder`
- "A head shows its action lines when its part is in a source, or its items are none, loading or
  failed, or the width is below 64rem" `design-code.md#Components/Builder`
- "Lesson row: ... a muted state or count on its own line under the name." "part names start where
  the lesson name starts; part rows are `--row-action-size` high, muted `--text-small`"
  `design-code.md#Components/Tree (lesson tree)`
- "Loading (a request in flight): the button is disabled, its label becomes the progressive form
  ..., `aria-busy=\"true\"`, and its width does not change" `design-code.md#States`
- "`aria-disabled=\"true\"` and no native `disabled`, so focus stays on it" `design-code.md#States`
  (stated there for retry; reused per D3)
- "A form-level error is a banner." `design-code.md#States`
- "Error banners are `role=\"alert\"`; success and neutral banners are `role=\"status\"`."
  `design-code.md#Components/Banner`
- "When the pressed control disappears, focus moves to a named target, never to `<body>`"
  `design-code.md#Accessibility`
- "nothing is restored when the person moved focus to another control during the request."
  `design-code.md#Accessibility`
- "Parents lay children out with `gap`"; "Buttons never touch fields, cards or each other"
  `design-code.md#Space and shape`
- "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ..., not by truncating."
  `design-code.md#Layout and screens`
- "At 360 every page fits without horizontal scroll" `design-code.md#Layout and screens`
- "In Russian copy a one-letter word is followed by a non-breaking space (U+00A0)." «Status badges
  agree with «учётная запись» (feminine)». `design-code.md#Copy and languages`
- "A new control is not made smaller than `--control-height`"; "Reuse an existing token first".
  `project-rules.md#Resolved conflicts` (C18, C3)
- "An action keeps the same name through the whole flow, so a button that says \"Publish\" leads to
  a message that says \"Published\"." `frontend-design-copy.md#Writing in the interface`
- "Error messages use plain language ... the error shown next to its source"
  `critique-rubric.md#9. Help users recognise, diagnose and recover from errors`
- "Keep the primary action easy to find"; "If it is said elsewhere, do not repeat it here."
  `visual-colour.md#Apply at system scale`, `visual-passes.md#Simplify`
- "Use live regions to announce dynamic content changes without moving focus."
  `accessibility.md#Live regions (4.1.3)`
- "Focus order: Logical and follows visual order" `accessibility.md#Testing checklist`
- "Destructive actions need a confirmation ... or an undo window" does not apply: show and hide are
  reversible and the issue rules out a dialog. `checklist.md#Navigation & State`

### Shot list

1. Full, en: lesson page, tree in place, hidden and visible parts, "Show all hidden parts" (main
   screen). Plus one "before" shot of the same page from `main`.
2. Full, en: preview with "Hidden parts are not shown here." (line placement).
3. Full, en: import viewer with the ended draft result (new `checkItems`).
4. Crop: a visible part head revealed, with "Hide from students" (new button).
5. Crop: visible part head with the 409 alert (error placement).
6. Crop: tree with a current hidden part (bar over two lines).
7. Crop: dialog notice (longer banner).

- no shot: ru and 360 (live-check items); busy states (Vitest aria-disabled tests); select mode
  (Vitest); success banner (Vitest).
- no shot (lines added for states the report gave none): participant panel with nothing left to
  count (Vitest, R31-S6 third run); show-all failure banner (Vitest); preview
  with all parts hidden (live-check item); live page hidden part and refused follow (live-check
  item); move dialog message and hint (Vitest); participant row without an answer block (Vitest).

## Size estimate (production lines, added or changed)

| File (`frontend/src/`) | Lines |
|---|---|
| `api/parts.ts` | 30 |
| `pages/LessonPage.tsx` | 190 |
| `ui/useRevealedParts.ts` | 10 |
| `ui/PartOutline.tsx` and its CSS | 40 |
| `ui/LessonTree.tsx` and its CSS | 30 |
| `ui/ItemRows.tsx` | 10 |
| `pages/LessonPreviewPage.tsx` | 10 |
| `pages/LessonParts.tsx` | 15 |
| `pages/LiveTeacherPage.tsx` | 30 |
| `pages/useLiveFollow.ts` | 40 |
| `pages/useLessonPreview.ts` | 25 |
| `pages/liveAnswerCounts.ts` | 10 |
| `pages/LiveStudentAnswers.tsx` | 3 |
| `pages/useLiveAnswers.ts` | 5 |
| `pages/HomeworkDialog.tsx` | 5 |
| `pages/MoveItemDialog.tsx` | 15 |
| `i18n/en.json`, `i18n/ru.json` | 60 |
| Total | about 530 |

Below 800: one PR (D18).

## Decisions to check (texts for `design-code.md`, not edited in this PR)

- Direction: "A neutral mark that repeats a word only ("Hidden from students") may have no icon."
- Builder: "A head shows its action lines also when its part is hidden from students." and "Show to
  students" / "Hide from students" join the muted words of the second line.
- Tree: "A hidden part has the muted line "Hidden from students" under its name."
- States (a departure from "Loading"): "A show or hide of a part keeps its label while it runs and
  is `aria-disabled`."

## Risks / Trade-offs

- [`toPart` forgets `hidden`: every part reads as visible] → a test of `api/parts.ts`.
- [A show or hide elsewhere is not seen until the page reads the parts again] → accepted; a press
  on a done state answers 200 and the page adopts it; follow, homework and move refusals read the
  parts.
- [Another lesson's parts in the tree are cached and may show an old mark] → accepted, as titles.
- [Filtering in a shared place would also hide parts on the live page] → decision 10.

## Migration Plan

Frontend only; deploy as usual, roll back by reverting the PR. No Flyway migration, no new
dependency.
