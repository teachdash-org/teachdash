# Proposal

## Clarifications

Issue #457. The issue text is the scope. The engineer delegated all gates and questions of this run to the main agent. "Source" says where an answer comes from: "issue" is fixed by the issue ([I]); "MA" is "decided by the main agent on the engineer's delegation". "LOOK" rows go to "Engineer must look" in the PR block "Decisions to check". Reasons are in design.md.

| # | Question | Answer | Source |
|---|---|---|---|
| 1 | Table? | Columns as the issue, `recipient_id` cascades from `users`. `type` is text without a CHECK list (so #525 adds types without a migration); the types are a Java enum. `(teacher_id, student_id)` references `teacher_students`, `MATCH FULL`, on delete cascade: a pair is both ids or none. Indexes `(recipient_id, created_at desc)` (without `id`, so the tie rule is proven by `notifications/R2-S2`) and `(teacher_id, student_id)`, no partial unread index. Migration `V47`, because V44-V46 are held by the ready PRs #941, #966 and #974; this change merges after them. | issue (columns, recipient cascade); MA (the rest) |
| 2 | How is a row created? | Only `Notifications.add(recipientId, type, params, pair)`. It requires a running transaction: outside one it fails and stores nothing. With a pair, the caller must hold the teacher's row (also in the Javadoc). `created_at` comes from the application clock, truncated to milliseconds. | issue (only way, joins the transaction); MA (the rest) |
| 3 | Exact `params` and recipient? | No other key. `LESSON_OPENED`: `lessonId`, `courseId`, `lessonTitle`, `teacherName`. `LESSONS_OPENED`: `courseId`, `courseTitle`, `count` (a number), `teacherName`. Recipient: the student. Pair: teacher and student. | issue |
| 4 | Names and later changes? (LOOK) | A snapshot of the moment of the open, stored in full (at most 200 characters). A later rename of the lesson, course or teacher does not change the row. A lesson or course deleted, a lesson closed or a student unassigned from the course later: the row stays and its ids may point nowhere (the lesson link then gives the usual 404). | MA |
| 5 | What notifies? | Only newly opened lessons. Close and open again notifies again. Opening all lessons gives one `LESSONS_OPENED` also when `count` is 1, none when 0. | issue (newly opened, none when 0); MA (the rest) |
| 6 | Open for all students? | One `add` per newly opened student, in ascending student id, in the same transaction. The cost (one insert per student with the teacher row held) is accepted. | MA |
| 7 | Groups (#455)? (LOOK) | `LessonAccessService.open` keeps its signature (#966 calls it). Once both are merged: a lesson opened for a group gives each member for whom it was closed one `LESSON_OPENED`; a student who joins a group gets one per lesson newly opened by the join, so possibly many. Accepted. R1 says that every call that opens lessons notifies, those for several students included. No group scenario here (#966 is not on this branch and this change does not build on its code, and waiting for its merge would stop the change); #981 adds the test once both are merged. | MA |
| 8 | End of an assignment? | `AssignmentEnding.end` and `endAll` delete the pair's notifications explicitly, locking them in ascending id, before they delete from `teacher_students`. The FK cascade is only the backstop. Every recipient of the pair's notifications is covered (a teacher's own row about the pair too). Rows without a pair and of other pairs stay. Reactivation or a new join brings nothing back. Unassigning from a course is not the end of an assignment. | issue (deleted in the same transaction); MA (the rest) |
| 9 | `POST /{id}/read`? | 204, no body; one update by id and recipient that keeps an earlier `read_at`; no row is 404. A second mark is 204. A parallel removal wins: the mark waits and is 404. | issue (idempotent, 404); MA (the rest) |
| 10 | `POST /read-all`? | 204, no body, also with nothing unread. One statement that locks the caller's unread rows in ascending id; read rows keep `read_at`. A notification committed after the statement started stays unread; read-all does not wait for a transaction that is adding one. | issue (marks all own unread); MA (the rest) |
| 11 | Lock order? | Teacher row, course row, then the key-share locks of the foreign keys on the student's `users` row and on `teacher_students`, then notification rows in ascending id. Mark-read and read-all take only notification rows. No new lock on users. | MA |
| 12 | Lock tests? | (a) Each of the three open calls waiting behind a removal: 404, 404 and 204, no notification of the pair, never 500; behind a deactivation: 401. (b) Read-all and removal each wait on the lowest id while holding no other notification row, then both are 204; that row has the oldest `created_at` and is written last. The order of `endAll` across two pairs matters only for a teacher with rows of several pairs (none in this change) and has no test. Also: two parallel opens give one notification (not a lock test: it proves the insert's answer is read); mark-read behind an uncommitted removal is 404. | MA |
| 13 | List? | `{items, total}`, items exactly `{id, type, params, createdAt, read}`, `params` an object; order `created_at desc, id desc`. New rows between two page requests may shift a page. `page` and `size` as list-paging R1; a repeated parameter uses its first value, an empty value is the default, unknown parameters are ignored. list-paging is not modified. | issue (paging, fields); MA (the rest) |
| 14 | Roles? | Any signed-in role gets own rows; admin and teacher 200 with an empty list and count 0 in this change, not 403. No session or a deactivated teacher: 401 `UNAUTHENTICATED` on all four endpoints. No CSRF token on a POST: 403 `CSRF_INVALID`. No admin view of others' notifications. Access tests: the student's notification carries teacher A's pair, and teacher A sees none of it, gets 404 on marking it and A's read-all leaves it unread. | issue (any role, own rows); MA (the rest) |
| 15 | Logs? | No new log line. A failed notification insert is a 500 and rolls the open back (all three open calls, opening all lessons included); neither response nor log contains a title or a name. No CHECK on `type` or `params`, because #525 adds types; the NOT NULL columns stay and `add` needs no null checks of its own. | MA |
| 16 | Other specs? | None modified. lesson-access R1, R5, R6 and student-enrolment R4, R7 stay true: the notification is an extra effect, stated in the new capability. No existing test changes are planned. | MA |
| 17 | Tests? | No test that only proves the migration ran; the constraint tests stay, in `notifications/R3-S10`. `R3-S6`, `S7`, `S8` and `S10` also read the surviving rows through `GET /api/notifications`, so all scenarios are red in pass 1 on the stub; no run without the migration counts as a red proof. | MA |
| 18 | Out of scope? | Purge, mail (#607), other events (#525), frontend. | issue |
| 19 | Ready before V44-V46 are merged? | Yes. The PR is marked ready while #941, #966 and #974 wait for their merge, as those PRs were; the merge order (after V44-V46) is written in the PR block "Decisions to check". No renumbering for them. | MA |

## Research angles

The main agent agreed on the engineer's delegation that the facts are read from the code at `a70560d5`, with no further research:

- Producers: rows of `lesson_access` are inserted only by the three open methods of `LessonAccessService`, called only by `LessonAccessController` (#966 adds callers of `open`). All lock the teacher row, then the course row.
- End of an assignment: rows of `teacher_students` are deleted only by `AssignmentEnding.end` and `endAll`, with the teacher row held.
- Locks: transactions that lock a student's `users` row take the teacher row first, or take only the student row, so the new teacher-to-student edge closes no cycle.
- Errors: `ApiExceptionHandler` maps neither 23503 nor 40P01 (both would be a 500) and logs unhandled exceptions with the cause.
- Lists and access: the paging rules and `PagedResponse` exist; `/api/notifications/**` already needs authentication only.

## Why

A student does not learn that the teacher opened a lesson unless they look. The platform needs an in-app inbox that other events (#525) and the mail digest (#607) build on.

## What Changes

- New table `notifications` (migration `V47`) and the internal operation that adds a row in the caller's transaction (R1).
- Opening one lesson, all lessons of a course for a student, or one lesson for all students notifies the students for whom something was newly opened (R1).
- `GET /api/notifications` and `GET /api/notifications/unread-count` (R2).
- `POST /api/notifications/{id}/read` and `POST /api/notifications/read-all`; the end of an assignment deletes that pair's notifications (R3).

## Out of scope

A retention purge, mail (#607), homework and answer events (#525), a create endpoint, an admin view of others' notifications, the frontend.

## Capabilities

### New Capabilities
- `notifications`: in-app notifications, their producers for lesson opening, reading and marking them, and their removal with an assignment.

### Modified Capabilities

None.

## Impact

- Database: one new table.
- API: four new endpoints. No existing response changes.
- Code: new package `com.teachdash.notifications`; `lessonaccess` (service and repository) and `enrolment` (`AssignmentEnding`) call it.
- Deployment: `V47` must be merged after `V44`-`V46`.
