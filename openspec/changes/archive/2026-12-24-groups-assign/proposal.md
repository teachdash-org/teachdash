# Proposal: groups-assign (#455)

## Clarifications

"Delegation" below means: decided by the main agent on the engineer's delegation.

1. Which locks? Each new write (assign or remove a group course, open or close a lesson for the group) and the member add lock the teacher's `users` row first, before they read the group, the course or the members. The order and the tests are in design.md. No other new lock. (Delegation.)
2. How are the locks proven? One test per write that turns red without the teacher-row lock, plus one storm of parallel calls. No test for the course and member orders. (Delegation.)
3. How are the changes applied? By looping over the members with the existing single-student services (the issue), in one transaction. A member without the course assignment is skipped by a check before the call, never by catching a 404. The cost (about 5 statements per member and lesson, with the lock held) is accepted and no limit is added. A failure at any member rolls back everything. (Delegation, except the loop over the services.)
4. Live events? The group calls publish none, as the one-by-one calls. A member in a live session on a closed lesson leaves it as with a one-by-one close; answers and homework stay. (Delegation.)
5. Moves, renames, new and copied content? Nothing can move a lesson or a course today, so there is no rule for it. A rename or reorder of a course or lesson, or a rename of the group, keeps the records; lists show current titles and positions. A lesson added or copied into a course of the group is closed for the group. A copy of a course or lesson carries no group record. (Delegation.)
6. Delete impact, counts and warnings? No change: they count students with access, and group records are not student data. Course, lesson and group deletion and teacher deactivation delete the records by cascade. (Delegation.)
7. `DELETE` of a course the group does not have? 404, as a second one-by-one unassign or member removal. `DELETE .../access` is 204 also when the lesson is not open for the group, and still closes it for the members; it is 404 when the course is not the group's or the lesson is not in the course. (Delegation.)
8. Does a repeated course `PUT` open lessons? No. It assigns the course again to a member unassigned one by one, and opens no lesson for that member, also when the group has open lessons. Opening the lesson for the group again opens it. (Delegation. ENGINEER MUST LOOK.)
9. Adding a student who is already a member? 204, applies nothing (keeps `groups/R3-S2`; a one-by-one unassign or close is not undone). (Delegation.)
10. What can a join change? It only adds: a lesson closed for the group stays open for a joiner who had it, and existing assignment and opening times are kept. (Delegation.)
11. Is `groups` R2 changed? Yes, although the issue names only R3: "deletes only the group and its memberships" would be false. Its text changes and it gets the scenario R2-S10; its existing scenarios are unchanged. (Delegation. ENGINEER MUST LOOK.)
12. Schema? Migration V45 (V44 is taken by PR #941). PR #941 is still open and is merged first; PR #966 merges only after it, and `V45` is not renumbered. The number is compared with `origin/main` before the code gate (the highest there is `V43` now); if another `V45` lands first, that is a new decision for the main agent. The migration creates `group_courses` and `group_lesson_access` as in design.md. No opening time is stored for a group's lesson: nothing reads it. (Delegation.)
13. Order and shape of the lists? Courses by `title collate "und-x-icu"`, then id, as the existing title orders; lessons by position. Exactly the fields of the issue, bare arrays, reads take no lock. (Delegation.)
14. Logs and errors? No new logs, no student data in any new response, only the existing 404 body and no new error code. (Delegation.)
15. Homework for a group, frontend, group results? Not in scope: homework is excluded by the issue; the rest by delegation.
16. An existing test's name? R2-S6 is retitled "Deleting a group keeps its members' courses, lessons and answers", because its title says a deletion removes only the group and its memberships; its GIVEN, WHEN and THEN are unchanged. The `@DisplayName` in `DeleteGroupTest` follows; no assertion changes. `openspec validate --strict` matches a scenario of a MODIFIED requirement by its title, so the delta keeps the old title and the main spec is retitled after the sync at archive. (Delegation.)
17. Why did scenarios change after the spec approval? The test review found fixtures too narrow to catch a join or a group write that ignores the group, the open state or the other members. `groups/R4-S1`, `R5-S1`, `R5-S2`, `R5-S4` and `R6-S1` got wider GIVEN, WHEN and THEN (R5-S4 also a new title); no requirement or behaviour changed. (Delegation.)
18. Why were scenarios added after the approvals? The code review found three filters that a break would leave unnoticed: `groups/R5-S11`, `R5-S12` and `R5-S13` cover them. No requirement or behaviour changed. `GroupServiceTest` changes mechanically: its one constructor call passes three more nulls, because `GroupService` gets three new constructor dependencies; no assertion changes. (Delegation.)

Research angles (code of `main` at 78195c51; run unattended, chosen under the delegation):

- Writes and locks: every teacher write takes the teacher's `users` row first, then the course row; deactivation updates the same row. No handler maps SQL states 23503 or 40P01, so race answers without a 500 rest on that lock.
- Events and cascades: assign, unassign, open and close publish no live event; a close removes the live participant row by cascade and the session goes on; close keeps answers and homework.
- Data: nothing moves a lesson to another course or a course to another teacher; copies never copy assignments or access.
- Tests: `answers/support/HeldLock` gives a deterministic race; a database trigger gives a failure at one row.

## Why

A teacher with a group (#454) still has to assign courses and open lessons student by student, and repeat it for every new member.

## What Changes

- A group gets a standing list of courses and of open lessons. Assigning a course, opening or closing a lesson for the group writes the ordinary per-student rows for every current member.
- New endpoints under `/api/teacher/groups/{groupId}/courses`: assign, remove, list; open, close, list lessons.
- Adding a student to a group applies the group's courses and open lessons. Leaving a group takes nothing away.
- Deleting a group also deletes its course and lesson records.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `groups`: adds R4 (courses of a group), R5 (lessons open for a group), R6 (joining, leaving, privacy); modifies R2 (what a deletion removes) and R3 (what an add applies).

## Out of Scope

Homework for a group, group results (#456), any frontend, bulk paths of their own (#365 is independent), any change to delete impact, counts or warnings.

## Impact

- Backend: package `com.teachdash.groups` (controller, service, repository), Flyway `V45`; PR #966 merges only after #941 (Clarification 12). It calls `CourseAssignmentService` and `LessonAccessService`, which do not change.
- No frontend change. No change to the specs of delete impact, `course-assignment`, `lesson-access`, `live-lesson` or any other capability than `groups`.
- PR #941 (`item-teacher-only`, `V44`) is open and touches none of the specs of this change.
- No new dependency.
