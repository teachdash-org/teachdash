# Proposal: import-page-draft (#443)

## Why

The backend can find and extract the exercises of a whole page (#549) but saves nothing. A
teacher who converts a textbook needs the chosen pages saved into a lesson as parts and items,
with progress, without doing it rectangle by rectangle.

## What Changes

- `POST /api/teacher/imports/{importId}/draft` `{courseId, lessonId, pages}` answers 202 with
  `{draftId}`; `GET .../drafts/{draftId}`, `GET .../drafts` and `DELETE .../drafts/{draftId}`.
- The list entries carry `courseId` beside `lessonId`, `draftId`, `status` and `createdAt`.
- One job per page (`import.draft`, 1 running per teacher, 2 in all) analyses the page and saves
  it in one transaction as a new part "Page N"; a failed block becomes an image item.
- New codes `PAGE_ALREADY_DRAFTED`, `DRAFT_RUNNING`, `LESSON_FULL`, `LIBRARY_FULL`,
  `IMPORT_DRAFT_FAILED`, `LESSON_DELETED`, `TEACHER_INACTIVE`.
- New tables `import_drafts` and `import_draft_pages` (migration V52). No new dependency.

## Clarifications

Unattended run; the engineer delegated the questions. The owner decided on 2026-12-26 that
**#438 blocks nothing**: the whole-page route is built as if its comment said `GO`. No paid
provider: tests use the fake provider. Every fixture is invented.

M: the main agent's decisions.

- M1: R14 to R16, migration V52, no dependency, one PR in slices (saver; tables and endpoints;
  job). (decided by the main agent on the engineer's delegation)
- M2: one job per page that enqueues the next; 1 page job per teacher, 2 workers for the type;
  the lease is extended in the analyser's callback, which also checks that the teacher is active
  and the import exists. (decided by the main agent on the engineer's delegation)
- M3: state in draft tables; for a job that ended without its handler, GET, list and POST treat
  the draft as failed. (decided by the main agent on the engineer's delegation)
- M4: an outage (layout failure with `causeCode`, or every known-type block failed with
  `LLM_TIMEOUT` or `LLM_PROVIDER_ERROR`) fails the page with that code, saves nothing, the page
  may run again and the draft goes on. `LAYOUT_INVALID` without a cause saves the whole page as
  one image item. Single failed blocks (`CALL_LIMIT` too) become image items. (decided by the
  main agent on the engineer's delegation)
- M5: a page is analysed at most twice through job retries, then fails with a code. (decided by
  the main agent on the engineer's delegation)
- M6: `stoppedBy` and `LIBRARY_FULL` never lead to doubled items. (decided by the main agent on
  the engineer's delegation)
- M7: 409 `PAGE_ALREADY_DRAFTED` under the user lock, backed by partial unique indexes; cancel
  releases pending pages. (decided by the main agent on the engineer's delegation)
- M8: cancel keeps the row; deleting the import cascades to the drafts; parts and items stay.
  (decided by the main agent on the engineer's delegation)
- M9: the checks run before the analysis of each page. (decided by the main agent on the
  engineer's delegation)
- M10: lock order user, import (for share), course, lesson, part, draft rows; a quota or limit
  exception is never caught in a joined transaction; crops are cut outside. (decided by the main
  agent on the engineer's delegation)
- M11: `alt` is null; `MEDIA_QUOTA_EXCEEDED` is shown as `LIBRARY_FULL`. (decided by the main
  agent on the engineer's delegation)
- M12: "Page N (2)" is unreachable and not specified. (decided by the main agent on the
  engineer's delegation)
- M13: the same item validator; a refused payload becomes an image item. (decided by the main
  agent on the engineer's delegation)
- M14: for the answer source no field is invented. (decided by the main agent on the engineer's
  delegation)
- M15: logs hold ids, counts and codes. (decided by the main agent on the engineer's delegation)

O: the orchestrator's choices inside them, each the easiest to undo.

- O1: at `stoppedBy` nothing of that page is saved; it and all remaining pages fail with the code
  and the draft fails. Earlier pages stay saved: this is how "a run stopped by a limit keeps what
  is saved" is read, because saved blocks on a page that may run again would double items.
  (decided by the main agent on the engineer's delegation)
- O2: at `LIBRARY_FULL` what fits is saved and the page fails with a `partId`; a page with any
  saved item is drafted (409, in `draftedPages`) and never runs again. If nothing fits, no part
  is made and the page may run again. The draft goes on. (decided by the main agent on the
  engineer's delegation)
- O3: a column "claims the page" drives the unique index on (import, page): true at POST, false
  when a page fails with nothing saved or is pending at cancel. (decided by the main agent on the
  engineer's delegation)
- O4: draft `done` means all pages were gone through, also if some failed; `failed` means stopped
  early (stop code, `LESSON_FULL`, lesson or course gone, teacher inactive, job died), and all
  remaining pages fail with the same code. (decided by the main agent on the engineer's
  delegation)
- O5: in a cancelled draft unstarted pages stay `pending` and are released; a page whose job
  crashes after the cancel is not analysed again, goes back to `pending` and is released. DELETE
  is 204, also repeated or on an ended draft, with no change. (decided by the main agent on the
  engineer's delegation)
- O6: the draft holds the id of its current job; the page transaction enqueues the next job and
  stores its id. An active draft, or a cancelled one with a running page, whose job is failed or
  missing is dead. (decided by the main agent on the engineer's delegation)
- O7: lesson, course and part ids are kept as plain ids after a delete; drafted pages stay
  drafted when the lesson is deleted. (decided by the main agent on the engineer's delegation)
- O8: the outage rule ignores blocks never sent (`UNKNOWN_TYPE`, `CALL_LIMIT`); the code is that
  of the first sent block. (decided by the main agent on the engineer's delegation)

P: after the code check on main `4ec4f8f2f`; where they differ from O5 or O6, P wins.

- P1: a draft is dead when its current job is not `queued` or `running` (the test of
  `processingWithoutLiveJob`). GET, list
  and POST first settle such drafts of the import, POST also the one of the target lesson (P15),
  all scoped by the teacher (a cheap read; only when one is found a short transaction: user lock,
  imports for share in id order, draft rows, test repeated). An active draft becomes `failed`, every unfinished page `failed` with
  `IMPORT_DRAFT_FAILED` and released. A cancelled draft's running page goes back to `pending`,
  released. No scheduled repair. An expired last attempt counts as live until a worker's claim
  ends it, about a poll later. (decided by the main agent on the engineer's delegation)
- P2: a page is tried at most twice, checked in the handler by the job's attempt number: a third
  attempt makes no provider call and ends the page `failed` `IMPORT_DRAFT_FAILED`, nothing saved,
  may run again; the draft goes on. A crash, a lost lease and an unexpected exception each count
  as one. (decided by the main agent on the engineer's delegation)
- P3: fence: the draft holds job id and attempt of its current run. Page
  start stores them; page transactions and callback check them, and also that the run's page is
  `running` and the draft not `done` or `failed`; the release of a cancelled draft's page clears
  the attempt. So a run that is stale after a settle, a third-attempt fail or such a release
  saves nothing and stops at its next callback; a cancel alone lets the running page finish. The
  callback is one query (these checks and teacher active), then `extendLease`. (decided by the main agent on the engineer's delegation)
- P4: a page with a side under 32 px cannot be cropped: it ends `failed` `LAYOUT_INVALID`,
  nothing saved, no provider call; the draft goes on. (decided by the main agent on the
  engineer's delegation)
- P5: codes `LESSON_FULL`, `LIBRARY_FULL`, `IMPORT_DRAFT_FAILED`, `LESSON_DELETED` (lesson or
  course gone), `TEACHER_INACTIVE`; `PAGE_UNREADABLE` also when the page's stored bytes are
  missing and the import is still there. Other codes as they come from the analysis. (decided by
  the main agent on the engineer's delegation)
- P6: the draft is `queued` until the first page starts. Pages run and are answered in ascending
  number, whatever the body order. The counts are exclusive: `saved` items with extracted
  content, `asImage` image items, `failed` blocks not saved; all 0 when nothing of the page is
  saved. (decided by the main agent on the engineer's delegation)
- P7: POST order: session, role, CSRF; body (400 with paths; a duplicate at its second place);
  import 404; 409 `IMPORT_NOT_READY`; page past the end 400 `pages[i]`; course or lesson foreign,
  unknown or not matching 404; `DRAFT_RUNNING` before `PAGE_ALREADY_DRAFTED` (a double click gets
  `DRAFT_RUNNING`). A refusal creates nothing. Unknown fields are ignored. A full lesson is not
  refused by POST: its pages end `LESSON_FULL`. (decided by the main agent on the engineer's
  delegation)
- P8: `draftedPages` is exactly the pages a POST would refuse with `PAGE_ALREADY_DRAFTED`,
  ascending. (decided by the main agent on the engineer's delegation)
- P9: `LESSON_FULL` found before the analysis (no provider call) or in the page transaction:
  nothing saved, draft failed, all remaining pages the same code, released. (decided by the main
  agent on the engineer's delegation)
- P10: at `LIBRARY_FULL` blocks are saved in order, each image if it still fits. (decided by the
  main agent on the engineer's delegation)
- P11: items have no field for the answer source; it is not stored and not returned. (decided by
  the main agent on the engineer's delegation)
- P12: a validator refusal is practically unreachable (the extractor uses the same validator); it
  is tested with a mocked `PageAnalyser`. (decided by the main agent on the engineer's
  delegation)
- P13: a deleted import (by its owner or by retention) takes the draft rows by cascade; the
  running page stops at its next callback or writes nothing; the job ends done; GET is 404.
  (decided by the main agent on the engineer's delegation)
- P14: teacher deactivated, seen before a page or in the callback: the draft fails
  `TEACHER_INACTIVE` for the unfinished pages, released, nothing of the running page saved.
  (decided by the main agent on the engineer's delegation)

- P15: POST also settles the dead draft of the target lesson, of any import of the teacher, so a
  dead draft of another import never blocks the lesson; settle runs after body validation.
  (decided by the main agent on the engineer's delegation)
- P16: the INFO line of a page names its values `draft`, `import`, `page`, `outcome`, `saved`,
  `asImage` and `failed` (design D-12). (decided by the main agent on the engineer's delegation)
- P17: a teacher deactivated between the session check and the POST transaction gets 401
  `UNAUTHENTICATED` and no draft, as in the other writes of a lesson. (decided by the main agent
  on the engineer's delegation)
- P18: tests added after the tests gate, no existing test changed: one for each lock of design
  D-5, one for each unique index, the run checks of the page start, an import, lesson or teacher
  that goes at each step, the callback of the crops, settle's skip of a draft whose import it did
  not lock, and the log lines of the job and of settle. They are no scenarios.
  (decided by the main agent on the engineer's delegation)
- P19: an unexpected exception of a run goes to `jobs` without its message; one WARN line names
  the draft id and the exception class. (decided by the main agent on the engineer's delegation)

On the spec critic's questions.

- Q1: may image items of failed blocks show printed answers to students? They stay visible like
  every other item, because the issue says a student for whom the lesson is open sees the parts
  as they are saved. The alternative is `teacherOnly`; undo is one argument in the saver.
  (decided by the main agent on the engineer's delegation)
- Q2: may a page be drafted again once its part or lesson is deleted? No: it stays drafted,
  because the issue refuses "a page already drafted into any lesson". Ways out: region mode, or
  uploading the page again. Undo: release the claim when the part is gone. (decided by the main
  agent on the engineer's delegation)

## Research

Two angles, decided by the main agent on the engineer's delegation.

- The services, jobs and races the issue relies on
  (`.agents/reports/import-page-draft/researcher-1.md`): buildable on the existing services; a
  job per page avoids a long job; limits and quota must be checked before the call, not caught;
  the import delete takes no user lock, which fixes the lock order.
- A check of the code on main `4ec4f8f2f` (researcher 2, results in P1 to P14): `jobs` has no
  failure callback and no per-type attempt limit, so the handler and the reading endpoints cover
  both.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `content-import`: R14, R15 and R16 added. No existing requirement changes. The Purpose is
  updated at archive.

## Out of scope

Any frontend (#503 translates the codes and shows progress), e2e, the answer source, a "Page N
(2)" overflow part, a scheduled repair of dead drafts, a link between a copied lesson and a
draft, a live event for a saved part, any change of `jobs`, of the page analysis or of the item
and media limits, and measuring the analysis on real pages (#438).

## Impact

- `backend/`: `imports` (endpoints, draft service, page saver, job handler, repository),
  `application.properties`, `V52__import_drafts.sql`.
- `docs/deployment.md`: the two job limits.
- Cost: up to 31 logical provider calls per page, 40 pages per draft, against the teacher's daily
  token limit; a page tried twice can spend them twice.
