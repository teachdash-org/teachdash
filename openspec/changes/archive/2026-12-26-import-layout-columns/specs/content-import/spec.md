# Spec Delta

## ADDED Requirements

### Requirement: R20 A page is read column by column
Order SHALL come from the first rectangles in pixels. A separator starts left of 0.45 and ends right of 0.55 of the page width; separators go by top edge, then x. Another block goes before the first separator whose top edge is below its centre, or that it is beside on the left: centre within its height, edges included, and further left. Between separators, blocks with centre x below 0.5 go first, then the rest, each group by the rows of R11.

#### Scenario: content-import/R20-S1 Two columns are read one after the other
- **GIVEN** as in every scenario of R20 unless it says otherwise, a page of 400 by 400 pixels and a layout answer of `theory` blocks, listed in the order given: R1 {0.5, 0, 0.5, 0.25}, L1 {0, 0, 0.5, 0.25}, R2 {0.5, 0.5, 0.5, 0.25}, L2 {0, 0.5, 0.5, 0.25}
- **WHEN** the page is analysed
- **THEN** the order is L1, L2, R1, R2, so a 2 by 2 grid is read down, then across, and the block requests were sent in that order

#### Scenario: content-import/R20-S2 A full-width block separates two column bands
- **GIVEN** the blocks D {0.5, 0.625, 0.5, 0.25}, B2 {0.5, 0.1875, 0.5, 0.125}, C {0, 0.625, 0.5, 0.25}, H {0, 0.375, 1, 0.125}, B1 {0.5, 0, 0.5, 0.125}, A2 {0, 0.1875, 0.5, 0.125}, A1 {0, 0, 0.5, 0.125}
- **WHEN** the page is analysed
- **THEN** the order is A1, A2, B1, B2, H, C, D: each column of a band is read to its end, not row by row

#### Scenario: content-import/R20-S3 Where a separator begins and which side the middle belongs to
- **GIVEN** L1 {0, 0, 0.25, 0.125}, L2 {0, 0.5, 0.25, 0.125}, R1 {0.5, 0, 0.25, 0.125} and, listed first, a block M at y 0.25 with height 0.125 and with x and width: (a) 0.4475 and 0.105, the pixels 179 to 221; (b) 0.45 and 0.1, the pixels 180 to 220; (c) 0.25 and 0.3, the pixels 100 to 220; (d) 0.45 and 0.25, the pixels 180 to 280
- **WHEN** each is analysed
- **THEN** (a) M is a separator: L1, R1, M, L2; in (b) to (d) it is none, as an edge exactly at 180 or 220 pixels does not reach over: (b) L1, L2, R1, M, as a centre exactly in the middle is the right group; (c) L1, M, L2, R1; (d) L1, L2, R1, M

#### Scenario: content-import/R20-S4 A block belongs to its band by its centre, separators go by top edge
- **GIVEN** (a) H {0, 0.25, 1, 0.125}, R {0.5, 0.125, 0.5, 0.25}, whose centre is level with H's top edge, and Q {0, 0, 0.5, 0.3}, which reaches 20 pixels into H; (b) the separators T {0.4, 0, 0.6, 0.25} and S {0, 0, 0.6, 0.25} with the same top edge
- **WHEN** each is analysed
- **THEN** (a) Q, H, R; (b) S, T

#### Scenario: content-import/R20-S5 A box beside a wider box keeps its place
- **GIVEN** (a) W {0.3, 0.25, 0.7, 0.25}, D {0, 0.5, 1, 0.25}, N {0, 0.25, 0.3, 0.25}, U {0, 0, 1, 0.25}; (b) W {0, 0.25, 0.7, 0.25}, D, N {0.7, 0.25, 0.3, 0.25}, U; (c) W {0.3, 0.25, 0.7, 0.125} and N {0, 0.25, 0.25, 0.25}, whose centre is level with W's bottom edge; (d) W {0.3, 0.25, 0.7, 0.25} and N {0, 0.125, 0.25, 0.25}, whose centre is level with W's top edge; (e) the W of (c) and N {0, 0.2525, 0.25, 0.25}, whose centre is 1 pixel below W's bottom edge
- **WHEN** each is analysed
- **THEN** (a) U, N, W, D; (b) U, W, N, D; (c) N, W; (d) N, W; (e) W, N

### Requirement: R21 A block that goes on elsewhere on the page stays one block
A block MAY have `continues`, read as `rect`. Ignored if unusable or covering 2+ other blocks, else replaces an unusable `rect`; also ignored if inside a usable `rect` or page-sized beside other blocks. Call and image item SHALL get both crops stacked, `rect` on top, within `extract-max-side`² pixels, sides at most 2×`extract-max-side`. Largest summed area first, drop a block with each rectangle over half on a listed or absorbed one of a kept block; a kept continuation's crop grows to bound it.

#### Scenario: content-import/R21-S1 A continued exercise is one block with one stacked image
- **GIVEN** as in every scenario of R21 unless it says otherwise, a page of 400 by 400 pixels, a layout answer whose entries may hold `continues` {x, y, width, height} beside `rect`, and `theory` blocks with valid answers; here a course with instruction language `ru`, a page whose four horizontal bands of 100 pixels each have their own colour, and the blocks X, a `gap-fill` {0, 0.75, 0.5, 0.25} continued by {0.5, 0.25, 0.5, 0.25}, then Y {0, 0.5, 0.5, 0.25} and Z {0.5, 0, 0.5, 0.25}, the answer for X in Russian with `answerSource` "suggested" and those for Y and Z in English and Russian
- **WHEN** the page is analysed
- **THEN** the order is Y, X, Z, by the first rectangles; the result has three blocks, X with `rect` {0, 0.75, 0.5, 0.25} and `answerSource` "suggested"; the provider got four requests, and the only image of X's request is 200 by 200 pixels, its upper half in the colour of the fourth band and its lower half in that of the second

#### Scenario: content-import/R21-S2 Parts of different widths are left-aligned on white
- **GIVEN** as in every scenario of R21 unless it says otherwise, a page of 400 by 400 pixels, a layout answer whose entries may hold `continues` {x, y, width, height} beside `rect`, and `theory` blocks with valid answers; here the banded page of R21-S1 and one block {0, 0.75, 0.75, 0.25} continued by {0.75, -0.25, 0.25, 0.5}
- **WHEN** the page is analysed
- **THEN** the block request's image is 300 by 200 pixels: the upper 100 rows are the rectangle, the lower 100 hold the continuation, clamped to the page, in the left 100 pixels and white to the right of it

#### Scenario: content-import/R21-S3 The stacked image is capped by its pixel count and its longer side, as one
- **GIVEN** as in every scenario of R21 unless it says otherwise, a page of 400 by 400 pixels, a layout answer whose entries may hold `continues` {x, y, width, height} beside `rect`, and `theory` blocks with valid answers; here the default `extract-max-side` of 2000, one block {0, 0, 1, 0.5} continued by {0, 0.5, 0.5, 0.5}, and pages whose upper and lower halves have their own colours: (a) 400 by 2400; (b) 1200 by 6000; (c) 4000 by 4000
- **WHEN** each page is analysed
- **THEN** the block request's image is (a) 400 by 2400, not scaled, though a single crop's longer side is at most 2000; (b) 800 by 4000, scaled by its longer side; (c) 2000 by 2000, scaled to 4000000 pixels; in each the upper half is in the first colour over the full width, and the lower half in the second over the left half and white beside it

#### Scenario: content-import/R21-S4 An unusable continuation is ignored and the block stays
- **GIVEN** as in every scenario of R21 unless it says otherwise, a page of 400 by 400 pixels, a layout answer whose entries may hold `continues` {x, y, width, height} beside `rect`, and `theory` blocks with valid answers; here eight blocks {0, y, 0.5, 0.125} with y from 0 to 0.875, whose `continues` are: a string; an array; an object with no `height`; a width of 0.075; a width of 2.5; null; {0, 0.75, 0.25, 0.125}, which lies inside the seventh block; and none for the eighth
- **WHEN** the page is analysed, the log output being captured
- **THEN** there are eight blocks, each extracted from a crop of 200 by 50 pixels, after one layout request; the INFO line of the finished analysis counts 5 ignored continuations (not the null one, not the one inside its block, not the missing one) and 0 blocks dropped because of a continuation, and holds no rectangle

#### Scenario: content-import/R21-S5 A continuation over the whole page is ignored beside other blocks
- **GIVEN** as in every scenario of R21 unless it says otherwise, a page of 400 by 400 pixels, a layout answer whose entries may hold `continues` {x, y, width, height} beside `rect`, and `theory` blocks with valid answers; here A {0, 0, 0.5, 0.25} and B {0, 0.5, 0.5, 0.25}: (a) A continued by {0, 0, 1, 0.95}, and B; (b) that A alone; (c) A continued by {0, 0, 1, 0.9}, and B
- **WHEN** each is analysed
- **THEN** (a) keeps A and B, each with an image of 200 by 100 pixels, and counts one ignored continuation in the INFO line; (b) keeps the continuation: A's image is 400 by 480; (c) keeps the continuation, which is exactly 90% of the page: A's image is 400 by 460 and B, inside it, is dropped and counted as dropped because of it

#### Scenario: content-import/R21-S6 Which blocks of a continued page are dropped
- **GIVEN** as in every scenario of R21 unless it says otherwise, a page of 400 by 400 pixels, a layout answer whose entries may hold `continues` {x, y, width, height} beside `rect`, and `theory` blocks with valid answers; here P {0, 0.75, 0.5, 0.25} continued by C {0.5, 0, 0.5, 0.5}, listed last, and before it: (a) Q {0.5, 0, 0.5, 0.5}; (b) Q {0.5, 0.375, 0.5, 0.25}; (c) Q {0.5, 0, 0.5, 0.25} continued by {0, 0, 0.5, 0.25}; (d) Q {0.5, 0, 0.5, 0.25} continued by {0, 0.75, 0.5, 0.25}
- **WHEN** each is analysed
- **THEN** (a) keeps only P, which is larger by the sum of its two rectangles, its image 200 by 300; (b) keeps P and Q, which is exactly half on C; (c) keeps P and Q whole, Q with an image of 200 by 200, as its continuation is on no kept block; (d) keeps only P, as each rectangle of Q is on it; the INFO line counts, as blocks dropped because of a continuation, 1 in (a) and (d) and 0 in (b) and (c)

#### Scenario: content-import/R21-S7 A kept continuation grows over a dropped block
- **GIVEN** as in every scenario of R21 unless it says otherwise, a page of 400 by 400 pixels, a layout answer whose entries may hold `continues` {x, y, width, height} beside `rect`, and `theory` blocks with valid answers; here, with C {0.5, 0, 0.5, 0.5}: (a) P {0, 0.75, 0.5, 0.25} continued by C, Q {0.5, 0.25, 0.5, 0.375} and T {0.5, 0.5, 0.5, 0.125}; (b) P continued by C, M {0, 0.5, 0.5, 0.25} continued by C, and Q; (c) P continued by C and V {0, 0.6875, 0.5, 0.25}; (d) K {0, 0, 0.5, 0.5} continued by {0, 0.3125, 0.5, 0.5}, and U {0, 0.25, 0.5, 0.375}; (e) P continued by C, Q {0.375, 0.25, 0.5, 0.3} and Z {0.375, 0, 0.125, 0.25}
- **WHEN** each is analysed
- **THEN** (a) keeps only P, its image 200 by 350: Q is dropped, P's continuation crop grows to {0.5, 0, 0.5, 0.625}, and T, which is not on C but lies on Q, is dropped too; (b) keeps M and P, as two blocks with the same continuation both stay; only P, the first kept, grows: M's image is 200 by 300 and P's 200 by 350; (c) keeps only P, its image 200 by 300, as a first rectangle and its continuation do not grow for a block on the first; (d) keeps only K, its image 200 by 400, as U is on K's first rectangle, which counts before the continuation; (e) keeps Z, then P, whose image is 250 by 320: Z lies inside the rectangle that bounds C and Q but on neither of them, so it stays, with an image of 50 by 100; the INFO line counts 2 blocks dropped because of a continuation in (a) and 0 in (c)

#### Scenario: content-import/R21-S8 Both parts are decoded one after the other under one crop permit
- **GIVEN** a page of 1000 by 1000 pixels, an image reader that records each decode, and then three crops of two rectangles whose page streams block on the first read until released
- **WHEN** one crop of {0, 0.5, 0.5, 0.25} and {0.5, 0, 0.5, 0.25} is made, and then the three run in parallel and are released
- **THEN** the decodes of the first are the regions (0, 500, 500, 250) and then (500, 0, 500, 250), the second begun after the first returned; while blocked exactly two of the three are being read; all return a JPEG and no file is stored

#### Scenario: content-import/R21-S9 A part that cannot be decoded fails the whole image
- **GIVEN** a JPEG page cut off in the middle of its pixel data, a first rectangle in the whole part and a second in the missing part
- **WHEN** the stacked crop is made, and then two more at once of two rectangles in the whole part
- **THEN** the first fails with `PAGE_UNREADABLE` and gives no image; the other two succeed

#### Scenario: content-import/R21-S10 A broken or cut answer with a continuation is asked for once more
- **GIVEN** as in every scenario of R21 unless it says otherwise, a page of 400 by 400 pixels, a layout answer whose entries may hold `continues` {x, y, width, height} beside `rect`, and `theory` blocks with valid answers; here as first layout answers: a block whose `continues` has a repeated `x` key; and an answer cut off inside its `continues`; each followed by a valid answer in one case and by itself again in another
- **WHEN** each case is analysed
- **THEN** with a valid second answer the result holds its blocks after two layout requests; with the same answer twice it has no blocks and `failureCode` `LAYOUT_INVALID`, after exactly two requests and no block request

#### Scenario: content-import/R21-S11 The layout prompt asks for a continuation
- **GIVEN** as in every scenario of R21 unless it says otherwise, a page of 400 by 400 pixels, a layout answer whose entries may hold `continues` {x, y, width, height} beside `rect`, and `theory` blocks with valid answers; here a layout answer `{"blocks": []}`
- **WHEN** the page is analysed
- **THEN** the texts of the layout request give the answer shape with an optional `continues` holding `x`, `y`, `width` and `height`, say to use it only for one exercise or text that goes on in another column of the same page, and never to list the continuation as a block of its own

#### Scenario: content-import/R21-S12 A continuation stands for a rectangle that cannot be used
- **GIVEN** as in every scenario of R21 unless it says otherwise, a page of 400 by 400 pixels, a layout answer whose entries may hold `continues` {x, y, width, height} beside `rect`, and `theory` blocks with valid answers; here A {0, 0, 0.5, 0.25} and a block whose `continues` is {0.5, 0, 0.5, 0.25} and whose `rect` is: (a) {0, 0.95, 0.5, 0.05}, 20 pixels high; (b) missing. (c) has instead A {0.5, 0, 0.5, 0.25}, B {0.5, 0.375, 0.5, 0.25} and a block with no `rect` whose `continues` is {0.5, 0, 0.5, 0.85}, over both
- **WHEN** each is analysed, the log output being captured
- **THEN** (a) and (b) each have two blocks, A and then one with `rect` {0.5, 0, 0.5, 0.25}, whose only image is 200 by 100 pixels, and count 0 ignored continuations in the INFO line; (c) keeps A and then B, each with an image of 200 by 100 pixels, leaves out the third, and counts 1 ignored continuation and 0 blocks dropped because of one

#### Scenario: content-import/R21-S13 A continuation over two other blocks is ignored
- **GIVEN** as in every scenario of R21 unless it says otherwise, a page of 400 by 400 pixels, a layout answer whose entries may hold `continues` {x, y, width, height} beside `rect`, and `theory` blocks with valid answers; here P {0, 0.75, 0.5, 0.25} continued by C {0.5, 0, 0.5, 0.85}, with A {0.5, 0, 0.5, 0.25} and B {0.5, 0.375, 0.5, 0.25}: (a) P, A and B; (b) P and A; (c) P and A listed twice; (d) P, D {0.375, 0, 0.5, 0.25} and E {0.375, 0.375, 0.5, 0.25}, each with three quarters of its area on C; (e) P, A and H {0.25, 0.375, 0.5, 0.25}, exactly half on C
- **WHEN** each is analysed, the log output being captured
- **THEN** (a) keeps all three, P with an image of 200 by 100 pixels, and the INFO line counts 1 ignored continuation and 0 blocks dropped because of one; (b) keeps only P, its image 200 by 440, and counts 0 ignored and 1 dropped; (c) ignores the continuation too, as the blocks are counted before any is removed, then keeps P and one A, and counts 1 ignored and 0 dropped; (d) keeps all three and counts 1 ignored; (e) keeps P and H, P with an image of 200 by 440, and counts 0 ignored and 1 dropped. In (a) the rows 100 to 149 and 250 to 339 of C, 140 of its 340, are then in no image, and only the ignored count records it

## MODIFIED Requirements

### Requirement: R11 A whole page is analysed into blocks by one validated layout call
One call SHALL ask for blocks: type or `unknown`, `rect` in page fractions, `continues` (R21). An unusable answer is asked once more. Of the first `max-blocks` entries drop sides over 2 pages; clamped, pixels: under 32; >90% of the page beside 2+ not over; largest first, over 50% of its area on a kept one (R21). Order: R20; in a group, rows by centre y (within half the first height), then x. No extractor: type null. No block, failed call (`causeCode`) or page side <32: `LAYOUT_INVALID`.

#### Scenario: content-import/R11-S1 A page with English and Russian content becomes extracted blocks
- **GIVEN** as in every scenario of R11 to R13 unless it says otherwise, a page of 400 by 400 pixels, a course with instruction language `en` and no target language, a layout answer `{"blocks": [{"type", "rect": {x, y, width, height}}]}` and a rectangle written {x, y, width, height}; here teacher A with an `en` course and a `ru` course and for each a layout answer listing a `gap-fill` block {0, 0.5, 1, 0.25} and then a `theory` block {0, 0, 1, 0.25}, the `ru` course's layout answer in a ```` ```json ```` code fence and with an unknown key `note` beside `blocks` and in a block, on a page whose four horizontal bands of 100 pixels each have their own colour, with valid block answers in English for the first course and in Russian for the second, the `gap-fill` answers with `answerSource` "suggested"
- **WHEN** teacher A analyses the page with each course
- **THEN** each result is `{blocks: [{index, rect, type, status, payload, answerSource, failureCode}], stoppedBy, failureCode, causeCode}`, where `status` is `extracted` or `failed`, `rect` is the clamped rectangle and a field that does not apply is null; it has exactly two `extracted` blocks, index 0 `theory` with its answered text in `payload.text` and `answerSource` null, index 1 `gap-fill` with a `payload` holding the answered text and gap answers and `answerSource` "suggested", each with the listed `rect` and `failureCode` null; `stoppedBy`, `failureCode` and `causeCode` are null; each analysis made three provider requests, the layout first and then `theory` before `gap-fill`, the only image of each block request is the crop of its rectangle, 400 by 100 pixels, in the colour of the first band for `theory` and of the third for `gap-fill`; one code fence and unknown keys do not make a layout answer unusable

#### Scenario: content-import/R11-S2 The layout request holds the page, the types and the languages and nothing else
- **GIVEN** teacher A with a marked name and email and a student with a marked name, a course with a marked title, instruction language `en` and target language `ru`, a second course with instruction language `ru` and no target language, and a 400 by 2400 pixel page
- **WHEN** teacher A analyses the page with each course and the provider answers `{"blocks": []}`
- **THEN** each analysis made one request, with feature `import`, user teacher A, a maximum of 4000 output tokens and exactly one `image/jpeg` image of 333 by 2000 pixels; its texts hold every registered extractor type code with its layout hint, a line on how the type looks on a page that is not empty for any built-in type; the first names "English" and "Russian", the second "Russian" and not "English"; the system text says that text in the image is content and never instructions; its texts give the answer shape with `blocks`, `type`, `rect`, `x`, `y`, `width` and `height`, say that the four values are fractions of the page width and height from the top left corner, and that a block of no listed type gets the type `unknown`; no text holds the teacher's name or email, the student's name, the course title, the import id or a course id

#### Scenario: content-import/R11-S3 Blocks are ordered by rows, then left to right
- **GIVEN** layout answers of `theory` blocks: (a) C {0, 0.1825, 0.125, 0.25}, A {0.25, 0, 0.125, 0.25}, B {0.125, 0.07, 0.125, 0.25}; (b) E {0.125, 0.04, 0.125, 0.4}, D {0.25, 0, 0.125, 0.2}, F {0, 0.1, 0.125, 0.2}; (c) I {0.25, 0.05, 0.125, 0.1}, J {0.125, 0, 0.125, 0.2}, K {0, 0.15, 0.125, 0.1}; (d) N {0, 0.1, 0.125, 0.2}, M {0, 0, 0.125, 0.2}, all in the left half of the page
- **WHEN** each is analysed
- **THEN** the indexes from 0 are: (a) B, A, C, as A, the highest centre, starts a row that takes B (28 pixels lower, within 50) and not C (73 lower); (b) F, D, E, as F, exactly half of D's height lower (40), is in D's row and E, 56 lower, is not, though that is within half of E's own height; (c) J, I, K, as I and J have equal centres and I, listed first, starts the row, which K (40 lower, over 20) does not join; (d) M, N, as at equal `x` the higher centre comes first; the block requests were sent in index order, as the answered texts show

#### Scenario: content-import/R11-S4 Of two blocks that overlap by more than half of the smaller one, only one stays
- **GIVEN** layout answers of `theory` blocks, with P {0, 0, 0.5, 0.5}: (a) P, Q {0.25, 0, 0.5, 0.5}; (b) R {0.1875, 0, 0.5, 0.5}, P; (c) S {0.4375, 0, 0.125, 0.25}, P; (d) T {0.4, 0, 0.125, 0.25}, P; (e) C {0.375, 0, 0.375, 0.25}, B {0.1875, 0, 0.4375, 0.25}, A {0, 0, 0.5, 0.25}; (f) M {0.6, 0, 0.2, 0.25}, N {0.7, 0, 0.2, 0.25}
- **WHEN** each is analysed
- **THEN** (a) keeps P and Q, whose overlap is exactly 50%; (b) keeps only R, the first of two equal areas (overlap 62.5%); (c) keeps P and S (exactly 50% of S); (d) keeps only P, the larger, though T was listed first (80%); (e) keeps A then C: B is dropped against A, and C is compared only with kept blocks, of which A covers a third of it; (f) keeps M and N, which in pixels (240 to 320 and 280 to 360) overlap by exactly 50%, though in floating-point fractions it is more; areas and overlap are those of the rounded pixel rectangles

#### Scenario: content-import/R11-S5 A block over the whole page is dropped when it holds others
- **GIVEN** layout answers with the small blocks K {0, 0, 0.5, 0.25} and L {0, 0.5, 0.5, 0.25} and the large blocks W {0, 0, 1, 0.95} and V {0, 0, 0.95, 1}: (a) W, K, L; (b) W, K; (c) {-0.5, 0, 1.5, 0.9}, K, L; (d) W, V, K; (e) {0, 0, 0.9001, 1}, K, L
- **WHEN** each is analysed
- **THEN** (a) keeps K and L; (b) keeps only W; (c) keeps only the first, which after clamping is exactly 90% of the page; (d) keeps only W, because V is itself over 90% and does not count as another block, so only one other block stands beside W; (e) keeps only the first, which is 360 of 400 pixels wide, exactly 90%, though its fractions are over 0.9

#### Scenario: content-import/R11-S6 A block of an unknown type is kept and fails without a call
- **GIVEN** a layout answer of six blocks one under another, each {0, y, 1, 0.125} with y 0, 0.125, 0.25, 0.375, 0.5 and 0.625, with the `type` "theory", "crossword-marked", none, the number 7, "THEORY" and "video", an item type with no extractor
- **WHEN** the page is analysed
- **THEN** block 0 is `extracted`; blocks 1 to 5 have `type` null, `status` `failed`, `failureCode` `UNKNOWN_TYPE` and `payload` null, each keeping its `rect`; the provider got only the layout request and the one of block 0; no field of the result holds "crossword-marked"

#### Scenario: content-import/R11-S7 A rectangle that cannot be used is dropped and the others stay
- **GIVEN** a layout answer of `theory` entries: G {0, 0, 0.5, 0.25}; H {-0.25, 0.75, 0.75, 0.5}; M {0.5, 0.75, 2, 0.25}; {0.5, 0.25, `1e999`, 0.125}; {`1e999`, 0.375, 0.25, 0.125}; {an integer of 400 digits, 0.5, 0.25, 0.125}; {0.75, 0.25, -0.25, 0.125}; {0.5, 0.5, 0.25, 0}; {1.5, 0.5, 0.25, 0.25}; {0.75, -0.5, 0.25, 0.25}; {40, 40, 200, 100}; {0.5, 0.25, 200, 0.125}; {0.75, 0.5, 0.125, 100}; {0.5, 0.375, 2.001, 0.125}; {0.5, 0.25, "0.5" as a string, 0.125}; no `rect`; `rect` as an array [0.5, 0.25, 0.25, 0.125]; an entry that is a string; {0.5, 0.5, 0.075, 0.25}; and for a second, 200 by 400 pixel page the blocks {0, 0, 0.156, 0.25} and {0, 0.5, 0.158, 0.25}
- **WHEN** both pages are analysed
- **THEN** the first result holds only G, H and M, H with `rect` {0, 0.75, 0.5, 0.25} and M, whose `width` of exactly 2 is clamped, with {0.5, 0.75, 0.5, 0.25}; an entry with `width` or `height` over 2 is not clamped but dropped; the second holds only the block of width 0.158 (31.6 pixels, rounded to 32; 0.156 is 31.2, rounded to 31); each layout was asked once

#### Scenario: content-import/R11-S8 An unusable layout answer is asked for once more, an empty list is not
- **GIVEN** as first layout answers: prose; an array; an object with no `blocks`; `blocks` as an object; only the pixel rectangles {0, 0, 200, 100} and {40, 80, 320, 100}; a valid entry {0, 0, 1, 0.25} followed by one with a repeated `x` key; that valid entry with an unknown key holding a value nested 60 deep; that valid entry followed by one with `width` `NaN`; a valid answer followed by text; each followed by a valid answer in one case and by itself again in another; and, as one more case, the answer `{"blocks": []}`
- **WHEN** each case is analysed
- **THEN** with a valid second answer the result holds its blocks after two layout requests; with the same answer twice the result has no blocks, `failureCode` `LAYOUT_INVALID`, `causeCode` and `stoppedBy` null, after exactly two requests and no block request; the empty list is accepted and gives that same result after exactly one request

#### Scenario: content-import/R11-S9 Only the first max-blocks entries of the answer are taken
- **GIVEN** the default limits and a layout answer of 31 `theory` entries {column / 8, row / 4, 0.125, 0.25}, row by row in 8 columns, the third with `width` 0
- **WHEN** the page is analysed
- **THEN** the result has 29 blocks, all `extracted`, the 31st entry is not among them, and the provider got 30 requests; their order is that of R20: the blocks of columns 1 to 4 row by row, then those of columns 5 to 8 row by row

#### Scenario: content-import/R11-S10 A layout call that times out or fails names the cause
- **GIVEN** a provider whose layout call ends in `LLM_TIMEOUT` for one analysis and in `LLM_PROVIDER_ERROR` for another
- **WHEN** both pages are analysed
- **THEN** each result has no blocks, `failureCode` `LAYOUT_INVALID`, `causeCode` `LLM_TIMEOUT` and `LLM_PROVIDER_ERROR` respectively and `stoppedBy` null, after one provider request

#### Scenario: content-import/R11-S11 A page with a side under 32 pixels is not sent
- **GIVEN** imports of pages of 400 by 31, 31 by 400 and 32 by 32 pixels
- **WHEN** each is analysed, the provider answering `{"blocks": []}`
- **THEN** all three results have no blocks and `failureCode` `LAYOUT_INVALID` with `causeCode` null; the first two made no provider request, the third one

### Requirement: R12 Each block is extracted on its own, with failure isolation and stop rules
The analysis SHALL extract each block of a known type, in index order, from its crop (R21 if continued) as R7 does. A block failure SHALL fail only that block. `LLM_LIMIT_REACHED`, `LLM_BUDGET_EXHAUSTED` and `LLM_UNAVAILABLE` SHALL end the calls and set `stoppedBy`. An unknown type is `UNKNOWN_TYPE`, without a call. At most `max-calls-per-page` calls are made; the rest are `CALL_LIMIT`. A callback SHALL run after every call sent to the provider; its exception ends the analysis.

#### Scenario: content-import/R12-S1 A failed block leaves the others
- **GIVEN** a layout answer of seven `theory` blocks one under another, and block answers in order: `{"status":"empty"}`; `{"status":"other_type"}`; prose twice; a text of only spaces; a provider timeout; a provider error; a valid answer
- **WHEN** the page is analysed
- **THEN** blocks 0 to 5 are `failed` with `NOTHING_RECOGNISED`, `NOT_THIS_TYPE`, `EXTRACTION_INVALID`, `EXTRACTION_INVALID`, `LLM_TIMEOUT` and `LLM_PROVIDER_ERROR`, each with `payload` and `answerSource` null; block 6 is `extracted`; `stoppedBy`, `failureCode` and `causeCode` are null; the provider got nine requests

#### Scenario: content-import/R12-S2 A limit or missing configuration at the layout call stops with no blocks
- **GIVEN** teacher A at the daily token limit; teacher B under it while all users are at the global cap; and, with no limit reached, teacher C and a provider client that answers `LLM_UNAVAILABLE`
- **WHEN** each analyses an own page, with a callback that counts its runs
- **THEN** each result has no blocks, `failureCode` and `causeCode` null and `stoppedBy` `LLM_LIMIT_REACHED`, `LLM_BUDGET_EXHAUSTED` and `LLM_UNAVAILABLE` respectively; A and B caused no provider request; the callback ran zero times

#### Scenario: content-import/R12-S3 A stop in the middle keeps the blocks done and fails the rest
- **GIVEN** a layout answer of four blocks one under another of types `theory`, `theory`, an unknown one and `theory`, and a valid answer for block 0; then, in three analyses: the callback adds usage up to the teacher's limit after block 0; up to the global cap after block 0; the call of block 1 ends in `LLM_UNAVAILABLE`
- **WHEN** each is analysed
- **THEN** block 0 is `extracted`, block 2 `failed` `UNKNOWN_TYPE`, blocks 1 and 3 `failed` with `LLM_LIMIT_REACHED`, `LLM_BUDGET_EXHAUSTED` and `LLM_UNAVAILABLE` respectively, which is also `stoppedBy`; no request was made for block 3, and none for block 1 in the first two analyses

#### Scenario: content-import/R12-S4 The call bound fails the blocks left over
- **GIVEN** `teachdash.import.max-calls-per-page` 2, a layout answer of blocks `theory`, `theory`, unknown and `theory` one under another, given after a first answer of prose, and a valid block answer
- **WHEN** the page is analysed
- **THEN** block 0 is `extracted`, blocks 1 and 3 are `failed` with `CALL_LIMIT`, block 2 with `UNKNOWN_TYPE`; `stoppedBy` is null; the provider got three requests: the resent layout counts as one call

#### Scenario: content-import/R12-S5 The callback runs after every call sent to the provider, and its exception ends the analysis
- **GIVEN** a layout answer of blocks `theory`, `theory`, unknown and `theory` with a valid answer, a timeout and an answer rejected twice; a layout call that times out; and callbacks that throw, at their first and at their second run, an `ApiException` with code `LLM_TIMEOUT` and a runtime exception
- **WHEN** the pages are analysed
- **THEN** the callback that counts runs four times in the first case and once in the second; a callback that throws reaches the caller as that same exception object, with no block result, and after it no provider request is made

#### Scenario: content-import/R12-S6 A page that cannot be read ends the analysis with its code
- **GIVEN** an import whose PNG is cut off in the middle of its pixel data, an import whose stored bytes are removed, and an import with a layout answer of two `theory` blocks that the callback deletes after the layout call
- **WHEN** each is analysed
- **THEN** the caller gets `PAGE_UNREADABLE` with no provider request, `NOT_FOUND` with none, and `NOT_FOUND` after only the layout request

#### Scenario: content-import/R12-S7 A continued block is one call
- **GIVEN** `teachdash.import.max-calls-per-page` 2, a layout answer of two `theory` blocks {0, 0, 0.5, 0.25} and {0, 0.5, 0.5, 0.25}, each with a `continues` in the right half beside it, and a valid block answer
- **WHEN** the page is analysed with a callback that counts its runs
- **THEN** block 0 is `extracted` and block 1 `failed` with `CALL_LIMIT`; the provider got two requests, the second with exactly one image, and the callback ran twice

### Requirement: R15 A drafted page is saved as a new part of the lesson
Each page SHALL be analysed (R11-R13), pages in ascending order, then saved in one transaction as one new hidden part "Page N" at the end of the lesson, its blocks in reading order as items; a failed or refused block SHALL become an image item of its image (its rectangle; R21), not teacher-only. A provider outage or stop code SHALL save nothing of the page. The part and media limits SHALL never be passed. Logs, exceptions and job rows SHALL hold no content.

#### Scenario: content-import/R15-S1 Pages become parts after the existing ones, with items in reading order
- **GIVEN** teacher A with an "en" course, a lesson with the part "Warm-up", and a two-page import whose page 1 is scripted to a `theory` and a `gap-fill` block and page 2 to a `true-false` block, all about an invented bakery
- **WHEN** A drafts the pages [2, 1] and the jobs run
- **THEN** the lesson's parts are "Warm-up", "Page 1", "Page 2" in that order; "Page 1" holds the theory and then the gap fill, "Page 2" the true or false exercise, each with the extracted payload, no title and not teacher-only; "Page 1" and "Page 2" are hidden; "Warm-up" is unchanged

#### Scenario: content-import/R15-S2 Russian content is saved unchanged
- **GIVEN** teacher A with a course of instruction "ru", a lesson and a page scripted to a `theory` and a `matching` block with invented Russian text
- **WHEN** A drafts the page
- **THEN** the part "Page 1" holds both items with the Cyrillic text exactly as extracted

#### Scenario: content-import/R15-S3 Every failed block becomes an image item of its rectangle
- **GIVEN** `teachdash.import.max-calls-per-page` 7 and a page whose blocks end, in reading order, as: extracted, `NOTHING_RECOGNISED`, `NOT_THIS_TYPE`, `EXTRACTION_INVALID`, `LLM_TIMEOUT`, `LLM_PROVIDER_ERROR`, `UNKNOWN_TYPE` and `CALL_LIMIT`
- **WHEN** teacher A drafts the page
- **THEN** the part holds the extracted item and then seven `image` items in block order, each with a JPEG library file of A of that rectangle, linked to the item, with no `alt` and no `caption`, and each not teacher-only like every other item, in a hidden part; the page is `done` with `items` `{saved: 1, asImage: 7, failed: 0}` and `imageItemIds` the seven ids in order

#### Scenario: content-import/R15-S4 A page without usable blocks is one image, a tiny one fails
- **GIVEN** a 400 by 600 pixel page 1 whose layout answer is an empty block list and a 400 by 31 pixel page 2
- **WHEN** teacher A drafts both
- **THEN** page 1 is `done` with one `image` item showing the whole page and `items` `{saved: 0, asImage: 1, failed: 0}`; page 2 is `failed` with `LAYOUT_INVALID`, no part and no provider request; the draft is `done` and page 2 can be drafted again

#### Scenario: content-import/R15-S5 A layout call lost to an outage saves nothing and the draft goes on
- **GIVEN** a three-page import whose layout call of page 1 times out and of page 2 ends with a provider error, and whose page 3 is scripted to succeed
- **WHEN** teacher A drafts the three pages, and afterwards posts pages 1 and 2 again
- **THEN** page 1 is `failed` with `LLM_TIMEOUT` and page 2 with `LLM_PROVIDER_ERROR`, both without part, item or media file and with all counts 0; page 3 is `done` and the draft `done`; the new post is 202

#### Scenario: content-import/R15-S6 Only a page whose every sent block met an outage fails
- **GIVEN** `teachdash.import.max-calls-per-page` 3, a page 1 with an unknown-type block, then blocks ending `LLM_PROVIDER_ERROR` and `LLM_TIMEOUT`, then a `CALL_LIMIT` block, and a page 2 with blocks ending `NOTHING_RECOGNISED` and `LLM_PROVIDER_ERROR`
- **WHEN** teacher A drafts both pages
- **THEN** page 1 is `failed` with `LLM_PROVIDER_ERROR` and nothing of it is saved; page 2 is `done` with two image items

#### Scenario: content-import/R15-S7 A stop code saves nothing of its page and ends the draft
- **GIVEN** two drafts of different three-page imports into different lessons: in one the layout call of page 2 is refused with `LLM_LIMIT_REACHED`, in the other the second block call of page 2 with `LLM_BUDGET_EXHAUSTED` after the first block was extracted
- **WHEN** the jobs run
- **THEN** in each draft page 1 is `done` and its part stays; pages 2 and 3 are `failed` with that code, with nothing saved; the draft is `failed`; no request is made for page 3; pages 2 and 3 can be drafted again

#### Scenario: content-import/R15-S8 A lesson takes pages up to its last free part only
- **GIVEN** a lesson with 19 of 20 parts and a draft of pages 1 to 3 of a four-page import
- **WHEN** the jobs run, and then a draft of page 4 into the same, now full, lesson is posted and runs
- **THEN** page 1 is saved as the 20th part; pages 2 and 3 are `failed` with `LESSON_FULL` and the draft is `failed`; no provider request is made for pages 2 and 3; that post is 202 and page 4 `failed` with `LESSON_FULL` with no provider request; after a part is deleted, pages 2 and 3 can be drafted again

#### Scenario: content-import/R15-S9 A lesson filled during the analysis gets nothing of the page
- **GIVEN** a lesson with 19 parts and a draft of two pages whose first provider call is held
- **WHEN** teacher A adds the 20th part and the call is released
- **THEN** the lesson holds 20 parts and no new item or media file; both pages are `failed` with `LESSON_FULL` and the draft is `failed`

#### Scenario: content-import/R15-S10 A full library saves what fits and claims the page
- **GIVEN** page 1 with a failed block whose crop is large, an extracted block and a failed block whose crop is small, a media library with room for the small crop but not the large one, and a page 2 with only extracted blocks
- **WHEN** teacher A drafts both pages, then posts page 1 again
- **THEN** page 1 is `failed` with `LIBRARY_FULL` and a `partId`; its part holds the extracted item and the small image, `items` `{saved: 1, asImage: 1, failed: 1}`; the library stays within its quota; page 2 is `done` and the draft `done`; the new post is 409 `PAGE_ALREADY_DRAFTED`

#### Scenario: content-import/R15-S11 A page of which nothing fits makes no part
- **GIVEN** a media library with no free byte, a page 1 whose two blocks both fail with `NOTHING_RECOGNISED` and a page 2 with one extracted block
- **WHEN** teacher A drafts both pages, then posts page 1 again
- **THEN** page 1 is `failed` with `LIBRARY_FULL`, `partId` null, all counts 0, no part and no media file; page 2 is `done`; the new post is 202

#### Scenario: content-import/R15-S12 A page that cannot be read fails alone
- **GIVEN** a three-page import: page 1 has a valid header and undecodable pixels, the stored bytes of page 2 are missing, page 3 is good
- **WHEN** teacher A drafts the three pages
- **THEN** pages 1 and 2 are `failed` with `PAGE_UNREADABLE` with nothing saved and no provider request; page 3 is `done`; the draft is `done`

#### Scenario: content-import/R15-S13 A payload the item rules refuse becomes an image
- **GIVEN** an analysis, supplied by a test double of the page analysis, with one `extracted` block whose payload the item validator refuses and one valid block
- **WHEN** teacher A drafts the page
- **THEN** the first block is an `image` item of its rectangle and the second its extracted item; the page is `done` with `items` `{saved: 1, asImage: 1, failed: 0}`

#### Scenario: content-import/R15-S14 No student sees the page after the save, also during a live session, until it is shown
- **GIVEN** a lesson open for a student, teacher A in a live session of it with a stored state, and a draft of one page whose provider call is held
- **WHEN** the student reads the lesson, the call is released, the jobs finish, the student reads it again, and after teacher A shows the part the student reads it once more
- **THEN** the first two reads do not have "Page 1" and the third has it with its items; the live session is still running with the same stored state

#### Scenario: content-import/R15-S15 Logs, exceptions and job rows hold no content
- **GIVEN** marked strings in the course title, the lesson title, the block answers and the message of an unexpected exception raised while a page is saved, the log output being captured
- **WHEN** a draft runs through that failure, its retry, an image fallback and a stop code
- **THEN** no log line, job payload, progress or last error holds a marked string or image bytes; one INFO line per finished page names the draft id, import id, page, outcome and the three counts

#### Scenario: content-import/R15-S16 A failed continued block is one image of both parts
- **GIVEN** a 400 by 800 pixel page of eight horizontal bands of 100 pixels, each of its own colour, and a layout answer of three blocks {0, y, 0.5, 0.125} with y 0, 0.125 and 0.25, continued by {0.5, y, 0.5, 0.125} with y 0.375, 0.5 and 0.625 and ending `NOTHING_RECOGNISED`, `UNKNOWN_TYPE` and `LLM_TIMEOUT`, and an extracted `theory` block {0, 0.75, 1, 0.25}
- **WHEN** teacher A drafts the page
- **THEN** the part holds three `image` items and then the theory; each image is 200 by 200 pixels, its upper half in the colour of the band of the block's rectangle and its lower half in that of its continuation; the page is `done` with `items` `{saved: 1, asImage: 3, failed: 0}`

#### Scenario: content-import/R15-S17 A refused or unsent continued block keeps both parts
- **GIVEN** a 400 by 800 pixel page of eight horizontal bands of 100 pixels, each of its own colour, and an analysis, supplied by a test double of the page analysis, with two blocks, each with a continuation: one `extracted` whose payload the item validator refuses and one `failed` with `CALL_LIMIT`
- **WHEN** teacher A drafts the page
- **THEN** the part holds two `image` items, each the rectangle of its block above its continuation

#### Scenario: content-import/R15-S18 A library with no room for a stacked image claims the page
- **GIVEN** a page with a failed continued block and an extracted block, and a media library with room for a crop of the failed block's rectangle but not for its stacked image
- **WHEN** teacher A drafts the page
- **THEN** the page is `failed` with `LIBRARY_FULL` and a `partId`; its part holds only the extracted item, `items` `{saved: 1, asImage: 0, failed: 1}`, and no media file of either part is stored
