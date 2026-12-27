# Proposal

## Why

A student who is late to the list cannot be added to a running live lesson from the teacher's page: the teacher has to end the lesson and start again. The backend for adding (#1243, `live-lesson` R16 and R17) and the answers on the live page (#506) are on `main`; this change is the frontend of the adding. It closes #1247.

Depends on #1243 and #506, both merged.

## Clarifications

Unattended run. D1-D6 come from the issue and the run's rules; A1-A34 were each decided on the engineer's delegation, as each entry says. "Report 1" and "report 2" are the two UI research reports of this change. **EML** marks an entry the engineer must look at; the others are routine.

### Decisions (given)

- **D1.** All of "Scope", "Decisions", "Edge cases" and "Out of scope" of issue #1247, the en and ru strings included.
- **D2.** `web-live-lesson` R17 (button and dialog) and R18 (list, counters and panel follow the two events) are ADDED, R2 is MODIFIED. Another requirement of `web-live-lesson` is MODIFIED only if research proves its text false after this change. New scenarios of R2 continue after R2-S17.
- **D3.** Open PRs checked 2026-12-27: only #1357 touches `web-live-lesson`, R6 only, so there is no overlap; none touches `LiveTeacherPage`, `StartLiveDialog`, `StudentPickList` or `useLiveStream`.
- **D4.** Not built here: `content-changed` (#1223), `ping` and reconnect (#1248). This change must not collide with them.
- **D5.** Undecided design questions: the option closest to the start dialog and easiest to undo, logged here.
- **D6.** In `en.json` and `ru.json` keys are added next to the own section, no other key is reordered; neutral tone. No new dependency (C16), no deleted or changed token, radius or shadow (C5).

### Answers after research

- **A1.** Decided by the main agent on the engineer's delegation. A quiet `plus` "Add students" under the "Students" heading, label start-aligned; absent while an answers panel is open, on the ended and on the not-found page. Reason: design-code course screen ("Students" heading, quiet button under it) and the issue's "with the participants list". Undo: move or restyle the button in `LiveParticipants`.
- **A2 (EML).** Decided by the main agent on the engineer's delegation. The issue's string stands: «Добавляем…». It departs from design-code `#Copy and languages` (a busy label is a noun, «Добавление…»). Reason: the issue's strings are an engineer decision; the shared rule of `busyLabels.test.ts` accepts it. If a test does reject it, no test is bent: the question goes back. Undo: change `live.add.adding` in `ru.json`.
- **A3 (EML).** Decided by the main agent on the engineer's delegation. The hint has the real number of places: "You can choose up to {{count}} more students." / «Можно выбрать ещё не больше {{count}} учеников.», with plural forms ("student", «ученика» for one). Reason: the issue says "the same hint as the start dialog", and that text would be false with fewer than 30 places. Undo: use `live.start.limit` in the dialog.
- **A4.** Decided by the main agent on the engineer's delegation. The button stays enabled. No place left: boxes disabled, "The live lesson already has 30 students." / «В онлайн-уроке уже 30 учеников.», "Cancel" only. Too many ticks, or 400 `TOO_LONG`: the limit text, ticks kept. Reason: a reason shown apart from a disabled button is worse; constraints over errors. Undo: disable the button and show the line in the panel.
- **A5.** Decided by the main agent on the engineer's delegation. `live.add.changed`: "The list of students has changed. Check your choice and add again." / «Список учеников изменился. Проверьте выбор и добавьте снова.» Reason: the issue gives no string, and an action keeps its name through the flow. Undo: change the string.
- **A6.** Decided by the main agent on the engineer's delegation. One polite announcement after an own success, in the page's existing status region: "Students added: {{count}}." / «Добавлены ученики: {{count}}.» Reason: timely feedback for a screen reader without moving focus. Undo: drop the message.
- **A7.** Decided by the main agent on the engineer's delegation. A student the lesson is opened for from the dialog is ticked after the re-read, as in the start dialog; not when no place is left (focus then on "Cancel"). Reason: opening is a choice of that student. Undo: do not tick after the opening.
- **A8.** Decided by the main agent on the engineer's delegation. First focus on "Cancel", as the start dialog does. It departs from design-code `#Components/Dialog` (the first field) for the loaded state. Reason: no field exists while loading (D5). Undo: move focus to the first box when the list arrives.
- **A9.** Decided by the main agent on the engineer's delegation. The "Focus" buttons stay as they are; R10 is not modified. Reason: R10-S1 asks for a quiet button, and D2 allows a MODIFY only when a text becomes false. Undo: a later change sets the `muted` variant and modifies R10.
- **A10.** Decided by the main agent on the engineer's delegation. After a 404 the session is read: ended or unknown gives the ended state; else the banner of A5 and a re-read of the list. Reason: a 404 does not say whether the session or a student is gone. Undo: re-read the list only.
- **A11.** Decided by the main agent on the engineer's delegation. `live.add.adding` is added to `BUSY_KEYS` of `i18n/busyLabels.test.ts`: one line in an existing test, not a weakening; a logged test change. Reason: every busy label is listed there. Undo: remove the line.
- **A12.** Decided by the main agent on the engineer's delegation. Item counters stay blank until the added students' first reads end, as web-live-lesson R7-S3. Reason: no new rule, and a student not loaded is not unanswered. Undo: count only loaded students, with a new line for the rest.
- **A13.** Decided by the main agent on the engineer's delegation. While "Adding…" the dialog's list is frozen as at the press; events apply to the dialog when the request ends. Reason: a busy control keeps its layout (D5). Undo: derive the list live during the request too.
- **A14 (EML).** Decided by the main agent on the engineer's delegation. A failed presence read is retried silently after 2, 5, 10 and 30 s while a member lacks a name or a mark (A24); no row until a name is known, no new strings. It departs from design-code `#Components/Dialog` and critique-rubric `#1` (a failed load shows a retry). Reason: it adds a row to a working list, the own add has its names from the 200, and a retry line for a background read would be new UI for a rare case. If the `frontend-spec-critic` rates it medium or higher, the fix round switches to a line "The list could not be updated." with "Try again" without asking. Undo: that same switch.
- **A15.** Decided by the main agent on the engineer's delegation. No row without a name; a candidate added elsewhere leaves the open dialog with its tick, lost focus goes to "Cancel"; adds from events are silent, a removal is announced only when that student's panel was open. Reason: the design code's focus rule and R9. Undo: add a placeholder row or an announcement.
- **A16.** Decided by the main agent on the engineer's delegation. A `state` that names an unlisted student also starts the presence read. Reason: else students added during a lost connection never show. Undo: remove that trigger.
- **A17.** Decided by the main agent on the engineer's delegation. The 200 of the `POST` and the events are both used, applied once per student; an id removed since the send is not restored by a late 200. Reason: the list must show the new students also while the stream is lost. Undo: ignore the body of the 200.
- **A18.** Decided by the main agent on the engineer's delegation. R2 is MODIFIED: "marks from the event stream, and for an added student from the presence read". R8 is not modified. Reason: only that sentence of `web-live-lesson` becomes false. Undo: none needed apart from the change itself.
- **A19.** Decided by the main agent on the engineer's delegation. The component is `LiveAddStudentsDialog` (`AddStudentsDialog` is taken); the shared logic is extracted into `useStudentPick` with the start dialog's tests unchanged; names stay in `session.participants`; one presence read in flight plus one trailing, 10 s abort. Reason: no duplicated lines and no second list of names. Undo: a copy of the dialog, or a separate name map.

All "Decided by sources, confirm" items of both reports are confirmed as written.

### Answers to the open points of the first draft

- **A20.** Decided by the main agent on the engineer's delegation. After 400 `TOO_LONG` the session read's participants are applied as the add's 200 is; the number in the limit text comes from that read. Reason: the research said which read, not what it changes. Undo: take only the number from the read.
- **A21.** Decided by the main agent on the engineer's delegation. The announced count is the number of students sent; the too-many-ticks error goes once the ticks fit; the presence read is retried after 2, 5 and 10 s, then every 30 s.
- **A22.** Decided by the main agent on the engineer's delegation. The slice chooses the mechanism against a stale session read; `LiveTeacherAnswers.test.tsx` R7-S6 stays unchanged.
- **A23.** Decided by the main agent on the engineer's delegation. The shot list covers every UI-design state (a standing rule of the engineer), with the panel with 1 participant, 360 px, the too-many-ticks error and a loaded added row. Undo: none needed.

### Decisions after the first critic round

All findings F1-F11 of the `frontend-spec-critic` are fixed in the spec as each says, and A14 stays (rated low): decided by the main agent on the engineer's delegation. Where a finding left a choice, the orchestrator took the following under that decision; all are easy to undo.

- **A24** (F1). The presence read is repeated while a member lacks a name or a mark. Only a successful read asked for after the event or `state` that brought the id, and without that student, ends the asking for them (they are gone; the removal event follows), so there is no loop.
- **A25** (F4). The status region is emptied when the dialog opens.
- **A26** (F6). No place left with ticks present: every box is disabled, the ticks stay shown, the text is "The live lesson already has 30 students.", "Cancel" only; the limit text never says 0. When a place is free again, the boxes are enabled with the kept ticks.
- **A27** (F7). The hint is hidden while the limit text stands as field error or banner.
- **A28** (F8). When a `state` was received after the send, the 200 (or the session read after `TOO_LONG`) gives names only and changes no membership: that stream tells additions and removals itself.
- **A29** (F10). A 404 of the first list read: the session is read; still running: the list is read once more with no banner; a second 404 gives "could not be loaded" with "Try again". The same bound holds for a later list 404: never more than one automatic re-read.
- **A30** (F12). The number in the limit text (banner or field error) is always the current number of places. The banner stays until the next press of "Add"; the field error goes once the ticks fit. The no-place state drops both for good: neither returns when a place is free again.
- **A31** (F13). A `TOO_LONG` that leaves no place shows `live.add.full` as the error banner, with the hint hidden. The no-place state without a refused add keeps it as the muted hint.

### Later decisions

- **A33.** Decided by the main agent on the engineer's delegation. The `live.add.full` banner is shown only while no place is left; when a place gets free it goes together with the disabled state, and the hint with the real number of places returns when the students to add exceed the places. With it, **A33a** (the orchestrator, follows from A33 and A30): the banner is gone for good then, so places running out again without a new refused add show `live.add.full` as the muted hint.
- **A34.** Decided by the orchestrator in the unattended run, after main was merged in with #1230 (hidden parts). R2's "the lesson as its preview shows it" gets the exception that a part hidden from students keeps its heading and its mark (as `web-live-lesson` R10 and `web-content-structure` R31 say). Source: the comment of antonspl of 2026-12-27 on #1247. No new scenario (`web-content-structure` R31-S4 covers it) and no behaviour of this change differs.

## Research angles

1. **The button and the dialog** (report 1): a quiet `plus` button under the "Students" heading; a new dialog that shares the start dialog's list logic by extraction and reuses `StudentPickList`.
2. **The page follows the events** (report 2): `participant-removed` needs no new logic (delete the id from the marks); `participant-added` needs a name from a coalesced presence read, which a `state` with an unknown id must also start; only R2's "marks from the event stream only" becomes false.

## What Changes

- "Add students" with the participants list, and its dialog (ADDED `web-live-lesson` R17).
- The list, the counters and the answers panel follow `participant-added` and `participant-removed` (ADDED R18; MODIFIED R2).
- R2 also says that a part hidden from students keeps its heading and mark (A34; no behaviour change).
- Frontend only.

## Out of scope

- Removing a student from the lesson by hand.
- `content-changed` (#1223).
- `ping` and reconnect (#1248).
- The look of the "Focus" button (A9).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-live-lesson`: R17 and R18 ADDED, R2 MODIFIED.

## Impact

- `frontend/src`: `pages/LiveTeacherPage.tsx`, `pages/StartLiveDialog.tsx`, new `pages/useStudentPick.ts`, `pages/useLiveMembers.ts` and `pages/LiveAddStudentsDialog.tsx`, `ui/LiveParticipants.tsx`, `api/liveSessions.ts`, `api/useLiveStream.ts`, `i18n/en.json`, `i18n/ru.json`, `i18n/busyLabels.test.ts` (one line).
- No backend, API, migration or dependency change.
