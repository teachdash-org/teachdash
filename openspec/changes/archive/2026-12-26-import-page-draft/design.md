# Design: import-page-draft

## Context

See proposal.md "Why" and "Clarifications"; behaviour is in the delta of `content-import`. What
the code gives:

- `PageAnalyser.analyse(teacherId, importId, n, courseId, afterCall)` runs outside any
  transaction and does not check that the teacher is active.
- `JobQueue.enqueue` needs a transaction. A claim counts the attempt; an exception retries after
  30 s, doubling; 5 attempts for every type; lease 5 minutes; `extendLease` only logs a lost
  claim. There is no failure callback.
- `PartService.create` and `ItemService.create` lock user, course, lesson (and part) for update,
  publish no event, and `ItemService.create` does not validate: `ItemPayloadValidator.validated`
  does.
- `MediaService.storeBytes` joins an outer transaction; its bytes survive a rollback until the
  orphan sweep of media-cleanup removes them.
- `ImportService.delete` locks only the import row; the retention run locks user, then import.
- `ImportCropService.cut` stores nothing and waits on the global limit of 2 decodes.

## Goals / Non-Goals

**Goals:** a page is saved whole or not at all, at most once; every draft ends; no limit is
passed; no lock is held during a provider call or a decode.

**Non-Goals:** resuming inside a page, parallel pages of one draft, a job cancel API.

## Decisions

### D-1 Parts and package

In the `imports` feature: `api` (a controller and its records), `domain/draft` (the draft
service, the page saver, the job handler `import.draft`, the transactions) and `persistence` (the
draft repository). The page saver takes a `PageAnalysis` with the crops already cut and knows
nothing of jobs, so it is built and tested first.

### D-2 One job per page

Payload `{"draftId": ...}`; the job runs the lowest unfinished page. Concurrency key: the teacher
id. `application.properties`: `teachdash.jobs.concurrency.[import.draft]=2` and
`teachdash.jobs.concurrency-per-key.[import.draft]=1`. The transaction that ends a page enqueues
the next job, so a failed commit leaves neither.

Alternative: one job per draft. It would hold a worker thread for hours, and five restarts during
it would end the job with no handler call.

### D-3 Tables (`V52__import_drafts.sql`)

`import_drafts`:

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid | primary key |
| `teacher_id` | uuid not null | FK `users`, on delete cascade |
| `import_id` | uuid not null | FK `import_files`, on delete cascade |
| `course_id`, `lesson_id` | uuid not null | plain ids, kept after a delete |
| `status` | text not null | check `queued`, `running`, `done`, `failed`, `cancelled` |
| `job_id` | uuid not null | the current job, no FK (finished jobs are deleted) |
| `job_attempt` | integer | attempt of the current run; null until it starts and after the release of a cancelled draft's page |
| `created_at` | timestamptz not null | |

`import_draft_pages`, primary key `(draft_id, n)`:

| Column | Type | Notes |
| --- | --- | --- |
| `draft_id` | uuid not null | FK `import_drafts`, on delete cascade |
| `import_id` | uuid not null | copy for the index; goes with its draft |
| `n` | integer not null | at least 1 |
| `status` | text not null | check `pending`, `running`, `done`, `failed` |
| `claims` | boolean not null | the page may not be drafted again |
| `part_id` | uuid | plain id |
| `saved`, `as_image`, `failed` | integer not null | default 0 |
| `image_item_ids` | uuid[] not null | plain item ids, default empty |
| `failure_code` | text | set exactly when `failed` |

No media column: `item_media` holds the link. Indexes: unique `(import_id, n)` where `claims`;
unique `(lesson_id)` where `status in ('queued', 'running')`; `(import_id, created_at)` on the
drafts.

The number is the next free one: compare with `main` again before the code gate.

### D-4 States

Draft:

| From | Event | To |
| --- | --- | --- |
| - | POST | `queued` |
| `queued` | first page starts | `running` |
| `running` | last page ends, saved or failed alone | `done` |
| `queued`, `running` | stop code, `LESSON_FULL`, `LESSON_DELETED`, `TEACHER_INACTIVE`, dead job | `failed` |
| `queued`, `running` | DELETE | `cancelled` |
| `done`, `failed`, `cancelled` | DELETE | unchanged |

A `queued` or `running` draft can fail before any page started.

Page:

| From | Event | To | `claims` |
| --- | --- | --- | --- |
| - | POST | `pending` | true |
| `pending`, `running` | run starts | `running` | true |
| `running` | all blocks saved | `done` | true |
| `running` | `LIBRARY_FULL` with something saved | `failed` | true |
| `running` | failed with nothing saved | `failed` | false |
| `pending`, `running` | draft fails | `failed` | false |
| `pending` | DELETE | `pending` | false |
| `running` | DELETE | `running` | true |
| `running` | cancelled draft, run died | `pending` | false |

`draftedPages` and the POST refusal both read `claims`: a page claims while it waits or runs in a
draft that is not cancelled, while it runs in a cancelled one, and once anything of it is saved,
whatever lesson.

A running page of a cancelled draft ends as in any other draft: saved, or `failed` with its code.
This holds for every page fail (outage, stop code, `TEACHER_INACTIVE`, `LESSON_DELETED`,
`LESSON_FULL`): only the running page fails, the draft stays `cancelled`, its pending pages stay
`pending`, and no job is enqueued.

### D-5 Transactions and locks

Lock order in every one: **user row, import row (`for share`), course, lesson, part, draft
rows** (page save takes the part later, see below). A transaction that needs two imports locks their rows in id order, after the user row.
Every writer of draft rows takes the user lock first, so draft state read under it does not
change; `ImportService.delete`, which takes no user lock, waits at the import row. The user lock
also comes first because the insert of a row with a foreign key to `users` waits behind it.

| Transaction | Locks | Does |
| --- | --- | --- |
| POST | user, import, course, lesson | checks in the order of P7, `DRAFT_RUNNING`, `PAGE_ALREADY_DRAFTED`; enqueues; inserts draft and pages |
| page start | user, import, course, lesson, draft | gone import or draft, a `done` or `failed` draft, another `job_id` or `job_attempt >= attempt()`: return. Cancelled: a `running` page to `pending`, released, `job_attempt` cleared; return. Teacher inactive, course or lesson gone or not the teacher's, lesson with 20 parts: page fail. Attempt 3 or more: page fail `IMPORT_DRAFT_FAILED` for this page only. Else page and draft `running`, store `attempt()` |
| page save | user, import, course, lesson, draft, then the new part | fence; teacher, lesson and part count again; D-7; page row; next job or `done` |
| page fail | user, import, for a "not found" course and lesson, draft | fence (from page start: its checks); this page, or all unfinished ones, `failed` with the code; next job, `done` or `failed`. Cancelled draft: the running page only, no job, the status stays |
| cancel | user, import, draft | `queued` or `running`: `cancelled`, pending pages released. Else nothing |
| settle | user, imports in id order, drafts | repeats the dead test; then as in P1, clearing `job_attempt` with a cancelled draft's release |

Page save locks the draft row before the part it creates. This is safe: the part is new in that
transaction, so nobody else can hold it.

**Fence.** A run writes, and goes on calling the provider, only while its draft exists and is not
`done` or `failed`, `job_id` and `job_attempt` are the run's, and its page is `running`. Page save,
page fail and the callback check all of it. So a run that lost its lease and is still alive is
stopped after a settle, a third-attempt fail and the release of a cancelled draft's page, although
none of these stores a new attempt. A cancel alone changes none of it: the running page finishes.

The user row is locked whether the teacher is active or not; "active" is read under the lock.

The POST's unique indexes back its two checks; the user lock already serialises one teacher's
posts.

Callback (no transaction of its own beyond one query): the fence holds (so the draft and the
import exist) and the teacher is active; then `ctx.extendLease()`. `cancelled` passes, since the
running page finishes. A stale or gone draft ends the run quietly; an inactive teacher runs page
fail.

Settle runs before GET, list and POST (for POST after the body validation), in its own
transaction, so a refused POST does not roll it back. Every query of it is scoped by the calling
teacher. It takes the drafts of the request's import and, for POST, also the draft of the target
lesson, whatever its import, so a dead draft of another import never blocks the lesson.

### D-6 One run

1. Page start.
2. A page with a side under 32 px cannot be cropped. The analyser answers `LAYOUT_INVALID` with
   no call for it, so the handler checks the page size first: page fail `LAYOUT_INVALID`.
3. Analyse, outside any transaction, with the callback.
4. Decide from the result: `stoppedBy` set: page fail, all pages. `LAYOUT_INVALID` with a
   `causeCode`, or no sent block that did not fail with `LLM_TIMEOUT` or `LLM_PROVIDER_ERROR` (at
   least one sent; `UNKNOWN_TYPE` and `CALL_LIMIT` are not sent): page fail, this page, with the
   code. `LAYOUT_INVALID` without a cause: one image block of the whole page.
5. Validate the payloads of extracted blocks; a refused one becomes an image block. This is
   outside the transaction, so the caught refusal marks nothing rollback-only.
6. Cut the crops of the image blocks, outside the transaction, extending the lease after each.
7. Page save.

Exceptions of steps 3 and 6: `PAGE_UNREADABLE`: page fail with it. `NOT_FOUND`: import gone:
return; course or lesson gone: `LESSON_DELETED`; else the page bytes are missing:
`PAGE_UNREADABLE`. Anything else is left to `jobs` to retry.

### D-7 Saving, and why no limit exception is caught

`PartService.create`, `ItemService.create` and `storeBytes` join the page transaction. An
`ApiException` thrown through them marks it rollback-only, so catching a part, item or quota
refusal and going on would end in `UnexpectedRollbackException`. Therefore, under the user lock:

- the part count is checked before `PartService.create`;
- the free media space is `plans.limitsOf(teacherId).mediaQuotaBytes() -
  media.usedBytes(teacherId)`; walking the blocks in order, an image is taken when it still fits
  and counted `failed` when not. `storeBytes` is called only for taken ones;
- when no block is left to save, no part is made.

Every teacher path that adds a part or a library file takes the same user lock. A refusal that
still happens rolls the page back and the job retries.

Items: extracted blocks with their type and stored JSON, image blocks as type `image` with
`{mediaId}` only; no title, hint or attempt limit. The part title is the literal "Page N"
(decided in the issue; the teacher renames it).

### D-8 "Page N (2)" cannot happen

A page has at most `teachdash.import.max-blocks` blocks (at most 50) and a part takes
`teachdash.items.max-per-part` items (50). Lowering the latter below the former would make an
overflow reachable; such a page is refused by `ItemService.create`, is retried and ends
`IMPORT_DRAFT_FAILED`.

### D-9 Settings that could break a page

Crops are at most `extract-max-side` (2000) long, far below the image limit of the library.
Raising it could make a crop larger than `teachdash.media.image-max-bytes`: `storeBytes` then
refuses, the page rolls back and ends `IMPORT_DRAFT_FAILED`.

### D-10 API

`GET .../drafts/{draftId}`: `{status, pages: [{n, status, partId, items: {saved, asImage,
failed}, imageItemIds, failureCode}]}`, absent values as null. `GET .../drafts`: `{drafts:
[{draftId, courseId, lessonId, status, createdAt}], draftedPages}`. `courseId` is there so that the
UI can link to the lesson after a reload. Malformed ids in a path are 404; in the body
`@NotBlank @CanonicalUuid`, as for extraction. Duplicate pages are a service check with
`ApiException.fields`.

Codes #503 must translate: refusals `PAGE_ALREADY_DRAFTED`, `DRAFT_RUNNING`,
`IMPORT_NOT_READY`; page `failureCode` `LESSON_FULL`, `LIBRARY_FULL`, `IMPORT_DRAFT_FAILED`,
`LESSON_DELETED`, `TEACHER_INACTIVE`, `PAGE_UNREADABLE`, `LAYOUT_INVALID`, `LLM_TIMEOUT`,
`LLM_PROVIDER_ERROR`, `LLM_LIMIT_REACHED`, `LLM_BUDGET_EXHAUSTED`, `LLM_UNAVAILABLE`.

### D-11 Students, live sessions, copies

The part is an ordinary part, visible after the commit to a student who has the lesson open. As
when a part is added by hand, no event is published and the live session's stored state does not
change: an open page shows the part when it next reads the lesson. A copy of a lesson or course
is an ordinary copy of parts and items with no draft link.

### D-12 Constitution

- §2: one backend test per scenario; fake provider; clock and workers driven by the test.
- §3: Flyway V52; feature-first packages (D-1); authorisation in the backend.
- §4, §6: no new secret or variable; the two job properties are noted in `docs/deployment.md`.
- §5: one INFO line per page with ids, outcome and counts; no content, prompt, answer or
  exception message in logs, job rows or metrics. The line is written after the page is committed
  and holds `draft <id>`, `import <id>`, `page <n>`, `outcome OK|<code>`, `saved <n>`,
  `asImage <n>` and `failed <n>`. Pages that the settle step ends get the same line. A job run that
  ends with an unexpected exception writes one more line with the draft id and the exception's class
  name, without its message.
- §7: no new dependency.
- §8: every query carries the teacher id; import, course, lesson and draft are checked against
  it; parts, items and media are written with it.
- §9: languages come from the course (analysis); content is tested in `en` and `ru`; codes are
  translated by the UI; "Page N" is content the teacher renames, not a UI string.
- §10: no new external service; the provider is called by the backend only.

### D-13 Tests

`FakeLlmClient`, the builders of `PageAnalysisTestBase` and the workers, clock and held calls of
`ImportRenderTestBase`; `worker.runDue()` runs a whole chain. States a test cannot reach through a
run (a claimed and lost job, a `failed` or deleted job row, a queued job between pages) are
written directly. The failing enqueue of R16-S1 and the test double of R15-S13 are test
configurations. The saving scenarios R15-S1 to S4, S8, S10, S11 and S13 also have a test against
the page saver with a built analysis, written in pass 1 too.

## Risks / Trade-offs

- [Retries spend calls again] up to twice 31 calls for a page.
- Two drafts of one teacher take turns page by page.
- A page whose last attempt expired shows `running` until a worker's next claim.
- An image made for a rolled back page stays as bytes until the orphan sweep.
- The teacher cannot see which answers the model supplied.

## Migration Plan

`V52__import_drafts.sql` adds two tables and their indexes only. Rollback is a redeploy of the
previous image; the tables stay unused and queued `import.draft` jobs end `UNKNOWN_TYPE`.

## Decisions to check

### Engineer must look

- A failed block, or a whole page without a usable layout, is saved as an image that students see
  like every other item, because the issue says a student for whom the lesson is open sees the
  parts as they are saved. A crop can show printed answers. Undo: save these items
  `teacherOnly`, one argument in the saver.
- A page stays drafted after its part or lesson is deleted, because the issue refuses "a page
  already drafted into any lesson". Ways out: region mode, or uploading the page again. Undo:
  release the claim when the part is gone. The same holds for a `LIBRARY_FULL` page with
  something saved (O2).
- One job per page, not one per draft (D-2).
- `stoppedBy` saves nothing of its page, also blocks already extracted (O1).
- An outage fails the page and saves nothing instead of saving images (M4). `LLM_PROVIDER_ERROR`
  is also a refused image or a blank answer, so a page whose only sent block the provider always
  refuses fails on every run and is never saved, not even as an image. Way out: region mode.
- The answer source is dropped: items have no field for it, so the teacher does not see which
  answers the model supplied (P11).

### Routine

- No scheduled repair of dead drafts (P1).
- The list carries `courseId`, a fifth field beside the issue's four.
