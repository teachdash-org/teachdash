## Clarifications

No question was put to the engineer: the run is unattended. Below are the engineer's "Decisions" of issue #1236, followed by the decisions taken by the main agent on the engineer's delegation.

### The engineer's decisions (issue #1236)

- Both extractors have no answers (`answerSource` null) and no `instruction` title: the task is the `prompt` of the payload.
- `free-text` model shape `{prompt}`: the task and its questions as Markdown. No `minLength` or `maxLength`.
- `voice-recording` model shape `{prompt, text?}`: `text` is only the passage to read aloud; an empty one is left out. The backend sets `timeLimitSeconds` 120; the model does not.
- Layout hints: free-text: "a task or questions the student answers in own writing, with no blanks to fill and nothing to choose"; voice-recording: "a task to speak, discuss, describe aloud or read aloud".
- A table the student fills in own words is `free-text` with the table in the prompt.
- Payloads are checked by the item validator as other drafts; a prompt over 20000 characters is `EXTRACTION_INVALID`.
- `GET /api/teacher/imports/extractors` lists both, so region mode offers them with the existing editors; no frontend change (check that the type select names them).
- Edge cases: a listening task (needs a recording): the prompt answers `other_type`. A task with blanks stays a gap type. English and Russian; invented pages.

### The main agent's decisions

Every "D" below is "decided by the main agent on the engineer's delegation" (taken by the orchestrator; the code and specs were read, so no researcher was needed). The engineer's decisions stay as written; the D points fill gaps.

Checked 2026-12-27: `content-import` R26 is free. Open PRs: #1327 (web-import, web-content-*), #1329 (web-media), #1305 (answers, item-free-text R3, item-voice-recording: checks only, results stay `unchecked`); none modifies a `content-import` requirement or touches `backend/src/main/java/com/teachdash/imports`. Look again before each gate.

#### Requirements
- D1. One ADDED requirement, R26. R8 and R11 are NOT modified, though the issue names them: R8 says "the codes with an extractor" and R8-S1 "equals the codes of the registered extractors", R11-S2 asks every built-in type for a non-empty hint in the request; both stay true for new types. The listing and the layout hints of the two types are scenarios of R26. Reason: a MODIFIED delta copies the whole requirement and collides with #1285, #1226, #1229 for no change of meaning. Undo: move two scenarios.

#### What an item holds
- D2. Shapes and hints exactly as the issue gives them. `free-text` payload: `{prompt}` only, never `minLength`/`maxLength`, also when the model sends them. `voice-recording`: `{prompt, text?, timeLimitSeconds: 120}`; a `timeLimitSeconds` or any other key of the model is ignored. `text` missing, null or blank (blank as the item validator means it, `NotBlankIfPresent`) is left out; a `text` of another JSON type, and a `prompt` that is missing or no string, is a wrong shape: asked once more, then `EXTRACTION_INVALID`. A blank `prompt`, or a `prompt` or `text` over 20000 UTF-16 units, is refused by the item validator: `EXTRACTION_INVALID` after one request, as for theory. 20000 passes. Nothing is cut.
- D3. No answers: `hasAnswers()` false, so `answerSource` null whatever the model sends, `title` null and the prompt has no `"instruction"` key (R23 default `asksInstruction()`). A drafted item has `answers_suggested` false. Students' answers are always `unchecked` and checked by the teacher (item-free-text R3, item-voice-recording R2), so nothing is presented as checked.
- D4. Name of the item: title null is right by R23 and by the issue. The teacher's outline shows the first non-blank line of `prompt` (frontend `outlineText` of both types); homework and results show the type name (`itemHeading`). So the prompt text asks for the task line first, as plain text with no Markdown mark and without the exercise number. No frontend change.
- D5. Line breaks: the client renders Markdown with `breaks: false`, so lines that only follow each other are joined. The prompt text asks for a list, or an empty line between, where the page prints separate lines (questions, notes, an address).

#### Nothing of a page disappears silently (the main data check)
What an image kept, and what happens to it now:
- D6. A task that needs a picture: the text alone cannot be done. Both extractors answer `other_type`, and the layout prompt gives such a task the type `unknown` with the picture inside its rectangle, so the block stays an image that shows the task AND the picture. "Needs" = the task speaks about, points to or cannot be done without a printed photo, drawing, map, diagram, chart or graph; also when the picture is not in the region; in doubt: `other_type`. Options: (a) this; (b) text item, picture lost; (c) text item plus image of the block: a change of R15 and of what #1285 decides. Taken: (a), nothing is lost, easiest to undo (two sentences). Until #1285, whose spec decides whether to lift it. "Engineer must look". (Where the picture goes is corrected by F1 and F2 below.)
- D7. A picture that is only decoration beside a task that can be done without it is not kept, as already for all exercise types; #1285 brings it back. Name it under "Engineer must look".
- D8. A word list, useful-phrases box, notes, a table, an example answer or model text printed with the task belongs to the task: the layout prompt puts it into the task's rectangle, the extractors copy it whole into the prompt, an example as an example. The rule of the exercise types that keeps printed answers out (`KEEP_ANSWERS_OUT`) does not apply: a printed sample is part of an open task. The model never writes an answer of its own, never solves, shortens or sums up. When something printed cannot be written as Markdown: `other_type`.
- D9. A table to fill in own words: a Markdown table in the prompt, empty cells stay empty (issue).
- D10. Reading passage with open questions: today's layout rule holds (passage = `theory` block of its own, questions = `free-text`). In region mode a passage inside the region is copied into the prompt too, not dropped as in the list types. The passage of a read-aloud task is not a `theory` block: it lies in the rectangle of the task and becomes `text`, not repeated in `prompt`. (Unless questions are also about it: Q2 and F7 below.)
- D11. A task that needs a recording: `other_type` always, also "listen and repeat" (issue). So a listening task stays an image.
- D12. Lines or empty space printed only to write a whole answer on are left out of the prompt; the item has an answer field.

#### The types do not take blocks of each other
- D13. Layout prompt, a paragraph after the passage paragraph, in substance (hints of the other types are not changed):
  "The types "free-text" and "voice-recording" are only for a task that fits no other exercise type: a task with blanks to fill, choices, pairs or statements to mark keeps the type of that exercise, also when it asks to speak or write about it afterwards. Lines printed for a whole answer in own words are not blanks. A task that asks both to speak and to write is "free-text". The rectangle of such a task includes everything printed for it: its questions, notes, tables, a box of words or phrases and an example answer; the passage of a read-aloud task belongs to it and is no "theory" block. When a writing or speaking task needs a photo, drawing, map, diagram, chart or graph printed on the page, its type is "unknown" and its rectangle includes that picture."
  (Corrected by F1, F2, F4, F7 and F9 below; the text itself is in design.md "Layout prompt".)
- D14. Extractor side: both prompts answer `other_type` for blanks inside sentences, choices, pairs or statements to mark, a recording (D11), a picture (D6), and for a task of the other of the two types when it only asks for that (a task only to speak is no free text; a task only to write is no voice recording). Both kinds: `free-text` takes it, `voice-recording` refuses.
- D15. Risk accepted: several new sentences in one layout prompt can move old cases. The proof is `llmCheck` (baseline 34 cases, all 3/3); a case that got worse is a finding.

#### Cost and limits
- D16. A block that was `UNKNOWN_TYPE` without a call now costs one. The bounds hold: 30 blocks, 31 calls a page. A teacher's daily token limit is reached earlier on pages full of such tasks. No setting changes. Name it under "Engineer must look" (cost).

#### Frontend (checked in the code, no change needed)
- D17. `ImportPage.tsx` offers each listed code that has a catalogue row and an editor; `free-text` ("Free text") and `voice-recording` have both. `useRegionDraft` opens any payload; both editors read `{prompt}` and `{prompt, text, timeLimitSeconds: 120}`; `answerSource` null gives neither the "suggested" nor the "printed" notice. `web-import` R5-S2 gives its own scripted list of types, so it still holds. The critic checks this again.

#### llmCheck (code phase, once, after the last slice)
- D18. New invented pages drawn in `LlmCheckImages`, judged by a rule, expected words written before a model answer is seen. (a) English writing task with 3 questions and a useful-phrases box, plus an example answer: one `free-text`, the prompt has the task line first, every question, every phrase and the example. (b) English speaking: a pair discussion, then a read-aloud passage: two `voice-recording`, the second with the passage in `text`. (c) Russian page: a writing and a speaking task. (d) A picture page: "Describe the photos" (speaking) and "Write a story about the picture": no block is `free-text` or `voice-recording`, each block failed `UNKNOWN_TYPE` or `NOT_THIS_TYPE`, and the rectangles cover the pictures. (e) A table to fill in own words: `free-text` with every heading and row label in the prompt. (f) A gap exercise beside open questions with answer lines: `gap-fill` with all its gaps, then `free-text`. (g) A passage with open questions: `theory` with the passage, then `free-text` with all questions. The old cases keep their expectations. (Rules and pages added by Q1, F1, F3, F5 and F8 below.)

#### After spec-writer 1 (decided by the main agent on the engineer's delegation)
- Q1 accepted: D18 (d) reads "no block of the picture page is extracted" and a picture counts as kept when at least 90% of its area lies in one block (a `NOT_THIS_TYPE` block keeps its type).
- Q2 accepted: the read-aloud passage is written as an explicit exception to "never any part of a reading passage". When questions are also about that passage, the passage rule of R11 wins (own `theory` block): it is then a reading passage, and nothing is lost.
- N1-N3 accepted: empty cells of a table to fill in own words are not blanks, in the layout prompt and both extractor prompts; "cannot be written as Markdown" is limited to parts not left out by D7 and D12; an example is copied "marked as an example".

#### Fix round 1 (decided by the main agent on the engineer's delegation; F1-F9 of spec-critic 1 all taken)
- F1 (high), corrects D6 and D13: one general rule for pictures, in the way of the rectangle rule of #1231, not a list of layouts. A task that needs a printed picture is "unknown"; its rectangle includes the picture when it then covers no part of another block; otherwise the picture is a block of type "unknown" of its own (once, also when two tasks need it), and the tasks that need it are "unknown" with their own rectangles. So the task and the picture are both kept as images, and no block is dropped by the overlap rule of R11. A new `llmCheck` page: one picture shared by two tasks, standing apart from at least one of them; rule: nothing extracted from these tasks, both task lines and the picture lie in blocks.
- F2: whatever type the layout model gives such a task, the rectangle holds the printed pictures of the task (same general rule), so that an `other_type` answer leaves an image with the picture.
- F3: the rules of (a), (c), (e) also refuse text that is not printed (cells of the table empty; nothing beyond the printed lines, compared line by line after normalising). The same check is on every open-task payload of the new pages.
- F4: choosing a topic, a question or a title to write or speak about is no choice of a `test`; said in the layout paragraph and in both prompts.
- F5: a new `llmCheck` page with "Listen and repeat" and a listening task with open questions: nothing extracted, both stay images.
- F6: bold and italics are written as Markdown. When the task refers to a mark Markdown cannot show (underlined, coloured, highlighted or crossed-out words), the answer is `other_type`, and the block stays an image.
- F7: a read-aloud passage that questions are also about is a `theory` block (R11), said in the layout paragraph; Q1 and Q2 go into Clarifications.
- F8: the rule of D18 (d) also requires each printed task line to lie in a block.
- F9: the rectangle sentence of the layout prompt names a model text and a word list.
- The layout paragraph is written anew as one readable text; it does not contradict the paragraph of #1231 ("The blocks do not overlap").

### Research angles

None agreed: the run is unattended and the orchestrator read the code and the specs, no researcher was needed.

### Fix round 2 (low findings, decided by the main agent on the engineer's delegation)

- F10: a picture printed behind the text of other blocks gets no block of its own; the limit is in the design risks.
- F11: page (a) of `llmCheck` has a small decoration beside the task and must still be extracted.

### Code phase (decided by the main agent on the engineer's delegation)

- C1: #1289 (PR #1305) landed on `main` after this branch started. It changes the check, the attempts and the answer responses, not the payload or the validation of `free-text` and `voice-recording`; both have no units, so an answer to a drafted item stays `unchecked` with `units` null. The drafted payloads stay as they are, and `main` is not merged.
- C2: how `llmCheck` answers are judged, fixed before the first run. An answer that keeps everything printed and that the "Terms of the rules" of design.md accept, but the code of the rule refuses, is a fault of the test; the expected words are never widened. An answer that loses printed content, invents some or makes a text item of a task that must stay an image is a fault of the prompt and is fixed, also when it is one run of three.
- C3: a wrong answer of every import page is written with its blocks, of pages 1 to 6 too, so that one run explains an old case that got worse. Their images and rules do not change.

## Why

The importer has no extractor for writing and speaking tasks, so such a block becomes an image the student cannot answer. In two real books they are about 60% of the exercises, and the item types `free-text` and `voice-recording` exist.

## What Changes

- New extractors for `free-text` (open questions, writing, rewriting, opinion) and `voice-recording` (speaking, reading aloud). Neither has answers or a title; a voice recording gets `timeLimitSeconds` 120 (R26).
- `GET /api/teacher/imports/extractors` lists both, so region mode offers them.
- The layout prompt gets their two hints and one paragraph that keeps the other exercise types their blocks and gives a task that needs a picture the type `unknown`, so it and the picture stay images.
- `llmCheck` gets invented pages with writing, speaking, table, picture, listening, topic-choice and mixed tasks.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `content-import`: ADDED R26 (writing and speaking tasks). No requirement is modified (D1). `item-free-text` and `item-voice-recording` are not changed.

## Impact

- Backend only: two new `ItemExtractor` classes and the layout prompt in `PageAnalyser`. Test code: new tests, `LlmCheckTest`, `LlmCheckImages`.
- No endpoint, error code, configuration property, migration or dependency. No frontend change.
- A block that was `UNKNOWN_TYPE` without a call can now cost one call.

Engineer must look:

- D6, F1: a writing or speaking task that needs a picture stays an image with the picture, until #1285. When its rectangle cannot take the picture without covering another block, or two tasks share it, the picture is an image of its own.
- F6: a task about underlined, coloured, highlighted or crossed-out words stays an image.
- D7: a picture that is only decoration beside such a task is not kept, as for the other exercise types; #1285 brings it back.
- D16 (cost): a block that was `UNKNOWN_TYPE` without a call now costs one, so a teacher's daily token limit is reached earlier on pages full of such tasks. The bounds of 30 blocks and 31 calls a page hold.

## Out of scope

- Sort, reorder, numeric and the other types (#1233); a partner or group activity as its own type.
- Pictures inside an exercise item (#1285).
- Any frontend change; any change of the item types or of their limits.
