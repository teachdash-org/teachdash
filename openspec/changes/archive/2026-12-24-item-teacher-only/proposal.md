# item-teacher-only (#427)

## Clarifications

The engineer delegated all gates and questions of the run (unattended). Every answer below is **decided by the main agent on the engineer's delegation**.

1. A followed item is hidden: what happens? The live focus is cleared as on delete, following a hidden item is 409 `ITEM_TEACHER_ONLY`, and its drafts are dropped. Reason: a student must not be pointed at, or typing into, a hidden item.
2. A completed homework holds a hidden item: what does the student see? The item is left out of the student's homework items and counts, which may reach 0. Reason: a hidden item is never sent to a student.
3. Older vocabulary entries of a hidden item? They stay; `itemId` is null for the student. Reason: the entry is the student's own data; only the link to the hidden item goes.
4. Teacher progress and the unchecked list? Progress leaves hidden items out; the unchecked list is unchanged, and the spec says so. Reason: progress describes what the student can do; an unchecked answer still waits for the teacher.
5. Events and versions? Setting the flag clears the live focus and publishes the existing content-deleted event after commit; no new event type. Clearing publishes nothing and does not restore focus. `version` is unchanged; `updatedAt` changes on every successful `PUT` or `DELETE`, also a repeat (as a same-position move). Reason: reuses the delete path; easiest to undo.
6. Which student-side leaks does this change cover? All found by research, including those the issue does not name. An `answer-updated` about a hidden item is not sent to the student; the teacher's `answer-saved` is. Reason: the issue's rule is that a teacher-only item is never sent to a student.
7. Where does the homework refusal come in the order? Right after `LESSON_NOT_OPEN`, before `ITEM_NOT_ANSWERABLE`.
8. Student restarts? A lesson restart skips hidden items and keeps their answers; an item restart is 404; the teacher's reset works on hidden items as before. Reason: the issue keeps existing answers.
9. Reads and streams already under way? A read that started before the `PUT` committed may still return the item (no lock on reads); media URLs or streams already opened are not cut. Reason: simplicity.
10. Size: the PR exceeds the ~1000-line target because of the extra leak paths; ADDED requirements stay at 2.
11. Does a teacher's lesson reset delete the answers of hidden items? Yes, as before, with `answer-saved` and the draft drop; only the student's restart skips them.
12. Which lookups filter for submit and drafts? The submit pre-check stays unfiltered (it decides locks), the locking select filters, and drafts get their own filtered query.
13. An `answer-updated` for the student's own submit or restart that committed just before the hide? It may still arrive (it carries only the id of an item the student just acted on).
14. A `returned` homework can keep an item from being hidden with no way out short of unassigning? Not fixed here; a follow-up issue is filed.
15. Where is `teacherOnly` on the answer reads? On the teacher answer entry, not in the snapshot `item`.
16. Where does the follow 409 come in the order? After the other-part 400.
17. Does the homework 409 `ITEM_TEACHER_ONLY` carry `errors`? Yes, one entry at `itemIds[i]`.
18. `content-sharing` R4, R5 and R9 are not modified, a deviation from the issue's wording: they hold by reference to `student-content` R3 and `content-sharing` R7.
19. Where are the homework 409s? In `homework` R3, not R1 and R2.
20. Which existing tests change in pass 1? Only additively: the exact property sets and values gain `teacherOnly` in `AddItemTest`, `ListItemsTest`, `EditItemTest`, `MoveItemTest`, `MoveItemToPartTest`, `AdminContentApiTest`, `AnswersReadApiTest`, `ChoiceAnswersApiTest` and `TeacherAnswersTest` (R9-S1 also asserts false). 26 existing test methods that use these sets are red until the property exists. The helpers `ApiTest` and `TestClient` gain methods only. In pass 2 the mocks of `LiveDraftServiceRaceTest` follow the new draft query (task 5.1).
21. Which cases did the tests review add without changing the delta specs? Three: `live-lesson/R13-S9` also sends the hidden item's draft with body `[]` (identical 404); `homework/R3-S10` also adds the hidden theory item (409 `ITEM_TEACHER_ONLY`) and the closed lesson's hidden item (409 `LESSON_NOT_OPEN`) to the existing homework; `media-files/R3-S29` and `R3-S30` also give the file of the hidden item to a visible item of a closed or unshared lesson (still 404). Reason: the approved requirement texts of `live-lesson` R13, `homework` R3 and `media-files` R3 already demand these cases; the tests only cover more of them.
22. Which approved tests change in pass 2? Three, none weakened. `items/R8-S4` expected the field `payload.teacherOnly`, but `items` R2 does not echo an unknown property: it is `payload`. `live-lesson/R7-S15` wrote the focus directly to the database, so the streams rightly got `state-changed` at the next hide; the focus is now set by a follow. The mocks of `LiveDraftServiceRaceTest` name the new draft query.
23. A hide commits while the student replaces a draft the teacher already knows of: who tells the teacher? The draft send that finds its item gone sends `draft-changed` for the draft it drops, when it replaced a held one. Reason: `live-lesson` R14 announces a drop on hiding; without it the teacher keeps a stale draft.

Research angles (agreed under the delegation):

- **Student-side paths.** Besides the paths in the issue, these leak: student homework items and counts, student restarts, `answer-updated` events, live follow state and drafts, media reads (own lesson and share preview), and vocabulary (add, wordlist add, `itemId` of older entries).
- **Writes, locks, events.** The setter uses the item write lock chain plus the item row `FOR UPDATE`; a plain update would not conflict with the `FOR KEY SHARE` of submit, vocabulary add and follow. Homework create and add take the same teacher lock. No event except content-deleted reaches a student page. The frontend picks fields and needs no change.

## Why

A teacher wants notes and material in a lesson that students never see. There is no `note` item type: a teacher note is a teacher-only `theory` item.

## What Changes

- New `items.teacher_only` flag (default false), set and cleared by `PUT` and `DELETE .../items/{itemId}/teacher-only`. Teacher item responses gain `teacherOnly`.
- A teacher-only item is absent from every student and share-preview path: lesson, translation, answers, progress, homework, vocabulary, live follow, drafts and events, media.
- Teachers and admins keep it. The teacher's answer reads mark it. It counts toward 50 items per part. Copies keep the flag.
- New error code `ITEM_TEACHER_ONLY` (homework create and add, live follow). Setting the flag on an item of an uncompleted homework is 409 `ITEM_IN_HOMEWORK`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `items`: ADDED R8 and R9; R1, R3, R4, R6, R10 (the response carries `teacherOnly`)
- `student-content`: R3
- `translation`: R1
- `answers`: R2, R8, R9, R14, R15, R17, R18
- `homework`: R3, R4, R7
- `content-copy`: R1
- `content-sharing`: R7
- `live-lesson`: R7, R12, R13, R14, R15
- `media-files`: R3
- `vocabulary`: R1, R2
- `item-wordlist`: R3
- `api-errors`: R2

Candidates left unchanged because their text stays true by reference:

- `content-sharing` R4 and R5: they return "the student projection (`student-content` R3)"; the preview scenario is `student-content/R3-S6`. The issue lists them as modified; this is a deviation in the artifacts only, not in behaviour.
- `content-sharing` R9: the same deep copy of items; `content-sharing/R7-S10` covers the course copy.
- `live-lesson` R8: the state read returns the current state, which never holds a hidden item.
- `admin-content` R3: "the fields of `items` R1" includes `teacherOnly`.
- `homework` R1, R2, R5, R6, R8, R9: a homework that is not completed cannot hold a hidden item, and a completed one cannot be changed.

The issue names `homework` R1 and R2 for the 409s; the refusal order is in `homework` R3, which is the one modified.

## Impact

- Backend: items, studentcontent, answers, homework, live, media, vocabulary; migration `V44` (number checked against `origin/main` before the code gate).
- API: additive response property `teacherOnly`; two new endpoints; one new error code.
- Frontend: none. It picks the fields it needs and does no exact-property check.
- #530 and #430 follow on the same requirements (`student-content` R3, `items` R1, R3, R4).

## Out of scope

- Any frontend control or badge for the flag.
- A `note` item type.
- Cutting reads, downloads or streams that were already under way.
- Hiding parts or lessons.
