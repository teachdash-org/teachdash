# Proposal: import-extract-types (#441)

## Why

A teacher can get a draft from a region of a textbook page only as a `theory` item. Most
exercises in a textbook are gap fills, choices and matchings; milestone 07 (import of a
textbook) comes first now.

## Clarifications

Decided by the main agent on the engineer's delegation (unattended run) unless marked
"owner" or "issue". "(o)" marks a refinement by the orchestrator.

1. (owner) All six types are built; #438 blocks nothing. R9 is the gap family, R10 the list
   family. No endpoint, migration, setting or dependency.
2. The answer shapes ask for no gap ids and no indexes; the mapper builds them.
   - `gap-fill`: `{"pieces":[{"text"}|{"answers":[..]}]}`
   - `gap-fill-word-box`: `{"pieces":[{"text"}|{"answer"}],"extraWords":[..]}`; `extraWords`
     is required in the answer, `[]` when none (o), and omitted from the payload when empty (o)
   - `dropdown`: `{"pieces":[{"text"}|{"options":[..],"correct":"<one of the options>"}]}`
   - `test`: `{"questions":[{"text","options":[{"text","correct":<boolean>}]}]}`
   - `true-false`: `{"allowNotStated":<boolean>,"statements":[{"text","answer":"true"|"false"|"not-stated"}]}`
   - `matching`: `{"pairs":[{"left","right"}]}`

   The mapper joins neighbouring text pieces without a separator and drops empty ones (o:
   the validator refuses both, and neither loses content). A piece has exactly one of its
   kinds of key: a key of another piece kind (`text`, `answers`, `answer`, `options`,
   `correct`) beside it is a wrong shape (o). All other unknown keys are ignored, as R7-S8 does
   for theory; a missing or mistyped required key is a wrong shape (o). `multiple` is true
   when more than one option is correct, else omitted (issue). `allowNotStated` is true when
   the flag is true or any answer is `not-stated`, else omitted (o).
3. The mapper refuses what the item validator accepts: a `test` question with no correct
   option, because saved as it is every student's choice would be marked wrong. It also
   refuses a dropdown `correct` equal to no option. Repeated dropdown options are refused by
   the item validator; the mapper takes the first match, so no second call is paid (o).
   Questions without right answers (#1066) are not prepared for.
4. No silent change: nothing is cut, dropped, invented, trimmed or re-cased. A text over 500
   characters is not split, because the item types refuse two text segments in a row.
   Over any limit is `EXTRACTION_INVALID`. Strings are compared exactly, as the validator does.
5. `answerSource` is `page` only when the page prints the solution of every part (which word
   fills which gap, which option is correct, which entries pair), else `suggested`; words
   merely printed to choose from are not a solution (o): there is one value per exercise, and the teacher must be warned about a partly
   printed key. This changes one line of the shared system prompt.
6. No per-language hints: they are optional in the issue and no such setting exists.
7. Two provider calls where a second sample can help: an answer that cannot be parsed, a
   wrong shape, a missing `answerSource`, forbidden control characters, and what the mapper
   refuses (a `test` question without a correct option, a `correct` equal to no option, also
   empty `options` in `test` and `dropdown`, an unknown true-false answer). One call where it cannot: all the item validator refuses
   (limits, repeats, blanks, no gap, empty `pieces`,
   `questions`, `statements` or `pairs`), `empty`, `other_type`. The retry rule does not change;
   the only change of the shared mechanism is the parser's refusal of a repeated key
   (clarification 16).
8. An answer cut at `extract-max-output-tokens` (4000) is broken JSON: two calls, then
   `EXTRACTION_INVALID`, and the teacher marks a smaller region. The limit is not raised;
   this is logged for the owner.
9. Page text is untrusted: instructions, HTML and Markdown in it stay plain text in the
   payload. Forbidden characters give `EXTRACTION_INVALID`, never 500.
10. Every example is invented, English and Russian (the books are copyrighted, the
    repository is public).
11. (o) An exercise the type cannot hold without loss is answered `other_type`, as the prompt
    asks: a matching where an entry has no partner or is used twice, and a word box whose words
    must change their form (o). So one call and
    `NOT_THIS_TYPE`. If the model pairs anyway, the validator refuses the repeats.
12. (o) In both families the exercise number, its instruction line, a printed answer key and
    marks that show the answer (tick, bold, a filled-in blank) are never written into a text,
    option, statement or pair; a filled-in blank is a gap with that answer. Item numbers,
    option letters and a reading passage of the list family are not transcribed. In the gap
    family sentence numbers and line breaks stay in the text. The word box is left out of the
    text only for `gap-fill-word-box`; in `gap-fill` it stays. One exception: when `test`
    questions are only options under one shared instruction, the question text is that line.
13. (o) More than 10 spare word-box words is `EXTRACTION_INVALID`, never truncated.
14. (o) The prompt asks for the answer form that fits the sentence, no underscores beside a
    gap, a hint in brackets kept in the text, and one gap per blank mark. In `dropdown` only, a
    choice printed in the line ("go/goes") is a gap with those options, removed from the text.
15. (o) After the test review (reviewer-1 F1, F3, F4), cases were added to R9-S1 to S3, S5 and
    R10-S1 to S3, S5 that spell out what clarifications 2 and 4 already say (blank text kept,
    unknown keys ignored, more wrong shapes); no behaviour changed. In
    R9-S6 two lists got one more valid entry (F2). The spec gate was approved before this.
16. Decided in the code phase. The shared answer parser refuses an answer in which one JSON
    object has the same key twice, at any depth, as an unreadable answer: two provider calls,
    then `EXTRACTION_INVALID`. Reason: before, the last value won and text was lost silently,
    against clarification 4. The parser is shared, so this holds for `theory` and for `empty`
    and `other_type` answers too. The same key in sibling objects is fine.
17. After the code reviews, cases and phrases were added to R9-S4 to S6 and R10-S4 to S6 (F6,
    F7, F8 and code-gate F1). No assertion is removed and these additions change no behaviour.
    The approved test files are changed for this, a run decision that only strengthens them.

## Research

One angle was agreed (researcher-1: what the six types need from the mechanism of #440).
Conclusion: six extractor beans are enough, with no endpoint, DTO, setting, migration or
provider change; `content-import` R9 and R10 are free; no existing requirement or scenario
becomes wrong; `test` accepts a question with no correct option, so the mapper must refuse it.

## What Changes

- Six item extractors: `gap-fill`, `gap-fill-word-box`, `dropdown`, `test`, `true-false`,
  `matching`. `GET /api/teacher/imports/extractors` lists them beside `theory`.
- The shared system prompt says when `answerSource` is `page` (clarification 5).
- The shared answer parser refuses a repeated key, also for `theory` (clarification 16).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `content-import`: adds R9 (gap family) and R10 (list family). No existing requirement
  changes: a repeated key makes the answer unreadable, which R7 already rejects.

## Out of Scope

- Extractors for `numeric`, `free-text`, `reorder`, `sort`, `label-pictures`.
- Splitting long texts, raising the output token limit, per-language hints.
- Any UI (#502) and whole-page drafting (#549, #443).
- How well a real model reads real pages (#438); CI uses the fake provider.

## Impact

Backend only: new classes in `imports/domain/extract`, one line of the system prompt in
`ImportExtractionService`, one setting of `ExtractionAnswerParser`. No API shape, database, setting or dependency change.
