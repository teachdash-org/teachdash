## Context

See `proposal.md` (Why, Clarifications). `homework.created_at` is `timestamptz not null` (`V29__homework.sql`), set once by `HomeworkService` from the `Clock`, truncated to milliseconds, never updated. `HomeworkRepository.findStudentList` only orders by it and `findStudentHomework` does not select it.

## Goals / Non-Goals

**Goals:** `createdAt` in the student's list entries and single read. Non-goals: see Out of scope in the proposal.

## Decisions

### D1. Read path

Add `Instant createdAt` next to `status` (before `sentAt` in the single read), as in the teacher's DTO, to:

- `domain/StudentHomeworkSummary` and `domain/StudentHomeworkHead`, filled by both selects of `HomeworkRepository`;
- `api/dto/StudentHomeworkListEntry` and `api/dto/StudentHomeworkResponse`, mapped in `StudentHomeworkController`.

The DTOs have no other user. The queries keep their student scoping (constitution §8), so access is unchanged (R4-S4). Nothing new is logged (§5, R4-S5). No index is needed.

### D2. No migration, no new dependency

The column exists and is never null. Flyway migrations added: none.

### D3. Changed approved tests

A run decision, weakening no check:

- `homework/support/StudentHomeworkApiTest.java`: `STUDENT_LIST_KEYS` and `STUDENT_READ_KEYS` gain `createdAt`; the comparisons stay exact-set equality.
- `homework/api/StudentHomeworkReadApiTest.java`: the S1 and S2 tests also assert the values of `createdAt`, comparing parsed instants, not strings.

The helpers `okHomework` and the key sets are shared, so other tests go red in pass 1 without a change of their own: `answers/api/AnswerAttemptsTest.java`, `answers/api/AnswerRevealTest.java`, and in `homework/api` `HomeworkReturnCompleteApiTest`, `StudentHomeworkSendApiTest`, `StudentHomeworkLockApiTest`, `StudentHomeworkReadApiTest` and `TeacherOnlyHomeworkApiTest` (only the tests that use these helpers). They turn green with pass 2.

## Risks / Trade-offs

- A client that rejects unknown properties would break. The only client, the frontend, picks fields by hand and ignores extras.
