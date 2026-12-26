# Design

## Context

`LayoutParser` turns the layout answer into blocks: it clamps each `rect`, drops the unusable and the page-sized ones, removes overlaps (largest first, over half of the smaller area) and sorts in rows. `PageAnalyser` cuts one crop per block through `ImportCropService.cut` and `PageCropper.crop`, and `PageSaver.prepare` cuts the crop again for every block that becomes an image item. See proposal.md for the motivation.

## Goals / Non-Goals

**Goals:** the order of R20 computed from the rectangles; one image for a block with a continuation, for the call and for the fallback; no text dropped unless it is on a kept block.

**Non-Goals:** reading the page layout from the image in code; more than one continuation per block; any change of a response, a table or a job.

## Decisions

### Order and overlap stay in `LayoutParser`, in whole numbers

All of R20 and the overlap rule of R21 work on the pixel rectangles, as today. Separator: `100 * left < 45 * width` and `100 * right > 55 * width`. Left group: `2 * x + w < width`. "Above the separator": `2 * top(separator) > 2 * y + h` of the block. "Beside on the left": the block's doubled centre y is in `[2 * top, 2 * bottom)` of the separator and its doubled centre x is lower.

- Separators are sorted by top, then x, then answer order (a stable sort). Two kept separators with the same top and x would overlap almost wholly, so the last key is not reached by a test.
- Each other block gets the index of the first separator it goes before (beside on the left, or above); the blocks of one index form a band. A band is written out as its left group, then the rest, each through the existing rows method (unchanged), followed by the separator.
- Alternative: ask the model for the order. Rejected by the issue: it cannot be tested.

### Overlap with continuations

Blocks are taken largest first by the summed pixel area of their rectangles, ties in answer order. A rectangle is covered when more than half of its own area lies on one rectangle of a kept block; a block is dropped when each of its rectangles is covered. For a rectangle covered by a kept continuation and reaching out of it, the continuation becomes the bounding rectangle of both, and later comparisons use it. The first covering kept block counts, and its first rectangle before its continuation; a first rectangle never grows. The grown rectangle is turned back into fractions for `CropRect` so that its pixels are exactly the bounding box. Without continuations this is today's rule.

### Reading `continues`

It is read by the same code as `rect` (numbers, side over 2, clamping, 32 px), before the page-size step. It is then set to none when it lies wholly inside the own `rect`, or when it is over 90% of the page while at least two usable blocks have a `rect` that is not. A missing or null value is none and is not counted; an unusable or page-sized one is counted. The parser returns the blocks and that count; `PageAnalyser` adds the count of the accepted answer to its "Page analysis" INFO line (a number, no rectangle). The parser runs twice per call (the answer check and the result), so the count comes from the second run.

### `PageAnalysis.Block` gets `continues`

A nullable `CropRect` component, internal only. `LayoutParser.Block` gets it too. `PageSaver` passes it to the cropper for every image item and keeps it when it turns a refused payload into a failed block.

### Stacking in `PageCropper`

- `crop(page, first, second)` beside `crop(page, first)`; `ImportCropService.cut` gets the same overload and gives a source that opens the page once for each part.
- One permit for the whole call. The page size is read from the header, so both pixel regions and the final size are known before a decode: width of the wider, sum of the heights, scaled by one factor to at most `extract-max-side`, never up. One white canvas of that size; each part is decoded, drawn into its place and released before the next is decoded.
- Each decode keeps the subsampling, warning and error handling of a single crop, so a part that cannot be decoded is `PAGE_UNREADABLE` and nothing is returned.
- Alternative: two images in one request. Rejected: the extractors and the image item take one image.
- Alternative: scale each part to the cap by itself. Rejected: the stacked image could be twice the cap.

### Prompt

The answer shape of the layout prompt shows `"continues": {...}` as optional, with: use it only for one exercise or text that goes on in another column of the same page, and never list the continuation as a block of its own. The answer stays one object per block, so later issues can add keys.

### `llmCheck`

Remove both entries of `EXPECTED_TO_FAIL` marked 1220 ("import two columns", "import continued exercise"). Add a page to `LlmCheckImages`, invented and in Russian: two columns of one block each, a full-width heading with a theory text, two more column blocks; the case expects the types in the order of R20. The other pages stay as they are.

## Existing tests that change

| Test | Change | Why |
|---|---|---|
| `PageAnalysisLayoutTest`, [content-import/R11-S3] | rectangles moved into the left half (x and width halved); expected orders unchanged | the old rectangles are now in two groups (D5) |
| `PageAnalysisLayoutTest`, [content-import/R11-S4] (c) | expected order S, P instead of P, S | S is now a separator and P's centre is exactly on its bottom edge (D3) |
| `PageAnalysisLayoutTest`, [content-import/R11-S9] | the expected list is in column order: columns 1 to 4 row by row, then 5 to 8 | 8 columns fall into the two groups (D4) |
| `ImportDraftSaveTestBase.extractedBlock` and `failedBlock` | pass a null continuation | new record component |

Checked and unchanged: R11-S4 (a) and (e) hold separators now and keep their order by the "beside on the left" rule; R11-S1, S5, S6, S7, R12-S1 to S4, R13-S8, the R15 tests and `PageSaverTest` use full-width or left-half blocks, or a right block that is already last. No assertion gets weaker.

## Migrations and dependencies

None.

## Risks / Trade-offs

- [The text of a very long pair is smaller than in two crops] -> the layout call reads the whole page under the same cap; the cap is one constant.
- [An ignored continuation is not shown to the teacher: its text may be in no item] -> only counted in the log, as no new field or code is allowed; listed under "Engineer must look".
- [Overlap keeps a block that is partly inside a continuation, so text can be in two items] -> the teacher sees and deletes it; lost text cannot be seen.
- [The model gives `continues` where nothing goes on] -> the stacked image shows both parts; `llmCheck` checks the single-column pages and the column pages.
- [A layout with three columns is mixed inside a group] -> accepted by the issue.
