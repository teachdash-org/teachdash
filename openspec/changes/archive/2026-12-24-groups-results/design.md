# Design: groups-results

## Context

See proposal.md. Current state:

- `GroupRepository.findMembers` lists a group's members by `u.name collate "und-x-icu", u.id`; groups are looked up by id and teacher.
- `AnswerReadRepository.countByLesson` counts one student's stored results over the answerable (`ItemTypeRegistry.answerableCodes()`), not teacher-only items.
- `lesson_access` (key `course_id, student_id, lesson_id`) has a cascading foreign key to `course_assignments`, so a row implies the assignment. `answers` (key `student_id, item_id`) has one too, but closing a lesson keeps the answers.
- `student_group_members` has a foreign key to `teacher_students`, so members are always the teacher's current students.
- A malformed or blank path `UUID` already gives the common 404. READ COMMITTED everywhere.

## Goals / Non-Goals

**Goals:** `groups` R7 and R8 with numbers that always add up, at a fixed number of statements.

**Non-Goals:** paging, caching, new indexes, locks, a statement-counting test helper.

## Decisions

### D1. One statement per endpoint

Each endpoint runs one SQL statement besides the session lookup, for any number of members and items. It reads the group, the lesson and its ownership, the members, their access, the items and the answers.

Why: in READ COMMITTED one statement sees one snapshot. So a submit, a member removal or a close committed during the read is either wholly in the response or not at all, and `notAnswered` (computed as `withLessonOpen` minus the other three of the same statement) is never negative. No lock and no isolation setting is needed, so there is no lock test. The service methods are `@Transactional(readOnly = true)` as the other reads. The two endpoints are two requests and may differ from each other.

### D2. The results statement

```sql
with g as (select id, teacher_id from student_groups
           where id = :groupId and teacher_id = :teacherId),
     l as (select l.id, l.course_id from lessons l
           join courses c on c.id = l.course_id
           where l.id = :lessonId and c.teacher_id = :teacherId),
     m as (select gm.student_id, (la.student_id is not null) as open
           from g
           join student_group_members gm on gm.group_id = g.id and gm.teacher_id = g.teacher_id
           cross join l
           left join lesson_access la on la.course_id = l.course_id
                and la.student_id = gm.student_id and la.lesson_id = l.id),
     tot as (select count(*) as total, count(*) filter (where open) as with_open from m),
     it as (select i.id, i.part_id, i.type, i.title,
                   p.position as part_position, i.position as item_position
            from l join parts p on p.lesson_id = l.id
            join items i on i.part_id = p.id
            where i.type in (:codes) and not i.teacher_only)
select tot.total, tot.with_open, it.id, it.part_id, it.type, it.title,
       count(a.item_id) filter (where a.result = 'correct')   as correct,
       count(a.item_id) filter (where a.result = 'wrong')     as wrong,
       count(a.item_id) filter (where a.result = 'unchecked') as unchecked
from g cross join l cross join tot
left join it on true
left join answers a on a.item_id = it.id and a.course_id = l.course_id
     and a.student_id in (select student_id from m where open)
group by tot.total, tot.with_open, it.id, it.part_id, it.type, it.title,
         it.part_position, it.item_position
order by it.part_position, it.item_position
```

No row is the 404. One row with a null item id is a lesson without counted items (`items` `[]`, `members` from that row).

### D3. The members statement

```sql
select m.student_id, u.name, (la.student_id is not null) as open,
       count(a.item_id) filter (where a.result = 'correct')   as correct,
       count(a.item_id) filter (where a.result = 'wrong')     as wrong,
       count(a.item_id) filter (where a.result = 'unchecked') as unchecked
from student_groups g
join lessons l on l.id = :lessonId
join courses c on c.id = l.course_id and c.teacher_id = g.teacher_id
left join student_group_members m on m.group_id = g.id and m.teacher_id = g.teacher_id
left join users u on u.id = m.student_id
left join lesson_access la on la.course_id = l.course_id and la.lesson_id = l.id
     and la.student_id = m.student_id
left join (parts p join items i on i.part_id = p.id
                  and i.type in (:codes) and not i.teacher_only)
     on p.lesson_id = l.id and la.student_id is not null
left join answers a on a.student_id = m.student_id and a.item_id = i.id
     and a.course_id = l.course_id
where g.id = :groupId and g.teacher_id = :teacherId
group by m.student_id, u.name, la.student_id
order by u.name collate "und-x-icu", m.student_id
```

No row is the 404. One row with a null student id is an empty group (`[]`). A member without the lesson open joins no item, so the counts are 0. `answered` is `correct + wrong + unchecked`, computed in Java.

### D4. Who is counted

Only current members. What survives for a student in today's code:

| Case | Rows left | In the results | In the member list |
|---|---|---|---|
| Removed from the group | assignment, access, answers | no | no |
| Course unassigned from the member | membership (access and answers cascade) | `total` only | `open` false, zeros |
| Lesson closed for the member | membership, assignment, answers | `total` only | `open` false, zeros |
| Lesson reopened | the same plus access | counted again | `open` true |
| Student removed by the teacher | none | no | no |
| Teacher deactivated | groups deleted | 401 | 401 |

A kept answer of a closed member is still read through `answers` R9.

### D5. Endpoints and files

`@PathVariable UUID groupId`, `lessonId` first; no declared body or query parameter. `no-store` is set by the controller on 200 as `ProgressController` does; error answers get it from Spring Security's default headers. No `SecurityConfig` change. A miss is `ApiException.notFound()`. The reads log nothing.

New files in `com.teachdash.groups`: `api/GroupResultsController`, `api/dto/GroupResultsResponse` and `api/dto/GroupMemberResultResponse`, `domain/GroupResultsService` with its records (`GroupResults`, `GroupItemResult`, `GroupMemberResult`), `persistence/GroupResultsRepository`. Tests: `groups/api/GroupLessonResultsTest`, `groups/api/GroupLessonMembersTest` and, for shared setup, `groups/support/GroupResultsApiTest`.

`ItemRepository`, `StudentContentRepository` and test `support/ApiTest.java` are not touched, because PR #998, open when this was written and merged since, changed them.

### D6. Indexes

None added. The joins use existing keys: members `(group_id, student_id)`, `lesson_access` `(course_id, student_id, lesson_id)`, `answers` `(student_id, item_id)` and `answers_item_idx`, parts `(lesson_id, position)`, items `(part_id, position)`. Today's limits are 30 members, 20 parts and 50 items per part, so the result is at most 1000 items or 30 rows.

### D7. Alternatives rejected

- Two statements (members, then answers) in a REPEATABLE READ transaction: gives one snapshot too, but adds an isolation level no other code uses, and a lost setting would not be seen by most tests.
- A query per member: the number of statements grows with the group, and each sees its own snapshot.
- Reusing `countByLesson` for each student: the same problem, and it gives no per-item counts and reads every lesson of the course.

### D8. Test plan

One test per scenario. Tests extend `groups/support/GroupResultsApiTest`, which extends `answers/support/AnswersApiTest`: answers, access and group rows are inserted directly. The log test uses `com.teachdash.media.support.LogCapture`, which also reads key-value pairs: the structured console format prints them.

The snapshot tests (R7-S7, R8-S6) use `answers/support/HeldLock`: open it with `select 1`, then `execute("lock table answers in access exclusive mode")`, send the request, `awaitNewWaiter`, delete the access row of "Борис" with `execute`, `commit`. The request waits for the table lock before Postgres takes its execution snapshot, so one statement sees the state after the commit. A variant that reads members or access first and answers in a second statement waits at the second and keeps the old `withLessonOpen` or `open`, so both tests turn red. The implementer confirms this once with such a variant, not committed.

The tests do not catch the reverse order: a variant that counts answers first and reads members second waits at the first statement, sees only the committed state and passes, although a close between its two statements could give a negative `notAnswered`. The code review checks that each read is one statement.

## Risks / Trade-offs

- [The snapshot tests rest on when Postgres takes its snapshot] It takes it after the table locks of parsing. D8's members-first check proves the tests can fail.
- [A later split of a statement breaks consistency] R7-S7 and R8-S6 turn red only if members or access are read first; for any other split the code review checks that each read is one statement.
- [The counted-item filter is written a third time] It follows `answers` R17; the answerable codes come from the registry. A change of the rule must touch these statements too.
- [`notAnswered` differs from `unanswered` of `answers` R17] Accepted (Clarification 14).

Nothing calls an external service; the only inputs are path ids; no log line is added.

## Migration Plan

No migrations. A rollback removes the two endpoints.
