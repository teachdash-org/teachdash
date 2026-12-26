# Design

## Context

`LayoutParser` turns the layout answer into blocks: it clamps each `rect`, drops the unusable and the page-sized ones, removes overlaps (largest first, over half of the smaller area) and sorts in rows. `PageAnalyser` cuts one crop per block through `ImportCropService.cut` and `PageCropper.crop`, and `PageSaver.prepare` cuts the crop again for every block that becomes an image item. See proposal.md for the motivation.

## Goals / Non-Goals

**Goals:** the order of R20 computed from the rectangles; one image for a block with a continuation, for the call and for the fallback; no block dropped unless its text is on a kept block. Text that only an ignored too big continuation holds can still be lost (Risks).

**Non-Goals:** reading the page layout from the image in code; more than one continuation per block; any change of a response, a table or a job.

## Decisions

### Order and overlap stay in `LayoutParser`, in whole numbers

All of R20 and the overlap rule of R21 work on the pixel rectangles, as today. Separator: `100 * left < 45 * width` and `100 * right > 55 * width`. Left group: `2 * x + w < width`. "Above the separator": `2 * top(separator) > 2 * y + h` of the block. "Beside on the left": the block's doubled centre y is in `[2 * top, 2 * bottom]` of the separator, both edges included, and its doubled centre x is lower.

- Separators are sorted by top, then x, then answer order (a stable sort). Two kept separators with the same top and x would overlap almost wholly, so the last key is not reached by a test.
- Each other block gets the index of the first separator it goes before (beside on the left, or above); the blocks of one index form a band. A band is written out as its left group, then the rest, each through the existing rows method (unchanged), followed by the separator.
- Alternative: ask the model for the order. Rejected by the issue: it cannot be tested.

### Overlap with continuations

Blocks are taken largest first by the summed pixel area of their listed rectangles, ties in answer order. A kept block has the listed rectangles of its first side (`rect`) and of its continuation side (`continues`, and the rectangles it absorbed). A rectangle is covered when more than half of its own area lies on one of these listed rectangles; a block is dropped when each of its rectangles is covered. The first covering kept block counts, and its `rect` before its continuation side. A rectangle of a dropped block that is covered by a continuation side is absorbed into it; a `rect` never grows. The bounding rectangle of `continues` and the absorbed ones is computed at the end and used for the image only, never for a comparison, so no area that no listed rectangle covers can drop a block. It is turned back into fractions for `CropRect` so that its pixels are exactly that box. A dropped block with a rectangle covered by a continuation side is counted as dropped because of a continuation. Without continuations this is today's rule.

### Reading `continues`

It is read by the same code as `rect` (numbers, side over 2, clamping, 32 px), before the page-size step. In this order:

1. When `rect` is unusable or missing and `continues` is usable, the continuation serves as `rect` and the block has no continuation; nothing is counted, unless step 3 refuses it.
2. It is set to none when it lies wholly inside the own `rect`, or when it is over 90% of the page while at least two usable blocks have a `rect` that is not.
3. It is set to none when it covers two or more other blocks: each of a block's rectangles has more than half of its own area inside it. This is counted on the rectangles as they stand after step 2, for all continuations at once and before any block is removed, so one continuation ignored here does not change the count for another. A continuation that serves as `rect` (step 1) is tested too: when it covers two or more other blocks it is unusable, so the block has no usable rectangle, is left out as today and is counted as an ignored continuation. It still counts as a block in the test of the others, as all are tested at once.

A missing or null value is none and is not counted; an unusable one, a page-sized one and one of step 3 are counted as ignored. One inside its own `rect` is not counted. The parser returns the blocks, the count of ignored continuations and the count of blocks dropped because of a continuation; `PageAnalyser` adds both counts of the accepted answer to its "Page analysis" INFO line (numbers, no rectangle). They go at the end of the line, as `ignored continuations <n> dropped by continuations <n>`; the tests read these two numbers. The parser runs twice per call (the answer check and the result), so the counts come from the second run.

### `PageAnalysis.Block` gets `continues`

A nullable `CropRect` component, internal only. `LayoutParser.Block` gets it too. `PageSaver` passes it to the cropper for every image item and keeps it when it turns a refused payload into a failed block.

### Stacking in `PageCropper`

- `crop(page, first, second)` beside `crop(page, first)`; `ImportCropService.cut` gets the same overload and gives a source that opens the page once for each part.
- One permit for the whole call. The page size is read from the header, so both pixel regions and the final size are known before a decode: width W of the wider, height H the sum, scaled by one factor `min(1, maxSide / sqrt(W * H), 2 * maxSide / max(W, H))` for both parts, so that the pixel count is at most `maxSide` squared, as of the largest single crop, and no side is over twice `maxSide`. The sides are rounded so that neither limit is passed. One white canvas of that size; each part is decoded, drawn into its place and released before the next is decoded.
- Each decode keeps the warning and error handling of a single crop, so a part that cannot be decoded is `PAGE_UNREADABLE` and nothing is returned. Its subsampling follows the factor of the stack, not the part's own longer side: none unless the factor is under one half, else the whole part of `1 / factor`, so a decoded part is never smaller than the place it is drawn into.
- Alternative: two images in one request. Rejected: the extractors and the image item take one image.
- Alternative: scale each part to the cap by itself. Rejected: the stacked image could be twice the cap in pixels.
- Alternative: the longer side at most `maxSide`, as a single crop. Rejected: a long two-column exercise would reach the model and the item at about half the scale of the page.
- A side up to twice `maxSide` is refused nowhere on the way: `ImportCropService`, `RegionExtractor`, `LlmRequest`, `HttpLlmClient` and `scripts/llm-bridge` check no dimension (the bridge limits the body to 8 MiB), and `MediaService.storeBytes` checks the type, the bytes (10 MiB), the quota and only that the header's width and height are above zero. R18 stays about the crop of one rectangle.

### Prompt

The answer shape of the layout prompt shows `"continues": {...}` as optional, with: use it only for one exercise or text that goes on in another column of the same page, and never list the continuation as a block of its own. The answer stays one object per block, so later issues can add keys.

### `llmCheck`

Remove both entries of `EXPECTED_TO_FAIL` marked 1220 ("import two columns", "import continued exercise").

- The page of the continued exercise in `LlmCheckImages` gets tall parts: the exercise fills at least half of the page height at the foot of the left column and again at the top of the right one, so the stacked image is taller than the page. Its blocks, sentences and expected answer stay.
- Add an invented page in Russian: two blocks in each column of the first band (left a theory text, then a gap fill; right a true or false exercise, then a test), a full-width heading with a theory text, and one column block on each side below it. The case expects the types in the order of R20: `theory`, `gap-fill`, `true-false`, `test`, `theory`, then the lower left and the lower right block. A rows order gives `theory`, `true-false`, `gap-fill`, `test`.

The other pages stay as they are.

## Existing tests that change

| Test | Change | Why |
|---|---|---|
| `PageAnalysisLayoutTest`, [content-import/R11-S3] | rectangles moved into the left half (x and width halved); expected orders unchanged | the old rectangles are now in two groups (D5) |
| `PageAnalysisLayoutTest`, [content-import/R11-S9] | the expected list is in column order: columns 1 to 4 row by row, then 5 to 8 | 8 columns fall into the two groups (D4) |
| `ImportDraftSaveTestBase.extractedBlock` and `failedBlock` | pass a null continuation | new record component |

Checked and unchanged: R11-S4 (a), (c) and (e) hold separators now and keep their order by the "beside on the left" rule; R11-S1, S5, S6, S7, R12-S1 to S4, R13-S8, the R15 tests and `PageSaverTest` use full-width or left-half blocks, or a right block that is already last. No assertion gets weaker.

Decided for the tests by the main agent on the engineer's delegation:

- R12-S7 also asserts that the image of the second request is the stacked one (200 by 200 pixels). With "exactly one image" alone it passes on today's code and says nothing about a continuation.
- A scenario whose THEN holds on today's code (among R20-S5, R21-S10 and single cases of others) keeps its test as a guard. The implementer's report names it with the break that shows it can fail.

Not seen by a test, so the slice review and the code gate check it by reading the code:

- One permit for the whole stacked call, not one per part, and only one decoded part in memory at a time (R21-S8 cannot see either).
- The rounding of the sides at a factor that gives no whole numbers passes neither limit, and the subsampling of a very large stacked page (R21-S3 has exact factors only).

## Migrations and dependencies

None.

## Risks / Trade-offs

- [The text of a very long pair is smaller than in two crops] -> only above `maxSide` squared pixels or twice `maxSide` on a side; both limits follow one property.
- [A model or provider may shrink a tall image itself, which the backend cannot see] -> stays a risk; `llmCheck` sends the continued exercise with tall parts.
- [An ignored continuation is not shown to the teacher: its text may be in no item] -> only counted in the log, as no new field or code is allowed; listed under "Engineer must look".
- [Text inside a too big continuation (page-sized, or over two or more other blocks) that no other block holds is in no item (R21-S13 (a): 140 of its 340 rows)] -> accepted, counted in the log. Not taken: keep it in the stacked image and let it drop nothing. That keeps the text, but contradicts the engineer's decision that a block mostly inside a continuation is dropped and the issue's "ignored and the block stays", and the extractor would get a whole column with other exercises and could mix them into this one. The engineer may choose it.
- [A separate exercise that lies alone inside a too big continuation is dropped, and with it blocks that lie on it] -> only counted in the log; a continuation over two or more other blocks is ignored.
- [A wide box on the left is a separator, and a taller box right of it whose centre is above its top edge is read first, though today's rows rule may read the wide one first] -> accepted: the rule "beside" covers the left side only.
- [Overlap keeps a block that is partly inside a continuation, so text can be in two items] -> the teacher sees and deletes it; lost text cannot be seen.
- [The model gives `continues` where nothing goes on] -> the stacked image shows both parts; `llmCheck` checks the single-column pages and the column pages.
- [A layout with three columns is mixed inside a group] -> accepted by the issue.
