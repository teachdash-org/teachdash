## Clarifications

No question was put to the engineer: the run is unattended. The points below are the engineer's "Decisions" of issue #1220, followed by the decisions taken by the main agent on the engineer's delegation.

### The engineer's decisions (issue #1220)

- Order is computed by the backend from the rectangles, not taken from the model. A block is a separator when it starts left of 0.45 and ends right of 0.55 of the page width. Separators are placed by their top edge. The blocks between two separators (or a page edge) form a band. In a band, blocks whose centre x is below 0.5 are read first, then the others. Inside each of the two groups the current rows rule stays (rows by centre y, then x).
- A single-column page with one row of two side-by-side boxes keeps today's order. A 2x2 grid of small boxes is read down, then across; accepted.
- Three columns are not handled: they fall into the two groups above.
- The layout answer gets an optional second rectangle per block, `"continues": {x, y, width, height}`. The layout prompt says: use it only for one exercise or text that goes on in another column of the same page, and never list the continuation as a block of its own.
- `continues` is read like `rect` (same clamping, 32 px minimum). An unusable one is ignored and the block stays.
- A block with `continues` is sent to the extractor as one JPEG: the two crops stacked, first part on top, width of the wider, white fill. The same image is stored when the block falls back to an image item. `PageCropper` gets the stacking; no new dependency.
- Overlap removal compares both rectangles of each block; a block mostly inside another block's continuation is dropped.
- Reading order uses the first rectangle.
- No new endpoint, field or error code in any response. `max-calls-per-page` is unchanged (one call for a stacked block).

### The main agent's decisions

Unattended run. Every "D" below is "decided by the main agent on the engineer's delegation" (taken by the orchestrator, no researcher needed: the code was read). The "Decisions" section of issue #1220 is the engineer's and stays as written; the points here fill its gaps. No open PR changes R11, R12 or R15 (checked 2026-12-26: #1309, #1308, #1306, #1305, #1302, #1301). #1308 (`import-file-name`) has no spec yet: look again before each phase.

Requirements: ADDED `content-import` R20 (column order), R21 (continued block); MODIFIED R11, R12, R15, copied from main b768f1cfd. R18 (crop helper) is not modified: its text stays true, the stacking is specified in R21.

#### Order (R20)
- D1. All comparisons are in whole numbers on the pixel rectangles, with the first rectangle. Separator: left edge strictly left of 0.45 of the page width and right edge strictly right of 0.55. Left group: centre x strictly below 0.5; exactly 0.5 is the right group.
- D2. Separators are ordered by top edge, then x, then answer order. A block that is no separator belongs before the first separator (in that order) whose top edge is below the block's centre y; a centre exactly on the top edge is after it. The centre and not the top edge, so that a rectangle that reaches a few pixels over a heading does not change its band.
- D3. A block beside a separator: when its centre y is within the separator's height (both edges included; fix round 1, F3) and its centre x is lower than the separator's, it comes before that separator. Reason: the engineer's decision "a single-column page with one row of two side-by-side boxes keeps today's order" would fail for a narrow left box and a wide right one, which is a separator.
- D4. Inside a group the rows rule of R11 stays word for word: rows by centre y (within half the first height), then x.
- D5. The existing scenario R11-S3 uses blocks at x 0 to 0.75, which are now in two groups. Its rectangles are moved into the left half (x and width halved: widths 0.125, x 0, 0.125, 0.25), so that the same expected orders and tolerances are still checked, with no assertion weaker. This is a change of an existing test: list it in the proposal and as "Engineer must look". Check every other existing scenario and test whose order could change (R11-S4 (a), (c), (e) hold blocks that are separators now; D3 keeps their order; R11-S9 has 8 columns) and say in design.md which tests change.

#### Continued block (R21)
- D6. `continues` is read like `rect`: number checks, a side over 2 pages, clamping, 32 px. It is ignored, and the block stays with its first rectangle, when it is unusable, when it lies wholly inside the block's own first rectangle (no text lost), or when it is over 90% of the page area while at least two blocks have a first rectangle that is not (the same condition as the page-size rule of R11, which itself looks at first rectangles only; otherwise every other block would be dropped as "inside" it). An explicit null or a missing `continues` is no continuation and is not counted.
- D7. An ignored continuation is not shown to the teacher (no new field or code is allowed by the issue), but it is not silent for us: the INFO line of the finished analysis gets the count of ignored continuations of the accepted answer (a number, no rectangle). An ignored one that lies inside the first rectangle or that is null is not counted. Put under "Engineer must look": the text of such a continuation is in no item and the teacher does not see that.
- D8. Overlap removal. Blocks are taken largest first, by the summed area of their rectangles, ties in answer order. A rectangle is covered when more than half of ITS OWN area lies on one rectangle of a kept block (for blocks without continuation this is exactly the rule of today, since the later block is never larger). A block is dropped only when EACH of its rectangles is covered. So: a block mostly inside another block's continuation is dropped (the engineer's decision); a block with only one of its two rectangles covered stays whole; a block half or less inside a continuation stays whole. Text may then be in two items, which the teacher sees and can delete; lost text cannot be seen.
- D9. When a rectangle of a dropped block was covered by a continuation and reaches out of it, the stacked image takes the bounding rectangle of both, so that the dropped block's text is in it. Comparisons use only the listed rectangles, of the kept block and of the block it absorbed; the bounding rectangle is for the image only (fix round 1, F2). A first rectangle does not grow: that is R11 of today. When several kept rectangles cover it, the first kept block counts, and its first rectangle before its continuation.
- D10. Two blocks with the same continuation both stay (D8), each with it.
- D11. Stacked image: both rectangles are cut from the page and drawn on white, first part on top, left-aligned, no gap, width of the wider. One factor scales both parts, never up, so that the pixel count is at most `extract-max-side` squared (as the largest single crop) and the longer side at most twice `extract-max-side` (fix round 1, F6); JPEG quality `extract-jpeg-quality`. A model may shrink a tall image itself, which we cannot see: a risk. Undo: one constant.
- D12. The two parts take one crop permit together, are decoded one after the other (only one decoded part in memory at a time) and no part is refused that alone would pass. A part that cannot be decoded is `PAGE_UNREADABLE`, as a single crop (R12-S6): it ends the analysis, nothing is saved half.
- D13. A stacked block is one call and counts as one for `max-calls-per-page`. If the block fails for any reason (all failure codes, unknown type, `CALL_LIMIT`, a payload the item rules refuse), its image item holds the whole stacked image, both parts. A library with no room for it: as any failed block today (R15-S10).
- D14. `PageAnalysis.Block` gets the continuation (null when none). It is internal; no response, field or error code changes. `rect` stays the first rectangle.
- D15. A repeated job, R16 and the save transaction do not change.
- D16. Continuation onto another page is not joined. No answer key or guess rule changes (`answerSource` as today).

#### Prompt and `llmCheck`
- D17. Layout prompt: the shape shows the optional `"continues": {x, y, width, height}`; use it only for one exercise or text that goes on in another column of the same page; never list the continuation as a block of its own. Nothing for #1231 or #1285 is added; the answer stays an object per block, so they can add keys.
- D18. `LlmCheckTest`: remove both marks in `EXPECTED_TO_FAIL` ("import two columns", "import continued exercise"; both 0/3 today with `theory, true-false, gap-fill, test` and `theory, gap-fill, true-false, gap-fill`). Add one case with an invented page in Russian: a column band, a full-width heading or theory block, and a second column band. The single-column pages of today's cases stay as the check that their order does not change. `llmCheck` runs once, after the last slice; the table goes to "Proofs"; a case that got worse is named in the PR.

#### Lane data checks, each needs a scenario
- Nothing disappears: D7, D8, D9, D13. Both English and Russian content in the R21 scenarios.
- A guessed answer is never shown as printed: unchanged, `answerSource` of a stacked block is passed through (one assertion).
- Broken, long or cut answers: unchanged layout retry rules hold with `continues` present (a repeated key, a non-object value).
- Every fixture is invented and drawn by us.

#### Fix round 1 after spec-critic-1 (main agent, on the engineer's delegation)

It adds to D6 and D7 (F1, F7) and overrides D3, D9 and D11 where they differ; the text of D3, D9 and D11 above is already corrected.

- F1: D19. A continuation that covers two or more OTHER blocks of the answer (each of their rectangles more than half of its own area inside this continuation; counted on the rectangles as listed, before any removal) is too big to be one exercise's continuation: it is unusable, ignored and counted in the log like the others (D6, D7), and all blocks stay. The issue says "an unusable one is ignored and the block stays"; this only says what is unusable. The blocks it covers stay, but text of the continuation that no other block holds is in no item (fix round 2, F8). So at most one block lies directly on a listed continuation (the case the engineer's decision is about: the model listed the continuation also as a block); a block that lies on the dropped one is dropped too (confirmed below). That one drop is kept as the issue says, and the INFO line of the analysis also gets the number of blocks dropped because of a continuation (a number only). "Engineer must look": a separate exercise that lies alone inside a too big continuation is dropped, and only the log says so; and D19 itself.
- F2: comparisons use only the listed rectangles (of the kept block and of the block it absorbed); the bounding rectangle is for the image only. A case with different x is added.
- F3: D3 includes the bottom edge (closed interval). R11-S4 (c) keeps its order P, S, so that existing test does not change; R20-S5 (c) becomes N, W; a case 1 px below the bottom is added (W, N).
- F4: the texts of R11, R20 and R21 state the rules as decided (R11: over 50% of its own area); the archived Purpose names both parts of an image.
- F5: R20-S2 and the new `llmCheck` page have two blocks per column in at least one band, so that a rows order differs.
- F6: the cap of the stacked image changes (D11). The `llmCheck` page of the continued exercise gets tall parts.
- F7: when `rect` is unusable and `continues` is usable, the continuation serves as `rect` and the block has no continuation (but see fix round 2, F9).
- Confirmed after fix round 1: a block that lies on a rectangle absorbed by a continuation is dropped too (its text is in the stacked image) and counts in "blocks dropped because of a continuation", so R21-S7 (a) counts 2. "At most one" in D19 means: at most one block lies directly on the listed continuation. The wide left box with a taller right box stays an accepted risk.

#### Fix round 2 after spec-critic-2 (main agent, on the engineer's delegation)

- F4: the R21 text names both limits of the stacked image and counts absorbed rectangles. F10: cases that pin D19's threshold. F11: the confirmation above is recorded.
- F9: D19 applies also to a `continues` that would serve as `rect`: when it covers two or more other blocks it is unusable, so the block has no usable rectangle and is left out as today, counted among the ignored continuations.
- F8: not taken; D19 stays "ignored". Reasons: keeping a too big continuation while it drops nothing contradicts the engineer's written decision "a block mostly inside another block's continuation is dropped"; the issue's own rule for an unusable one is "ignored and the block stays"; and the extractor would get a whole column with several other exercises in one image and could mix them into this one. What remains: text inside a too big continuation that no other block holds is in no item (the same loss as D7). It is counted in the log and goes under "Engineer must look" with the option of F8 named.

### Tests phase

- The page of R21-S9 is a JPEG, not a PNG. The JDK reader gives no region at all of a cut PNG, so "the other two succeed" could not hold; the THEN is unchanged.

### Code phase

Decided by the orchestrator in an unattended run.

- `LlmCheckTest` and `LlmCheckImages` change after the tests gate, as task 5.2 and design.md plan. They hold no scenario and are not part of the `test` task, so the tests gate is not requested again.
- The limits of the stacked image at factors that give no whole numbers are proven by a temporary probe in the implementer's report and by reading (design.md, "Not seen by a test"), not by a committed test.

### Archive phase

Decided by the orchestrator in an unattended run.

- `main` was merged before the archive, without a hand edit: #1308 changed the same Purpose line of `content-import` and added R33 at the end of the spec.
- One follow-up issue: #1316, the teacher sees the text of an ignored continuation (F8).

### Research angles

None agreed: the run is unattended and the orchestrator read the code (`clarify.md`), no researcher was needed.

## Why

A two-column textbook page comes out with its exercises mixed (5, 6, 11, 7, 8, 12), because the blocks are sorted in rows across the page. An exercise that goes on at the top of the next column is cut to its first part: the rest of its text is in no item, and the page reports no failure.

## What Changes

- A page is read column by column; a block over the middle of the page separates what is above and below it (R20).
- The layout answer may give a block a second rectangle, `continues`. Such a block is one call and one item; its image is the two crops stacked, also when it falls back to an image item (R21). Its pixel count is at most that of the largest single crop, its longer side at most twice it.
- A continuation over two or more other blocks is ignored; else it serves as the rectangle when `rect` is unusable. Text that only an ignored too big continuation holds is in no item.
- Overlap removal compares both rectangles, so that no block is dropped unless its text is on a kept block.
- The layout prompt asks for `continues`; the INFO line of an analysis counts the ignored ones and the blocks dropped because of a continuation.
- `llmCheck`: both marks of #1220 are removed, the continued page gets tall parts and a case with Russian column bands is added.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `content-import`: ADDED R20 (column order) and R21 (continued block); MODIFIED R11 (layout answer and order), R12 (the image a block is extracted from) and R15 (the image of a failed block). R18 is not modified.

## Impact

- Backend only: `LayoutParser`, `PageAnalysis`, `PageAnalyser`, `PageCropper`, `ImportCropService`, `PageSaver` and the layout prompt. Test code: `LlmCheckTest`, `LlmCheckImages`.
- No endpoint, response field, error code, configuration property, migration or dependency.

Engineer must look:

- Existing tests change: R11-S3 (rectangles moved into the left half, same expected orders) and R11-S9 (the same 29 blocks in column order).
- An ignored continuation is only counted in the log: its text may be in no item and the teacher does not see that.
- D19: a continuation over two or more other blocks is ignored. So is a page-sized one beside other blocks. Text inside either that no other block holds is then in no item (R21-S13 (a): 140 of its 340 rows) and only the log counts the continuation. The option not taken, for you to choose (F8): keep such a continuation in the stacked image and let it cover, drop and absorb nothing; no text is lost, but duplicates appear and the extractor gets a whole column and could mix other exercises into this one.
- A separate exercise that lies alone inside a too big continuation is dropped, and only the log says so. Blocks that lie on the dropped one, and not on the continuation itself, are dropped with it (R21-S7 (a)), so such a continuation can drop more than one block.
- A wide box on the left with a taller box beside it on the right, centred above its top edge, is read after that box, which today's rows rule may not do.

## Out of scope

- Joining an exercise across pages.
- Three or more columns.
- The region mode (the teacher draws one rectangle).
- Any frontend change; showing the teacher that a continuation was ignored.
- The instruction line (#1231, #1232), suggested answers (#1238, #1239), pictures of a page (#1285).
