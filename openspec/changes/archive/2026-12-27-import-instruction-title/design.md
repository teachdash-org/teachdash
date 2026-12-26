# Design

## Context

`ExtractionAnswerParser` reads `{status, answerSource, item}`; `PageSaver` passes a null title to `ItemService.create`. See the proposal's Clarifications for D1-D16, "Fix round 1" and "Fix round 2".

## Decisions

### Which type is asked (D1, D2)

`ItemExtractor` gets `default boolean asksInstruction() { return hasAnswers(); }`. No extractor overrides it: `theory` has no answers, and #1236 (no answers, the task is in `prompt`) needs nothing. `RegionExtractor.systemText` takes the extractor and adds `"instruction": "<task line>"` to the envelope only when asked; `userText` then adds the instruction rule. The parser reads `instruction` only when asked.

### The prompt (D12)

One constant in `RegionExtractor`, in substance: "instruction" is the task printed above or before the exercise, copied whole as plain text with no Markdown, without its number, in the language it is printed in; "" when the page prints none, never one you make up; never a reading passage, an example or an answer; do not repeat it inside "item", unless a rule above makes it the "text" of a question. The last clause keeps the exception of `test` (questions that are only options under one shared instruction) free of contradiction. `KEEP_ANSWERS_OUT` stays as it is: it is about `item`.

### The title rule (D3-D5, D7)

One small class beside the parser, in this order:

1. Not a string, or not `clean` (the parser's existing check: a control character other than LF or CR LF, or an unpaired surrogate): null. `item` and `instruction` are checked apart, so a bad `instruction` never rejects `item`.
2. Each run, any stretch of U+0020, LF and CR LF that holds at least one line break, becomes one space. A linear scan, not a regex: an answer may hold 1,000,000 characters, and a pattern that starts with spaces is quadratic on them (the reason of the comment in `Normalize`).
3. `OptionalTitle.normalise` (`Normalize.name`; blank is null).
4. Over 200 UTF-16 units (`String.length`, as `@Size` counts): cut at the last U+0020 at an index below 199, drop the U+0020 before it, append `…`. No such space, or no letter or digit before it: cut after 199 units, after 198 when the unit at index 198 is a high surrogate, append `…`. "Letter or digit" is the class of the title pattern.
5. `OptionalTitle.errors` not empty: null. The same validator as `items` R1, no copy of the pattern. For "no letter or digit before the space" of step 4, ask the same validator about the prefix rather than copying the class.

The result is plain text; nothing of Markdown or formulas is rendered or removed. A cut is not logged.

### A bad value (D6)

`instruction` is read after `item` and `answerSource` are accepted, and can only give a title or null, so there is one provider request and the payload does not change. The limit: `AnswerJson` rejects the whole answer for a raw control character in a string, a repeated key, nesting over 50, a number over 1000 characters or an answer over 1,000,000 characters, also when the cause is in `instruction`. There is no answer to keep then (R23-S7).

### Carrying the title (D8-D11)

- `ExtractionAnswer`, `PageAnalysis.Block` and `ExtractResponse` get `title` as their last component. Their `toString` leave it out, as the payload.
- The controller passes `draft.title()`; `PageAnalyser.extracted` passes it into the block; `failed(...)` gives null, so a failed block, a refused payload (`PageSaver.accepted`), a block over a limit and the whole page have none.
- `PageSaver.save` passes `image ? null : block.title()` to `ItemService.createDrafted` (the call since #1315, which also passes the `suggested` flag): a one-line edit here.
- A repeated job, the save transaction, R16 and the hidden part do not change.

### Old callers keep compiling

- `PageAnalysis.Block`: a second constructor of today's eight components (title null), used by `ImportDraftSaveTestBase`, `ImportDraftSaveTest` (R15-S17) and `failed(...)`.
- `ExtractionAnswer`: today's three-component constructor stays (title null); the four-component one gets `title` and is used by the parser only.
- `ExtractResponse`: a three-component constructor (title null), used by `ImportExtractToStringTest`.
- `ExtractionAnswerParser` gets `OptionalTitle` by its constructor. `LlmCheckPages` calls `new ExtractionAnswerParser(...)`: a test class in `com.teachdash.common` (as `LlmCheckItems` in `items.domain`) builds the `OptionalTitle`, whose constructor stays package-private.

### Layout prompt (D13-D15)

`PageAnalyser.userText` adds this paragraph:

> A reading passage, also a short one printed under the task line, that the statements or questions are about is a block of type "theory" of its own, listed before the exercise wherever it is printed. The rectangle of an exercise includes the task line printed above it and all of its questions or statements, with "continues" where they go on in another column, but never any part of a reading passage; the rectangle of a passage never covers any part of an exercise. When the rectangle of the exercise cannot include the task line without covering the passage, leave the task line out of it: put the task line into the block of the passage when that block then covers no part of the exercise, and make it a block of type "theory" of its own otherwise, with the white space around it and a height of at least 0.03. The blocks do not overlap. A text with the blanks or choices of the exercise in it is the exercise, not a passage.

The layout hints and the overlap rule do not change.

One rule about the rectangles takes the place of a sentence for each layout. It cannot be met when the statements run around the passage (see Risks). What it gives:

| Layout | Task line goes to | Exercise title |
|---|---|---|
| Passage between the task line and the exercise | the passage's block, which covers no part of the exercise | null |
| Passage beside the exercise, task line over the exercise only | the exercise | the task line |
| Task line over a passage and an exercise side by side | a `theory` block of its own, since the passage's block with it would cover part of the exercise | null |
| Passage after the exercise | the exercise | the task line |

Why the task line may leave the exercise: rectangles are contiguous and R11 drops a block that lies more than half on a larger kept one, so an exercise rectangle that reaches around or across the passage to take the task line would lose the passage silently. In the two layouts with a null title the task line is in a `theory` item, so nothing printed is lost. Not taken: `continues` pointing back to the task line (one thin line is often missed or under 32 px, and takes the place of a real continuation); an exception in the overlap rule for theory inside an exercise (changes R11, R20, R21).

### llmCheck (D16)

New invented pages drawn in `LlmCheckImages`, judged by a `rule`, texts compared without case, repeated spaces and the final stop: (a) English, a numbered task line above a gap fill: the title has the printed words and not the number; and an exercise with no task line on the page whose title is null; (b) Russian, a numbered task line above a true or false or a matching exercise: the title in Russian; (c) a passage of 3 to 4 sentences under the task line of true or false statements, printed between the task line and the statements (not beside or after them): a `theory` block with the passage's words comes before the `true-false` block, and the task line is in the theory text or in the exercise title. The accepted texts are written before a model answer is seen. Other cases keep their expectations; one that got worse is named in the PR.

### Guards on the stubbed code

The stubs put `title` (null) into the response, and null is serialised. So R6-S1, R23-S3, R23-S4 and R23-S7 pass on the stubbed code. Each is a guard proven by a named break: R6-S1 by a response without the `title` property; R23-S3 and S4 by a response with a non-null title; R23-S7 by a rejected answer that is not asked for again. Once the title rule exists, R23-S4 is also proven by `asksInstruction()` answering true for every type but `theory`.

R23-S4 needs a test extractor without answers for the test-only item type (`TestPlainNoteExtractorConfig`, beside `TestNoteExtractorConfig`). One application holds one extractor per type and R23-S1 needs the one with answers, so S4 has its own test class, `ImportExtractTitleNotAskedTest`.

## Existing tests that change

| Test | Change | Why |
|---|---|---|
| `ImportExtractRequestTest` R6-S1 | the key set gains `title`; assert null | the response has a new property |
| `ImportDraftSaveTest` R15-S1 | the gap fill and true or false answers hold `instruction`; their `Seen` has that title | the scenario no longer says "no title" for them |
| `PageAnalysisLayoutTest` R11-S1 | assert `title` null on both blocks | the block shape gains `title` |

None is weaker. Test support gets an answer builder with `instruction` and a `Seen` with a title. `ImportExtractRequestTest` is the only test that asserts the exact key set of the response. `PageSaverTest` (R15-S1), `ImportExtractToStringTest` and R15-S3 (`assertImage`, title null) do not change. `ImportExtractListTypesTest` R10 and R7-S12 look for sentences the new rule does not repeat.

Proof of the tests (constitution section 2): every new or changed test is seen to fail on broken code.

## Migrations and dependencies

None.

## Risks / Trade-offs

- [A model lists overlapping rectangles in spite of the prompt, and R11 drops the passage] -> the prompt asks for no overlap; `llmCheck` (c) checks it; if a run shows the loss, the PR says so and the overlap exception of D14 is reconsidered.
- [A passage inside the extent of the exercise, with statements around it: no rectangle can hold all statements and no part of the passage] -> R11 drops the passage, as on `main`, and neither the teacher nor the log sees it (the log counts only what a continuation dropped; #1316 is about ignored continuations only). A follow-up candidate of this change.
- [A region the teacher marks around passage and statements leaves the passage out, as today: the prompt of list types says so] -> accepted; the teacher marks the passage as theory.
- [A title over 200 units loses its end] -> visible by `…`, as the issue decides.
- [The model makes a title up, or repeats the task inside `item`] -> the prompt forbids it; `llmCheck` (a) checks a page with no task line; the teacher sees and edits the title.
- [When the exercise's rectangle cannot take the task line without covering the passage (passage between, or a task line over both side by side), the exercise has no title] -> the task line is in a `theory` item (D14).
- [A task line that is a `theory` block of its own is thin, and R11 drops a block with a side under 32 pixels] -> the prompt asks for a height of at least 0.03 (53 px of an A4 page at 150 dpi). A model that ignores it, or a page under 1067 px high, can still lose the line, and only that line; the teacher adds the title from the page.
- [A task line shared by two exercise blocks titles only the first] -> a known limit, not filed; the teacher adds the second title.
