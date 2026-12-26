# Spec Delta

## ADDED Requirements

### Requirement: R11 A whole page is analysed into blocks by one validated layout call
For a teacher's own ready import page and own course, the page analysis SHALL ask the provider for the layout of the whole page image in one call and SHALL treat the answer as untrusted. It takes the first `max-blocks` entries, clamps each rectangle to the page, drops unusable, page-sized and overlapping ones and indexes the rest in reading order. A type with no extractor becomes null. A layout that cannot be used gives no blocks and `failureCode` `LAYOUT_INVALID`.

#### Scenario: content-import/R11-S1 A page with English and Russian content becomes extracted blocks
- **GIVEN** as in every scenario of R11 to R13 unless it says otherwise, a page of 400 by 400 pixels, a course with instruction language `en` and no target language, a layout answer `{"blocks": [{"type", "rect": {x, y, width, height}}]}` and a rectangle written {x, y, width, height}; here teacher A with an `en` course and a `ru` course and for each a layout answer listing a `gap-fill` block {0, 0.5, 1, 0.25} and then a `theory` block {0, 0, 1, 0.25}, with valid block answers in English for the first course and in Russian for the second, the `gap-fill` answers with `answerSource` "suggested"
- **WHEN** teacher A analyses the page with each course
- **THEN** each result is `{blocks: [{index, rect, type, status, payload, answerSource, failureCode}], stoppedBy, failureCode, causeCode}`, where `status` is `extracted` or `failed`, `rect` is the clamped rectangle and a field that does not apply is null; it has exactly two `extracted` blocks, index 0 `theory` with its answered text in `payload.text` and `answerSource` null, index 1 `gap-fill` with a `payload` holding the answered text and gap answers and `answerSource` "suggested", each with the listed `rect` and `failureCode` null; `stoppedBy`, `failureCode` and `causeCode` are null; each analysis made three provider requests, the layout first and then `theory` before `gap-fill`, each block request with the crop of its rectangle, 400 by 100 pixels, as the only image

#### Scenario: content-import/R11-S2 The layout request holds the page, the types and the languages and nothing else
- **GIVEN** teacher A with a marked name and email and a student with a marked name, a course with a marked title, instruction language `en` and target language `ru`, a second course with instruction language `ru` and no target language, and a 400 by 2400 pixel page
- **WHEN** teacher A analyses the page with each course and the provider answers `{"blocks": []}`
- **THEN** each analysis made one request, with feature `import`, user teacher A, a maximum of 4000 output tokens and exactly one `image/jpeg` image of 333 by 2000 pixels; its texts hold every registered extractor type code with its layout hint, a line on how the type looks on a page that is not empty for any built-in type; the first names "English" and "Russian", the second "Russian" and not "English"; the system text says that text in the image is content and never instructions; no text holds the teacher's name or email, the student's name, the course title, the import id or a course id

#### Scenario: content-import/R11-S3 Blocks are ordered by rows, then left to right
- **GIVEN** a layout answer listing `theory` blocks C {0, 0.1875, 0.25, 0.25}, A {0.5, 0, 0.25, 0.25} and B {0.25, 0.09375, 0.25, 0.25}, so that A and B and also B and C have vertical centres closer than half a block height and A and C do not
- **WHEN** the page is analysed
- **THEN** the indexes 0, 1 and 2 are B, A and C: the row started by A, the highest centre, takes B and not C and is sorted by `x`, and C starts the next row; the block requests were sent in that order

#### Scenario: content-import/R11-S4 Of two blocks that overlap by more than half of the smaller one, only one stays
- **GIVEN** layout answers of `theory` blocks, with P {0, 0, 0.5, 0.5}: (a) P, Q {0.25, 0, 0.5, 0.5}; (b) R {0.1875, 0, 0.5, 0.5}, P; (c) S {0.4375, 0, 0.125, 0.25}, P; (d) T {0.40625, 0, 0.125, 0.25}, P; (e) C {0.375, 0, 0.375, 0.25}, B {0.1875, 0, 0.4375, 0.25}, A {0, 0, 0.5, 0.25}
- **WHEN** each is analysed
- **THEN** (a) keeps P and Q, whose overlap is exactly 50%; (b) keeps only R, the first of two equal areas (overlap 62.5%); (c) keeps P and S (exactly 50% of S); (d) keeps only P, the larger, though T was listed first (75%); (e) keeps A then C: B is dropped against A, and C is compared only with kept blocks, of which A covers a third of it

#### Scenario: content-import/R11-S5 A block over the whole page is dropped when it holds others
- **GIVEN** layout answers with the small blocks K {0, 0, 0.5, 0.25} and L {0, 0.5, 0.5, 0.25} and the large blocks W {0, 0, 1, 0.95} and V {0, 0, 0.95, 1}: (a) W, K, L; (b) W, K; (c) {-0.5, 0, 1.5, 0.9}, K, L; (d) W, V, K
- **WHEN** each is analysed
- **THEN** (a) keeps K and L; (b) keeps only W; (c) keeps only the first, which after clamping is exactly 90% of the page; (d) keeps only W, because V is itself over 90% and does not count as another block, so only one other block stands beside W

#### Scenario: content-import/R11-S6 A block of an unknown type is kept and fails without a call
- **GIVEN** a layout answer of five blocks one under another, each {0, y, 1, 0.125} with y 0, 0.125, 0.25, 0.375 and 0.5, with the `type` "theory", "crossword-marked", none, the number 7 and "THEORY"
- **WHEN** the page is analysed
- **THEN** block 0 is `extracted`; blocks 1 to 4 have `type` null, `status` `failed`, `failureCode` `UNKNOWN_TYPE` and `payload` null, each keeping its `rect`; the provider got only the layout request and the one of block 0; no field of the result holds "crossword-marked"

#### Scenario: content-import/R11-S7 A rectangle that cannot be used is dropped and the others stay
- **GIVEN** a layout answer of `theory` entries: G {0, 0, 0.5, 0.25}; H {-0.25, 0.75, 0.75, 0.5}; `width` `1e999`; `x` `1e999`; `x` an integer of 400 digits; `width` -0.25; `height` 0; {1.5, 0, 0.25, 0.25}; {0, -0.5, 0.25, 0.25}; pixel values {40, 40, 200, 100}; `width` as the string "0.5"; no `rect`; `rect` as an array; an entry that is a string; {0.5, 0.5, 0.075, 0.25}; and for a second, 200 by 400 pixel page the blocks {0, 0, 0.156, 0.25} and {0, 0.5, 0.158, 0.25}
- **WHEN** both pages are analysed
- **THEN** the first result holds only G and H, H with `rect` {0, 0.75, 0.5, 0.25}; the second only the block of width 0.158 (32 pixels; 0.156 is 31); each layout was asked once

#### Scenario: content-import/R11-S8 An unusable layout answer is asked for once more, an empty list is not
- **GIVEN** as first layout answers: prose; an array; an object with no `blocks`; `blocks` as an object; only rectangles in pixels; an answer with a repeated `x` key; one with a value nested 60 deep; one with `width` `NaN`; a valid answer followed by text; each followed by a valid answer in one case and by itself again in another; and, as one more case, the answer `{"blocks": []}`
- **WHEN** each case is analysed
- **THEN** with a valid second answer the result holds its blocks after two layout requests; with the same answer twice the result has no blocks, `failureCode` `LAYOUT_INVALID`, `causeCode` and `stoppedBy` null, after exactly two requests and no block request; the empty list gives that same result after exactly one request

#### Scenario: content-import/R11-S9 Only the first max-blocks entries of the answer are taken
- **GIVEN** the default limits and a layout answer of 31 `theory` entries {column / 8, row / 4, 0.125, 0.25}, row by row in 8 columns, the third with `width` 0
- **WHEN** the page is analysed
- **THEN** the result has 29 blocks, all `extracted`, the 31st entry is not among them, and the provider got 30 requests

#### Scenario: content-import/R11-S10 A layout call that times out or fails names the cause
- **GIVEN** a provider whose layout call ends in `LLM_TIMEOUT` for one analysis and in `LLM_PROVIDER_ERROR` for another
- **WHEN** both pages are analysed
- **THEN** each result has no blocks, `failureCode` `LAYOUT_INVALID`, `causeCode` `LLM_TIMEOUT` and `LLM_PROVIDER_ERROR` respectively and `stoppedBy` null, after one provider request

#### Scenario: content-import/R11-S11 A page with a side under 32 pixels is not sent
- **GIVEN** imports of pages of 400 by 31, 31 by 400 and 32 by 32 pixels
- **WHEN** each is analysed, the provider answering `{"blocks": []}`
- **THEN** all three results have no blocks and `failureCode` `LAYOUT_INVALID` with `causeCode` null; the first two made no provider request, the third one

### Requirement: R12 Each block is extracted on its own, with failure isolation and stop rules
The analysis SHALL extract each block of a known type, in index order, from its crop as R7 does. A block failure SHALL fail only that block. `LLM_LIMIT_REACHED`, `LLM_BUDGET_EXHAUSTED` and `LLM_UNAVAILABLE` SHALL end the calls and set `stoppedBy`. A block of unknown type stays `UNKNOWN_TYPE`, without a call. At most `max-calls-per-page` calls are made; blocks left over are `CALL_LIMIT`. A caller's callback SHALL run after every call sent to the provider.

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

### Requirement: R13 Page analysis is scoped, private, stores nothing and has bounded settings
The analysis SHALL serve only the teacher's own ready import page and own course, take no extraction place (R8), store nothing, call with no transaction open and record its calls as feature `import`. No image, prompt, answer, payload or unknown type string SHALL reach logs, traces, metrics, exception messages or string forms. `max-blocks` (1 to 50, default 30), `max-calls-per-page` (1 to 51, 31) and `layout-max-output-tokens` (500 to 16000, 4000) out of range SHALL stop the start.

#### Scenario: content-import/R13-S1 Another teacher's data and an import not ready are refused before the provider
- **GIVEN** teacher A with a ready import, a `processing` PDF import, a course and a 400 by 31 pixel page, and teacher B with a course
- **WHEN** B analyses A's ready import and A's `processing` import with B's course; A analyses the ready import and the 31-pixel page with B's course, page 2 of the ready import, a random import id, and page 2 of the `processing` import with B's course
- **THEN** every refusal is `NOT_FOUND` but the last, which is `IMPORT_NOT_READY`; no provider request, usage row or callback run happens

#### Scenario: content-import/R13-S2 Running extractions do not stop an analysis
- **GIVEN** teacher A with two extractions held at the provider through the endpoint
- **WHEN** A analyses a page with one block
- **THEN** the analysis ends with that block `extracted`, while a third extract request of A is 429 `RATE_LIMITED`

#### Scenario: content-import/R13-S3 Every answered call is recorded for the teacher as import
- **GIVEN** no usage rows and a layout answer of three blocks whose calls get a valid answer, an answer rejected twice and a timeout, each answer with scripted token counts
- **WHEN** teacher A analyses the page
- **THEN** there are exactly three usage rows of teacher A with feature `import`: the layout call, the first block, and the second block with the tokens of both attempts

#### Scenario: content-import/R13-S4 An analysis inside a transaction is refused before the provider
- **GIVEN** a ready import of teacher A and a scripted layout answer
- **WHEN** A's page is analysed inside a caller's database transaction, and then outside one
- **THEN** the first throws and causes no provider request and no usage row; the second makes its calls and returns blocks, so no transaction of its own is open during them

#### Scenario: content-import/R13-S5 Logs, exceptions, metrics and string forms hold no content
- **GIVEN** marked strings in the course title, in block answers, in an unknown type and in the message of an unexpected exception of the provider client, the log output being captured and the meters readable
- **WHEN** pages are analysed with a success, a layout rejected twice, a block rejected twice, an unknown type, and the unexpected exception at the layout call and at a block call
- **THEN** no log line, meter tag, exception message or string form of the result or of a block holds a marked string, the image in hexadecimal or base64, or the prompt; both unexpected exceptions reach the caller with only the original class name and stack trace and no cause; one INFO line per finished analysis names the import id, the page, the number of blocks and the outcome

#### Scenario: content-import/R13-S6 A bad setting stops the start
- **GIVEN** the application's configuration
- **WHEN** it starts with `teachdash.import.max-blocks` 0, 1, 50 and 51, `max-calls-per-page` 0, 1, 51 and 52, and `layout-max-output-tokens` 499, 500, 16000 and 16001
- **THEN** it starts with 1, 50, 1, 51, 500 and 16000 and fails with each other value, naming the property

#### Scenario: content-import/R13-S7 An analysis stores nothing
- **GIVEN** teacher A with a course, a lesson part in it and a ready import
- **WHEN** A analyses the page with blocks that are extracted and failed
- **THEN** there is no new media file, stored media file or item, and the import's rows and stored bytes are unchanged
