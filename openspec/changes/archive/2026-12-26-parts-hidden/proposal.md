# parts-hidden: a part can be hidden from students, and drafted pages start hidden

## Clarifications

The run is unattended: every decision below was taken by the main agent (or its orchestrator) on the
engineer's delegation (#1229). They are recorded as given.

Checked against `origin/main` 952752762 (2026-12-26): `parts` ends at R5, so R6-R8 are free; the next
free migration was V53 (V54 after #1297, decision 28); no open PR touches a requirement changed here.

1. The issue's "Decisions" section stands.
2. Split rule: two PRs if the code without tests passes about 800 lines (flag and rules first, `content-import` R15 second). Decided after research. If split, this is the first PR (`pr-draft parts-hidden 1229 --part`).
3. `content-import` R15 changes only by "saved hidden" (lane B waits for it in #1220, #1231).
4. design.md gets a table of every student and share-visitor read, one row each: file:line, how a hidden part is kept out, scenario (new or existing). Existing parts stay visible after the migration.
5. Size: estimate 300-360 production lines. One PR, `content-import` R15 included, `Closes #1229`, no `--part`.
6. Precedence in the live state PUT: `itemId` set and the item is in a hidden part -> 409 `ITEM_TEACHER_ONLY`; `itemId` null and the part is hidden -> 409 `PART_HIDDEN`. The other checks of live-lesson R7 keep their order: outside the lesson 404 and item of another part 400 come first.
7. Submit racing a hide. The hole: a submit of an answer type without files takes no teacher lock, and its `for key share of i` rechecks only the item row, so it can store an answer for, and return the result of, an item whose part was hidden just before.
   CHOICE (option A): every submit first locks the student's teacher row FOR SHARE, before the assignment, as answer restart, file answers and vocabulary adds do today. Hide holds that row FOR UPDATE, so one waits for the other, and the later item select is a new statement that sees the committed flag.
   Lock order of all paths stays: teacher row, student row (where taken), assignment, access, item.
   Rejected:
   - Part row FOR KEY SHARE just before the item (researcher 1): the move to another lesson holds the part FOR UPDATE and then locks assignments and access (`ItemAnswerCleanupService.removeAllOfItem`); a submit holds assignment and access and then waits for the part. The comment there names the deadlock with a queued assignment delete that this order risks.
   - Part or lesson row before the assignment: `CourseService.delete` deletes the assignments first and the lessons after ("locks follow the answer submit order"), so a submit holding the lesson and waiting for the assignment is a deadlock.
   - Accept the race: it returns the result of a hidden item.
   Cost of A: FOR SHARE locks do not block each other, so a class never waits for itself. A submit waits while a content or homework write of the same teacher is in its transaction, and the write waits for submits in flight. Setting follow or focus takes no teacher lock. Share copies copy most bytes before they lock. Restart and file answers pay the same today. To undo: remove one lock call.
   Restart (item, lesson), vocabulary add and wordlist add already take the teacher row FOR SHARE first and select the item in a later statement: they need only the `hidden` test in the select, and each gets a race test or a named existing one. No new lock.
   A move into a hidden part takes the teacher row too, so the same lock covers it.
8. Lock order of the hide: teacher row, course, lesson FOR UPDATE (`PartService.lockForWrite`), then the part FOR UPDATE. Then: part in the lesson or 404, open homework with an item of the part 409, update, clear follow and focus, publish `LessonContentDeleted` after the change (also on a repeat, as items R8). Show and show-all publish nothing.
9. `updatedAt` of the part is now on hide and show, also on a repeat (as items R8). Show-all changes `updatedAt` only of the parts that were hidden.
10. Move into a hidden part: 409 `ITEM_IN_HOMEWORK` when the item is in a homework not yet completed, for every move, also to another lesson or course. It is the last check, after `ITEM_LIMIT_REACHED`, and runs BEFORE the cleanup that deletes answers and homework rows, so nothing is lost.
11. Every new filter on a left-joined part or item sits in the ON clause: a lesson with only hidden parts reads 200 with `parts` [], its answers [] and its progress row stays with zero counts.
12. `isTeacherOnlyItem` (gates `answer-updated` to the student) tests the part too: own scenario. The issue did not name it.
13. A student's lesson restart (`findAnsweredVisibleItemIdsOfLesson` drives the delete) leaves the stored answers of a hidden part, and they are back after show: own scenario (data loss if missed).
14. Copies keep `hidden`: own lesson copy, share lesson copy, share course copy; one scenario each or one per capability.
15. Group results (`groups` R7, R8) leave out items of a hidden part, as the issue's list says: they count what students can answer. The sentence "teacher and admin reads keep hidden parts" is about content reads and the per-student answer reads.
16. The admin lesson read (`admin-content` R3) keeps hidden parts, and its response gets no new field: the issue does not list it as modified, and a field is easy to add later.
17. `hidden` is in every teacher part response: create, list, rename, move, hide, show, show-all. A `hidden` in a create or rename body is ignored or refused exactly as an unknown property is today.
18. Spec shape: `parts` R8 is the general rule ("treated as a teacher-only item everywhere, and the part itself is not sent"), as `items` R9 is for the flag, and holds the read scenarios. MODIFIED only where the text becomes false or the behaviour is new: `parts` R1, R2 (R3 and R4 only if they list the properties), `items` R10, `live-lesson` R7, `student-content` R3, `content-import` R15, `content-copy` R1, `content-sharing` R7. Not modified although the issue names them: `items` R8, `homework` R2, `content-sharing` R9 (their texts stay true). Corrections: the homework refusal is R3 and the student reads R4, not R2.
19. `content-import` R15: only "one new hidden part" and "not teacher-only" for the image items; S1, S3 and S14 change, all other scenarios keep id and text. S14 becomes: no student sees the page after the save, also during a live session; after show they do.
20. Frontend: nothing in this PR (one layer per change). The texts of the import dialog, the mark, the show button and the `PART_HIDDEN` message are all in #1230.
21. Notifications keep ids of an answer in a hidden part, as for a teacher-only item today (notifications R5-S6).
22. A media file already sent or a read begun before the hide is not called back (as items R9).
23. Tests gate: six tests of `main` change with the approved delta and lose no assertion that the delta keeps: `parts` R1-S1, R2-S2, R3-S1 (the property `hidden`), `content-import` R15-S1, S3 (the part is hidden) and S14 (new THEN, asked by the issue). They are red too, and are counted apart from the new tests: the `red` field of the review counts only the new ones.
24. `items` R10-S15 describes three answers that the code gives already, so its test also moves the first item into a hidden part with room and expects 409 `ITEM_IN_HOMEWORK`: without it the test could not be red and would not show that the refusal exists.
25. `content-copy` R1-S10: the show in the test goes through the endpoint, not SQL, so that "the original part stays hidden" checks the real write.
26. The title of `item-voice-recording/R2-S11` says that a submit to an item of another type takes no teacher or student row lock. Since decision 7 it takes the teacher row FOR SHARE. GIVEN, WHEN and THEN stay true (the test holds only the student's row), so only the title is false: it becomes "A submit to an item of another type takes no student row lock", in the `@DisplayName` and method name of the test now, and in the main spec after the archive (`openspec` matches scenarios by title, so no delta can do it). No assertion changes.
27. As built. (a) A submit to a type without files takes only the teacher row (`AnswerMediaService.lockTeacher`), not the call of the answer restart, which also locks the student row FOR UPDATE: the lock of decision 7 needs only the teacher row, and with the student row `item-voice-recording/R2-S11` fails. (b) `lockPartInLesson` keeps its boolean "found" result, which an existing unit test mocks; the new `isPartHidden` reads the flag after the lesson is locked FOR KEY SHARE, which the hide's FOR UPDATE on the lesson waits for, so the guarantee is the same.
28. After the merge of `main` with #1297 (three attempts by default, `answers` R23 and R24):
   - Migration V54, because V53 is taken on `main`.
   - A lesson restart removes an answer only when the item is visible, its part is not hidden and the item has no attempt limit. So every stored answer of a hidden part stays, limited or not, and a limited answer of a visible part stays as R23 says.
   - The restart of one limited item of a hidden part is the 404 of R8, not 409 `RESTART_NOT_ALLOWED`: the visible select comes first.
   - A repeated answer (R24) to an item of a hidden part is 404 and reads no stored result: the submit takes the teacher row and selects the visible item before the repeat is decided. The test of `parts` R8-S3 sends exactly the stored answer, so it covers this path.
   - `parts` R8-S4 and R8-S18 say in the GIVEN that the restarted items have no attempt limit, because their THEN removes the visible answer. No THEN and no test changes: the tests insert items by SQL without a limit.
   - #1294, #1296, #1297 and #1298 add no other read of parts, items or files that reaches a student.

### Research angles and conclusions

1. Every student and share read, from the SQL: no view or function covers `parts`/`items`, every filter
   is inline SQL; about 17 statements need the test; a `p.hidden` test on an unlocked joined row is not
   enough for an answer submit.
2. Every student and share read, from the endpoints: no endpoint outside the repositories the issue names
   reads parts or items; the gaps are `answer-updated` after a teacher's change, the follow of a hidden
   part, group results and filters on left joins.
3. Writes, locks and size: the teacher-row and lesson-row locks close every race except the submit of an
   answer type without files; one PR.

## Why

A drafted page is saved as a part "Page N" that every student with the lesson open sees at once, also
during a live lesson, although its items are unchecked and its images may show printed answers. The item
flag `teacherOnly` cannot hide the part itself, and clearing it would open items the teacher hid on purpose.

## What Changes

- A flag `hidden` on a part (default false; parts that exist stay visible), in every teacher part response.
- `PUT`/`DELETE .../parts/{partId}/hidden` hides and shows one part; `POST .../parts/show-all` shows every
  hidden part of a lesson.
- A hidden part and its items are kept from students and share visitors everywhere: lesson, previews,
  answers, progress, group results, homework, media files, translation, dictionary, live lesson.
- Following a hidden part is 409 `PART_HIDDEN` (new code); hiding the followed part clears follow and focus.
- A part with an item of an open homework cannot be hidden, and such an item cannot move into a hidden part.
- **BREAKING** (behaviour): a page draft saves its part hidden, so students no longer see it until the
  teacher shows it.
- Lesson, share and course copies keep the flag.
- Every answer submit takes a shared lock on the student's teacher row.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `parts`: added R6 (hide and show a part), R7 (show all of a lesson), R8 (what a hidden part is kept
  from); R1-R3 responses get `hidden`.
- `content-import`: R15, a drafted page is saved hidden.
- `items`: R10, a move into a hidden part with an item of an open homework is refused.
- `live-lesson`: R7, a hidden part cannot be followed or its items focused.
- `student-content`: R3, a hidden part is left out, title included.
- `content-copy`: R1, a copy keeps `hidden`.
- `content-sharing`: R7, a share copy keeps `hidden`.

`items` R9 applies to the items of a hidden part through `parts` R8, so the other capabilities that say
"teacher-only" are not restated.

## Impact

- Backend only: parts, studentcontent, answers, groups, homework, media, vocabulary, live, items and
  imports packages; migration `V54__part_hidden.sql`; no new dependency.
- API: three endpoints; `hidden` in teacher part responses; error code `PART_HIDDEN`. The admin lesson
  response is unchanged.
- Until #1230 is merged the UI has no control to show a drafted page (only the API can), and the import
  dialog still says that students see it.

## Out of scope

The teacher's UI, all its texts and the `PART_HIDDEN` message (#1230); hidden lessons or courses; hiding by
default for parts made by hand; showing new parts on an open live page (#1223).
