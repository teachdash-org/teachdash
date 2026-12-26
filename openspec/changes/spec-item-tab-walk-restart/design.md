# Design

## Context

See proposal.md, "Why". Four item specs describe the Tab walk of the student View up to "Send"; the answer frame's own buttons and their order belong to web-student-content (R4-S15, R8-S1).

## Goals / Non-Goals

**Goals:** the four walks are true for an unanswered item, after a wrong answer and after a right one.

**Non-Goals:** any change of behaviour, code or tests. No new dependency, no Flyway migration.

## Decisions

- **Reference the frame, do not restate it.** Each scenario names "Answer again" "when the item shows one" and cites web-student-content R4-S15. Writing out when the button is shown in four item specs would copy R8-S1 and could drift from it.
- **No test changes; the existing ones stay valid.** The tests carrying the four scenario IDs walk an unanswered item, where no "Answer again" is shown, so what they assert still matches the text. The word-box end-to-end test also walks after a right answer, ending at "Answer again" with no "Check". The answered walks of the frame are proven by the tests of web-student-content R4-S15. The sort, reorder and matching tests walk no answered item.

## Risks / Trade-offs

- [PR #1195 edits web-item-word-box/spec.md too] → it changes R3 and this change R5, so there is no requirement overlap.
- [The answered walk of sort, reorder and matching has no test of its own] → the order after the View is the frame's, covered by the tests of web-student-content R4-S15.
