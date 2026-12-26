# Design: parts-hidden

## Context

One rule: wherever `items.teacher_only` keeps something from a student or share visitor, the test becomes
"item teacher-only or part hidden" (`parts` R8). There is no view over `parts` and `items`; every filter
is inline SQL.

## Goals / Non-Goals

**Goals:** the flag, its three endpoints, the rule on every student and share read and write, hidden drafted
pages. **Non-Goals:** any frontend change (#1230), a new field in the admin lesson response.

## Reads

Every read by a student or share visitor, and the writes that decide what reaches one. Paths are under
`backend/src/main/java/com/teachdash/`; line numbers are those of `origin/main` 952752762. A new filter on a left-joined part or item sits
in the ON clause, so a lesson with only hidden parts still reads 200.

| Read | Code | How a hidden part is kept out | Scenario |
|---|---|---|---|
| GET `/api/student/courses/{c}/lessons/{l}`: parts, items, titles | studentcontent/persistence/StudentContentRepository.java:59,105 | `not p.hidden` in the ON of the parts join (`LESSON_PARTS`) | `student-content/R3-S10`, `parts/R8-S14` |
| share preview of a lesson (POST `/api/teacher/share/preview`, `/preview/lesson`) | StudentContentRepository.java:150; sharelinks/domain/SharePreviewService.java:95 | the same `LESSON_PARTS` | `student-content/R3-S10` |
| share preview of a course link (lesson titles only) | sharelinks/persistence/ShareLinkRepository.java:173 | nothing: no part data | none needed: see the previous column |
| GET `/api/student/courses`, `/courses/{c}/lessons` | StudentContentRepository.java:176,197 | nothing: no part data or count; a lesson with only hidden parts is still listed | none needed: see the previous column |
| GET `.../lessons/{l}/answers` | answers/persistence/AnswerReadRepository.java:60,74 | `not p.hidden` in the ON of the parts join of `STUDENT_TREE` | `parts/R8-S1`, `parts/R8-S4` |
| GET `.../courses/{c}/progress`, student and teacher | AnswerReadRepository.java:168 | `not p.hidden` in the ON of the parts join; the lesson row stays | `parts/R8-S2` |
| PUT `.../items/{i}/answer` (verdict, accepted answers) | answers/persistence/AnswerRepository.java:123; answers/domain/AnswerService.java:95 | `not p.hidden` in the visible select, and the teacher-row lock; a repeat (`answers` R24, `findRepeated`) reads the stored result only after that select | `parts/R8-S3`, `parts/R8-S17` |
| DELETE `.../items/{i}/answer` | answers/domain/AnswerRestartService.java:45 | the same visible select, before the `RESTART_NOT_ALLOWED` of a limited item (`answers` R23) | `parts/R8-S3`, `parts/R8-S18` |
| DELETE `.../lessons/{l}/answers` (drives deletion) | AnswerRepository.java:213 | an answer goes only when its item is not teacher-only, its part not hidden and the item has no attempt limit (`answers` R23) | `parts/R8-S4`, `parts/R8-S18` |
| GET `/api/student/homework` (`itemCount`, `answeredCount`) | homework/persistence/HomeworkRepository.java:492 | join `parts`, `not p.hidden` in both subqueries | `parts/R8-S6` |
| GET `/api/student/homework/{h}`: items and their content | HomeworkRepository.java:554; StudentContentRepository.java:162 | `not p.hidden` in `findStudentItems`; `findItems` reads only its ids | `parts/R8-S6` |
| GET `/api/student/homework/{h}`: head, and the answers of its items | HomeworkRepository.java:521; AnswerReadRepository.java:88 | the head holds no item data; the answers are read only for the ids of `findStudentItems` | `parts/R8-S6` |
| POST `/api/student/homework/{h}/send` | homework/domain/StudentHomeworkService.java:89 | nothing: 204, no item data | none needed: see the previous column |
| homework create and added item (what reaches a student) | HomeworkRepository.java:147; homework/domain/HomeworkRules.java:38 | `findCourseItem` selects `i.teacher_only or p.hidden` | `parts/R8-S7`, `parts/R6-S8` |
| GET `/api/teacher/groups/{g}/lessons/{l}/results` and members (counts of what students can answer) | groups/persistence/GroupResultsRepository.java:38,84 | `not p.hidden` beside `not i.teacher_only` | `parts/R8-S8` |
| GET `/api/media/{id}` as a student, with `Range` and `If-None-Match` | media/persistence/MediaFileRepository.java:81 | `not p.hidden` on the item/part join; access is checked before 304 and 206 | `parts/R8-S9` |
| GET `/api/media/{id}` as a share visitor | MediaFileRepository.java:139 | the same in `findShared` | `parts/R8-S10` |
| GET `/api/media/{id}` of an own answer file | MediaFileRepository.java:81 | nothing: the student's own upload | `parts/R8-S9` |
| POST `.../items/{i}/translate` | StudentContentRepository.java:120; translation/domain/TranslationService.java:93 | `not p.hidden` in `findOpenItem`, before the cache and the provider | `parts/R8-S11` |
| POST `/api/student/vocabulary` with `itemId` | vocabulary/persistence/VocabularyRepository.java:191; vocabulary/domain/VocabularyService.java:93 | `not p.hidden` in `itemInLesson` | `parts/R8-S12`, `parts/R8-S19` |
| POST `.../items/{i}/vocabulary` (word list add) | vocabulary/domain/WordlistAddService.java:82; vocabulary/persistence/WordlistRepository.java:46 | the same `itemInLesson`, before the words are read | `parts/R8-S12`, `parts/R8-S19` |
| GET, PATCH `/api/student/vocabulary` (`itemId`) | VocabularyRepository.java:42 | join `parts` inside the `not exists` of `VIEW_COLUMNS`; the teacher branch is unchanged | `parts/R8-S13` |
| DELETE `/api/student/vocabulary/{id}`, POST `/import` | vocabulary/persistence/VocabularyRepository.java:294 | nothing: no item data is returned | none needed: see the previous column |
| GET/POST `/api/student/vocabulary/practice` | vocabulary/persistence/VocabularyPracticeRepository.java:57 | nothing: the student's own entry texts, no item id; entries stay (`items` R9) | none needed: see the previous column |
| GET `/api/student/live-session` | live/persistence/LiveSessionRepository.java:331 | nothing: session, course and lesson only | none needed: see the previous column |
| GET `.../live-session/state`, SSE first state and `state-changed` | LiveSessionRepository.java:153; live/domain/InProcessLiveEventHub.java | the hide clears `follow_part_id` and `focus_item_id` in its transaction; `LessonContentDeleted` sends the event | `live-lesson/R7-S18` |
| follow and focus (what is sent to a student) | LiveSessionRepository.java:186,210; live/domain/LiveSessionService.java:120 | after `lockPartInLesson`, `isPartHidden` reads the flag (no item set); `lockItemPartInLesson` returns `teacher_only or p.hidden` | `live-lesson/R7-S17`, `live-lesson/R7-S19` |
| SSE `answer-updated` after a teacher's verdict, comment or reset | LiveSessionRepository.java:314; InProcessLiveEventHub.java:309 | `isTeacherOnlyItem` joins `parts` | `parts/R8-S16` |
| SSE `answer-updated` after the student's own submit or restart | InProcessLiveEventHub.java:309 | nothing: the write is already 404; one committed just before may arrive (`items` R9) | `parts/R8-S3` |
| PUT `.../live-session/drafts/{i}` and held drafts | AnswerRepository.java:101; LiveSessionRepository.java:322 | `not p.hidden` in `findVisibleItemTypeUnlocked` and `findItemIdsOfLesson` | `parts/R8-S15` |
| SSE presence and session-ended, GET `.../live-session/presence` | live/api/LivePresenceController.java:32 | nothing: no lesson content | none needed: see the previous column |
| GET `/api/notifications` and the count | notifications/api/NotificationController.java:33 | nothing: ids, lesson and homework titles only, as for a teacher-only item | `notifications/R5-S6` |
| share copy of a lesson or course (the copier gets everything) | parts/persistence/PartRepository.java:183; lessons/domain/LessonCopier.java:112 | the copy insert keeps `hidden`; media copy is unfiltered on purpose | `content-sharing/R7-S13` |
| own lesson copy (students of the target course) | PartRepository.java:183 | the same | `content-copy/R1-S10` |
| GET `/api/student/classes`, `/api/student/teachers`; POST `/api/student/media` | media/api/MediaController.java:53 | nothing: schedule, teacher names, own upload | none needed: see the previous column |
| mail, scheduled runs, GET `/api/llm/usage`, `/api/me`, `/api/languages`, sign-in and join links | mail/domain/MailSendHandler.java:45 | nothing: no lesson content; the only student LLM call is translation above | none needed: see the previous column |

Teacher and admin reads keep hidden parts (`parts/R8-S5`). Two things change for a teacher. The group
results, member counts (`parts/R8-S8`) and teacher progress (`parts/R8-S2`) leave hidden parts out. And the
`teacherOnly` of an answer entry is true for an item of a hidden part: `AnswerReadRepository.SELECT`
becomes `teacher_only or p.hidden`, and `findForItems` (also the teacher homework read) joins `parts`.
The item's own `teacherOnly` does not change.

## Decisions

- **Inline SQL, no view or function.** A view does not cover the part title or the combined flag in
  selects, and a locking clause on a view would lock both tables. A function is a per-row subquery with the
  same snapshot problem. No new index: the joins are by primary key.
- **`PartService`** holds hide, show and show-all. It reaches the homework and live packages through two
  small interfaces in `parts/domain` (an open homework holds an item of the part; clear follow and focus of
  the part), as `ItemHomeworkUse` and `ItemLiveFocus` do for items.
- **Clearing** sets `follow_part_id` and `focus_item_id` to null where `follow_part_id` is the part; a
  focused item is always in the followed part. The state time is kept, as on delete.
- **Writers of parts:** manual create inserts `hidden` false; `PageSaver` creates with `hidden` true;
  `PartRepository.copyForLesson` copies the column.
- **New error code** `PART_HIDDEN` beside `ITEM_TEACHER_ONLY`; no `errors` property.

## Locks

- **Submit racing a hide (decision 7).** The hole: a submit of an answer type without files takes no teacher lock, and its `for key share of i` rechecks only the item row, so it can store an answer for, and return the result of, an item whose part was hidden just before.
   CHOICE (option A): every submit first locks the student's teacher row FOR SHARE, before the assignment, as answer restart, file answers and vocabulary adds do today. Hide holds that row FOR UPDATE, so one waits for the other, and the later item select is a new statement that sees the committed flag.
   Lock order of all paths stays: teacher row, student row (where taken), assignment, access, item.
   Rejected:
   - Part row FOR KEY SHARE just before the item (researcher 1): the move to another lesson holds the part FOR UPDATE and then locks assignments and access (`ItemAnswerCleanupService.removeAllOfItem`); a submit holds assignment and access and then waits for the part. The comment there names the deadlock with a queued assignment delete that this order risks.
   - Part or lesson row before the assignment: `CourseService.delete` deletes the assignments first and the lessons after ("locks follow the answer submit order"), so a submit holding the lesson and waiting for the assignment is a deadlock.
   - Accept the race: it returns the result of a hidden item.
   Cost of A: FOR SHARE locks do not block each other, so a class never waits for itself. A submit waits while a content or homework write of the same teacher is in its transaction, and the write waits for submits in flight. Setting follow or focus takes no teacher lock. Share copies copy most bytes before they lock. Restart and file answers pay the same today. To undo: remove one lock call.
   Restart (item, lesson), vocabulary add and wordlist add already take the teacher row FOR SHARE first and select the item in a later statement: they need only the `hidden` test in the select, and each gets a race test or a named existing one. No new lock.
   A move into a hidden part takes the teacher row too, so the same lock covers it.
- **Lock order of the hide (decision 8).** teacher row, course, lesson FOR UPDATE (`PartService.lockForWrite`), then the part FOR UPDATE. Then: part in the lesson or 404, open homework with an item of the part 409, update, clear follow and focus, publish `LessonContentDeleted` after the change (also on a repeat, as items R8). Show and show-all publish nothing.
- **Move into a hidden part (decision 10).** 409 `ITEM_IN_HOMEWORK` when the item is in a homework not yet completed, for every move, also to another lesson or course. It is the last check, after `ITEM_LIMIT_REACHED`, and runs BEFORE the cleanup that deletes answers and homework rows, so nothing is lost.

Follow and focus take the lesson row `FOR KEY SHARE`, which the hide's `FOR UPDATE` on the lesson blocks,
so no new lock is needed there. Homework create, added item, move, part delete and page draft save already
lock the teacher row.

## Migration Plan

`V54__part_hidden.sql`: `alter table parts add column hidden boolean not null default false;`. Parts that
exist stay visible; no test of the migration itself: the existing student read tests insert parts without the
column (`ApiTest.createPart`) and would fail with another default. V53 was taken by #1297 on `main` before this change landed, so the number is compared with `origin/main` again right before the merge (rename the file if taken; never edit one on `main`). Rollback is the
previous image: the column is ignored, and hidden parts become visible to students again, as before this
change.

## Size

About 300-360 production lines of Java and SQL: one PR, `content-import` R15 included.

## Risks / Trade-offs

- A missed filter shows or deletes hidden content: one scenario per row of "Reads", each test proven able
  to fail.
- A forgotten column in the copy insert would publish unchecked pages: `content-copy/R1-S10`,
  `content-sharing/R7-S13`.
- Submits wait while their teacher's content or homework write is in its transaction: accepted (decision 7).
- A media file already sent or a read begun before the hide is not called back (as `items` R9).
- Until #1230 a drafted page can only be shown through the API.

The header of `content-import/R15-S14` keeps its old title in the delta, because `openspec` matches
scenarios by title; the archive commit retitles it (tasks.md, follow-up).

## Open Questions

None.
