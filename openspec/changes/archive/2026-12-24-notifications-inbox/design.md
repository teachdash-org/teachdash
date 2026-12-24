# Design

## Context

See proposal.md, "Research angles", for the facts from the code. Behaviour is in `specs/notifications/spec.md`.

## Goals / Non-Goals

**Goals:** one way to add a notification inside the producer's transaction, an inbox per user, no notification about an ended assignment, no deadlock and no 500 from a race.

**Non-Goals:** delivery other than the inbox, live push, a purge, a general event bus, grouping of notifications.

## Decisions

### D1 Table, migration `V47__notifications.sql`

| Column | Type | Rules |
|---|---|---|
| `id` | uuid | primary key |
| `recipient_id` | uuid | not null, references `users (id)` on delete cascade |
| `type` | text | not null, no CHECK list |
| `params` | jsonb | not null |
| `teacher_id` | uuid | null |
| `student_id` | uuid | null |
| `created_at` | timestamptz | not null |
| `read_at` | timestamptz | null |

Foreign key `(teacher_id, student_id)` references `teacher_students (teacher_id, student_id)` `match full on delete cascade`. Indexes `(recipient_id, created_at desc)` for the list and `(teacher_id, student_id)` for the delete and the cascade.

- `match full`: with the default match a row with one null id would pass unchecked; a half pair would never be deleted with its assignment.
- No CHECK on `type`: #525 adds types without a migration. The Java enum `NotificationType` is the list.
- The list index has no `id`, as in the issue: the query's `order by created_at desc, id desc` gives the tie rule, and `notifications/R2-S2` fails without it.
- No partial unread index: a user has few rows.
- No CHECK on `params`. The NOT NULL columns stay; `add` needs no null checks of its own.

Migration number: `V47`, because `V44`, `V45` and `V46` belong to the ready PRs #941, #966 and #974. This change merges after them: Flyway refuses an older version applied after a newer one, so a deploy that brought them later would not start. `scripts/check-migration-order.sh` allows a gap and does not catch this. Before the code gate, fetch and check that `V47` is free and newer than every migration on `origin/main`. The PR is marked ready while #941, #966 and #974 wait for their merge, as those PRs were; the merge order (after `V44`-`V46`) is written in the PR block "Decisions to check". No renumbering for them.

### D2 Package `com.teachdash.notifications`

`api/NotificationController`, `api/dto` (item and count records, the list is `PagedResponse`), `domain/Notifications` (the service: `add`, the two deletes, list, count, mark, read-all), `domain/Notification`, `domain/NotificationType`, `domain/NotificationPair`, `persistence/NotificationRepository` over `JdbcClient`. `lessonaccess` and `enrolment` depend on it; it depends on neither. The link to `teacher_students` exists only in the database. No new dependency.

`add` is `@Transactional(propagation = MANDATORY)`: a producer without a transaction fails at once instead of committing a row on its own. `params` is written as jsonb and returned as a JSON object.

Precondition of `add` with a pair: the caller holds the teacher's `users` row in its transaction, as `AssignmentEnding` requires. All three producers here do. A later producer without it (#525) would race a removal and fail on the foreign key with a 500. `add`'s Javadoc states this.

### D3 Producers

| Producer | Callers | Locks held at the `add` | Adds |
|---|---|---|---|
| `LessonAccessService.open` | `LessonAccessController`; group open and member add after #966 | teacher row T, course row C (`lockTeacherAndCourse`) | one `LESSON_OPENED` if `insertIfAbsent` inserted |
| `LessonAccessService.openAllLessons` | `LessonAccessController` | T, C | one `LESSONS_OPENED` if the insert added rows, `count` = their number |
| `LessonAccessService.openLessonForAll` | `LessonAccessController` | T, C | one `LESSON_OPENED` per returned student, ascending student id |

- `insertIfAbsent` returns whether it inserted; the one-student insert of all lessons returns the number of inserted rows; the all-students insert uses `returning` and orders the returned student ids in the database.
- The teacher's name comes from the locked teacher row and the title is read after the insert, in the same transaction; both are copied into `params` (a snapshot). A join at read time was rejected: see "Rejected".
- `open(UUID teacherId, UUID courseId, UUID studentId, UUID lessonId)` keeps its signature for #966.

### D4 End of an assignment

`AssignmentEnding.end` and `endAll` call `Notifications` first, then delete from `teacher_students`. The statement, per pair or per teacher:

```sql
delete from notifications where id in (
    select id from notifications
    where teacher_id = :teacherId and student_id = :studentId   -- endAll: teacher_id only
    order by id for update)
```

`endAll` is one statement over all pairs of the teacher, so the order is ascending across pairs. The explicit delete exists only for the lock order: a cascade locks rows in an order nobody controls and could deadlock with a parallel read-all, which is a 500. The cascade stays as the backstop for a direct delete.

### D5 Marking

Mark one: `update notifications set read_at = coalesce(read_at, :now) where id = :id and recipient_id = :userId`; 0 rows is 404. It waits behind an uncommitted delete of the row and then finds none.

Read all, one statement:

```sql
update notifications set read_at = :now where id in (
    select id from notifications
    where recipient_id = :userId and read_at is null
    order by id for update)
```

A row committed after the statement started is not in its snapshot and stays unread. Both take only notification rows: an update that leaves the key columns unchanged takes no lock for the foreign keys.

### D6 Lock order, and why there is no cycle

Order: T, then C, then the `for key share` locks the foreign keys take on the student's `users` row (S) and on the `teacher_students` row, then notification rows in ascending id.

- `add` with a pair requires T (D2), which keeps the assignment in place until the producer commits.
- Producers hold T and C and only insert notifications; they never lock an existing notification row.
- Other transactions that lock S take T first (share or update), and so are behind the producer at T, or take only S (password links, account email) and never wait for T. So the new edge T to S closes no cycle.
- `teacher_students` rows are deleted only with T held, as are producers.
- Removal and deactivation hold T, then lock notification rows ascending. Read-all locks notification rows ascending and nothing else. Mark-read locks one. All who hold several notification rows take them in the same order.

### D7 One test per lock that turns red without it

| Lock | Test | Red without it because |
|---|---|---|
| T in the three open calls, held over the `add` | `notifications/R1-S9` | the open passes the old assignment and ends in a 500 or notifies a removed student |
| ascending lock order of the removal's delete | `notifications/R3-S9` (removal) | the cascade holds other rows while it waits for the lowest |
| ascending lock order of the deactivation's delete | `notifications/R3-S9` (deactivation) | the same |
| ascending lock order of read-all | `notifications/R3-S9` | read-all holds other rows while it waits for the lowest |
| row lock of mark-read | `notifications/R3-S9` (mark behind removal) | 204 for a row that is being deleted |

`notifications/R1-S8` proves no lock: the primary key of `lesson_access` and the course row lock already serialize two opens. It proves that the insert's answer is read: a producer that adds without reading it gives a second notification.

The ascending order of `endAll` across two pairs matters only for a recipient with rows of several pairs (a teacher; no such row is produced in this change) and has no test of its own.

R3-S9 seeds the rows with fixed ids; the row with the lowest id has the oldest `created_at` and is written after the others, so neither a heap scan nor the list index reaches it first. While both requests wait, a third connection selects all the other rows of the pair `for update skip locked` and must get every one. It uses `answers/support/HeldLock` (`awaitNewWaiter`); R1-S8 uses `support/Parallel`. UUID order in a test is the order of the canonical strings, not `UUID.compareTo`.

### D8 Groups (#966)

R1 says that every call that opens lessons notifies, calls that open one for several students included. #966 is not on this branch and this change does not build on its code, so no scenario here covers a group call; #981 adds the test once both are merged. Once both are merged, a lesson opened for a group gives each member for whom it was closed one `LESSON_OPENED`, and a student who joins a group gets one per lesson newly opened by the join, so a group with many open lessons gives many rows. Accepted: the issue asks for the per-member call, the join is one teacher action on one student and rare, and #607 mails a digest. Grouping them later needs only a new producer call.

### D9 Privacy, errors, access

- `params` holds ids, titles of the teacher's content and the teacher's name. No student answer, selected text or other student content, and no student name.
- No new log line. A failed insert is the ordinary 500; its log has the SQL text and the database's message, not the parameter values.
- Every read and write is scoped by the recipient, taken from the session. Admin has no view of others' rows.
- No `SecurityConfig` change: the paths fall under `anyRequest().authenticated()`, and CSRF applies to the POSTs. A blank or malformed id is 404 through the existing handler (api-errors R3). The `no-store` header is Spring Security's default.
- Nothing calls an external service, and nothing needs access from outside the app's domain.

## Rejected

- Cascade only, no explicit delete: less code, but an uncontrolled lock order and a possible deadlock with read-all.
- `for update skip locked` in read-all: avoids the wait, but silently leaves rows unread when a second read-all or a mark runs.
- Current names by join at read time: no snapshot problem, but the inbox would need joins per type, a deleted lesson would leave a notification with no text, and #607 and #525 would repeat them. The issue asks for names in `params`.
- A CHECK list for `type`: a migration for every new type.
- An application event after commit for the producers: a lost notification on a crash, and the issue asks for one transaction.

## Risks / Trade-offs

- [Open for all inserts one row per student with T held] -> accepted; a teacher has few students per course.
- [A row may point to a deleted or closed lesson] -> the link gives the usual 404; the text stays readable.
- [Rows are never purged] -> one small row per event; a purge is out of scope.
- [A new row between two page requests shifts a page] -> as in every other list.
- [In pass 1 the database rules and the cascade already hold once the migration exists] -> `R3-S6`, `R3-S7`, `R3-S8` and `R3-S10` also read the surviving rows through `GET /api/notifications`, so they are red on the 501 stub; `R1-S5` and `R3-S5` carry a positive control; `R3-S9` is red because read-all ends without waiting for the held row.

## Migration Plan

`V47` only adds a table, so rollback of the application leaves it unused. The merge order and the checks are in D1. Old events get no notifications.
