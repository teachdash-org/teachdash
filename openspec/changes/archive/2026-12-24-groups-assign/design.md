# Design: groups-assign

## Context

See proposal.md. Current state:

- `GroupService.addMember` locks the teacher's `users` row (`UserRepository.findActiveByIdForUpdate`), then checks group, student, membership and limit, and inserts.
- `CourseAssignmentService.assign` and `LessonAccessService.open` and `close` each lock the teacher row, then the course row (`lockCourse`, `for update`), check, and write one row (`insert ... on conflict do nothing`, or a delete). They join an outer transaction (`REQUIRED`); an `ApiException` thrown in one marks it rollback-only.
- Course create, rename and delete, lesson create and delete, student removal, assignment, access and group writes all take the teacher row first; teacher deactivation updates that row.
- `ApiExceptionHandler` maps neither a foreign key violation (23503) nor a deadlock (40P01): both end in 500.
- Closing deletes the `lesson_access` row; its cascade removes the live participant (`V31`), and the session goes on.
- `student_groups` and `courses` have unique `(id, teacher_id)`; `lessons` has unique `(id, course_id)` (`V41`, `V18`, `V21`).

## Goals / Non-Goals

**Goals:** the `groups` R4-R6 behaviour on the existing single-student services, with every race giving the normal answers or 401, never 500, and leaving no orphan row.

**Non-Goals:** bulk statements of its own, new live events, new limits, new error codes.

## Decisions

### D1. Tables, migration `V45__group_courses.sql`

```sql
create table group_courses (
    group_id    uuid        not null,
    course_id   uuid        not null,
    teacher_id  uuid        not null,
    assigned_at timestamptz not null,
    primary key (group_id, course_id),
    foreign key (group_id, teacher_id)
        references student_groups (id, teacher_id) on delete cascade,
    foreign key (course_id, teacher_id)
        references courses (id, teacher_id) on delete cascade
);
create index group_courses_course_idx on group_courses (course_id);

create table group_lesson_access (
    group_id  uuid not null,
    course_id uuid not null,
    lesson_id uuid not null,
    primary key (group_id, lesson_id),
    foreign key (group_id, course_id)
        references group_courses (group_id, course_id) on delete cascade,
    foreign key (lesson_id, course_id)
        references lessons (id, course_id) on delete cascade
);
create index group_lesson_access_lesson_idx on group_lesson_access (lesson_id);
```

- The two composite keys on `teacher_id` make the database refuse a group and a course of different teachers, as `V18` and `V41`.
- `group_lesson_access` has no `teacher_id`, as `lesson_access`: its teacher is that of its `group_courses` row, and every query goes through the teacher's group.
- Course, lesson and group deletion delete the records by cascade. Deactivation deletes the groups (`GroupDeactivationListener`), so the records go with them. No Java cleanup is added.
- No opening time: nothing reads it.
- `V44` is taken by PR #941, which is still open and is merged first; PR #966 merges only after it, because a lower version arriving after an applied one fails Flyway validation at start. `V45` is not renumbered. Compare with `origin/main` before the code gate (the highest there is `V43` now); if another `V45` lands first, that is a new decision for the main agent.

### D2. Endpoints and code

In `com.teachdash.groups`: the six endpoints of R4 and R5 in `GroupCourseController`, their logic in `GroupCourseService`, the queries in `GroupCourseRepository`. The join is in `GroupService.addMember`, which calls the single-student services itself; `GroupService` gets `GroupCourseRepository`, `CourseAssignmentService` and `LessonAccessService` through its constructor. Path ids are `UUID` and the first parameters, so malformed and blank ids are 404 before any service code; no endpoint declares a body or a query parameter. No `SecurityConfig` change.

A write checks, after the lock: the group is the teacher's; then the course is the teacher's (assign) or recorded for the group (all other writes and the lesson list); then the lesson is in the course. Course removal makes no check of its own: its delete is filtered by group, course and teacher, and no row is the 404. Each miss is the same `ApiException.notFound()`. Assign checks the course itself, because a group without members calls no service that would. Reads run `readOnly` and take no lock.

The member loop calls the existing services. Before an open or close it asks `LessonAccessRepository.assignedToCourse` and skips the member when false. A 404 from a service is never caught: it would leave the transaction rollback-only and end in 500.

### D3. Locks

Every new write and the member add take the teacher row as their first statement, before they read the group, the course or the members. The order is: teacher row, course row (taken by the single-student services), per-student rows (assignment, then access), then the group's own record. The group's record is written after the members' rows, so a foreign key `KEY SHARE` on the course never has to be upgraded to `FOR UPDATE`. Members are read `order by student_id`; a join reads the group's courses `order by course_id` and for each assigns, then opens its open lessons. Both orders are those of SQL: Java's `UUID.compareTo` is signed and orders differently, so nothing sorts ids in Java.

| Write | After the teacher row, checks and reads | Writes |
|---|---|---|
| assign course | group, own course, member ids | per member `assign`; insert `group_courses` if absent |
| remove course | none | delete `group_courses` (no row: 404); lesson records cascade |
| open lesson | group, course recorded, lesson in course, member ids | per assigned member `open`; insert `group_lesson_access` if absent |
| close lesson | group, course recorded, lesson in course, member ids | per assigned member `close`; delete the record if present |
| add member | the existing checks (a member already: 204, nothing more), the group's courses and open lessons | per course `assign`, then `open` per open lesson; insert the membership |

The course and member orders are a convention: the teacher row already excludes every other teacher write of the same teacher. A share-link copy holds at most one course of the teacher, so no cycle is reachable and no test is required for them. A student's plain submit and homework send take no teacher lock and hold only their own rows, so no cycle was found with them either. Photo and voice submits, answer restarts and word adds do wait on the teacher row, so a long join stalls those student writes too (accepted). No other new lock. A teacher found inactive after the wait gets 401.

### D4. Reads

- Course list: `group_courses` joined to `courses`, `order by c.title collate "und-x-icu", c.id`. Course titles are unique per teacher ignoring case (`courses_teacher_title_uq`), so two equal titles cannot exist in one group; the id tie-break keeps the usual rule and no scenario can reach it.
- Lesson list: the course's lessons left joined to `group_lesson_access` of the group, by `position`.

### D5. Tests, and how each lock test turns red

Tests extend `support.ApiTest` in `groups/api/` and set up group records by direct inserts. Failures at one row come from a database trigger, as `StudentRemovalFailureTest`. The deterministic races hold the teacher's row with `answers/support/HeldLock` (`select 1 from users where id = ? for update`), wait with `awaitNewWaiter`, change data with `execute` in the holding transaction, then `commit`. The request holds no row lock that the change needs while it waits, so the change does not block on it.

The lock and rollback tests (R4-S8, R4-S9, R5-S8, R5-S9) create the two students with fixed ids (`ApiTest.createUser(UUID id, ...)`) so the SQL order is known. In R4-S9 and R5-S9 "Анна" has the first id and "Boris" the second. In R4-S8 and R5-S8 the trigger fails the second student, so the first student's write came before and must be rolled back.

Without the lock at the start of the group write, the write reads before it waits, or does not wait at all (the single-student services lock the teacher row later):

| Scenario | Without the lock |
|---|---|
| R4-S9 assign, student removed | members read before the wait; `assign` for "Анна" gives 404 instead of 204 |
| R4-S10 course removal, course deleted | nothing makes the delete wait: the request ends and `awaitNewWaiter` fails |
| R5-S9 open, one-by-one unassign | "Анна" (first in id order) passes the skip check before the wait; `open` gives 404 instead of 204 |
| R5-S10 close, group deleted | group and members read before the wait; the members are closed and the answer is 204 instead of 404 |
| R6-S6 join, course deleted | the group's courses are read before the wait; `assign` of the deleted course gives 404 instead of 204 |
| R6-S8 five writes, teacher deactivated | the course removal does not wait and ends with 204; for the other four the test proves the 401 and the rollback, their lock is proven above |

R6-S7 uses `Parallel`: it catches a deadlock or an orphan row by chance and proves no single lock.

## Dependencies

None added.

## Risks / Trade-offs

- [Cost under the lock] About 5 statements per member and lesson. Open or close is at most 30 members. A join is at most 20 courses of 100 lessons, so about 10000 statements in the worst case, while the teacher's other writes wait, and so do some writes of the teacher's students (photo and voice submits, answer restarts, word adds). Accepted (Clarification 3); a bulk statement can replace the loop later without changing behaviour.
- [A repeated course `PUT` opens no lesson for a re-assigned member] Accepted (Clarification 8).
- [Cascades are invisible in code] R2-S10, R4-S3 and R4-S6 prove them; review the `V45` foreign keys.
- [`V45` before `V44`, or a clash] PR #966 merges only after #941; no renumbering. Another `V45` landing first is a new decision for the main agent (D1).

Nothing here calls an external service or takes text or numbers from the caller (only path ids come in), and no log line is added.

## Migration Plan

`V45` only adds two tables, so a rollback to the previous image leaves them unused.

## Migrations

`V45__group_courses.sql`: `group_courses`, `group_lesson_access` and their indexes (D1). It goes to `main` only after `V44` of PR #941 and keeps its number (D1).
