# Design

## Context

See proposal.md. Paths are relative to `frontend/src/`. Decision numbers are those of the proposal's Clarifications.

- `pages/LiveTeacherPage.tsx` holds the session read, the marks from the stream and the `ended` flag. Its one `useLiveStream` call handles `state` and `presence-changed` only; `answer-saved`, `onLost` and `onRestored` are unused.
- `useLiveStream` starts its 8 s "lost" timer when it mounts, so `onLost` also fires when no `state` ever came (checked in `api/useLiveStream.ts`); the first `state` after that calls `onRestored`, after the `state` handler.
- No request helper with a timeout exists to reuse: `apiRequest` never times out, and `useLiveStream` and `useLiveSessionPoll` each set their own `AbortController` and `setTimeout`. `AbortSignal.any` is not available on iOS 16.4.
- `useLessonPreview` reads the parts, then each part's items on its own (`loading`, `failed` or `ready`). An answerable item is one whose registry entry has `AnswerResult`; `LessonParts` leaves hidden items out.
- `listStudentResults(courseId, studentId, lessonId, signal)` (`api/studentResults.ts`) types the read of one student's answers. `pages/useStudentResults.ts` is shaped for its page (course, "To check" list, not-found state) and is not reused.
- The results list and its row behaviour are inline in `pages/StudentResultsPage.tsx`; `ui/AnswerResultItem`, `ui/AnswerReview`, `ui/CommentReview` and `ui/useRowReview` are already shared.

## Goals / Non-Goals

**Goals:** counters and a detail panel that read from one store, so they cannot disagree; no typed text lost by a re-read, an end or a leave; an item slot #507 can share.

**Non-Goals:** see proposal "Out of scope". No Flyway migration, no new dependency, no new or changed token, radius or shadow. Same origin only (constitution §10). The frontend logs nothing: no answer, answer count or name goes to the console or analytics (constitution §5). The backend checks access (constitution §3, §8). Learning content keeps the course's `lang`, for `en` and `ru` courses alike (§9).

## Decisions

### The answers store

`pages/useLiveAnswers.ts`, one entry per listed participant: the last applied `answers` (or none), whether the latest read failed, and whether a retry is pending. The page, the rows, the counters and the panel read only from it.

- **When reads run.** The store is started by the first `state`, or by `onLost` when that comes first. Reads are sent once it is started, the lesson and every part's items have settled, and there is at least one answerable item (decisions 13, 16). A participant who returns to the list is read anew. An `answer-saved` for a student who is not listed, or before the first read, is dropped: the first read covers it.
- **Coalescing.** Per student: `inFlight` and `dirty`. A request for a read while one is in flight only sets `dirty`; when it ends, exactly one more read starts. So two reads of one student never overlap, and an older result cannot replace a newer one. Each read carries a sequence number: the late answer of an aborted or timed out read is dropped.
- **Limit and order.** At most 4 reads at once, the others wait first in, first out. A read a row action or a "Try again" asks for goes to the head of the queue, so a teacher's write is not behind 30 students.
- **Timeout.** Each read has its own `AbortController` and a 20 s `setTimeout` from its start, not from its queueing. A timeout is a failure.
- **Failure.** `failed` is set and the last `answers` are kept. A student with `failed` set counts under "Not loaded" and in no numerator, and their row shows the error: rows and counters agree. The panel keeps showing the kept entries. A later successful read, an event's included, clears it.
- **Restore.** `onRestored` asks for a read of every listed student. When it follows the very `state` that started the reads, coalescing makes that one extra read each, which is harmless.
- **Row writes.** `reread(studentId)` is the `reread` of `useRowReview`. It resolves at the end of the first read that starts after the call (never one already in flight), with `ok` or `failed`; no row stays pending. It reads and applies for a departed student too, one who has left the list while their panel is kept: closing the lesson removes a participant while reads and review writes still succeed. That student's entry stays in the store until the panel closes.
- **End and unmount.** Unmount aborts everything. The end of the session aborts and drops every read that no row action waits for, and no event or restore starts one afterwards. `reread` still reads its one student, so a comment can be saved in a kept panel (decision 8). The panel's "Try again" is a `reread`, also for a departed student and after the end.
- **404.** A read answered 404 asks the page to check the session: one `GET` of the session shared by all 404s that arrive while it runs. No longer listed: the student leaves the list (the page applies the session's participants). 404 or `endedAt`: the ended state. Still listed, or the check failed: an ordinary failed read (decision 17), and a waiting `reread` resolves `failed`. When the check ends the session or finds the student gone, a waiting `reread` resolves `ok`. For a departed student, and after the end, a 404 makes no session check and resolves `ok`: a saved write then shows "Saved.", and a write that answered 404 shows the generic error (decision 9).

### New answers and the announcement

- An `answer-saved` adds its `itemId` to the student's named items and empties the answer region.
- When a result is applied over an earlier one, each named item that now has a new entry or a newer `submittedAt` is reported and removed from the names. Names the result does not show wait for the read that started after their event, and are dropped when that read ends.
- The first load keeps the names: an `answer-saved` while a student's first read is queued or in flight is kept, and there is no earlier result to compare with. The applied read that started after the event reports each named item it holds an entry for.
- A failed read, a "Try again" and a restore drop the names and report nothing. Without a name nothing is reported, so a first load with no event is silent. A verdict or a comment keeps `submittedAt`, a reset or restart removes the entry: neither is reported.
- The page reports only items it numbers (rendered and answerable). One message per applied read: the item form, with the part's title, for one item; the count form for more. It is written into a second `LiveStatus` in `LiveHead` (an optional prop, so the student page is unchanged). The region was emptied at the event, so a repeated text is read again. There is no queue: a newer message or event replaces or clears the text.

### Counts

A pure function over the preview's parts, the item types and the store gives: the ordered answerable item ids; per item its part, its number (its place among the shown items of that part, theory included, from 1; #507 counts the same way) and the answered count and the "not loaded" count, per student answered, correct, wrong and unchecked. Entries whose `itemId` is not among those ids are ignored (decision 11). Nothing is computed until every part's items read has settled; a failed part gives no ids until its retry succeeds, which changes totals and no number of another part (decisions 18, 22). A part always has a title (the backend requires one, `parts` R1 and R3), so headings and the announcement need no fallback. A counter shows its text once every listed student's first read has ended.

### Extraction from the results page

`pages/AnswerList.tsx` takes what both pages share: the `results.map` block with its five callbacks, the "answer gone" handling and keep-row-in-place. The host gives the answers, the `reread`, the ids, `lang`, the heading level, an optional number per item, optional part headings (for the panel), `onUnsaved`, and the element that scrolls (or none, for the window). Because the data source must call `beforeApply` before it applies a read, the extracted part gives that callback to the host before the data is rendered, and reports "answer gone" and the focus request to the host, which places the alert and names the heading (the results page: its `h1`; the panel: its `h2`).

**Grouping in the panel.** Part headings and entries are siblings of one flat keyed list (heading key: part id; entry key: item id), not entries nested in a part's section: an entry whose part arrives with a "Try again" then moves without a remount, and its typed text stays. A part heading is a `Section` with level 3 and no children, shown only for a part that has entries; parts stand in lesson order, entries in the read's order. An entry's heading is level 4 and its number is the item's number in its part; a hidden item keeps its part and has no number. An entry whose part the page does not know (a failed part, or an item added after the load) stands before the first part heading, at level 3 and with no number: there it reads as belonging to no part.

The to-check list, the course read, the back links and the `#answer-` anchor stay in the results page. The results page's DOM and behaviour do not change: `StudentResultsPage.test.tsx`, `StudentResultsReview.test.tsx`, `StudentResultsPageAttempts.test.tsx` and `useStudentResults.test.tsx` pass with no edit.

### Components and slots

| Piece | What it does |
|---|---|
| `ui/LiveItemTools.tsx` | The teacher's block of an item: a wrapping flex row (`gap: var(--space-group)`, a control after the text not touching it) that holds the counter first ("Item n" and "Answered", `--space-group` apart). #507's "Focus" button goes after the counter in the same row; `--space-button-gap` is only between controls. Its controls are not specified here (decision 20). |
| `pages/LiveStudentAnswers.tsx` | The detail: "Back to students", the `h2`, the two summary lines (only while the answers are loaded and the latest read did not fail), the status and error banners, `AnswerList` with part headings. The direct child of the `aside`, so from 59rem it is the sticky scroll box. |
| `ui/LiveParticipants.tsx` | A third block per row (counts and "Answers", or "Loading…", or the error). Its `h2` can take focus (`tabIndex={-1}`). |
| `ui/StateList.tsx` | An optional full-width `detail` per item. `AllStudentsDialog` passes none. |
| `ui/ProgressCounts.tsx` | An optional list of the counts to show; default all four. |
| `ui/Section.tsx`, `ui/AnswerResultItem.tsx` | An optional heading level (default 2); the panel uses 3 for a part title and 4 for an entry (3 for an entry with no known part). Level 4 is `--text-base`, `--weight-strong`, `--line-height`; a level 4 block follows a part heading at `--space-group`. Level 2 and 3 look as today; the part title keeps the level 2 look on purpose, because the student's name is always the first heading, directly under "Back to students" and followed by the summary lines, while part titles stand `--space-section` apart below; shot 3 checks it. |
| `pages/LessonParts.tsx`, `ui/LessonItemView.tsx`, `ui/LessonItem.tsx` | An optional `itemExtra(item, partId)` on `LessonParts`, passed through as `extra` and shown after the `h3` (first when untitled), outside `ItemBoundary` and `Translatable`. Not passed by the preview and the student pages, whose DOM does not change. The names are those of #507's design: one slot for both changes, and the PR that lands second reuses it (decision 25). This change adds no part slot. |

### Selection, the end and leaving

- The page holds the selected participant as `{studentId, name}` (the name outlives a session read that no longer lists them). Component state, not the URL (decision 2).
- The unsaved flag is `useUnsavedDrafts` in the page, handed to the panel; `useDraftLeaveGuard` asks for the rail, the menu and a tab close. "Back to students", the back link, the title bar's back button and "Go to the lesson" go through `guard.leave` or `guard.guardClick`.
- At the moment the session ends, or the selected participant leaves the list: with unsaved text the panel is latched as kept, and stays until "Back to students", also after a save; without, it is closed. The panel keeps its place in the tree, so the editor is not remounted.
- Browser Back and Forward are not guarded (#666, `ui/LeaveGuard.tsx`); the guard covers the page's own controls and a tab close.

### Existing tests and e2e specs that change

- `pages/LiveTeacherPage.test.tsx`: the `statuses()` expectations get one more entry (`''`, the answer region). No assertion is removed (decision 19).
- The same file's `backend` helper also gets default routes answering `[]` for the answers of `a` and `b`. Two existing tests (R2-S10, R3-S6) have answerable items, and without the routes their reads answer 404 and send the session read that R3-S6 counts. Setup only, no assertion changes.
- `e2e/liveLesson.spec.ts`: two tests are added (R7-S10, R9-S16); none is edited. R2-S16's 30-name test has a lesson with no items, so it sends no answer read.
- No change: the results page tests, `LessonPreviewPage.test.tsx`, `StudentLivePage.test.tsx`, `AllStudentsDialog` and `ProgressCounts` tests.

New Vitest scenarios go in `pages/LiveTeacherAnswers.test.tsx` (`FakeEventSource`, stubbed `fetch`, fake timers for 8 s and 20 s), the store's own cases in `pages/useLiveAnswers.test.tsx`.

### Alternatives rejected

- A counting endpoint: a backend change; the existing read is enough for 30 students.
- One `useStudentResults` per participant: it also reads the course and the "To check" list, and holds page states.
- Abort and restart a read on a new event: a burst could starve the read; `dirty` gives exactly one more.
- Announce from the event alone: it also means reset, restart, verdict and comment.
- A second results component for the panel: the review rules would drift.
- The selected participant in the URL: browser Back is not guarded (#666) and would drop a draft.
- The detail under the list, an overlay or a third column: see UI design, D1.
- Sharing the connection region for answers: it would overwrite "Connection restored.".

## Risks / Trade-offs

- [30 reads failing at once give 30 alerts] -> accepted (decision 6); a quieter line would be a new banner variant.
- [A newer event or a second student's read replaces or clears the announcement] -> accepted, no queue (R8 allows it); the counts are right.
- [Another tab of the teacher marks an answer during its first read: it is announced as answered] -> accepted; there is no earlier result to tell it apart.
- [A save whose re-read fails shows the row's banner and the panel's] -> either "Try again" reads again and both go.
- [A resubmission raises the row alert also on an untouched row] -> kept (decision 14).
- [At 1024-1279 px the panel is `--side-panel-min`; matching, sort and picture results may be cramped] -> wraps; a live-check item.
- [A removed participant sends no event] -> they stay until the next `state` or their next 404, as in #504.
- [Lesson content is read once] -> an edit shows after a reload; numbers follow the loaded lesson (decisions 18, 22).

## Migration Plan

Frontend only; deploy and roll back with the image. No data change.

## UI design

D, B and X ids are those of the UI research report; the decisions on D and B are in the proposal's Clarifications.

### Screens touched

- The teacher's live page, `/teacher/live/:sessionId`: the lesson (item block), the participant list (rows), the side panel (detail view).
- The results page: its list is extracted; no visible change.

### Layout (desktop and 360 px)

```
1280                                                   360
| rail | Back: <lesson>              | Students         |    | < <course>              |
|      | <Lesson title>     (h1)     | Анна Петрова [v] |    |   <Lesson title>        |
|      | ...                         | Answered: 2 of 3 |    | ...                     |
|      | <part heading>              | v1  x0  o1       |    | <item title>            |
|      | <item title>                | Answers          |    | Item 2  Answered: 2 of 2|
|      | Item 2   Answered: 2 of 2   | ---------------- |    | <item>                  |
|      | <item>                      | Борис ...        |    | ----------------------- |
|      |                             |                  |    | Students (rows)         |

A participant open (the panel only):
| < Back to students       |
| Анна Петрова       (h2)  |
| Answered: 2 of 3         |
| v1  x0  o1               |
| <part title>       (h3)  |
| 2. <title>         (h4)  |
| result, answer, buttons  |
```

One column under `59rem` of `main`, the panel beside the text from `59rem` (X1, already built). The layout is one tree, so a resize remounts nothing.

### States per screen

| State | Item counter | Participant row | Detail |
|---|---|---|---|
| Items not all settled | none | name, badge | not reachable |
| No answerable item or no participant | none | name, badge | none |
| Loading a student | number, empty line | "Loading…", "Answers" | "Back to students", `h2`, "Loading…" |
| Nothing answered | "Answered: 0 of n" | "Answered: 0 of m", three zeros | "No answers yet." |
| Loaded | "Answered: k of n" | counts, "Answers" | the two summary lines, entries under their part titles |
| One read failed | adds "Not loaded: 1" | error banner and "Try again" | error above the kept entries, no summary lines and no "No answers yet."; a failed first read: "Back to students", `h2`, the error |
| Retry pending | unchanged | button `aria-disabled`, keeps focus | same |
| Connection lost | values stay | values stay | stays, nothing disabled |
| Restored | updates in place, no "Loading…" | same | same |
| Ended | gone with the lesson | gone with the list | closed, or kept with unsent text |
| Participant left | "of n" one less | row gone | closed, or kept with a neutral banner |

No participants: today's "No students in this live lesson.". Empty lesson or no answerable item: today's lesson area; rows show name and badge only, no button. Write states (saving, saved, failed, comment too long) are those of the results page.

### Copy (i18n keys and text)

New object `live.answers` in `en.json` and `ru.json`.

| Key | en | ru |
|---|---|---|
| `live.answers.item` | Item {{n, number}} | Элемент {{n, number}} |
| `live.answers.answeredBy` | Answered: {{answered, number}} of {{count, number}} | Ответили: {{answered, number}} из {{count, number}} |
| `live.answers.notLoaded` | Not loaded: {{count, number}} | Не загружено: {{count, number}} |
| `live.answers.answered` | Answered: {{answered, number}} of {{count, number}} | Отвечено: {{answered, number}} из {{count, number}} |
| `live.answers.correct` | Correct | Верно |
| `live.answers.wrong` | Not correct | Неверно |
| `live.answers.toCheck` | To check | На проверку |
| `live.answers.open` | Answers | Ответы |
| `live.answers.openFor` | Answers: {{name}} | Ответы: {{name}} |
| `live.answers.back` | Back to students | К списку учеников |
| `live.answers.loadFailed` | The answers could not be loaded. | Не удалось загрузить ответы. |
| `live.answers.announce` | {{name}} answered item {{n, number}} in “{{part}}”. | {{name}}: получен ответ на элемент {{n, number}} в части «{{part}}». |
| `live.answers.announceMany` | {{name}}: new answers: {{count, number}}. | {{name}}: новые ответы: {{count, number}}. |
| `live.answers.left` | {{name}} is no longer in this live lesson. | {{name}}: ученика больше нет в этом онлайн-уроке. |

In `ru` a one-letter word is followed by U+00A0. `{{part}}` is the part's title. The panel's part headings are the titles themselves, with no new key. The panel's result line keeps "Waiting for the teacher" as on the results page; the row says "To check". Reused: `ui.loading`, `ui.tryAgain`, `lessonResults.empty`, `lessonResults.review.*` (with `tryAgainFor` as the retry's name and `discardBody` in the dialog), `courseStudents.title`, `items.hidden.label`, `errors.generic`.

### A11y (focus order, keyboard, aria)

- D-focus. Open: focus to the student-name `h2` (`tabIndex={-1}`), the panel scrolled to its top (narrow: the heading scrolled into view). "Back to students": focus to that participant's "Answers" button (its "Try again" when the row shows an error; the list heading when the participant is gone). Changing participant goes through the list, so it is those two steps. Re-read: focus and caret stay. A selected answer reset while focus is in it: focus to the panel `h2` with the "no longer exists" alert. A participant who leaves with no draft while focus is in the panel: the list heading. A successful row retry: "Answers"; a successful panel retry: the `h2`; both only when the person did not move focus.
- D-focus swaps, whatever read causes them (a press, an event, a restore), and only when the removed element had the focus: "Answers" replaced by the row's error: that row's "Try again"; "Try again" replaced by success: that row's "Answers"; the row gone: the list heading; the panel's error gone: the panel `h2`; the control that opened "Discard changes?" gone because the session ended (back link, title bar back), at "Keep editing": the `h1`.
- X1 stacking as above. X2 a re-read moves no focus; a removed focused control hands focus to a named target, never `<body>`. X3 old values stay while a re-read runs; no spinner or skeleton; "Loading…" only for a first load. X4 counts are icon or word, never colour alone; `tabular-nums`; numbers through `Intl.NumberFormat`. X5 no key handler and no Escape for the panel: it is not a dialog, menu or picker. X6 no new token, radius, shadow or dependency.
- Order: the lesson, then the panel. Detail: "Back to students", then the entries' controls. Every action is a native button or link.
- Regions: the answer region (above) is apart from the connection region. A participant who left is announced there when the panel closes; a kept panel says it in its own neutral status, so each text stands in one region. Error banners are `role="alert"`. Presence changes are not announced.
- Panel content carries the course's `lang`; names and counts are in the UI language. Heading order in the panel: `h2` name, `h3` part title, `h4` entry; the part title carries the course's `lang`.

### Components and tokens

Reused: `HomeworkLayout`, `LiveHead`, `LiveParticipants`, `StateList` (+ detail), `ProgressCounts` (+ counts option), `LessonParts` / `LessonItemView` / `LessonItem` (+ `itemExtra` / `extra`), `Section` (+ heading level, also the panel's part headings) and `AnswerResultItem` (+ heading level), `AnswerReview`, `ErrorWithRetry`, `LiveStatus`, `StatusMessage`, `StatusBadge`, `Button` (with the `chevLeft` icon), `DiscardChangesDialog`. New: `pages/LiveStudentAnswers`, `pages/AnswerList`, `ui/LiveItemTools`. New tokens, radius, shadow, icon: none.

### Visual plan

**Running, list open, desktop (1280x800)**

- Primary: the lesson (`--text-reading`), unchanged. Secondary: the participant panel (`--side-panel-now`, 24rem here, `--color-background`, divider). Tertiary: the item counters.
- Item: title, then one row "Item 3" (the place in its part) + "Answered: 2 of 5": `--text-small`, `--line-height-small`, `--color-text-muted`, `tabular-nums`, `--space-group` between the two texts, wraps, `--space-group` below. No box, badge or icon. No title: the row is first.
- Participant row: name `--text-base`; badge as today; "Answered: 3 of 8" `--text-small` muted; counts via `ProgressCounts` small (success, danger, neutral tones with icon + word); "Answers" muted button, start-aligned on the text edge. Lines `--space-adjacent`, button `--space-inline` above, rows `--space-group` with `--color-divider`.
- Count and counter lines keep their height before data arrives, so nothing jumps.

**Student detail, desktop**

- Order: "Back to students" (quiet, `chevLeft`); `h2` name (`--text-large` 600); the two summary lines; then per part an `h3` part title (`--text-large` 600, wraps) and its `AnswerResultItem` blocks with `h4` headings "3. <title>" (`--text-base` 600), the first `--space-group` under the part title, blocks and parts `--space-section` apart, verdict buttons secondary, comment as on the results page; the part title keeps the level 2 look on purpose, because the student's name is always the first heading, directly under "Back to students" and followed by the summary lines, while part titles stand `--space-section` apart below; shot 3 checks it. One scroll box, `--space-page` by `--space-block` padding (existing).
- Primary inside the panel: each answer and its verdict pair. No primary-filled button except the comment's "Save".

**States**

- Nothing answered: rows "Answered: 0 of 8" with three zeros; counters "Answered: 0 of 5"; detail "No answers yet.".
- Loading a student: row "Loading…"; detail heading + "Loading…"; counter line empty until every first read has ended.
- One read failed: row banner + secondary "Try again" (full panel width, button below at its own width); others unchanged; counter adds "Not loaded: 1"; open detail keeps its entries, banner above them in place of the summary lines; after a failed first read the detail is the back button, the heading and the banner.
- Connection lost: existing neutral notice below the `h1`; all values stay, nothing dimmed. Restored: values update in place, no "Loading…".
- Ended: today's ended state; with a draft, the detail panel stays beside it. Removed participant: neutral banner in the kept panel.
- No participants and no answerable item: see "States per screen".

**360 px and below 59rem**

- One column: head, lesson, then the panel on `--color-surface` with a top divider (existing). Row lines wrap; counts wrap to two lines in Russian; buttons are `--control-height`, `--space-button-gap` apart; long names `overflow-wrap: anywhere`.
- Opening a student scrolls the heading into view; "Back to students" returns to the row.

### Live-check items

All routes `/teacher/live/<sessionId>`, teacher account, a session with 3 students and a lesson with free-text, photo or voice, matching and gap-fill items.

- 360 px, `en` and `ru`: rows, counters, detail with a comment editor open, discard dialog, failed row; no sideways scroll. Reason: phone is not shot.
- 1024x768 and 1150 px, `ru`: the 15rem panel with verdict buttons, matching, sort and picture results. Reason: width not shot.
- 1280x800, `ru`: list and detail. Reason: locale not shot.
- Keyboard only: open, type a comment, a student answers meanwhile (focus and text stay), "Back to students", "Keep editing". Reason: behaviour over time.
- VoiceOver: one announcement per answer, without the answer text; no flood after reconnect. Reason: not visible.
- Safari: the acted row keeps its place in the panel after "Mark correct"; a playing recording is not restarted by another answer. Reason: engine-specific.
- Network off 10 s and on; end the session from another tab while typing. Reason: live behaviour.
- 30 participants at 1280x800: panel scroll by keyboard. Reason: volume.
- An entry of an unknown part (a part whose items request fails): it stands before the first part heading, `h3`, no number. Reason: not shot.

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

**Direction and tokens**

- "One accent, petrol, used rarely, for actions and place, never for status"; "Status is never colour alone: success, neutral and danger always carry an icon and a word." (`design-code.md#Direction`)
- "`--text-small` ... the smallest size, never undercut: metadata, hints ... badges" (`design-code.md#Tokens/Type`); "Numbers in columns and counters use `font-variant-numeric: tabular-nums`"; "student content is never small". (`design-code.md#Type`)
- "Space by role: `--space-adjacent` inside a thing, `--space-inline` between siblings on a line, `--space-group` inside a group ..., `--space-block` between blocks and as pane padding". "Parents lay children out with `gap`". "Shadow only on overlays". "Buttons never touch fields, cards or each other". (`design-code.md#Space and shape`)
- Tokens only; reuse first. (`project-rules.md#Resolved conflicts`, C3)

**States**

- "Page loading is the text "Loading…" in the page body, with no spinner or skeleton until lists are real." "A list of unknown height reserves no space ... Space is reserved for what has a known height". (`design-code.md#States`)
- "Empty: text that says what is missing and, where there is one, a `src/ui/` action". "A form-level error is a banner." (`design-code.md#States`)
- The pending retry: "`aria-disabled="true"` and no native `disabled`, so focus stays on it". (`design-code.md#States`)
- "A banner fills its column or container, also when it has a retry; the retry button sits below it at its own width." "Error banners are `role="alert"`; success and neutral banners are `role="status"`." (`design-code.md#Components/Banner`)

**Buttons and icons**

- "one primary per group. Secondary: surface fill, control border. Quiet: transparent, text colour, hover fill." "Edit actions on part and item heads ... are words only, in muted text colour". "Do not append arrows to button text." (`design-code.md#Buttons, icons and tooltips/Button roles`)
- Meanings are fixed: `right`, `wrong`, `clock` are answer results; `chev-left` is the back button. (`design-code.md#Buttons, icons and tooltips/Icons`)
- Controls use `--control-height`; floor 24 CSS px. (`project-rules.md#Resolved conflicts`, C9)

**Layout**

- The side panel "sits beside the text from a main width of `59rem` ..., at `--side-panel-now` wide ..., with a left divider and the page background; it is sticky and scrolls inside. Below `59rem` it moves below the text". (`design-code.md#Components/Lesson and homework (student)`)
- "At 360 every page fits without horizontal scroll"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ..., not by truncating." (`design-code.md#Layout and screens`)
- "Spacing between groups must exceed spacing within groups". (`refactoring-ui.md#2. Spacing and sizing`)

**Copy**

- "neutral, sentence case, second person, no apologies" (`design-code.md#Copy and languages`); "A message says what happened and how to fix it." (`project-rules.md#Resolved conflicts`, C10)
- "A name stays in the base case through a colon form"; "In Russian copy a one-letter word is followed by a non-breaking space"; «» quotes, «…». (`design-code.md#Copy and languages`)

**Accessibility and focus**

- "When the pressed control disappears, focus moves to a named target, never to `<body>`". "nothing is restored when the person moved focus to another control during the request." (`design-code.md#Accessibility`)
- "Every sticky or fixed bottom bar ... reserves its height on the scrolling container with `scroll-padding-bottom`" (WCAG 2.4.11). (`design-code.md#Accessibility`)
- "Content blocks in a lesson carry the course's `lang`; the UI carries the UI language". (`design-code.md#Accessibility`)
- "Use live regions to announce dynamic content changes without moving focus." (`accessibility.md#Live regions (4.1.3)`); "Clear the container before writing to ensure the same message triggers a new announcement." (`accessibility-patterns.md#Live regions and notifications`)
- Icons that carry no information are `aria-hidden`; native elements first, no key handlers on a `<button>`. (`design-code.md#Accessibility`; `project-rules.md#Resolved conflicts`, C7)
- "Work kept when something fails (no wiped form)." (`critique-rubric.md#5. Error prevention`)

### Shot list

Desktop 1280x800, `en`.

1. Before: the running live page from `main` (the look changes).
2. Full: running, list open, mixed counts, counters on two items.
3. Full: a student open, with a "to check" answer, verdict buttons and a saved comment.
4. Full: ended with a kept draft: the one new combination of two states.
5. Crop: participant rows: loading, nothing answered, failed with "Try again".
6. Crop: item counter with "Not loaded: 1".
7. Crop: detail with "No answers yet.".
8. Crop: connection-lost notice above kept counts. Reason for the fourth crop: the issue names this state.
9. Crop: panel "Loading…". Reason: a state of the new panel that no other shot shows.
10. Crop: panel read-failed banner above kept entries. Reason: the only place a banner and answers stand together, without the summary lines.
11. Crop: kept panel with "… is no longer in this live lesson.". Reason: a new neutral banner, apart from the ended state of shot 4.
12. Crop: panel after a failed first read, nothing below the banner. Reason: the visual review found the state on no list.
13. Crop: the item counter of an item with no title. Reason: as 12; there the counter row comes first.
