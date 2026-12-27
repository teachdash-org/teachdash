# Design

## Context

`pages/LiveTeacherPage.tsx` shows a row for each participant who is both in `session.participants` (ids and names, from session reads) and in `marks` (membership and flags, from `state`; before the first `state` the session list alone). `state` replaces `marks`, `presence-changed` updates only ids already there, and a `state` id with no name is dropped from the list with no read. `pages/StartLiveDialog.tsx` holds the list, the ticks, the reads and "Open the lesson" of the start dialog. `live-lesson` R16 and R17 give the add request and the events `participant-added` and `participant-removed` (the second up to two heartbeats late). Behaviour: the spec delta; decisions: proposal.md "Clarifications".

## Goals / Non-Goals

**Goals:** R17 and R18, and R2 as modified, with the start dialog unchanged and its tests untouched.

**Non-Goals:** removing a student by hand, `content-changed` (#1223), `ping` and reconnect (#1248), the "Focus" button look.

## Decisions

### Components and state

- `pages/useStudentPick.ts`: extracted from `StartLiveDialog`: the list, the ticks, the banner, the retry, "Open the lesson", the re-read with its 10 s limit and the pending focus. Its parameters: tick all or none at first, the limit, the excluded ids, the "changed" text and what a 404 of a list read does. Each dialog keeps its own submit. The start dialog keeps its behaviour, and `StartLiveDialog.test.tsx` stays unchanged and proves it. Rejected: a mode prop on `StartLiveDialog` (title, ticks, limit, empty state, submit and failures would all branch in one file) and a copy (about 200 duplicated lines).
- `pages/useLiveMembers.ts`: the members and marks, the presence read and `applyAnswer`.
- `pages/LiveAddStudentsDialog.tsx` (A19). `Dialog`, `DialogActions`, `StudentPickList`, `useSubmit`, `usePendingFocus` and `useRefocusAfterError` are used as they are.
- The dialog's state lives in `LiveTeacherPage`, as `ending` does: the pressed button while open, rendered only while `running`. So 409 `LIVE_SESSION_ENDED`, a stream `ended` and a lesson deleted meanwhile unmount it, `Dialog`'s `fallbackFocus={title}` takes the focus, and a late answer is ignored by `mounted`. No extra code for that path.
- The candidates are the course list minus the member ids (`marks`; the session list before the first `state`), not minus the named rows, so a student added elsewhere leaves the dialog before the presence read answers. They are derived at render. Places are 30 minus the number of members. Ticks of students who are no longer candidates are pruned, so they neither count against the places nor are sent. While the add request is pending the candidates are those of the press (A13).

### The add request and the reads of the dialog

- `api/liveSessions.ts` gets the add (`POST .../participants`, the answer read by the session's shape check) and the presence read (`GET .../presence`, `{participants: [{studentId, name, connected}], teacherConnected}`, with a shape check).
- 404 of the add: the page's session read (`checkSession`, 404 or `endedAt` sets the ended state), else the list re-read with the "changed" banner. Not `load('again')`, whose 404 gives the not-found state while web-live-lesson R3-S9 shows ended for a deleted lesson. A session read that fails otherwise counts as not ended.
- A 404 of a list read in this dialog never calls the start dialog's `onGone` behaviour (the lesson page's not-found): it goes through the same session read, and while the session runs the list is read at most once more by itself (A29). On the first read that second read brings no banner; a second 404 gives "could not be loaded" with "Try again". The re-read after the add's 404 is that one re-read. The bound holds for every later list 404. A 404 of "Open the lesson" re-reads the list, as in the start dialog.
- 400 `TOO_LONG`: the session read, applied to the page as the table under "The page follows the events" says, so its participants become members (A20), then the limit text in the banner, the hint hidden (A27); with none left the dialog is in its no-place state and `live.add.full` stands as the error banner, not as the hint (A31). The number in the limit text (banner or field error) is always the current number of places; the banner stays until the next press of "Add" and the field error goes once the ticks fit (A30). The `live.add.full` banner is the exception: it stands only while no place is left (A33). A failed session read leaves the places as the page knows them.
- No place left with ticks present (A26): every box is disabled, the ticks stay shown, the text is `live.add.full` (the muted hint; the error banner after a `TOO_LONG` that itself left no place, A31), no limit text stands and "Cancel" is alone; the limit banner and field error are dropped for good: neither returns when a place is free again (A30); when a place is free again the boxes are enabled with the kept ticks, the `live.add.full` banner goes and the hint with the real number of places returns when the students to add exceed the places (A33); that banner does not come back by itself, so places running out again with no new `TOO_LONG` that itself left no place give the muted hint (A33a). The limit text never says 0.
- The reads inside the pending dialog are aborted after 10 s, as in the start dialog; the `POST` and the `PUT` keep the client's 30 s limit.

### The page follows the events

- `participant-added` and `participant-removed` join `LiveEvents` and `EVENT_NAMES` in `api/useLiveStream.ts`.
- `participant-removed`: delete the id from `marks`. That is the path of a newer `state`: row, counts and answers go; an open panel closes with "{name} is no longer in this live lesson." or stays with unsent text; a focused row moves focus to the heading "Students".
- `participant-added`: put an id that is absent from `marks` into it with an unknown flag at once (else a following `presence-changed` is lost); one already there keeps its flag. Then ask for a presence read. One read returns everybody: at most one in flight plus one trailing, so 30 events give two reads; 10 s abort.
- Triggers of the presence read: the event, a `state` that names a member with no name, and a restore (through that `state`). It is asked for from the triggers, not derived from "a member has no name": a removed student the tick has not yet told of would loop it. A failed read is repeated after 2, 5, 10, then every 30 s while a member lacks a name or a mark (A14, A24). A successful read asked for after the event or `state` that brought the id, and without that student, ends the asking for them: they are gone, and the removal follows. A waiting repeat is dropped when the session ends and when the page is left.
- One rule for every source of membership; a member is an id in `marks` (before the first `state`, in the session list):

| Source | Adds members | Removes members | Names | Flags |
|---|---|---|---|---|
| `participant-added` | its id, if absent | none | none (asks for the presence read) | unknown for an id it adds; a present one keeps its flag |
| `participant-removed` | none | its id | none | go with the id |
| `state` | every id it names | every id it does not name | none (a member with no name asks for the presence read) | its own |
| 200 of the add | the submitted ids that are absent, except ids removed since the send; none when a `state` was received after the send (A28) | none | merges all its participants' | unknown for an id it adds; a present one keeps its flag |
| session read after `TOO_LONG` | its participants that are absent, except ids removed since it started; none when a `state` was received after the add's send (A28) | none | merges all its participants' | as the 200 |
| presence read | none | none | supplies them | only where still unknown |

- So a presence answer cannot undo a later `participant-removed`, `state` or `presence-changed`, and a late 200 cannot restore a removed student: after a newer `state` the stream tells additions and removals itself. After the session ended a presence answer is ignored; a 404 of it runs `checkSession`.
- After the 200 the later events are no-ops apart from one presence read. Rows are keyed by id, so there is one row per student, in the server's name order.
- A session read that started before the latest merge of names resolves late and would drop an added student's name (report 2, R-a). Such a read does not take those names away. The slice does it either by dropping the names of a read older than the last merge or by asking for the presence read after applying one; in the second case a presence 404's own session read must not start the next presence read at once. R18-S11 proves it.
- Answers need no new code: once a row is named, the store of #506 reads that student (four at a time; while no item is counted, `nothingCounted`, #1230, only once that ends); a removed student's entry is dropped (kept while their panel is open); added again, they are read afresh.
- `live.add.done` uses the page's answer region (`answerNews`); its count is the number of students sent. The region is emptied when the dialog opens (A25), not in the handler that writes the text: React batches the two, and a second "Students added: 1." would change no DOM.

### #1223 and #1248

No open PR; textual merges only. #1223 edits the same `LiveEvents` and `EVENT_NAMES` lines, the handler object of `useLiveStream` in `LiveTeacherPage` and `onRestored` (today `answers.restore` passed directly; with both changes a composed function). #1248 adds `ping` to the same two lists; its replacement of a silent stream ends in `state` plus `onRestored`, which the triggers above cover.

### Dependencies and data

No new dependency, token, radius or shadow. No Flyway migration.

## Tests

- New: the dialog's scenarios in `pages/LiveAddStudentsDialog.test.tsx`, R18 and R2-S18 in `pages/LiveTeacherParticipants.test.tsx` (names are a suggestion).
- Changed: `i18n/busyLabels.test.ts`, one line (`live.add.adding`, A11).
- `pages/LiveTeacherAnswers.test.tsx` `[web-live-lesson/R7-S6]`, second run: it sends a `state` naming two ids its session lists nobody for, so the page now sends a presence read. The test is left unchanged: its fake backend answers that url 404, the session read says running with no participants, no row or count appears, and its assertions count answer reads only. Should the slice find it failing, it adds a presence route that answers no participants to that run (an addition, no assertion touched) and reports it.
- No other existing test is expected to change (reading, not a run).
- Not tested: a 401 of the dialog's requests (the client's own handling for every request, covered by `web-auth`); the stream dropped by 30 adds with drafts overflowing its queue (server behaviour; the page recovers by R18-S5 and R18-S9); 360 px, keyboard-only use, real double Escape and screen reader output (live check below).

## Risks / Trade-offs

- [The extraction changes the start dialog] → its tests stay unchanged; the slice that extracts runs them first.
- [30 adds with drafts can exceed a teacher stream's queue of 64 tasks] → the stream reconnects; `state` and the 200 cover it.
- [All item counts go blank until every new student's first read ends] → accepted (A12).
- [A presence read that keeps failing leaves an added student unlisted, or a listed one with no mark, with no word] → accepted (A14, EML).

## Open Questions

None.

## Migration Plan

None: static frontend files.

## UI design

### Screens touched

- The teacher's running live page, `/teacher/live/<id>`: the participants panel gets the button.
- New: the "Add students" dialog.

### Layout (desktop and 360 px)

```
participants panel                dialog, 1280                        360
| Students           |            + Add students               [x] +  (as the start
| + Add students     |            | Students                       |   dialog: 100% -
| Анна Петрова  (ok) |            | [ ] Вера Щукина                |   2 x space-group,
| Борис Ёлкин   (..) |            | [ ] Глеб Жуков   (lock) Closed |   foot stacked)
                                  |                [Open the lesson]|
                                  |                  [Cancel] [Add] |
                                  +--------------------------------+
```

### States per screen

| State | Dialog and focus |
|---|---|
| Loading | "Loading…", "Cancel" enabled, "Add" disabled |
| Load failed | banner `live.start.loadFailed`; "Try again" in the place of "Add" |
| List | nothing ticked; no hint unless the students to add exceed the places |
| A list read answers 404 | session read; running: one more read, no banner on the first read; second 404: as Load failed |
| Everyone in | `live.add.everyone`, "Cancel" only |
| Course without students | `live.start.noStudents`, "Go to the course", "Cancel" only |
| Only closed left | list, boxes disabled, "Open the lesson"; "Add" then `choose`, focus on the first "Open the lesson" |
| No place left | list, every box disabled, ticks kept shown, `live.add.full` as the hint, no limit text, "Open the lesson", "Cancel" only; a freed place enables the boxes, drops the `full` banner and brings back no limit banner or field error |
| Nothing ticked | field error `choose`, focus on the first enabled box |
| More ticks than places | field error `live.add.limit`, the hint hidden, nothing sent |
| Opening | that button "Opening…", other row buttons, "Cancel", close, "Add" disabled |
| Opening failed / 404 | banner above the foot, focus on the pressed button / list re-read, `live.add.changed` |
| Adding | every control disabled, "Adding…", same width; Escape and a second Escape do nothing |
| 200 (success) | dialog gone, focus on "Add students", announcement |
| 409 ended | dialog gone, ended state, focus on the `h1` |
| 409 `LESSON_NOT_OPEN`, 404 | (404: session read first) list re-read, `live.add.changed`, focus on "Add" ("Cancel" when there is none); re-read fails: "Try again" |
| 400 `TOO_LONG` | session read, its participants listed, limit text with the current places in the banner, the hint hidden, ticks kept; none left: as No place left, with `live.add.full` as the error banner and no hint, until a place is free |
| 403, network, 5xx, timeout | `errorMessage` banner, ticks kept, focus on "Add" ("Cancel" when there is none) |
| 401 | the app's own session handling |
| Cancel, close, Escape | no request, focus on "Add students" |
| Session ends elsewhere | dialog unmounts, focus on the `h1`, a late answer ignored |

The page: the button is there while running with the list shown; absent with an answers panel, ended and not found. An added student's row: no row without a name, then the mark room and "Loading…" until the answers are read.

### Copy (i18n keys and text)

New keys in a `live.add` object placed in the `live` section next to `live.start`; no key is moved.

| Key | en | ru |
|---|---|---|
| `live.add.action` (button, title) | Add students | Добавить учеников |
| `live.add.submit` | Add | Добавить |
| `live.add.adding` | Adding… | Добавляем… |
| `live.add.everyone` | Every student of the course is already in the lesson. | Все ученики курса уже на уроке. |
| `live.add.limit_one` | You can choose up to {{count, number}} more student. | Можно выбрать ещё не больше {{count, number}} ученика. |
| `live.add.limit_few`, `_many` (ru) | | Можно выбрать ещё не больше {{count, number}} учеников. |
| `live.add.limit_other` | You can choose up to {{count, number}} more students. | Можно выбрать ещё не больше {{count, number}} учеников. |
| `live.add.full` | The live lesson already has 30 students. | В онлайн-уроке уже 30 учеников. |
| `live.add.changed` | The list of students has changed. Check your choice and add again. | Список учеников изменился. Проверьте выбор и добавьте снова. |
| `live.add.done` | Students added: {{count, number}}. | Добавлены ученики: {{count, number}}. |

In `ru`, U+00A0 follows a one-letter word («и добавьте», «В онлайн-уроке») and joins a number with its unit («30 учеников», «{{count, number}} ученика»); always ё. Reused: `live.start.{openLesson, openLessonFor, opening, cancel, loadFailed, choose, noStudents}`, `parts.toCourse`, `lessonAccess.state.closed`, `courseStudents.title` (the legend), `ui.*`, `errors.*`.

### A11y (focus order, keyboard, aria)

- The button is a native button before the list in the panel's tab order.
- Dialog order: close, then per row the checkbox and, when closed, "Open the lesson", then "Cancel", then "Add". First focus "Cancel" (departure A8).
- The list is the fieldset of `StudentPickList` named "Students"; errors are alerts; the success text is in the page's existing status region, which is in the page before its text changes.
- Focus never falls to `<body>`: in the dialog a focused row or box that becomes disabled, and any focused control that is removed (a row, "Add"), sends it to "Cancel"; after success and after closing, to the button; when the page stops running, to the `h1`; a removed participant's focused row on the page, to the heading "Students". Nothing is restored when the person moved focus elsewhere during a request.

### Components and tokens

Reused: `Dialog`, `DialogActions`, `StudentPickList`, `Button`, `ButtonRow` (`flush startEdge`), `StatusMessage`, `Text`, `TextLink`, `LiveStatus`, the `plus` icon. New: `pages/LiveAddStudentsDialog`, `pages/useStudentPick`; no new `ui/` component. New tokens, radius, shadow, icon: none.

### Departures from the design code

- A2: the busy label «Добавляем…». `design-code.md#Copy and languages`: "A busy label on a button is a noun too".
- A8: first focus "Cancel" also once the list is there. `design-code.md#Components/Dialog`: "First focus skips the head close button and goes to the first field, or to the safe choice when there are no fields".
- A14: a failed presence read shows nothing and is retried silently. `design-code.md#Components/Dialog`: "a load error's "Try again" takes the primary's place in the foot"; `critique-rubric.md#1`: "Keep users informed about what's happening through timely feedback".

### Visual plan

Valid for both widths. No new token, radius, shadow or icon; reused `plus`, `--space-group`, `--space-block`, `--color-*` through existing components.

- **Panel, running (0, 1, 30):** `h2` "Students" (primary of the panel), quiet `plus` "Add students" (tertiary), then rows. Label on the content edge. At 30 it scrolls with the panel's content. `--space-group` before the list or the empty text.
- **Panel, empty:** heading, button, `live.noStudents` as today (C14: text plus action).
- **Panel, answers open / ended / not found:** unchanged, no button.
- **360:** the panel stays under the lesson with its divider; the button at its own width, not full width; nothing sideways.
- **Dialog, list:** `--dialog-width`, centred; title "Add students" (`--text-large`), close; legend "Students" (600); muted `--text-small` hint when needed; rows as the start dialog (30dvh scroll); foot "Cancel" secondary, "Add" primary. Primary of the screen: "Add".
- **Dialog, loading / load failed:** muted "Loading…", disabled "Add" / danger banner, "Try again" in its place.
- **Dialog, everyone in / no students:** muted text (link for the second), "Cancel" only.
- **Dialog, no places:** list with every box disabled, any ticks still shown, the `full` line as the hint (after a `TOO_LONG` that itself left no place, until a place is free, as the danger banner above the foot, with no hint), "Cancel" only.
- **Dialog, nothing ticked / too many:** `FieldError` under the list; with the limit text there is no hint.
- **Dialog, opening / adding:** busy label at unchanged width, the rest at `--opacity-disabled`.
- **Dialog, banners:** danger banner above the foot; with the limit text in it there is no hint.
- **Density:** as the start dialog and the course screen's Students section.

For the events:

No new visual element, token or layout from the events; angle 1's plan holds. Width 1280 and 360 alike.

- **Added row, name known, reads pending:** name (primary), empty mark room, muted "Loading…" with "Answers"; item counts keep an empty line.
- **Added row, loaded:** as any row. **Removed:** the row goes; the empty panel shows `live.noStudents` with "Add students".
- **Open answers panel:** unchanged R9 looks (closes, or stays with the neutral "left" status).
- **Dialog, adding:** candidates frozen as at the press (Q13).

### Live-check items

Teacher account, `/teacher/live/<id>` (the items for events follow).

- `ru` and `en`, 360 px: button and panel with 0 and 30 long Cyrillic names; dialog with closed rows, foot stacked, no horizontal scroll (shots 17 and 18 show the 360 px layout in `en`; `ru`, 0 and 30 names and a real phone are checked here).
- `ru`, 1280: dialog hint, banners and foot wrap cleanly (locale).
- Width 1023/1024 and `main` 59rem: the button stays with the heading when the panel moves below the text (intermediate widths).
- Keyboard, Safari too: panel, "Add students", Enter, Tab rows, Escape back to the button; after "Add" the focus is on it (focus not in shots; Safari).
- Double Escape and the close button while "Adding…" on a slow network (timing).
- Screen reader: after "Add" the count is heard once (assistive technology).
- Lesson deleted and session ended from another tab with the dialog open (two tabs).
- Two tabs with fewer places than ticks (two tabs).

For the events:

Teacher account, `/teacher/live/<id>` (none is a shot: two tabs or timing).

- Add in tab B: tab A shows each student once, with mark and counts.
- Close the lesson for a participant: the row goes within two heartbeats; with their panel open and a comment typed it stays with the notice.
- Add up to 30 at once: the list and counts settle; the Network tab shows about two presence reads.
- Offline in tab A, add in tab B, back online: tab A lists the new students.
- Dialog open in tab A, add the same student in tab B: the row and tick go, focus stays in the dialog.
- An added student who opens the lesson turns "Connected" (their page polls every 15 s).

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- `design-code.md#Direction`: "A calm working tool"; accent "used rarely, for actions and place, never for status"; "Status is never colour alone"; "No dead space".
- `design-code.md#Buttons, icons and tooltips/Button roles`: "Primary: accent fill, on-accent text; one primary per group. Secondary: surface fill, control border. Quiet: transparent"; "Create and page-level quiet actions are icon + word in text colour ... Their icon is `plus`"; "Create teacher" (the dialog's submit) has no icon.
- `design-code.md#Buttons, icons and tooltips/Button roles`: quiet groups under a heading are shifted so the glyph "is on the content edge from `64rem` and nearer it below".
- `design-code.md#Components/Builder`: course screen: "an `h2` "Students", the quiet "Assign student" button under it".
- `design-code.md#Buttons, icons and tooltips/Tooltips and icon-only buttons`: at 360 only close, chevrons, back and the like are icon-only; "Other buttons show their label."
- `design-code.md#Components/Lesson and homework (student)`: the side panel "sits beside the text from a main width of `59rem` ... is sticky and scrolls inside. Below `59rem` it moves below the text".
- `design-code.md#Components/Badge`: "Icon (`--icon-size-small`) + word, `--text-small`, weight 600 ... no wrapping."
- `design-code.md#Components/Banner`: "Error banners are `role="alert"`; success and neutral banners are `role="status"`."
- `design-code.md#Components/Dialog`: "The safe choice comes first"; "First focus skips the head close button and goes to the first field, or to the safe choice when there are no fields"; "a load error's "Try again" takes the primary's place in the foot"; "Form dialogs stay centred, their errors above the footer."
- `design-code.md#States`: loading button "disabled, its label becomes the progressive form ..., `aria-busy="true"`, and its width does not change"; "Page loading is the text "Loading…""; "Empty: text that says what is missing and, where there is one, a `src/ui/` action"; "A form-level error is a banner."
- `design-code.md#Space and shape`: space by role; "Parents lay children out with `gap`"; "Buttons never touch fields, cards or each other"; "Shadow only on overlays".
- `design-code.md#Layout and screens`: "At 360 every page fits without horizontal scroll"; Russian is absorbed "with wrapping ..., not by truncating."
- `design-code.md#Accessibility`: "A pending request keeps the dialog open"; "A dialog that closes returns focus to the element that opened it, unless the confirmed action removed that element"; "When the pressed control disappears, focus moves to a named target, never to `<body>`"; "nothing is restored when the person moved focus to another control during the request".
- `design-code.md#Copy and languages`: formal «вы»; "action buttons are verbs in the infinitive"; "A busy label on a button is a noun"; a non-breaking space after a one-letter word and between a number and its unit; always ё; no «пожалуйста».
- `project-rules.md#Base rules`: pages "import no CSS and set no `className`: they use `src/ui/` components"; C3 tokens only; C10 neutral, second person; C14 "Empty states are text plus a `src/ui/` action"; C16 no new icon set.
- `frontend-design-copy.md#Writing in the interface`: "An action keeps the same name through the whole flow".
- `critique-rubric.md#5. Error prevention`: "constraints that prevent invalid input"; "work kept when something fails".
- `checklist.md#Forms`: "label + control share single hit target"; "Submit button stays enabled until request starts".
- `accessibility.md#Live regions (4.1.3)`: "announce dynamic content changes without moving focus."
- Code rule, `ui/StatusMessage.tsx`: a success or neutral message is announced only if its status region was in the page before it; use the page's existing `LiveStatus` regions.

### Shot list

Desktop 1280x800 unless a line says 360 px, `en`, states forced with stubs.

1. Full: running page with participants and the new button.
2. Full: the dialog with open and closed candidates, one long Cyrillic name (the list with no hint).
3. Full: running page with no participants, button and empty text.
- 17. Full, 360 px: running page, the panel under the lesson with the button and a long Cyrillic name.
- 18. Full, 360 px: the dialog with open and closed candidates, the foot stacked.
- Before: crop of the panel head (heading and first row).
- Crops: 4 loading; 5 load failed; 6 everyone in; 7 no students with link; 8 fewer places than candidates, at the limit ticked (hint, disabled boxes); 9 no places left, nothing ticked; 10 nothing ticked error; 11 a row "Opening…"; 12 "Adding…"; 13 list-changed banner; 14 request error banner; 15 panel with 30 names, button at the top (scroll); 16 panel with 1 participant; 19 more ticks than places, the field error with the hint hidden; 20 an added row, loaded; 21 the `TOO_LONG` banner with the hint hidden; 22 no places left with kept ticks.
- no shot: `TOO_LONG` leaving no place (the list and foot of 22, the banner look of 21 with the `full` line).
- no shot: only closed students left (the rows of 2 with no open one).
- no shot: opening failed (the banner of 14); a 404 of an opening, a 409 `LESSON_NOT_OPEN` or a 404 of the add (the banner of 13).
- no shot: a list read's 404, twice (the look of 5); its one re-read (the look of 4).
- no shot: success focus and announcement (tests, live check); 401 (the app's own session handling).
- no shot: cancel, close, Escape (no new look).
- no shot: 409 ended, session ended elsewhere or gone (the existing ended state; tests of R17).
- no shot: answers panel, ended, not found (no button, unchanged).
- no shot: added row with reads pending (the look of web-live-lesson R7-S3); removed row (the list without it, as 1 or 3); open answers panel (unchanged R9 looks); dialog frozen while adding (the look of 12).
- More than 3-5 crops: each is a distinct look of the new dialog or panel, as in the start dialog's list.
