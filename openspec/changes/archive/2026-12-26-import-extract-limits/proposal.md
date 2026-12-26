# Proposal

## Why

One accepted answer or extra word over an item limit makes the whole extraction `EXTRACTION_INVALID`, so a good exercise becomes an image. The model also marks options of a listening exercise as right without the recording (issue #1228).

## Clarifications

Decisions of the engineer, from the issue:

1. Limits of the item types do not change.
2. The extractor prompts of `gap-fill`, `gap-fill-word-box`, `dropdown`, `test`, `true-false` and `matching` state the limits: gap answers at most 5, each at most 100 characters, at most 25 gaps; word box at most 10 extra words; dropdown 2 to 5 options per gap; test 1 to 25 questions, 2 to 10 options; true / false 1 to 25 statements; matching 2 to 25 pairs.
3. Gap-fill answers, in this order: in each answer U+2019, U+2018 and U+02BC become `'`; an answer equal (exactly) to an earlier one is dropped; the first 5 are kept.
4. Word box `extraWords`: one equal to a gap answer or to an earlier extra word is dropped; the first 10 are kept.
5. Nothing else is cut: too many gaps, questions, options or pairs, or a too long string, stays `EXTRACTION_INVALID`.
6. Every prompt of a type with answers says: when the answers depend on a recording and the page prints no solution, answer `other_type` (the condition is refined in 17). In a page draft the block is then saved as an image; in region mode the teacher sees the existing `NOT_THIS_TYPE` message. No new code.
7. Exactly 5 answers and exactly 10 extra words are kept unchanged. All extra words equal to answers: `extraWords` is left out of the payload. English and Russian content; an apostrophe in a Russian text is replaced the same way.

Decided by the main agent on the engineer's delegation (unattended run):

8. What is lost is said plainly: after joining, the 6th and later accepted answers of a gap and the 11th and later extra words are left out of the draft. Neither the response nor the UI says so. Reason: it follows from the engineer's decision (keep the exercise, no higher limits, no frontend change).
9. A valid draft with values cut logs one INFO line with the item type and the number of values cut, nothing else of the content; joined repeats and word box words dropped as equal to a gap answer or to an earlier word are not counted; no line when nothing was cut; no metric and no response field. Reason: otherwise nothing records the loss, and the line is easy to remove.
10. A limit in a prompt must not make the model cut an exercise: each prompt says that only accepted answers and extra words may be left out for a limit, that no sentence, gap, option, question, statement or pair is left out or shortened to fit, and that an exercise with more is answered `other_type`. The backend still answers `EXTRACTION_INVALID` for a payload over those limits.
11. The word box prompt asks for the first 10, in the printed order, of more than 10 words that fill no gap (so the model does not refuse the exercise). The gap-fill prompt asks for at most 5 accepted answers per gap.
12. The recording sentence is in the shared text of all six types with answers, once; `theory` does not get it. A listening exercise whose solution of every part is printed on the page is still extracted.
13. Order of the steps: shape first (an entry of a wrong type anywhere in a list, also after the limit, rejects the answer), then replace (gap-fill answers only), join, cut, then the item validator. A too long or blank value among the kept ones stays `EXTRACTION_INVALID`; one beyond the limit is cut.
14. Equality is exact, as in the item validator ("Go" and "go" are two answers). The apostrophe is replaced in gap-fill accepted answers only; in word box gaps and `dropdown` nothing is joined.
15. `answerSource` is not changed by a cut or a join.
16. The layout prompt (R11) is not changed.
17. Refines the engineer's wording "the page prints no solution" (6): the recording rule applies when the page does not print the solution of every part; a solved example alone is not a printed solution. Sentence: `Answer "other_type" when the answers depend on a recording and the page does not print the solution of every part; a solved example is not such a solution.` Reason: a guessed answer must never look printed.
18. The one `scripts/full-build` ended red: 1 of 9708 Vitest tests, `src/pages/ProfilePage.test.tsx` "A blank name and a missing language are shown together"; every other part passed. The change has no file under `frontend/`, and the file run alone passed (67 tests). The cause is not known. No second full build: a green `ci-ok` on the head is the proof.

## Research

No angle was needed: the code was read directly for the points above (agreed for this unattended run).

## What Changes

- The prompts of the six exercise types name their limits and forbid shortening an exercise to fit.
- Gap-fill accepted answers and word box extra words are joined and cut instead of refused; the cut is logged without content.
- An exercise whose answers depend on a recording and that does not print the solution of every part is answered `other_type`.

Out of scope: higher limits; the mark for suggested answers (#1238); frontend changes; the layout prompt.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `content-import`: new R22 (join and cut); R7 (recording), R9 and R10 (prompts state the limits).

## Impact

- Backend only: `imports/domain/extract/` (prompts, the gap-fill and word box mapping, one log line). No API shape, database, dependency or frontend change.
- Tests: `ImportExtractGapTypesTest`, `ImportExtractListTypesTest`, `LlmCheckTest`, `LlmCheckImages`.
