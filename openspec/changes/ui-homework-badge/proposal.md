# The teacher sees which students have homework waiting for review

## Why

A student's homework that is sent waits `on review`, but the teacher has to open each student's homework of each course to find it. The count endpoint exists (#424, `homework` R9) and the teacher's homework page too (#492). Issue #496.

## Clarifications

Unattended run (orchestrator mode). Questions, the spec gate, the code gate and the "archived" tick are delegated to the main agent.

### The engineer's answers (2026-12-24)

- **E1** No edit under `.agents/design/`. Use the `clock` icon for "Homework waiting: n" as the issue says, although `design-code.md` fixes `clock` as an answer result; leave that meanings line as it is. Log under "Engineer must look".
- **E2** No new dependency.
- **E3** No new design token, and no changed token, radius or shadow. If the design cannot be built from existing tokens, it is a question and the issue parks.

### Main agent's findings

- Reserved IDs: `web-homework` R17 (counts on the students list), R18 (Russian, phones, keyboard).
- Requirement overlap, 2026-12-24: planned MODIFIED requirements none (candidate: `web-teacher-students` R1). Open PRs #1039, #1038, #1027, #1020, #1019, #997: none has a delta for `web-teacher-students` or `web-homework`. No overlap.

### Decided by the main agent on the engineer's delegation (2026-12-24): Engineer must look

- **4** A failed count request shows one muted line above the table, "The homework counts could not be loaded.", in a polite status region (`role="status"`, reusing the live muted text), with no alert banner and no button; the next list load or a reload asks again. It departs from `design-code.md` States ("a form-level error is a banner") and from the "Try again" of `web-course-students` R11. Reason: the count is secondary and the list works; an alert with a second "Try again" would break 34 approved tests. Easy to undo.
- **12** Two approved tests get one mock route for the new request: `frame.test.tsx` (`web-client` R36-S3) and `StudentsPage.test.tsx` (`web-teacher-students` R1-S9). No assertion changes; a fresh reviewer checks the test diff. Reason: without the route their fallback mock answers the new request with 401, which ends the session, whatever design is chosen.
- **14** The `clock` icon, as E1. Reason: the issue names it.

### Decided by the main agent on the engineer's delegation (2026-12-24): Routine

- **1** The marker stands under the email in the name cell at all widths. Reason: a new column would contradict `web-teacher-students` R1-S1.
- **2** One course: the whole "[clock] Homework waiting: n" is one link. Several: a text line with the student's count, then one stacked link per course "<title>: n" in the backend's order, all shown, wrapped, never truncated. Link names: "Homework waiting: 2, Anna Smith"; "English B1: 2, homework waiting, Anna Smith". Reason: the issue asks for "Homework waiting: n" on the row and a link per course; the names tell the links apart and contain the visible text (WCAG 2.5.3).
- **3** The header shows muted text with a small clock after the students count, "Homework waiting: n", the server's `total`; not a link, hidden at 0, until the list has loaded, on a first list load error and over an empty list. Below 64rem the page's buttons always take their own line, so its arrival moves nothing. Reason: the issue asks for the total from the endpoint, and a list across students is out of scope. Cost: the English phone header is one line taller. The buttons' own line departs from `design-code.md` Page header (the action sits next to the count).
- **5** The failure line, like the header total, needs a loaded, non-empty list; over an empty list neither shows, whatever `total` says. The line shows only while no counts have loaded; a failed refresh after a good one keeps the last counts and shows no line. Reason: as `web-teacher-students` R1-S5 keeps the last list.
- **6** While the counts are pending: no loading text, no reserved row space, no focus move, no announcement of their arrival. Reason: the list is complete without them and their height is not known.
- **7** The counts are requested with every list request (mount, after add, remove, reset link, the list's "Try again"), in parallel, never blocking it, with their own stale-answer guard, nothing after unmount, and no window-focus refetch. After a removal the student's count is dropped and subtracted from the total locally at once. Reason: the counts follow the list; a removal stays right even when the reload fails.
- **8** A malformed answer is a count failure as a whole: not an object; `total` or a `count` not a non-negative integer; `students` or `courses` not a list; no usable `studentId` or `courseId`; `courseTitle` not a string; a student or course that is not an object. A student with a count above 0 but no course above 0 gets no marker (nothing to link to; the backend never sends it). Sums are not compared; entries with count 0 are skipped; a waiting student not in the list adds only to the total. Reason: the strict reading of the other homework answers.
- **9** 401 goes to the session-ended flow and 403 is as for every request (`apiRequest`). Reason: nothing is special to this page.
- **10** The link passes `{studentName, userId}` in its state as the lessons page does; the homework page's in-app Back stays as `web-homework` R4-S8 (the lessons page); the browser's Back returns to Students and asks again. Reason: the homework page has its `h1` at once, and its specified Back is not changed.
- **11** Copy: en "Homework waiting: {{number}}", ru "Задания на проверке: {{number}}", the colon form with no plurals and `Intl.NumberFormat`; the other strings as the key table in design.md. Reason: `design-code.md` "Copy and languages".
- **13** `TextLink` gains `ariaLabel`, `PageHeader` gains one optional slot, and there is a new `ui/HomeworkWaiting` component. Reason: pages set no `className`.
- **15** The status region of decision 4 is mounted empty at the first count failure and gets its text after, so it is announced; there is none before a failure. Reason: success runs keep the one status region in `main` that the approved `web-teacher-students` R5-S4 reads.

### Code phase, decided by the main agent on the engineer's delegation (2026-12-24): Engineer must look

- **16** Widens 12: the shared mock helper `backend()` of `StudentsPage.test.tsx` and of `StudentsJoinLink.test.tsx` also answers the count request with `{"total": 0, "students": []}` by default (a test's own route wins). No assertion changes; a fresh reviewer checks the test diff. Reason: their 404 fallback is a count failure, so the failure line adds a status text to approved tests about other things (`web-teacher-students` R3-S4, R4-S3, R4-S6, R4-S7, R4-S9, R5-S8). The other option, a line outside a status region, would change R17-S7 and lose the announcement.

### Critic round 1 (F1-F6), decided by the main agent on the engineer's delegation (2026-12-24)

- **F1** Decision 15 as now worded above.
- **F2** Engineer must look: the buttons on their own line below 64rem (decision 3) and the unannounced arrival of the counts (decision 6) are logged departures from the design sources.
- **F3** Decision 5 as now worded above.
- **F4** Decision 8 as now worded above.
- **F5** Slice 1 also runs the approved specs of the shared header and the Students page.
- **F6** The live check covers the failure line on phones and in `ru`, and names the account of the homework page row.

## Research

One angle: the UI of the counts on the Students page (`frontend-researcher`). Conclusion: no existing requirement is MODIFIED; existing tokens suffice; no new column, no total before the list has loaded, the marker in the name cell. No other angle was agreed.

## What Changes

- On `/teacher/students` a student with homework on review shows "Homework waiting: n", which links to the student's homework list of the course, or lists one link per course.
- The page header shows the total.
- A failed count request leaves the list working and says so in one line.
- All of it in `en` and `ru`, at 360 and 320 CSS px and by keyboard.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-homework`: ADDED R17 (counts on the Students page), R18 (Russian, phones, keyboard).

## Impact

- Frontend only: `StudentsPage`, a strict reader in `api/homework.ts`, `ui/HomeworkWaiting`, additive props on `ui/TextLink` and `ui/PageHeader`, `students.waiting.*` strings.
- Two approved tests get one mock route each, and two shared test helpers get it by default (decisions 12, 16).
- No backend, database, dependency, token or design-source change. `web-homework` is already in `FRONTEND_CAPABILITIES`.

## Out of scope

- A marker in the rail or tab bar.
- A list of all homework or all unchecked answers across students (not planned, #424).
- Notifications (the inbox is #457).
- Refetching on window focus or on a timer.
- Any backend change.
