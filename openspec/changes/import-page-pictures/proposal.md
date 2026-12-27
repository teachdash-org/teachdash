# Proposal

## Clarifications

No question was put to the engineer: the run is unattended. Below are the engineer's "Decisions" of issue #1285, followed by the decisions taken by the main agent on the engineer's delegation.

### The engineer's decisions (issue #1285)

- A new block type `picture` in the layout answer only: a photo, drawing, diagram or map that the reader needs. Decoration, logos, icons and page ornaments are not listed.
- No second model call for it: the crop of its rectangle is stored as an `image` item, as a failed block is today, but it does not count as failed.
- A picture inside the rectangle of an exercise is listed as well; the overlap rule of R11 does not drop a `picture` for it. Its item stands directly before that exercise.
- The media, item and block limits hold as for other blocks.
- Region mode does not change (it can already save an image).
- Edge cases: a page that is one large picture; a picture under 32 px (dropped, as today); a full library: as for the image of a failed block. English and Russian pages, invented fixtures.

### The main agent's decisions

Every "D" below is "decided by the main agent on the engineer's delegation" (taken by the orchestrator, which read the specs and the code, so no researcher was needed). The engineer's decisions stay as written; the D points fill gaps. D15 is its second text, which replaced the first.

#### Requirements
- D1. ADDED R34. MODIFIED R11 (the block limit no longer counts every entry; `status` has a third value) and R26 (S7 and what follows from D12). R15 is NOT modified, though the issue names it: its text stays true, everything new about saving is in R34, and #1226 modifies R15. Same for R12, R20, R21. If the critic shows a sentence of R12, R15, R20 or R21 that becomes false, modify that one. Undo: move scenarios.

#### What a picture is
- D2. In the analysis: `type` "picture", a new `status` `picture`; payload, answerSource, failureCode, title null; no call, no callback of a call. Saved as an `image` item of its crop with no title, alt or caption, not teacher-only, in the hidden part.
- D3. Layout prompt: a `picture` is a photo, drawing, diagram, chart, graph or map that the reader needs, with its caption and labels in the rectangle. Not listed: decoration, logos, icons, page ornaments, backgrounds. A text in a frame or box and a table are no picture. Small pictures of one exercise that stand together (a row, a grid) are one picture. It is listed also when it lies inside the rectangle of another block, and listed once.
- D4. `continues` of a `picture`: the prompt does not offer it. When the model gives one, each usable rectangle is a picture of its own, so nothing is lost and nothing is stacked.

#### Overlap and order
- D5. Pictures are taken out before the rules of R11, R20 and R21 run on the other blocks, and put in afterwards. So a picture never drops, orders, separates or limits another block, and a `continues` over pictures is not "over 2+ other blocks". The other blocks come out exactly as if no picture had been listed.
- D6. Pictures against each other, largest first: one with at least 90% of its area on a kept picture is dropped (the same picture twice, or a part of it). Less than that: both stay. Not the 50% of R11: up to half of a picture would vanish.
- D7. No page-size rule for pictures: a picture behind the text of the page is kept, as the page shows it. Reason: the prompt leaves out backgrounds, so one that is listed is needed (a map with tasks printed on it). Harm when wrong: one extra image in a hidden part.
- D8. Place, into the finished order of the other blocks:
  (a) when over half of the picture lies on the rect or the continuation of a block, or over half of a block's rect lies on the picture: directly before the first such block in reading order;
  (b) otherwise before the first block, in reading order, of its side whose centre is not above the picture's top edge; when there is none, after the last block of its side. The blocks of a side: those with their centre on the same half of the page, and the separators of R20. For a picture that is itself over the middle (as a separator of R20), or whose half has no such block, all blocks count;
  (c) pictures with the same place go by the rows of R11 among themselves.
  This puts a photo beside or above an exercise before it, and three photos in an empty right column each before the exercise beside it. In pixels, as R11.

| Case | Outcome |
|---|---|
| inside an exercise that is drafted | both kept, the picture directly before it |
| half inside or less | both kept, place by (b) |
| inside a block that is saved as an image (failed, refused or unknown) | only that image, which shows it (D10) |
| behind the text of the whole page, or bigger than its exercise | kept, before the first block on it |
| shared by two tasks | one item, before the first of them in reading order |
| two that overlap | D6 |
| in a `continues` rectangle | directly before that block |
| in a `theory` passage | directly before the passage |
| under 32 px | dropped, as the issue says |

#### Nothing twice, nothing lost
- D9. A page whose every sent block met an outage still fails (R15-S6), also when it has pictures; a stop code saves nothing. A picture is no answered block.
- D10. In `PageSaver.prepare`, after refused payloads became failed blocks: a picture with at least 90% of its area inside one rectangle (rect or continuation) of a block that becomes an image is not saved apart, as that image shows it. Less than that: it is kept.
- D11. No block other than pictures: when one picture is over 90% of the page, it is the page's only item, a picture. Otherwise the page is handled as an empty list today (`LAYOUT_INVALID`, the whole page as one image, `asImage` 1). Reason: today a cover page with a title keeps the title; only the photo would lose it silently.

#### Writing and speaking tasks that need a picture (rule left by #1236)
- D12. Taken: the rule is lifted in a page draft, with a guard in the code. Such a task gets its own type, its picture is a `picture`, and the item stands behind its picture. Reason: an image has no answer field, and region mode refuses these tasks too, so today the teacher must build each by hand.
  - Guard: the prompts of the two open types keep their refusal of a needed picture. Only when the code finds kept `picture` blocks with at least 90% of their area on the block's `rect`, and the block has no `continues`, does the request of THAT block get another picture sentence in place of the refusal. It gives the rectangles of these pictures in fractions of the crop, says that they are kept and shown directly before the task, that they are left out of the draft and not described, and that the answer is `other_type` when the task needs a printed picture that lies in none of them, also in doubt.
  - So when the layout call misses the picture, or one of two, the refusal holds and the block stays an image of its rectangle, which holds the picture by the layout prompt (as today).
  - A task whose picture stands apart (shared, or it would cover another block) gets no such sentence: it stays an image, and the picture is an item. As today, and nothing is lost.
  - Region mode does not change: request and refusal are the same, character by character.
  - Options: this; keep the rule; lift it without a guard (a missed picture is lost silently). Undo: the variant of the prompt and the two layout sentences.
- D13. Layout prompt, one text without contradiction: the sentences "A writing or speaking task that needs a printed photo ... has the type "unknown"; when its rectangle cannot include that picture, the picture is a block of type "unknown" ... behind the text of other blocks." go. In their place: the task keeps its own type and the picture is a `picture`. "Whatever type a writing or speaking task gets, its rectangle includes the pictures printed for it when it then covers no part of another block." stays: the image fallback and the guard rest on it. "The blocks do not overlap" gets the exception of `picture`. The system text ("one block for each" exercise and text section) must allow pictures.

#### Limits
- D14. `max-blocks` counts only entries that are not pictures: the first 30 such entries, as today. Pictures cannot push an exercise out.
- D15. at most 20 pictures a page (a constant). With more, no picture is kept apart, but the other blocks are drafted exactly as if no picture had been listed, and ONE image of the whole page stands at the first place, `failed` with `PICTURE_LIMIT` (`asImage` counts it, `imageItemIds` names it, the panel offers "Convert by region"). Reason: the old text gave up every exercise of a page with many small pictures (a picture dictionary page), which today are drafted. The part holds 50: at most 49 other blocks then. D10 does not apply to that page image. Picture tasks (D12) get no picture sentence on such a page and stay images.
- D16. 30 + 20 = 50 items fit the part. With a configured `max-blocks` over 30 the pictures get the places left, 50 minus the kept blocks. When 50 blocks leave none, the pictures are only counted in the log: named as a risk, no such setting exists.
- D17. Calls: none for a picture, `max-calls-per-page` unchanged. A picture task that was `unknown` now costs one call. The layout answer grows by up to about 1000 tokens; `layout-max-output-tokens` 4000 stays.
- D18. Library: the images of failed blocks get the free space first, in block order as today, then the pictures, in order. A picture that does not fit counts as `failed`, and the page is `LIBRARY_FULL` with a `partId` (or without a part when nothing is taken), as today.

#### Counts and what the teacher sees
- D19. A picture counts in `saved`, not in `asImage`, and is not in `imageItemIds`: it is not an exercise that could not be read, so the panel must not offer to convert it or say to delete it. No new field, no frontend change, no migration. The part title stays "Page N".
- D20. The INFO line of the analysis also has the number of pictures; no content.
- D21. Storage: the same crop, `storeBytes`, transaction, fence and cleanup as the image of a failed block. The callback after each crop runs for pictures too.

#### llmCheck (code phase, once, after the last slice; rules reviewed before the run)
- D22. Existing pages: (d) "import picture tasks" now expects `voice-recording` and `free-text` drafted, each directly after its picture (or pictures) and nothing else. (k) "import picture shared by two tasks": the market is one `picture`, the gap exercise is drafted, both task lines lie in blocks that are not drafted, or in a drafted open task. The other pages keep their rules; none of them may get a picture (page (a) has a small decoration).
  New, invented and drawn by us:
  (l) a gap exercise with a drawing beside its sentences: `picture`, then `gap-fill` with all gaps;
  (m) a passage with a drawing inside it and statements: `picture`, `theory` with every sentence, `true-false`;
  (n) a page with a logo, a page ornament, an icon at each task and a header band, and two exercises: no `picture`;
  (o) a page that is one large drawing with no text: one `picture` over 90%, or `LAYOUT_INVALID` with no block; both keep the whole page;
  (p) an exercise with a row of four small drawings: one `picture` over all four;
  (q) Russian: a map with a writing task about it, and a photo with a caption above a `theory` text: map before the `free-text`, photo before the text.
  A picture is found when its rectangle holds at least 90% of the ink box of the drawing and is at most twice its area. Text rules as in `LlmCheckOpenRules` (ё as е, no case, no Markdown marks). A safe fallback (the task as an image that shows the picture) counts as a wrong answer in the table and is a named finding; a drafted task without its picture is a bug to fix.

### Research

No research angle: the run is unattended and the facts were read from the code and specs by the orchestrator (`.agents/reports/import-page-pictures/clarify.md`, "Facts from the code"): the API never shows a block type, so no frontend change is needed; the type select lists only extractor codes; a part holds 50 items.

## Why

Pages of a textbook drafted into a lesson keep the text and lose the pictures: the layout call lists only exercise and theory types, so a picture that is no failed block is gone, and a writing or speaking task that needs one can only stay an image.

## What Changes

- The layout answer can list a picture. A page draft saves its crop as an `image` item in its place in the reading order, with no model call, not counted as "as image".
- Listed pictures never change the other blocks of a page: not their overlap rules, order or `max-blocks`.
- Limits: at most 20 pictures a page, else one image of the whole page goes first; a part holds 50 items; a full library serves failed blocks first.
- In a page draft, a writing or speaking task whose kept pictures lie on it is drafted and stands behind them; without them it stays an image as today.
- The layout prompt asks for pictures and no longer types a task that needs a picture as `unknown`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `content-import`: ADDED R34 (the pictures of a page); MODIFIED R11 (layout answer, `max-blocks`, third status) and R26 (the refusal of a needed picture, the layout prompt). R15 stays as it is, though the issue names it (D1).

## Impact

Backend only: `imports/domain/extract` (layout parser, analyser, region extractor, the two open extractors) and `imports/domain/draft/PageSaver`; tests and `llmCheck` pages. No migration, dependency, setting, API or frontend change.

## Out of Scope

Pictures inside a theory text or an exercise; alt text or captions from the model; label-the-picture items; region mode; the prompts of the exercise types.
