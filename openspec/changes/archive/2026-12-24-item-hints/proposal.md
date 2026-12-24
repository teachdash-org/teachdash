# item-hints (#530)

Closes #530.

## Clarifications

The engineer delegated all gates and questions of the run (unattended). Every answer below is **decided by the main agent on the engineer's delegation**. "Look" marks what goes to "Engineer must look" in the PR.

1. `text` is stored and returned exactly as sent (not trimmed, line breaks including CRLF kept, plain text, no Markdown). Same rules as other plain text sent in a typed body: `@NotBlankText @Size(max = 500)` on a request record, as `vocabulary/api/dto/PracticeAnswerRequest`. The length is UTF-16 units of the text as sent. Blank means only Unicode White_Space and is `REQUIRED`, and `REQUIRED` beats `TOO_LONG`. A U+200B-only text and control characters other than NUL are accepted, as in the answer comment. NUL or a lone surrogate gives `text` `INVALID_FORMAT`; a number, boolean, array or object `text` `INVALID_TYPE`; missing or null `REQUIRED`; no body, broken JSON, `[]` or `null` 400 `MALFORMED_REQUEST`; another content type 415; unknown properties are ignored; of duplicate keys the last is used (Jackson default, not specified). Reason: existing helpers, no new rule.
2. Order: 403, 401, malformed id 404, body 400, unknown or foreign id 404 (issue: "as items R6"). So a bad body with a foreign id is 400. The raw-body helper of the answer comment (404 before the body) is not used; #655 is parked and changes this only if it is picked up later.
3. No language or script check: none exists for any teacher text. `en` and `ru` scenarios only.
4. `hint` is always present in the item response, the student lesson item and the student homework item, null when unset (as `title`).
5. An item in a homework of any status, an answered item and a teacher-only item can get a hint. No 409. The answer snapshot (type, title, payload) does not hold the hint, answer reads do not carry it, `itemChanged` never flips. Reason: it is help, not part of the question.
6. Translation: words that stand only in the hint stay refused (400 `context` `NOT_IN_ITEM`), as today. Easiest to undo; a hint is short and written by the teacher. (Look: a student cannot translate a word of a hint.)
7. Homework: the issue says the projection gives `hint` automatically; the code does not (the homework read takes only `content` from it), so it is added by hand. In a closed lesson `hint` is null, like `content` (Look: a small deviation from the issue text). The teacher's homework reads do not carry it (they have no payload either).
8. The share preview shows the hint (it is the student projection), to any signed-in teacher with the link; a share copy and a course copy keep it. Admin reads show it (the fields of `items` R1).
9. Live events: none, as item add and edit. An open student page shows a change after its next read.
10. Locks: `ItemService.lockForWrite` unchanged (active teacher, course, lesson, part), then one `UPDATE ... RETURNING`, 0 rows is 404. No `lockItem`: only the teacher-only setter needs it, against submit. Item edit and moves write only their own columns, so they cannot overwrite the hint.
11. Logs: teacher and item ids only.
12. Database: `V48`: `alter table items add column hint varchar(500) check (btrim(hint) <> '')`. Postgres counts characters, not UTF-16 units, and `btrim` takes spaces only, so the database is never stricter than the app (no 500). One persistence test for the constraint.
13. `PUT` ignores the query; `DELETE` ignores body and query. Both can be repeated, are 200, and set `updatedAt` to now each time.
14. The exact student item property lists in `item-wordlist` R2, `item-audio` R1, `item-image` R1 and `item-label-pictures` R1 become false, so those requirements are MODIFIED too (only `hint` null is added). `content-sharing` R7 names what a copy keeps, so it is MODIFIED too. The issue lists neither.
15. Existing tests changed in pass 1 only by the additive `hint` (design D6); no assertion was removed or weakened. Decided by the main agent on the engineer's delegation. Changed tests and their shared base classes: `AdminContentApiTest`, `AddItemTest`, `AudioItemTest`, `EditItemTest`, `ImageItemTest`, `LabelPicturesItemTest`, `ListItemsTest`, `MoveItemTest`, `MoveItemToPartTest`, `TeacherOnlyItemTest`, `ReadStudentLessonTest`, `ReadWordlistLessonTest`, `StudentHomeworkReadApiTest`, `StudentHomeworkApiTest`, `SharePreviewApiTest`. Changed support helpers: `ApiTest` (sets and reads a stored hint), `TestClient` (a `PUT` with a body that sends the path as is). The tests of `homework/R4-S2` and `R4-S3` in `StudentHomeworkReadApiTest` also changed as their approved scenarios say. Green before the code: `items/R13-S10` (the security rules answer before the stub) and `ItemHintConstraintTest` (the migration).
16. Two approved scenarios were made more exact after the tests review (finding F5), decided by the orchestrator in the unattended run and passed to the main agent with the tests gate: `items/R13-S3` also sends a decomposed text, and `items/R13-S14` also sets and clears the hint in an `on review` and a `completed` homework. The requirement text ("stored as sent", "in any homework or answer state") is unchanged.

Research angles, agreed under the delegation:

- **Read and write paths of an item.** Teacher responses, admin read and lesson copies list their columns by hand in `ItemRepository` (`copyForLesson` loses the hint silently if missed). The student lesson and share preview are built by `StudentContentRepository` and `StudentLessonService`; homework takes only `content` from that projection. Answers, progress, live, vocabulary, media and translation do not carry an item's hint.
- **Rules for a plain text in a typed body.** Existing validation and JSON settings already give every code of Clarification 1.

## Why

A teacher wants to give help for one task that a student sees only when asking for it.

## What Changes

- New nullable `items.hint`, set by `PUT` and cleared by `DELETE .../items/{itemId}/hint`. Teacher item responses gain `hint`.
- The student lesson, the share preview and the student homework items carry `hint`; the UI will show it on a click (the backend hides nothing). A teacher-only item is not sent, so neither is its hint.
- Lesson and course copies keep the hint. Moves, edits and the teacher-only flag keep it.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `items`: ADDED R13; R1, R3, R4, R6, R8, R10 (the response carries `hint`)
- `student-content`: R3
- `content-copy`: R1
- `content-sharing`: R7
- `homework`: R4
- `item-wordlist`: R2
- `item-audio`: R1
- `item-image`: R1
- `item-label-pictures`: R1

Candidates left unchanged because their text stays true:

- `translation` R1: the hint is not a translatable string of the item (`items/R13-S14`).
- `admin-content` R3: "the fields of `items` R1" includes `hint` (`items/R13-S8`).
- `content-sharing` R4 and R5: they return the student projection (`student-content` R3, `student-content/R3-S8`).
- `content-sharing` R9: the same deep copy of items; `content-sharing/R7-S11` covers the course copy.
- `answers`: the snapshot holds type, title and payload only, and no answer read gains a property (`items/R13-S14`).
- `vocabulary`: a manual add is free text and needs no change.
- `live-lesson`: setting a hint publishes nothing and the live state holds no item content (`items/R13-S14`).
- `homework` R7: the teacher's items keep their six properties and `answer` (`homework/R4-S7`).

## Impact

- Backend: items, studentcontent, homework; migration `V48` (number checked against `origin/main` before the code gate).
- API: additive response property `hint`; two new endpoints; no new error code.
- Frontend: none. It picks the fields it needs and does no exact-property check.
- #430 follows on the same requirements (`student-content` R3, `items` R1, R3, R4).

## Out of scope

- Any frontend control for writing or showing a hint.
- Per-gap hints: not planned (they would change the gap-fill payload).
- Translating or adding to the vocabulary words of a hint.
- A record of whether a student opened a hint.
- Live events for a changed hint.
