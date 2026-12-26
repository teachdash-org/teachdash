# Design

## Context

See proposal.md, "Why". Each extractor (`imports/domain/extract/`) maps the model's `item` to an item payload; `RegionExtractor.ask` then runs the item validator, which refuses 6 accepted answers, 11 extra words, a repeated answer and an extra word equal to an answer. `ItemExtractor.payload` runs twice per accepted answer (the accept check of the LLM request and the final parse). `ask` serves both the region extraction and the page analysis.

## Goals / Non-Goals

**Goals:** R22 and the prompt changes of R7, R9 and R10 of the spec delta.

**Non-Goals:** higher limits, any response or UI notice, a metric, a change of the layout prompt (R11) or of the item validators.

## Decisions

- **Join and cut in the mapping of the extractor, before the item validator.** `GapFillExtractor` replaces the apostrophes, drops repeats and keeps 5; `WordBoxExtractor` drops repeats and words equal to a gap answer and keeps 10. The shape check of every entry runs first, so a wrong entry beyond the limit still rejects the answer. Alternative: relax the validator or trim in it; rejected, the item types do not change.
- **One log line per draft.** The mapping reports how many values it cut; `ExtractionAnswerParser` carries the number in `ExtractionAnswer`, and `RegionExtractor.ask` logs after `requireValidItem`, only when the number is above 0. The line holds the type code and the number, for example `Extraction cut values: type gap-fill count 2`. A log in `payload` would be written twice, and also for a refused draft. Joined repeats are not counted. Values the model itself left out because the prompt names the limit cannot be counted. Test extractors must keep compiling.
- **Prompt texts.** Shared by all six types with answers (next to `ExerciseAnswers.KEEP_ANSWERS_OUT`), not by `theory`:
  - `Answer "other_type" when the answers depend on a recording and the page prints no solution.`
  - `Only accepted answers and extra words may be left out for a limit. Never leave out or shorten a sentence, gap, option, question, statement or pair to fit a limit: when the exercise has more, answer "other_type".`

  Per type: the three gap types say at most 25 gaps; `gap-fill` at most 5 accepted answers per gap, each at most 100 characters; word box at most 10 extra words, of more than 10 the first 10 in the printed order; dropdown 2 to 5 options per gap; test 1 to 25 questions, 2 to 10 options; true / false 1 to 25 statements; matching 2 to 25 pairs. The exact phrases the tests look for are in R7-S12, R9-S4 and R10-S4.
- **Apostrophe.** Replaced in gap-fill accepted answers only. Grading already treats U+2018 and U+2019 of a student's answer as `'` (`answers` R4-S7), so no answer of a student becomes wrong by it. Text pieces, word box words and dropdown options keep their characters.
- **Listening.** Prompt text only. `other_type` gives `NOT_THIS_TYPE`: in a page draft the block fails alone and is saved as an image (R15), in region mode the teacher reads the existing message and can save the region as an image (R17).
- **llmCheck.** `LlmCheckTest` loses the mark "import over the limits" (#1228) and gets two cases, each with an invented page drawn in `LlmCheckImages`: "import listening" (a test with options whose task says to listen, with no solution, then an ordinary exercise that needs no recording; passes when the first block became an image, `NOT_THIS_TYPE` or the layout's `UNKNOWN_TYPE`, and the second is extracted) and "import too many gaps" (one gap-fill exercise of 27 short numbered sentences; passes when the block failed with `NOT_THIS_TYPE` or `EXTRACTION_INVALID`, so it is not a shortened draft).
- **Tests that change** with the engineer's decisions: `ImportExtractGapTypesTest` (R9-S4 gets the new prompt parts; in R9-S6 the cases "6 answers", "answers a, a", "11 extra words" and "extra word equal to an answer" turn from 422 to 200) and `ImportExtractListTypesTest` (R10-S4 gets the new prompt parts).

No Flyway migration and no new dependency.

## Risks / Trade-offs

- [Answers are lost silently: the 6th and later accepted answers of a gap, which are alternatives, so the gap stays and a student who gives one is marked wrong until the teacher adds it by hand; and the 11th and later extra words, which are words printed on the page] → accepted by the engineer's decision; the teacher sees it only by comparing with the page, and the log line records that it happened.
- [A model told a limit returns the first 25 of 30 entries] → the prompt forbids it and asks for `other_type`; the backend cannot detect it; the llmCheck case "import too many gaps" watches it.
- [A model answers `other_type` for a listening exercise that prints its solution, or guesses without the recording] → the sentence names both conditions; the llmCheck case "import listening" watches the second.
