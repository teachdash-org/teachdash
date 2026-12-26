# Spec Delta

## ADDED Requirements

### Requirement: R14 A teacher drafts pages of an import into a lesson and reads the progress
`POST /api/teacher/imports/{importId}/draft` `{courseId, lessonId, pages}` (teacher, CSRF) SHALL queue 1-40 distinct pages of the teacher's ready import for their lesson: 202 `{draftId}`. `GET .../drafts[/{draftId}]` SHALL read only that import's drafts. A page waiting or running in an uncancelled draft, running in a cancelled one, or with saved items, in any lesson, SHALL be 409 `PAGE_ALREADY_DRAFTED`; a lesson's second queued or running draft 409 `DRAFT_RUNNING`. A refusal creates nothing.

#### Scenario: content-import/R14-S1 A draft is queued, runs and reports each page
- **GIVEN** teacher A with a ready two-page import and an empty lesson of a course, each page scripted to one `theory` block with a valid answer
- **WHEN** A posts `pages` [2, 1] with an unknown extra field, reads the draft before any job runs, and reads it again after the jobs ran
- **THEN** the post is 202 with only `draftId`; the first read is `{status: "queued", pages}` with the pages 1 and 2 in that order, each `pending` with `partId` null, `items` `{saved: 0, asImage: 0, failed: 0}`, `imageItemIds` [] and `failureCode` null; the second is `done`, each page `done` with the id of its own part, `items` `{saved: 1, asImage: 0, failed: 0}`, `imageItemIds` [] and `failureCode` null

#### Scenario: content-import/R14-S2 A bad body is refused with the field paths
- **GIVEN** teacher A with a ready import, a course and a lesson
- **WHEN** A posts, one at a time: no `courseId`; `lessonId` "abc"; no `pages`; `pages` as a string; `pages` []; 41 page numbers; [1, 0]; [-1]; [1, "2"]; [1, 1.5]; [2, 1, 2]; and an import id of no import together with no `lessonId`
- **THEN** each is 400 `VALIDATION_FAILED` naming `courseId`, `lessonId`, `pages`, `pages`, `pages`, `pages`, `pages[1]`, `pages[0]`, `pages[1]`, `pages[1]`, `pages[2]` and `lessonId` respectively; no draft and no job exists

#### Scenario: content-import/R14-S3 Another teacher's data and an import that cannot be drafted are refused
- **GIVEN** teacher A with a ready one-page import, a `processing` PDF import, two courses and a lesson in each, and teacher B with a ready import, a course and a lesson
- **WHEN** A posts with B's import; with B's course and lesson; with A's course and B's lesson; with A's first course and the lesson of A's second; with an unknown course id, an unknown lesson id and an unknown import id; with the `processing` import; and with `pages` [1, 2] of the one-page import
- **THEN** the `processing` import is 409 `IMPORT_NOT_READY`, the last is 400 `VALIDATION_FAILED` naming `pages[1]`, all others are 404 `NOT_FOUND`; no draft, job, part or provider request exists

#### Scenario: content-import/R14-S4 A draft is read and cancelled only through its own teacher and import
- **GIVEN** teacher A with two ready imports and a queued draft of the first, and teacher B
- **WHEN** B reads that draft, lists that import's drafts and deletes the draft; A reads and deletes the draft under the second import, lists the second import, and reads the draft id "abc" and an unknown one
- **THEN** A's list of the second import is 200 with `drafts` [] and `draftedPages` []; every other request is 404 `NOT_FOUND`; the draft is still `queued`

#### Scenario: content-import/R14-S5 Only an active teacher with a CSRF token reaches drafts
- **GIVEN** a queued draft of teacher A, a logged-in admin, a logged-in student, a client with a CSRF cookie and no session, teacher A later deactivated, and teacher B without a CSRF token
- **WHEN** each of the first four posts a draft, reads and lists the draft and deletes it, and B posts and deletes without the token
- **THEN** the admin and the student get 403 `FORBIDDEN`, the client and the deactivated teacher 401 `UNAUTHENTICATED`, B 403 `CSRF_INVALID`; no draft is added or changed

#### Scenario: content-import/R14-S6 A lesson has one queued or running draft, also against a double click
- **GIVEN** teacher A with a ready two-page import and two lessons
- **WHEN** A sends the same post of page 1 into the first lesson twice in parallel, then posts page 1 into the first lesson again, then page 2 into the first lesson, then page 2 into the second
- **THEN** of the parallel posts one is 202 and the other 409 `DRAFT_RUNNING`, with exactly one draft and one job; the next two are 409 `DRAFT_RUNNING` (also for the drafted page 1); the last is 202

#### Scenario: content-import/R14-S7 A claimed page is refused and an unclaimed one runs again
- **GIVEN** teacher A with a ready five-page import, drafts, the unfinished ones with a live job, in which page 1 is `done`, page 2 `running`, page 3 `pending`, page 4 `failed` with `LIBRARY_FULL` and saved items, and page 5 `failed` with `LLM_TIMEOUT` and nothing saved, and a lesson without a queued or running draft
- **WHEN** A posts into that lesson each of the pages 1 to 4 with page 5, and then page 5 alone
- **THEN** each of the first four is 409 `PAGE_ALREADY_DRAFTED` and adds no draft or job, page 5 included; the last is 202

#### Scenario: content-import/R14-S8 One page cannot be queued for two lessons at once
- **GIVEN** teacher A with a ready import and two lessons
- **WHEN** A posts page 1 into both lessons in parallel
- **THEN** one post is 202 and the other 409 `PAGE_ALREADY_DRAFTED`; there is exactly one draft and one job

#### Scenario: content-import/R14-S9 The list shows the drafts newest first and the drafted pages
- **GIVEN** teacher A with a ready four-page import and, one hour apart, a `done` draft of page 3, a `failed` draft of page 4 with nothing saved and a `queued` draft of pages 2 and 1
- **WHEN** A lists the drafts of the import
- **THEN** `drafts` holds the three, newest first, each with exactly `draftId`, `courseId`, `lessonId`, `status` and `createdAt`, and `draftedPages` is [1, 2, 3]

#### Scenario: content-import/R14-S10 A page stays drafted after its part or lesson is deleted
- **GIVEN** a `done` draft of page 1 into one lesson and of page 2 into another
- **WHEN** teacher A deletes the part of page 1 and the lesson of page 2, then reads both drafts and the list, and posts page 1 and page 2 into a third lesson
- **THEN** both drafts are still `done` with their `partId`, the list names both and `draftedPages` [1, 2], and both posts are 409 `PAGE_ALREADY_DRAFTED`

### Requirement: R15 A drafted page is saved as a new part of the lesson
Each page SHALL be analysed (R11-R13), pages in ascending order, then saved in one transaction as one new part "Page N" at the end of the lesson, its blocks in reading order as items; a failed or refused block SHALL become an image item of its rectangle, visible like any item. A provider outage or stop code SHALL save nothing of the page. The part and media limits SHALL never be passed. Logs, exceptions and job rows SHALL hold no content.

#### Scenario: content-import/R15-S1 Pages become parts after the existing ones, with items in reading order
- **GIVEN** teacher A with an "en" course, a lesson with the part "Warm-up", and a two-page import whose page 1 is scripted to a `theory` and a `gap-fill` block and page 2 to a `true-false` block, all about an invented bakery
- **WHEN** A drafts the pages [2, 1] and the jobs run
- **THEN** the lesson's parts are "Warm-up", "Page 1", "Page 2" in that order; "Page 1" holds the theory and then the gap fill, "Page 2" the true or false exercise, each with the extracted payload, no title and visible to students; "Warm-up" is unchanged

#### Scenario: content-import/R15-S2 Russian content is saved unchanged
- **GIVEN** teacher A with a course of instruction "ru", a lesson and a page scripted to a `theory` and a `matching` block with invented Russian text
- **WHEN** A drafts the page
- **THEN** the part "Page 1" holds both items with the Cyrillic text exactly as extracted

#### Scenario: content-import/R15-S3 Every failed block becomes an image item of its rectangle
- **GIVEN** `teachdash.import.max-calls-per-page` 7 and a page whose blocks end, in reading order, as: extracted, `NOTHING_RECOGNISED`, `NOT_THIS_TYPE`, `EXTRACTION_INVALID`, `LLM_TIMEOUT`, `LLM_PROVIDER_ERROR`, `UNKNOWN_TYPE` and `CALL_LIMIT`
- **WHEN** teacher A drafts the page
- **THEN** the part holds the extracted item and then seven `image` items in block order, each with a JPEG library file of A of that rectangle, linked to the item, with no `alt` and no `caption`, and each visible to students like every other item (not teacher-only); the page is `done` with `items` `{saved: 1, asImage: 7, failed: 0}` and `imageItemIds` the seven ids in order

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
- **WHEN** the student reads the lesson, the call is released, the jobs finish and the student reads it again
- **THEN** the first read does not have "Page 1" and the second has it with its items; the live session is still running with the same stored state

#### Scenario: content-import/R15-S15 Logs, exceptions and job rows hold no content
- **GIVEN** marked strings in the course title, the lesson title, the block answers and the message of an unexpected exception raised while a page is saved, the log output being captured
- **WHEN** a draft runs through that failure, its retry, an image fallback and a stop code
- **THEN** no log line, job payload, progress or last error holds a marked string or image bytes; one INFO line per finished page names the draft id, import id, page, outcome and the three counts

### Requirement: R16 A draft runs page by page as jobs that survive failures and can be cancelled
Each page SHALL run in its own job (1 running per teacher, 2 in all) that saves the page and queues the next in one transaction. A page SHALL be tried at most twice and saved at most once. `DELETE .../drafts/{draftId}` (teacher, CSRF) SHALL answer 204, start no further page and keep what is saved. A draft whose job is over SHALL end. A deleted import SHALL take its drafts; a deleted lesson or an inactive teacher SHALL stop saving.

#### Scenario: content-import/R16-S1 A commit that fails leaves nothing and the page is redone once
- **GIVEN** a two-page draft whose page 1 has an extracted and a failed block, and queuing the next job fails once while page 1 is saved
- **WHEN** the job runs, and runs again after the retry delay
- **THEN** after the first run there is no part, item, media file row or job for page 2, only the crop's bytes in the media storage; after the second the lesson has one "Page 1" with two items and then "Page 2", one job for each page

#### Scenario: content-import/R16-S2 One page job per teacher and two in all run at once
- **GIVEN** drafts posted one minute apart: two of teacher A (two lessons), one of teacher B and one of teacher C, and a held provider
- **WHEN** a worker claims the due jobs and reaches the first provider call
- **THEN** exactly two draft jobs are `running`, one of A and one of B; the others are `queued`

#### Scenario: content-import/R16-S3 A long page keeps its job
- **GIVEN** a page of two blocks, the clock moving 4 minutes during the layout call and during the first block call, and the second block call held
- **WHEN** a second worker runs the due jobs, then the call is released
- **THEN** the second worker makes no provider request; the job has 1 attempt and the lesson one "Page 1"

#### Scenario: content-import/R16-S4 A page is not analysed a third time
- **GIVEN** a two-page draft whose page 1 job was claimed twice and lost its lease both times, with nothing saved
- **WHEN** the jobs run
- **THEN** no provider request is made for page 1, which is `failed` with `IMPORT_DRAFT_FAILED` and can be drafted again; page 2 is `done` and the draft `done`

#### Scenario: content-import/R16-S5 A run that was taken over saves nothing
- **GIVEN** a run of a one-page draft held in a provider call, its lease expired
- **WHEN** a second worker runs the page to the end, and the first call is then released
- **THEN** the lesson has exactly one "Page 1" with the items of the second run; the first run makes no further provider request and changes nothing in the draft

#### Scenario: content-import/R16-S6 A draft whose job is over is ended by its teacher's read or post
- **GIVEN** four running three-page drafts of teacher A, of four imports into four lessons, each with page 1 `done`, page 2 unfinished and page 3 `pending`: the job row of the second is deleted and the jobs of the others are `failed`; A has a fifth ready import; teacher B
- **WHEN** B reads the first draft and lists its import; then A reads the first draft, lists the drafts of the second import, posts page 2 of the third import into the third draft's lesson, and posts a page of the fifth import into the fourth draft's lesson
- **THEN** B gets 404 `NOT_FOUND` twice and no draft has changed; the first two show `failed`, with pages 2 and 3 `failed` with `IMPORT_DRAFT_FAILED` and not in `draftedPages`; both posts are 202 and the old drafts of the third and fourth are `failed` in the same way; page 1 stays `done` in all four

#### Scenario: content-import/R16-S7 Cancelling a waiting draft releases its pages
- **GIVEN** a queued two-page draft, a running draft with page 1 `done` and the job of page 2 still queued, and a `done` draft
- **WHEN** teacher A deletes each twice and the jobs run
- **THEN** every response is 204; the first two are `cancelled` with their unstarted pages `pending` and not in `draftedPages`, page 1 still `done`; the third is unchanged; no provider request and no part follows; the released pages can be drafted again

#### Scenario: content-import/R16-S8 Cancelling during a page lets that page finish
- **GIVEN** a two-page draft whose page 1 provider call is held
- **WHEN** teacher A reads the draft, deletes it and the call is released
- **THEN** the read shows the draft and page 1 `running`; in the end page 1 is `done` with its part, page 2 stays `pending`, the draft stays `cancelled`, no job for page 2 exists and `draftedPages` is [1]

#### Scenario: content-import/R16-S9 After a cancel the lesson is free but the running page is not
- **GIVEN** a two-page draft whose page 1 provider call is held, then cancelled
- **WHEN** teacher A posts page 1 and then page 2 into the same lesson
- **THEN** the first post is 409 `PAGE_ALREADY_DRAFTED` and the second 202; after the call is released and the jobs ran the lesson has "Page 1" and then "Page 2"

#### Scenario: content-import/R16-S10 A cancelled page whose run died is not run again
- **GIVEN** two cancelled drafts with page 1 `running`: the job of one is due again after an expired lease, the job of the other is `failed`
- **WHEN** the jobs run and teacher A reads the second draft
- **THEN** no provider request is made; both pages are `pending` and not in `draftedPages`, both drafts stay `cancelled`, and both pages can be drafted again

#### Scenario: content-import/R16-S11 A deleted or expired import ends its draft without saving
- **GIVEN** imports of teachers A and B, each with a two-page draft held in a provider call by its own worker
- **WHEN** A deletes their import, the retention run then removes B's, and the calls are released
- **THEN** reading either draft is 404 `NOT_FOUND`; neither lesson has a new part, no further provider request is made, and no draft job ends `failed` or is retried

#### Scenario: content-import/R16-S12 A lesson that is gone or not the teacher's ends the draft
- **GIVEN** five two-page drafts of teacher A: the lesson of the first and the course of the second are deleted before their job runs; the lesson of the third and the course of the fourth are deleted while page 1 is held in a provider call; the row of the fifth names a course and lesson of teacher B
- **WHEN** the jobs run
- **THEN** every draft is `failed` with both pages `failed` with `LESSON_DELETED`, nothing is saved, B's lesson is unchanged, and the first, second and fifth cause no provider request; their pages can be drafted again

#### Scenario: content-import/R16-S13 A deactivated teacher's draft stops
- **GIVEN** a two-page draft of teacher A not yet started, and one of teacher B held in the layout call of page 1
- **WHEN** both teachers are deactivated, the call is released and the jobs run
- **THEN** both drafts are stored as `failed` with both pages `failed` with `TEACHER_INACTIVE` and released; nothing is saved; no further provider request is made

#### Scenario: content-import/R16-S14 A cancelled page that was taken over is not saved by the old run
- **GIVEN** a two-page draft whose page 1 run is held in a provider call, then cancelled, and the lease of that run expired
- **WHEN** a second worker runs the due jobs, then the held call is released
- **THEN** neither run makes a further provider request; no part, item or media file row is made; page 1 is `pending`, not in `draftedPages` and can be drafted again; the draft stays `cancelled`

#### Scenario: content-import/R16-S15 A run whose page was already ended saves nothing
- **GIVEN** one-page drafts of teachers A and B, each held in a provider call by a run whose lease expired: A's held run is the second attempt of its job, and B's job is then `failed`
- **WHEN** a further worker runs the due jobs, B reads B's draft, and the held calls are released
- **THEN** both pages are `failed` with `IMPORT_DRAFT_FAILED`, A's draft is `done` and B's `failed`; neither lesson has a new part and no further provider request is made

#### Scenario: content-import/R16-S16 A cancelled page that fails leaves the draft cancelled
- **GIVEN** two-page drafts of teachers A and B, each held in the layout call of page 1 and then cancelled
- **WHEN** A's call is refused with `LLM_LIMIT_REACHED`, B's lesson is deleted and B's call is released
- **THEN** both drafts stay `cancelled`; A's page 1 is `failed` with `LLM_LIMIT_REACHED` and B's with `LESSON_DELETED`; both pages 2 stay `pending`; no job for a page 2 exists, `draftedPages` is [] and nothing is saved
