# Proposal

## Why

After a check, right and wrong are coloured only in a list of rows under the button: the fields and options look the same before and after, and the list repeats every answer, so a lesson page gets much longer than its content (issue #944).

This is part 1 of 2 of #944: gap fill, word box, dropdown, test, true / false and numeric. Matching, reorder and sort follow in `ui-answer-marks-order-match` and keep their rows until then.

## Clarifications

The engineer was not asked: the run is unattended. The options rejected for each, and how to undo it, are in design.md.

Decided by the main agent on the engineer's delegation:

1. **Mechanism.** `ViewProps.checked?: { answer, marks, acceptedAnswers }` and a registry entry flag `marksInView?: true` on the six types. The frame passes `checked` to a flagged entry only for a stored result that is not partial and not `itemChanged`. A helper `unitMarks` in `items/resultUnits.ts` is total: it never throws.
2. **When a unit is marked.** Only while its current value equals the checked value and it has no unit error (the error wins). Restoring the checked value brings the mark back. "Equal" for a unit agrees with the frame's `sameAnswer`, so the previous-answer line and the marks never contradict each other.
3. **No marks** on a partial result, on `itemChanged`, when `marks` or `acceptedAnswers` are null (held back while attempts are left) or do not line up with the content. While a send is in flight the old marks stay.
4. **Rows.** The student sees no rows for the flagged types. The one result line, the previous-answer line, the teacher's comment and "Answer again" stay. The teacher's results page keeps its rows unchanged.
5. **Right answer** of a wrong unit stands directly after an inline unit (gap fill, dropdown, word box) and under the control for test, true / false and numeric. It goes away with the mark.
6. **Test and true / false.** Single choice and true / false: the picked option carries the mark; with no pick the icon is at the legend. Multiple choice: the mark is on the question (legend) only, options untinted, because the backend returns one mark per question. This departs from the issue's word "option": **engineer must look**. A per-option result is an alternative only (design.md).
7. **Tokens and copy.** Existing success and danger tokens and existing copy; no new token, no new copy.
8. **Accessibility.** No `aria-invalid` for a mark, no live region, no `role="alert"`; the description (hidden "Correct" / "Not correct" and the right answer) goes through `aria-describedby`; the control's name does not change; icons are `aria-hidden`.
9. **DOM shape** around a field is the same marked or not (no wrapper added only when marked), so the input never remounts and keeps focus and caret.
10. **Spec scope.** `web-student-content` R5 is written type-neutral, so part 2 touches only the three item R6. Types not flagged yet stay correct in the text between the two PRs. R5-S9 becomes teacher-page only if that loses no check that still applies to types that keep rows on the student page (it would, for matching now, so it keeps a student-page run for those types).
11. **Item R6 requirements** are restated in full (MODIFIED), not overridden by one sentence in R5.
12. **Picture labels** (#1098) keeps rows: a follow-up issue after #1098, outside this change.
13. **Previews.** Teacher preview and lesson preview pass no `checked`: unchanged.
14. **0 ADDED requirements.**
15. **Tests.** A test whose rows disappear checks the same facts in place, not fewer.

Details left open by the brief, each the option easiest to undo (**assumed**):

16. **assumed.** "Has a unit error" means an error is shown on it: a dropdown, numeric, word-box, test or true / false unit whose message went away because it was edited can show its mark again when restored; a gap-fill message stays until the next send, and so does the missing mark.
17. **assumed.** Unit equality is the JSON of that unit's element (`undefined` as `null`), exactly as `sameAnswer` compares the whole: no trimming, and the order of test picks counts. From the screen the picks are always ascending, so only an API client can store another order.
18. **assumed.** On a locked or busy test or true / false question the marked row is not dimmed as a whole: its input and text are, its mark icon is not.
19. **assumed.** A wrong gap, dropdown or word-box unit whose accepted list is empty gets the mark and no right-answer text. A wrong test question with an empty list reads "Right answer: no option", as its row does.

## Research

One angle, a frontend research (frontend-researcher-1, before #943 merged; numbers and claims re-checked against main): frontend only, no API, token or new copy. The View gets the checked answer, marks and right answers as one prop and marks a unit only while it holds the checked value; the frame stops drawing rows for flagged entries; `AnswerResult` stays for the teacher's page. Restating the six result requirements is needed, as their scenarios assert the rows.

## What Changes

- After a check the gap, select, word-box gap, option, statement box or number field itself shows right or wrong, with colour, icon and a hidden word.
- A wrong one shows its right answer next to it, when the backend returns it.
- The list of rows under the button is gone for the student for these six types; the result line stays.
- The mark of a unit goes when the student changes that unit and returns when they restore it.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-student-content`: R5 (marks in place, gap fill included), R6 (the comment no longer follows rows of a type that marks in place). No ADDED requirement.
- `web-item-word-box`, `web-item-dropdown`, `web-item-test`, `web-item-true-false`, `web-item-numeric`: R6 each.

## Impact

Frontend only, one PR. `ui/AnswerFrame.tsx`, a new `ui/UnitMark`, `items/registry.ts`, `items/resultUnits.ts`, the six entries and their CSS, `ui/InlineAnswerInput`, `ui/InlineSelect`, unit and e2e tests. No API, backend, migration, token, i18n key or dependency. The homework page of #1103 reuses the frame and gets the marks too.

## Out of scope

- Matching, reorder and sort (`ui-answer-marks-order-match`, part 2).
- Picture labels (#1098), free text, voice recording, photo answer.
- The teacher's results page and the previews.
- Attempts used up (#596), focus scrolling (#700, #1051).
- A per-option result for multiple choice.
