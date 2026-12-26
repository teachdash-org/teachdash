# Design

## Context

See proposal.md, "Why". Six item specs describe the Tab walk of the student View up to "Send" or "Check"; the answer frame's own buttons and their order belong to web-student-content (R4-S15, R8-S1).

## Goals / Non-Goals

**Goals:** the six walks are true for an unanswered item, after a wrong answer and after a right one.

**Non-Goals:** any change of behaviour, code or tests. No new dependency, no Flyway migration.

## Decisions

- **Reference the frame, do not restate it.** Each scenario names "Answer again" "when the item shows one". Five cite web-student-content R4-S15; photo-answer R2-S12 has its own wording, citing R4-S21 and R8-S1 of web-student-content and its own R4-S1, because its result block holds the "Sent photos" links, which the frame draws between "Send" and "Answer again". Writing out when the button is shown in six item specs would copy R8-S1 and could drift from it.
- **No test changes; the existing ones stay valid.** What the tests carrying the six scenario IDs assert still matches the text. The word-box, sort, reorder and matching tests walk an unanswered item, where no "Answer again" is shown; the word-box end-to-end test also walks after a right answer, ending at "Answer again" with no "Check". The label-pictures end-to-end test (R5-S2) walks an unanswered item, after a right answer (ending at "Answer again"), and after a right answer then edited, up to "Check". The photo-answer end-to-end test (R2-S12) seeds no answer, so it walks the unanswered item up to "Send". The frame's answered order without result-block tab stops is proven by the tests of web-student-content R4-S15, on a gap-fill item. The sort, reorder, matching and photo-answer tests walk no answered item. No test proves the order with the photo links: the gap-fill test of R4-S15 has none. That order rests on the frame's DOM order (`frontend/src/ui/AnswerFrame.tsx`: send row, result block, "Answer again"). This is an accepted gap, since the issue allows no test change.

## Risks / Trade-offs

- [The answered walk of sort, reorder and matching has no test of its own] → the order after the View is the frame's, covered by the tests of web-student-content R4-S15.
- [No test proves the photo-answer order with the "Sent photos" links; the gap-fill test of web-student-content R4-S15 does not] → accepted gap, since the issue allows no test change; the order rests on the frame's DOM order (`frontend/src/ui/AnswerFrame.tsx`: send row, result block, "Answer again").
