## Clarifications

No question was put to the engineer: the run is unattended. The points below are the engineer's "Decisions" of issue #1231, followed by the decisions taken by the main agent on the engineer's delegation.

### The engineer's decisions (issue #1231)

- The model answer gets an optional string `instruction` beside `item` (`ExtractionAnswerParser`). The prompt: the task printed above or before the exercise, without its number, in the language of the page; `""` when there is none; do not repeat it inside `item`.
- Not asked for `theory` (its text holds everything) and not for types whose payload already holds the task as `prompt`.
- `instruction` missing, not a string, blank, without a letter or digit, or with a control character other than a line break: the title is null; the answer is **not** rejected for it.
- Title rules of `items` R1: line breaks become spaces, trimmed; longer than 200 characters: cut at the last space before 199 and `…` appended.
- `POST .../extract` answers `{type, payload, answerSource, title}`; `title` is a string or null.
- `PageSaver` passes the title to `ItemService.create` (it passes null today). An image item of a failed block has no title.
- The layout prompt says: a reading passage, also a short one printed under the task line, that the statements or questions are about is a block of type `theory` of its own, before the exercise.
- Logs never hold the title (`content-import` R15, R8).
- Edge cases: English and Russian; a task line in another language than the exercise; a task line with a formula stays plain text.

### The main agent's decisions

Unattended run. Every "D" below is "decided by the main agent on the engineer's delegation" (taken by the orchestrator, no researcher needed: the code and specs were read). The "Decisions" of issue #1231 are the engineer's and stay as written; the points here fill gaps.

Checked 2026-12-26: `content-import` R23 is free (used: R1-R22 without gaps in what we need, R33; #1226 reserves R24, #1236 R26). One open PR modifies a `content-import` requirement: #1320 (`item-matching-extra-rights`) changes R10, which this change does not modify. #1315 (#1238) modifies only `items`, and it touches the `ItemService.create` call in `PageSaver`: one-line edits there. No open PR modifies R6, R7, R11, R15 or R23. Look again before each gate.

Requirements: ADDED `content-import` R23 (instruction as title). MODIFIED R6 (response), R7 (answer shape), R11 (block shape, layout prompt), R15 (items have titles), each copied whole from main with the smallest edit; new scenarios of them continue after their last number. R8, R12, R20, R21, R22 and `items` are not modified.

#### Which types
- D1. Asked for: the six exercise types of today (gap-fill, gap-fill-word-box, dropdown, test, true-false, matching). Not for `theory`. A type says it itself, by a method of `ItemExtractor` whose default is "a type with answers" (`hasAnswers()`), so #1236 (no answers, the task is in `prompt`) needs nothing. A type that is not asked ignores an `instruction` the model sends anyway: title null.
- D2. The envelope in the prompt shows `instruction` only for a type that is asked for it; the `theory` prompt does not hold the word `instruction` as a key.

#### The title rule (R23)
- D3. Order: (1) not a string, or holding a control character other than LF or CR LF (a lone CR counts as a control character, as in `item`), or an unpaired surrogate: null; (2) each run, any stretch of U+0020 and line breaks (LF, CR LF) that holds at least one line break, becomes one space; (3) trimmed as `items` R1 does (`Normalize.name`); empty: null; (4) over 200: cut; (5) the result must pass the title rule of `items` R1 (the same validator, not a copy of the pattern): else null. So a format character inside (a zero-width space), U+2028/U+2029 and a text with no letter or digit give null, since the item could not be saved or edited with such a title.
- D4. Length is counted as `items` R1 counts it: UTF-16 units (`@Size` on a string). Exactly 200 stays whole. Over 200: the last space (U+0020 only; a no-break space is no place to cut) among the first 199 units is the cut; spaces before the cut go too, and `…` is appended. So the result has at most 200 units and always ends in `…`.
- D5. No space among the first 199, or nothing with a letter or digit before that space ("— " and then one long word): cut hard after 199 units, or after 198 when the 199th is the first half of a surrogate pair, and `…` appended. Then step 5.
- D6. A bad `instruction` (missing, any other JSON type, blank, too long, unclean) never rejects or repeats the answer: exactly one provider request, the payload is unchanged. An answer that is not one valid JSON value within today's bounds (a raw line break inside a string, a repeated key, nested too deep) is still rejected as a whole, as today: there is no answer to keep. State this limit in R23 or R7.
- D7. The title is plain text: `$x^2$` or `**bold**` stays as answered, nothing is rendered or removed.

#### Where it goes
- D8. `POST .../extract`: exactly `{type, payload, answerSource, title}`; `title` always present, string or null. R6-S1 (theory) becomes "exactly ... `title` null".
- D9. A block of `PageAnalysis` gets `title` (null when failed or none); `PageSaver` passes it to `ItemService.create`. An image item (failed, refused payload, over a limit, whole page) has title null. R15-S1 today says "no title" for all: the gap fill and the true/false get the scripted instruction, the theory none. These two are changes of existing tests, both forced by the issue and none weaker: list them in the proposal, and under "Engineer must look".
- D10. `toString` of the answer, the block and the response leave the title out, as the payload; no log line, exception, job row, progress, meter or error body holds it (a marked title in the scenarios of R23, both in region and in draft mode). The cut of a title is not logged.
- D11. A repeated job, the save transaction, R16 and the hidden part do not change.

#### Prompts
- D12. Region prompt of the six types, in substance: `"instruction"` is the task printed above or before the exercise, copied whole as plain text with no Markdown, without its number, in the language it is printed in; `""` when the page prints none, never one you make up; never a reading passage, an example or an answer; do not repeat it inside `item`. The existing exception of `test` stays (questions that are only options under one shared instruction have that line as `text`): there the line is in both places; the prompt must not contradict itself about it. The existing sentence "Never write ... the instruction line ... into any text, option, statement or pair" stays: it is about `item`.
- D13. Layout prompt: a reading passage, also a short one printed under the task line, that the statements or questions are about is a block of type `theory` of its own, listed before the exercise wherever it is printed. The rectangle of an exercise includes the task line printed above it and all of its questions or statements, with `continues` where they go on in another column, but never any part of a reading passage; the rectangle of a passage never covers any part of an exercise. When the rectangle of the exercise cannot include the task line without covering the passage, leave the task line out of it: put the task line into the block of the passage when that block then covers no part of the exercise, and make it a block of type `theory` of its own otherwise, with the white space around it and a height of at least 0.03. A text with the blanks or choices of the exercise in it is the exercise, not a passage.
- Fix round 2, addition: a task line that becomes a block of its own is asked for with a height of at least 0.03 of the page. R11 drops a block with a side under 32 px without a trace, and one line of an A4 page at 150 dpi (1754 px high) can be lower than that; 0.03 is about 53 px there and at least 32 px on a page of 1067 px or more.
- D14. Why one general rule: rectangles are contiguous and a smaller block over half inside a kept one is dropped (R11), so an exercise rectangle reaching around or across a passage would lose the passage silently. The rule of D13, with "blocks do not overlap", gives: passage between the task line and the exercise, the task line goes with the passage; passage beside, task line over the exercise only, with the exercise; task line over both side by side, a `theory` block of its own; passage after, with the exercise. In the first and third case the exercise has title null (its crop prints no task line) and the task line is in a `theory` item: nothing printed is lost. Options: this; `continues` pointing back to the task line (one thin line is often missed or under 32 px, and it takes the place of a real continuation); an exception in the overlap rule for theory inside an exercise (changes R11, R20 and R21). Taken: the prompt, easiest to undo. "Engineer must look".
- D15. Known limits, for the design risks: a model that lists overlapping rectangles in spite of the prompt still loses the passage by R11; a passage with statements running around it is lost the same way, as on `main`; a region a teacher marks around passage and statements leaves the passage out as today (the prompt of list types says so); a title over 200 loses its end, visibly (`…`), as the issue decides. If `llmCheck` shows the passage lost in a run, the code phase says so in the PR and reconsiders the third option of D14.

#### llmCheck (code phase, once, after the last slice)
- D16. New invented pages, drawn in `LlmCheckImages`, judged by a `rule`, normalised for case, spaces and the final stop: (a) English: a numbered task line above a gap fill; the title has the printed words and not the number; plus an exercise with no task line on the page whose title is null (nothing made up); (b) Russian: a numbered task line above a true/false or matching exercise, the title in Russian; (c) a short passage of 3 to 4 sentences under the task line of true/false statements, printed between the task line and the statements (not beside or after them): a `theory` block with the passage's words comes before the `true-false` block, and the task line is in the theory text or in the exercise title. The accepted answers are written before a model answer is seen. The other cases keep their expectations; one that got worse is named in the PR.

#### Lane data checks, each needs a scenario
- Broken, missing or wrong-typed `instruction` keeps the good answer (table of values); cut is visible (200, 201, a surrogate pair at the cut, no space); image items have no title; the log holds no title; English and Russian titles, a task line in another language than the exercise; formula stays text; `answerSource` is passed through unchanged. All texts invented.

#### Fix round 1 (decided by the main agent on the engineer's delegation)

- F1 taken; its wording of D13 and D14 is superseded by "Fix round 2".
- F2 taken: R6-S1 and R23-S3 are guards on the stubbed code, each proven by a named break.
- F3 taken, corrects D3 (2): a run is any stretch of U+0020 and line breaks (LF, CR LF) that holds at least one line break; it becomes one space.
- F4 taken: R23 states "cut at the last space"; R11 asks for a passage "as a `theory` block of its own" and promises no order (R20 orders by position).
- F5 taken: the three bare bullets of R7-S11, R11-S6 and R11-S8 go; each THEN proves the moved sentence.
- F6 taken: a test-only type without answers in R23-S4.
- A task line shared by two exercise blocks titles only the first: a known limit in the design risks, "Not filed".

#### Fix round 2 (decided by the main agent on the engineer's delegation)

- F7 taken, by one general rule instead of a third layout case, since the class came back (F1, F7). It replaces every layout-specific sentence of D13, D14 and fix round 1 F1; D13 and D14 above hold the new text.
- F8 taken: the passage is "listed before the exercise wherever it is printed".

#### Tests phase (decided by the main agent on the engineer's delegation)

- T1. The prompt tests (R23-S1, R11-S12) look for the phrases of design.md "The prompt (D12)" and "Layout prompt (D13-D15)", compared with every run of white space as one space. Pass 2 uses that wording.
- T2. R23-S8 also asserts that the accepted response has the marked title, whole and cut. Without it the scenario passes while no title exists at all. It adds a check and changes no THEN.

#### Code phase (decided by the main agent on the engineer's delegation)

- C1. The cut of D4 is at the last space below index 199, as the issue says ("the last space before 199"). No test pins this bound: a cut that also takes a space at index 199 gives another valid title of 200 units, and the tests stay green. Not added, since it would change an approved test for a difference no user can call wrong.
- C2. The prompt asks for a passage "listed before the exercise wherever it is printed", but the server orders blocks by position (R20). A passage printed after its exercise is therefore saved after it. R20 is not changed; the teacher can move the item.
- C3. `llmCheck` case (c) accepts the task line as the exercise's title, or in a theory block when the exercise has no title. A made-up title does not pass.
- C4. Open PRs looked at again before the code gate: #1320 changes R10 only. #1315 changes the same call in `PageSaver` (`createDrafted`, title still null there): whoever merges second keeps both the title and the `suggested` flag.

### Research angles

None agreed: the run is unattended and the orchestrator read the code and the specs (`clarify.md`), no researcher was needed.

## Why

The extractor prompts leave the task line of an exercise out and a drafted item has no title, so a student sees gaps with no task. A short text that true or false statements are about is also lost when it is printed with the task line.

## What Changes

- For a type with answers the model is asked for the task line (`instruction`); it becomes the item's title by the title rules, cut to 200 UTF-16 units when longer. A missing or unusable one gives no title and never rejects the answer (R23).
- `POST .../extract` answers `{type, payload, answerSource, title}`; `title` is a string or null.
- A drafted page saves the title on its item. An image item has none.
- The layout prompt asks that a reading passage printed with the task be a `theory` block of its own, listed before the exercise wherever it is printed, and that no rectangle of an exercise or a passage cover part of the other.
- No log, job row, meter, error body or string form holds the title.
- `llmCheck` gets invented pages with task lines and a passage.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `content-import`: ADDED R23 (task line as title); MODIFIED R6 (response), R7 (answer shape), R11 (block shape and layout prompt) and R15 (items have titles). `items` is not modified.

## Impact

- Backend only: `ItemExtractor`, `ExtractionAnswerParser`, `ExtractionAnswer`, `RegionExtractor`, `PageAnalyser`, `PageAnalysis`, `PageSaver`, `ExtractResponse`, `ImportExtractionController`. Test code: `LlmCheckTest`, `LlmCheckImages`, `LlmCheckPages`.
- One new response property, `title`. No endpoint, error code, configuration property, migration or dependency.

Engineer must look:

- Existing tests change, none weaker. R6-S1: the response has the fourth property `title`, null. R15-S1: the gap fill and the true or false answers get a scripted `instruction` and their items that title, instead of "no title". R11-S1: the block shape gains `title`, asserted null.
- D14: one general rule of the layout prompt, that the rectangles of an exercise and a passage never cover each other. Its price: when the exercise's rectangle cannot take the task line without covering the passage (passage between the task line and the exercise, or a task line over both side by side), the exercise has no title and its task line is in the `theory` item before it. This rests on the prompt only. Options not taken: `continues` pointing back to the task line; an exception in the overlap rule (changes R11, R20, R21).
- D6: an answer that is not one valid JSON value within today's bounds is still rejected, also when only `instruction` breaks it.

## Out of scope

- The region draft editor (#1232) and any frontend change.
- A separate instruction field on items.
- Changing `items` or how a student sees a title.
