## MODIFIED Requirements

### Requirement: R15 A drafted page is saved as a new part of the lesson
Each page SHALL be analysed (R11-R13), pages in ascending order, then saved in one transaction as one new hidden part "Page N" at the end of the lesson, its blocks in reading order as items; a failed or refused block SHALL become an image item of its rectangle, not teacher-only. A provider outage or stop code SHALL save nothing of the page. The part and media limits SHALL never be passed. Logs, exceptions and job rows SHALL hold no content.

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

#### Scenario: content-import/R15-S14 A student sees the part once it is saved, also during a live session
- **GIVEN** a lesson open for a student, teacher A in a live session of it with a stored state, and a draft of one page whose provider call is held
- **WHEN** the student reads the lesson, the call is released, the jobs finish, the student reads it again, and after teacher A shows the part the student reads it once more
- **THEN** the first two reads do not have "Page 1" and the third has it with its items; the live session is still running with the same stored state

#### Scenario: content-import/R15-S15 Logs, exceptions and job rows hold no content
- **GIVEN** marked strings in the course title, the lesson title, the block answers and the message of an unexpected exception raised while a page is saved, the log output being captured
- **WHEN** a draft runs through that failure, its retry, an image fallback and a stop code
- **THEN** no log line, job payload, progress or last error holds a marked string or image bytes; one INFO line per finished page names the draft id, import id, page, outcome and the three counts
