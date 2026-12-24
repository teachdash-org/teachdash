# Proposal: groups-results (#456)

## Clarifications

Every answer is "decided by the main agent on the engineer's delegation" unless marked ISSUE (the issue says it).

1. Which items are counted? Answerable item types that are not teacher-only now, the rule of `answers` R17. Order: part position, then item position. `title` is the current title, null when the item has none; the property is always present. (ISSUE)
2. What happens to the answers of an item? Teacher-only: the answer stays stored, the item and its answers are in no count, and count again when the item is shown. Item deleted or moved to another lesson: the answer is gone by the existing rules (`answers` R1, `items` R11). Item edited: the answer counts by its stored `result` and is never re-checked, whatever `itemChanged` says (`answers` R17-S6). A teacher verdict changes the stored result, so it moves the answer from `unchecked` to `correct` or `wrong`. Unlike `answers` R9, which also lists teacher-only items, these reads leave them out.
3. When does a member have the lesson open? When the member has a `lesson_access` row for it (a row implies the course assignment). How the member got it, by the group or one by one, does not matter, and neither does the group's own lesson record (`groups` R5).
4. Who is counted? Current members of the group only. A member whose lesson is closed is in `total` and in the member list with `open` false and zeros, is in no item count, and keeps the answers; reopening brings the counts back (the zeros are ISSUE). The full table of cases is in design.md. Deactivating a student does not exist in the product, so there is no rule for it. A deactivated teacher gets 401.
5. Which lessons and groups? The group and the lesson's course must be the caller's (ISSUE: "a course of the caller"); the course need not be assigned to the group. A lesson no member has open gives 200 with `withLessonOpen` 0 and all items with zeros. An empty group gives zeros and an empty member list. A lesson without counted items gives `items` `[]`, and its members are still listed.
6. Errors? An unknown, foreign or malformed group or lesson id gives one identical 404 `NOT_FOUND` without `errors`. Order: session (401), role (403), malformed id, lookup. A read has no CSRF check, so the issue's CSRF sentence does not apply.
7. What must add up? Per item `correct + wrong + unchecked + notAnswered = withLessonOpen`; per member `answered = correct + wrong + unchecked`.
8. Consistency under writes? Each endpoint reads everything in one SQL statement, so one snapshot. No lock, so no lock test. One deterministic scenario per endpoint turns red if members or access are read before the answers; that each read is one statement is checked in code review. The two endpoints are two requests and may differ from each other.
9. Size and paging? One statement per endpoint besides the session lookup. At most 30 members and 1000 items by today's limits; no paging, no statement-counting helper.
10. Order of members? The order of the group's member list (`groups` R1): name by `und-x-icu`, then id.
11. Query parameters and a body are ignored.
12. `Cache-Control` contains `no-store` on success and on every error.
13. Logs? The reads log nothing of their own; never a name, title or answer.
14. Name of the fourth bucket? `notAnswered`, as the issue says, although `answers` R17 uses `unanswered`. Easy to change before a client exists.
15. Privacy? The results hold counts only, the member list holds no answer text. Students and other teachers get 403 or 404.
16. Frontend? Not affected: no client calls these endpoints yet. There is no OpenAPI file or endpoint list to update.
17. Schema, dependencies, error codes? No migration, index, dependency or new error code.
18. Files? New files only in `groups`. `ItemRepository`, `StudentContentRepository` and `support/ApiTest.java` are not edited, because PR #998, open when this was written and merged since, changed them.
19. External calls and inputs? None external. The only inputs are path ids; control characters make a malformed id (404).
20. Races with removing a student or deactivating the teacher? A read takes no lock: it shows the state before or after, never a 500 and never a mix.
21. What did the spec critique change? R8-S5 has a second lesson with answers, so a missing lesson filter shows. The group of R7-S5 (and R8-S2) holds the course with the lesson recorded as open, and R7-S1 states the group without these records. R7-S9 first shows that the active teacher gets 200. R7-S3 also proves that the edit succeeds and the title is the current one. The requirements now say that `open` is the member's own access, a response shows one state and query parameters are ignored. The claim of the snapshot tests is narrowed (8).

Tests create answers directly in the database (ISSUE).

Research angles (code of `main`, run unattended, chosen under the delegation):

- Counting: `AnswerReadRepository.countByLesson` already filters counted items (answerable, not teacher-only) and counts stored results; it is per student, so it is the model, not reused.
- Members and ownership: `GroupRepository.findMembers` gives the member order; group lookup is scoped by teacher.
- Errors and headers: a malformed UUID path id already gives the same 404; `ProgressController` sets `no-store`.
- Data and transactions: Postgres 17, READ COMMITTED; existing keys cover the joins. Cross-table reads live in the consuming feature's repository.

## Why

A teacher with a group can assign courses and open lessons for it (#455), but to see how the group did on a lesson has to open each student's answers one by one.

## What Changes

- `GET /api/teacher/groups/{groupId}/lessons/{lessonId}/results`: per counted item, how many members with the lesson open answered correctly, wrongly, are waiting for a check or did not answer.
- `GET /api/teacher/groups/{groupId}/lessons/{lessonId}/members`: per member, whether the lesson is open and the member's counts.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `groups`: adds R7 (results of a lesson per item) and R8 (summary per member). No existing requirement changes.

## Out of Scope

Reading a member's answers (the existing `answers` R9), homework results, export, history of results, any frontend.

## Impact

- Backend: new classes in `com.teachdash.groups` (controller, service, repository, response records). No migration.
- No frontend change, no new dependency, no change to other capabilities.
