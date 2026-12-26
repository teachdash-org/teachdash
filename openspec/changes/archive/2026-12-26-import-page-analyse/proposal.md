# Proposal: import-page-analyse (#549)

## Why

A teacher can turn one marked rectangle of an imported page into a draft item. Converting a
textbook page by page (#443) needs the backend to find the exercises on a whole page itself and
extract each one. Milestone 07 (import of a textbook) comes first now.

## What Changes

- A domain service `PageAnalyser`, with no HTTP endpoint; its caller is the job of #443. Input:
  teacher, import, page number, course, and a callback. Output:
  `PageAnalysis {blocks: [{index, rect, type, status, payload?, answerSource?, failureCode?}],
  stoppedBy?, failureCode? (LAYOUT_INVALID), causeCode? (LLM_TIMEOUT | LLM_PROVIDER_ERROR)}`.
- Step 1: one provider call with the whole page image finds typed rectangles; the answer is
  validated as untrusted text.
- Step 2: each block of a known type goes through the extractor of the region endpoint, moved
  into a shared component. A block failure stays in its block; a limit or missing
  configuration stops the page.
- New block codes `UNKNOWN_TYPE` and `CALL_LIMIT`, new analysis code `LAYOUT_INVALID`.
- New settings `teachdash.import.max-blocks` (30), `max-calls-per-page` (31) and
  `layout-max-output-tokens` (4000).
- Nothing is stored. The region endpoint behaves as before. No migration, no new dependency,
  no API change.

## Clarifications

Unattended run. Every point is **decided by the main agent on the engineer's delegation**;
(o) marks one taken by the orchestrator, as the easiest to undo.

Owner (2026-12-26): #438 blocks nothing; the whole-page route is built as if its comment said
`GO`. No paid provider: tests use the fake provider. Every fixture is invented.

1. R11, R12 and R13 of `content-import`, 3 requirements; no migration, no endpoint, no new
   dependency.
2. `ask`, `requireValidItem` and the prompt texts move out of `ImportExtractionService` into one
   shared component (`RegionExtractor`) used by the request path and by `PageAnalyser`. The
   endpoint does not change its behaviour and its tests stay as they are. Access checks,
   permits and their order stay in the request service.
3. The analyser takes no `ExtractionPermits`: a full semaphore would look like
   `LLM_UNAVAILABLE` and stop the page.
4. Reading order groups rows, not a pairwise comparator: sort by centre y; a row takes the
   blocks whose centre is within half the first block's height; a row is sorted by x.
   Two-column pages may interleave: a known limit.
5. Overlap is greedy by area descending, ties by answer order, compared with kept blocks only.
   A block over 90% of the page next to 2 or more other blocks is dropped first.
6. With more than `max-blocks` entries the first 30 of the answer are kept, cut before the
   quadratic step. A valid answer with no usable block, or all dropped, is `LAYOUT_INVALID`.
7. When `max-calls-per-page` is reached the remaining blocks are `failed` with the new block
   code `CALL_LIMIT`, with no `stoppedBy`.
8. A layout call ending in `LLM_TIMEOUT` or `LLM_PROVIDER_ERROR` keeps `LAYOUT_INVALID` and
   also carries the cause code, so that #443 can tell a passing outage from a page the model
   cannot read. An unusable answer has no cause.
9. `LlmBadAnswerException`: the layout gives `LAYOUT_INVALID`, a block `EXTRACTION_INVALID`.
   `PAGE_UNREADABLE` and not-found from the crop go through to the caller.
10. Numbers: NaN, Infinity (`1e999`), negative and zero sizes are rejected; a rectangle is
    clamped to the page and then dropped under 32 px, with the same rounding as the cropper.
    The answer is parsed with the constraints of the extraction answer parser, which also
    refuses repeated JSON keys. An unknown type string is never logged.
11. New settings: `max-blocks` (30), `max-calls-per-page` (31) and a layout output token limit,
    each with a validated range (`max-blocks` at most 50, #443 relies on it).
12. The issue's "never decoded at full size" is not true for pages of 2000 to 4000 px in the
    existing crop helper: design.md says what the helper does; it is not changed.
13. A page of an import that is not `ready` is refused (`IMPORT_NOT_READY`); an import of
    another teacher is not found. The model never gets answers or data of students.
14. No database transaction is open during a provider call; a quota or limit exception must not
    mark a caller's transaction rollback-only.
15. (o) `analyse` takes a callback (`Runnable`) and runs it after every logical call that went
    to the provider, successful or failed, because #443 has to extend its job lease then (a
    page can take over an hour, the lease is 5 minutes). Its exception reaches the caller
    unchanged and ends the analysis. The imports domain does not depend on jobs.
16. (o) The layout is asked again for an answer of a wrong shape (no JSON object, no `blocks`
    array) and for a non-empty `blocks` list with no usable rectangle (for example pixels in
    place of fractions). An empty list is accepted, not asked again, and gives
    `LAYOUT_INVALID`. One bad entry among good ones is dropped, not the whole answer.
17. (o) "Over 90% next to 2 or more other blocks" counts only other usable blocks that are not
    over 90% themselves. Over 90% is by area after clamping; exactly 90% stays. Overlap drops
    at strictly more than 50% of the smaller area.
18. (o) Blocks of an unknown type always have `UNKNOWN_TYPE`, also after a stop or the call
    bound, and use no call. They take part in the overlap and order rules. A missing or
    non-string `type` counts as unknown.
19. (o) A page with a side under 32 px gives `LAYOUT_INVALID` with no provider call (the crop
    helper would answer a 400 that means nothing in a job).
20. (o) `index` is the position in reading order from 0; blocks are extracted one after the
    other in that order.
21. (o) The bound counts logical calls. The LLM client may send a rejected answer's request
    once more, so 31 calls are up to 62 HTTP requests.
22. (o) `ItemExtractor` gets a default method for one line that says how the type looks on a
    page (`layoutHint`, default empty), used only by the layout prompt, because the codes alone
    (`gap-fill`, `gap-fill-word-box`, `dropdown`) are ambiguous. The type list comes from the
    registry, so a new type needs no change in the analyser.
23. (o) `toString` of the result and of a block shows no payload. An unexpected exception
    leaves the analyser with its class name and trace only, as in the request path. The
    analyser does not check that the teacher is active: a job does (`MeteredLlmClient`
    javadoc), so #443 does.
24. Areas, overlap, the 90% rule and centres are computed on the rounded pixel rectangles of the
    page, in whole numbers, so exactly 50% and 90% are exact. The result still carries the
    clamped rectangle in fractions.
25. An entry whose `width` or `height` is over 2 is not in fractions (pixels or percent) and is
    dropped as unusable; clamping stays for smaller overshoots.
26. #443 checks that the teacher is active before the analysis and may check it again in the
    callback; the analyser does not. It is a precondition of R13.
27. The approved test of R12-S3 gets an added assertion on the number of callback runs after a
    stop at a block call (2 in each of the three analyses), because no test failed when the
    callback ran after a stop code. Nothing is weakened; the scenario text stays as it is.

Where the clarifications differ from the text of #549 (they win):

- Point 8: the result of a timed out or failed layout call also has `causeCode`.
- Point 12: a page of 2000 to 4000 px is decoded at full size.
- Point 17: which blocks make a page-sized block dropped (the issue has no such rule).
- Point 19: a page under 32 px is `LAYOUT_INVALID` without a layout call.
- Point 7: `CALL_LIMIT`, a block code the issue does not name.

## Research

One angle, decided by the main agent on the engineer's delegation
(`.agents/reports/import-page-analyse/researcher-1.md`, written before #441 and #548 merged and
checked again against the code): buildable with no migration; the extraction call can be shared
once it leaves the request service; the issue left open the order rule, overlap ties and chains,
the page-sized block, the over-limit and empty answers and the code for blocks over the call
bound (points 4 to 7).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `content-import`: R11, R12 and R13 added. No existing requirement changes. The Purpose is
  updated at archive.

## Out of scope

Saving anything, jobs, endpoints and image fallback (#443), any frontend, measuring how well a
real model finds blocks (#438), column detection, parallel calls for one page, a change of any
token limit or of the crop helper's decoding.

## Impact

- `backend/`: `imports.domain.extract` (new analyser, shared region extractor and JSON reading,
  `layoutHint` on the extractors, settings), `imports.domain` (one shared pixel rounding
  function), `application.properties`.
- `docs/deployment.md`: the three settings and the cost of a page.
- Cost: up to 31 logical calls per page against the teacher's daily token limit of #420.
