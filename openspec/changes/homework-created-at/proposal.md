# homework-created-at (#983)

Closes #983.

## Clarifications

Unattended run. Every answer below is **decided by the main agent on the engineer's delegation**.

1. The teacher's list, single read, create and edit responses already return `createdAt` (`homework` R1-S1, R1-S4, R1-S5; `HomeworkListEntry`, `HomeworkResponse`, `HomeworkWriteResponse`). Nothing is added there; R1 is not modified (open PR #997 modifies it).
2. `GET /api/student/homework` (each entry) and `GET /api/student/homework/{homeworkId}` both also return `createdAt`: same name, type (instant, ISO-8601 UTC) and source (`homework.created_at`) as the teacher's responses. The R4 text says that both carry it.
3. No new requirement. One MODIFIED requirement, `homework` R4, copied in full from the main spec. Changed: the R4 text, R4-S1 and R4-S2 (the exact shapes gain `createdAt`, with value checks); S3-S8 verbatim; new R4-S9. No scenario is weakened.
4. Existing tests change, a run decision that weakens no check: the exact key sets `STUDENT_LIST_KEYS` and `STUDENT_READ_KEYS` gain `createdAt` (still exact-set equality), and the S1 and S2 tests gain value assertions (design D3).
5. Access is unchanged: only the student who owns the homework, through the existing checks (R4-S4). No migration, no new dependency, no file under `frontend/`.
6. The UI text "Homework of <created date>" (`web-homework` R11) is a separate frontend change.
7. Research, one angle: how the creation time is stored and returned. It is `created_at timestamptz not null` (V29), set once from the server clock, truncated to milliseconds, never updated; the teacher's reads return it, the student's two queries do not select it. No open question came out.

## Why

A homework without a title needs a name the student can tell apart. The UI is to show "Homework of <created date>" (#494, #492), but the student's responses have no creation date.

## What Changes

- The student's homework list entries and the single read gain `createdAt`, the instant the homework was created, equal to what the teacher reads. An edit does not change it.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `homework`: R4, the student's list and read carry `createdAt`.

## Impact

Backend only: the two student queries, their records, response DTOs and controller mappings. The response change is additive; the frontend ignores extra properties.

## Out of scope

- The "Homework of <created date>" text in the UI (`web-homework` R11), noted on #495.
- The teacher's responses and `homework` R1.
