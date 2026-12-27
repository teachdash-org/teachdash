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

Every "D" below is "decided by the main agent on the engineer's delegation" (taken by the orchestrator, which read the specs and the code, so no researcher was needed). The engineer's decisions stay as written; the D points fill gaps. They are written as they are now: the texts of D15 and D16 and the corrections of the spec review (F1-F10 of spec-critic round 1) replaced the earlier ones.

### Engineer must look

- Full library: a writing or speaking task that was drafted is saved even when its picture does not fit. The task then stands without the picture; the picture counts as `failed` and the page is `LIBRARY_FULL` (D18, content-import/R35-S5 (e)). Leaving the task out would lose more, and the image of the task would not have fitted either, as today.

#### Requirements
- D1. ADDED R34 (the pictures in the analysis) and R35 (what a drafted page saves of them), one subject each; one sentence of R34 says that R15, R20 and R21 speak of blocks other than pictures and that the prompt of R7 is fixed but for the picture places. MODIFIED R11 (the block limit no longer counts every entry; `status` has a third value) and R26 (S7 and what follows from D12). R15 is NOT modified, though the issue names it: its text stays true, everything new about saving is in R35, and #1226 modifies R15. Same for R12, R20, R21. If the critic shows a sentence of R12, R15, R20 or R21 that becomes false, modify that one. Undo: move scenarios.

#### What a picture is
- D2. In the analysis: `type` "picture", a new `status` `picture`; payload, answerSource, failureCode, title null; no call, no callback of a call. Saved as an `image` item of its crop with no title, alt or caption, not teacher-only, in the hidden part.
- D3. Layout prompt: a `picture` is a photo, drawing, diagram, chart, graph or map that the reader needs, with its caption and labels in the rectangle. Not listed: decoration, logos, icons, page ornaments, backgrounds. A text in a frame or box and a table are no picture. Small pictures of one exercise that stand together (a row, a grid) are one picture. It is listed also when it lies inside the rectangle of another block, and listed once.
- D4. `continues` of a `picture`: the prompt does not offer it. When the model gives one, each usable rectangle is a picture of its own, so nothing is lost and nothing is stacked.

#### Overlap and order
- D5. Pictures are taken out before the rules of R11, R20 and R21 run on the other blocks, and put in afterwards. So a picture never drops, orders, separates or limits another block, and a `continues` over pictures is not "over 2+ other blocks". The other blocks come out exactly as if no picture had been listed.
- D5 (reading). Other entries that are all unusable refuse the answer, even beside usable pictures.
- D6. Pictures against each other, largest first: one with at least 90% of its area on a kept picture is dropped (the same picture twice, or a part of it). Less than that: both stay. Not the 50% of R11: up to half of a picture would vanish.
- D7. No page-size rule for pictures: a picture behind the text of the page is kept, as the page shows it. Reason: the prompt leaves out backgrounds, so one that is listed is needed (a map with tasks printed on it). Harm when wrong: one extra image in a hidden part.
- D8. Place, into the finished order of the other blocks:
  (a) when over half of the picture lies on the rect or the continuation of a block, or over half of a block's rect lies on the picture: directly before the first such block in reading order;
  (b) otherwise by its own centre. Its band of R20 is closed by the first separator whose bottom edge is below that centre; in the band it belongs to its column. It goes before the first block of that column whose bottom edge is below the centre, else after the column's last block, so the left column's pictures end before anything of the right column. A picture itself over the middle, or in a column with no block (separators alone make no column), takes all blocks of its band; in a band with no block it goes before the separator that closes it, or at the end;
  (c) pictures with the same place go as R20 orders blocks, among themselves.
  A picture separates nothing. This puts a photo beside or above an exercise before it, also one beside its lower half, and three photos in an empty right column each before the exercise beside it. In pixels, as R11. The steps are in design.md "Geometry, in order".

| Case | Outcome |
|---|---|
| inside an exercise that is drafted | both kept, the picture directly before it |
| half inside or less | both kept, place by (b) |
| inside a block that is saved as an image (failed, refused or unknown) | only that image, which shows it, unless it stands before a drafted open task it lies on (D10) |
| behind the text of the whole page, or bigger than its exercise | kept, before the first block on it |
| shared by two tasks | one item, before the first of them in reading order |
| two that overlap | D6 |
| in a `continues` rectangle | directly before that block |
| in a `theory` passage | directly before the passage |
| under 32 px | dropped, as the issue says |

#### Nothing twice, nothing lost
- D9. A page whose every sent block met an outage still fails (R15-S6), also when it has pictures; a stop code saves nothing. A picture is no answered block.
- D10. In `PageSaver.save`: a picture with at least 90% of its area inside one rectangle (rect or continuation) of a block whose image is saved is not saved apart, as that image shows it. Less than that, or when that image does not fit the library: it is kept. It is also kept when it stands directly before a drafted writing or speaking task and has at least 90% of its area on that task's rect.
- D11. No block other than pictures: when one picture is over 90% of the page, that picture and every other picture D6 keeps are the page's items. Otherwise the page is handled as an empty list today (`LAYOUT_INVALID`, the whole page as one image, `asImage` 1). Reason: today a cover page with a title keeps the title; only the photo would lose it silently.

#### Writing and speaking tasks that need a picture (rule left by #1236)
- D12. Taken: the rule is lifted in a page draft, with a guard in the code. Such a task gets its own type, its picture is a `picture`, and the item stands behind its picture. Reason: an image has no answer field, and region mode refuses these tasks too, so today the teacher must build each by hand.
  - Guard: the prompts of the two open types keep their refusal of a needed picture. Only when the code finds kept `picture` blocks with at least 90% of their area on the block's `rect`, and the block has no `continues`, does the request of THAT block get another picture sentence in place of the refusal. It gives the rectangles of these pictures in fractions of the crop, says that they are kept and shown directly before the task, that they are left out of the draft and not described, and that the answer is `other_type` when the task needs a printed picture that lies in none of them, also in doubt. Only pictures that stand directly before the block count.
  - So when the layout call misses the picture, or one of two, the refusal holds and the block stays an image of its rectangle, which holds the picture by the layout prompt (as today).
  - A task whose picture stands apart (shared, or it would cover another block) gets no such sentence: it stays an image, and the picture is an item. As today, and nothing is lost.
  - Region mode does not change: request and refusal are the same, character by character.
  - Options: this; keep the rule; lift it without a guard (a missed picture is lost silently). Undo: the variant of the prompt and the two layout sentences.
- D13. Layout prompt, one text without contradiction: the sentences "A writing or speaking task that needs a printed photo ... has the type "unknown"; when its rectangle cannot include that picture, the picture is a block of type "unknown" ... behind the text of other blocks." go. In their place: the task keeps its own type and the picture is a `picture`. "Whatever type a writing or speaking task gets, its rectangle includes the pictures printed for it when it then covers no part of another block." stays: the image fallback and the guard rest on it. "The blocks do not overlap" gets the exception of `picture`. The system text ("one block for each" exercise and text section) must allow pictures.

#### Limits
- D14. `max-blocks` counts only entries that are not pictures: the first 30 such entries, as today. Pictures cannot push an exercise out.
- D15. When a page is over a picture limit (D16), no picture is kept apart, but the other blocks are drafted exactly as if no picture had been listed, and ONE image of the whole page stands at the first place, `failed` with `PICTURE_LIMIT` (`asImage` counts it, `imageItemIds` names it, the panel offers "Convert by region"). Giving up every exercise of a page with many small pictures (a picture dictionary page) would lose what is drafted today. The part holds 50: at most 49 other blocks then, with `max-blocks` 50 those of the first 49 other entries. D10 does not apply to that page image. Picture tasks (D12) get no picture sentence on such a page and stay images.
- D16. One limit for both cases: the page is over it when it has more than 20 pictures (a constant), or more pictures than places left in the part (50, a constant, minus the kept blocks). The pictures are counted after D6, so a duplicate is no second picture. A picture that D10 would later not save apart still counts.
- D17. Calls: none for a picture, `max-calls-per-page` unchanged. A picture task that was `unknown` now costs one call. The layout answer grows by up to about 1000 tokens; `layout-max-output-tokens` 4000 stays.
- D18. Library: the images of failed blocks get the free space first, in block order as today, then the pictures, in order. A picture that does not fit counts as `failed`, and the page is `LIBRARY_FULL` with a `partId` (or without a part when nothing is taken), as today. A drafted writing or speaking task whose picture did not fit is saved as drafted.

#### Counts and what the teacher sees
- D19. A picture counts in `saved`, not in `asImage`, and is not in `imageItemIds`: it is not an exercise that could not be read, so the panel must not offer to convert it or say to delete it. No new field, no frontend change, no migration. The part title stays "Page N".
- D20. The INFO line of the analysis also has the number of pictures, and the number left out by a picture limit; no content.
- D21. Storage: the same crop, `storeBytes`, transaction, fence and cleanup as the image of a failed block. The callback after each crop runs for pictures too.

#### llmCheck (code phase, once, after the last slice; rules reviewed before the run)
- D22. Existing pages: (d) "import picture tasks" now expects `voice-recording` and `free-text` drafted, each directly after its picture (or pictures) and nothing else. (k) "import picture shared by two tasks": the market is one `picture`, the gap exercise is drafted, each task line lies in a block that is not drafted, or in a drafted open task directly before which the market picture stands, at least 90% on that task's rect. The other pages keep their rules; none of them may get a picture (page (a) has a small decoration). Result of the run: page (a), "import writing task", fails this 0/3, as its small boat is listed as a picture; the engineer decides (design.md, Risks).
  New, invented and drawn by us:
  (l) a wide gap exercise with a drawing beside its lower half: `picture`, then `gap-fill` with all gaps;
  (m) a passage with a drawing inside it and statements: `picture`, `theory` with every sentence, `true-false`;
  (n) a page with a logo, a page ornament, an icon at each task and a header band, and two exercises: no `picture`;
  (o) a page that is one large drawing with no text: a `picture` over 90%, or `LAYOUT_INVALID` with no block; both keep the whole page;
  (p) an exercise with a row of four small drawings: one `picture` over all four;
  (q) Russian: a map with a writing task about it, and a photo with a caption above a `theory` text: map before the `free-text`, photo before the text.
  A picture is found when its rectangle holds at least 90% of the ink box of the drawing and is at most twice its area. Text rules as in `LlmCheckOpenRules` (ё as е, no case, no Markdown marks). A safe fallback (the task as an image that shows the picture) counts as a wrong answer in the table and is a named finding; a drafted task without its picture is a bug to fix.

### Research

No research angle: the run is unattended and the facts were read from the code and specs by the orchestrator (`.agents/reports/import-page-pictures/clarify.md`, "Facts from the code"): the API never shows a block type, so no frontend change is needed; the type select lists only extractor codes; a part holds 50 items.

### Fix round 2 (low findings, decided by the main agent on the engineer's delegation)

- F11: R34 says that it is a picture's `continues` that splits.
- F12: R35-S2 has a picture that lies on a failed block and only 60% on a drafted task; it is not saved apart.

## Why

Pages of a textbook drafted into a lesson keep the text and lose the pictures: the layout call lists only exercise and theory types, so a picture that is no failed block is gone, and a writing or speaking task that needs one can only stay an image.

## What Changes

- The layout answer can list a picture, placed among the blocks by where it is printed. A page draft saves its crop as an `image` item in its place in the reading order, with no model call, not counted as "as image".
- Listed pictures never change the other blocks of a page: not their overlap rules, order or `max-blocks`.
- Limits: a page with more than 20 pictures, or more than its part of 50 items has places for, keeps none apart and puts one image of the whole page first; a full library serves failed blocks first.
- In a page draft, a writing or speaking task whose kept pictures lie on it is drafted and stands behind them; without them it stays an image as today.
- The layout prompt asks for pictures and no longer types a task that needs a picture as `unknown`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `content-import`: ADDED R34 (the pictures in the analysis of a page) and R35 (the pictures of a drafted page); MODIFIED R11 (layout answer, `max-blocks`, third status) and R26 (the refusal of a needed picture, the layout prompt). R15 stays as it is, though the issue names it (D1).

## Impact

Backend only: `imports/domain/extract` (layout parser, analyser, region extractor, the two open extractors) and `imports/domain/draft/PageSaver`; tests and `llmCheck` pages. No migration, dependency, setting, API or frontend change.

## Out of Scope

Pictures inside a theory text or an exercise; alt text or captions from the model; label-the-picture items; region mode; the prompts of the exercise types.
