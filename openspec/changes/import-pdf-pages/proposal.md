# Proposal: import-pdf-pages (#548)

## Why

A teacher can import a textbook only one photo at a time. A textbook often exists as a PDF
or a scan; milestone 07 (import of a textbook) comes first now, and #549, #443 and the import
UI (#501) build on page images.

## What Changes

- `POST /api/teacher/imports` also accepts a PDF (`%PDF-` in its first 1024 bytes, no JPEG
  or PNG signature), up to 30 MB, and answers 201 with `status` `processing`.
- A job `import.render` renders the pages into JPEG page images in a child process; the
  import ends `ready` or `failed` with a `failureCode`. The PDF bytes are then deleted.
- `GET .../imports/{id}` shows `pagesRendered` while processing and `failureCode` when failed.
- A page image of an import that is not ready is 404; crop and extraction of it are 409
  `IMPORT_NOT_READY`.
- `GET .../imports/limits` lists `application/pdf` with `maxBytes` 31457280.
- Apache PDFBox and two image codecs are added; the backend image gets JVM flags.
- Migration `V51`.

## Clarifications

"Owner" marks the engineer's own decision. Every numbered point is **decided by the main agent
on the engineer's delegation** (unattended run), each with its reason. "(o)" marks a
refinement by the orchestrator.

Owner (2026-12-26): #438 blocks nothing; this change ships the default sizes of the issue. The
dependencies #548 names (PDFBox and the two image codecs) are allowed after a licence check.
Every fixture is invented.

1. PDFBox 3.0.8, jbig2-imageio 3.0.5, jai-imageio-jpeg2000 1.4.0 with its transitive
   jai-imageio-core 1.4.0. Reason: allowed by the owner; licences and conditions are in
   design.md, with how to remove the JPEG 2000 codec alone.
2. Every encrypted PDF is refused with `PDF_ENCRYPTED`, also one that opens with no password.
   Reason: the issue says "refuses when encrypted"; an owner restriction is not ignored, and
   loosening it later is easy. A certificate-encrypted file is `PDF_ENCRYPTED` too; any other
   `Error` or exception at opening or drawing, except the out-of-memory exit and a failed write of
   a page file, ends as `PDF_UNREADABLE`, so a fault of the file is not retried.
3. One render at a time in the whole database (`teachdash.jobs.concurrency.[import.render]=1`),
   not one per instance; first come first served, further files wait. Reason: the jobs queue
   counts in the database, and one render may use about 1 GB.
4. No import stays `processing` for ever. Reason: a job that dies with no attempt left never
   reaches its handler. (o) The row keeps the job id and a repair run every minute fails every
   processing import whose job is neither queued nor running; the new code
   `IMPORT_RENDER_FAILED` (also for attempts used up) says so, because none of the four codes
   of the issue would be true.
5. Page, size and memory caps, a time limit that really stops the work, no unlimited memory and
   no silent blank page; the remaining risks are written down. Reason: the file is untrusted
   and PDFBox has no time or memory bound of its own. (o) The render runs in a child JVM, one
   per job run; heap 768m, 2 minutes per page, 30 minutes per run, all configurable; the start
   fails when the page limit is not shorter than the lease of `import.render`. A missing or
   unreadable image and a broken content stream fail the whole import; a really blank page is
   accepted; zero pages or a page box with no area is `PDF_UNREADABLE`.
6. Deleting an import while its job runs stops the job within about 2 seconds, leaves no bytes
   and no rows, and the import never comes back. Reason: the teacher's delete is final. (o)
   Every write is fenced by the run's attempt number (`render_attempt`) under the import-row lock,
   so an older run that wakes late ends quietly and deletes nothing of the newer one; lock order is
   user row, then import row.
7. Rendering is idempotent; the quota is checked before, during and after; the PDF bytes are
   deleted after success and after the final failure, and a failed deletion is swept later.
   Reason: at-least-once jobs and the quota of #439. (o) While processing an import counts as
   the larger of its PDF and its saved pages, when ready as its pages, when failed as 0 bytes
   (it still counts as one import); `storage_key` is nulled with the end of the render.
8. While processing only `pagesRendered` shows progress (no page count, no pages); the stored
   PDF is never served. Reason: a partial result must not look like a result.
9. No page content, file name or library message in logs. Reason: constitution section 5. (o)
   PDFBox runs only in the child with its logging off and stderr discarded; the backend logs
   import id, attempt, outcome code, page count and time.
10. The image gets `-XX:MaxRAMPercentage=40 -Djava.awt.headless=true` in the `ENTRYPOINT` of
    `backend/Dockerfile` and `Dockerfile.ci`; `Dockerfile.ci` also creates `/data/imports`.
    Reason: the issue; the CI image lacks the directory today, so uploads would fail there. CI
    proves the nested jar with a test that starts the child from the real boot jar; the built
    image and a 40-page scan are proofs by hand.
11. Test fixtures are generated from invented English and Russian text; no binary file from a
    book. Reason: owner, public repository.
12. Migration `V51` widens the content type and status checks and adds `failure_code`,
    `render_job_id`, `render_attempt`, a nullable `storage_key` and `size_bytes` 0 only when
    failed, with checks that tie them to the status. No `pages_rendered` column (a deviation
    from the issue's list): the number of page rows says it, so it cannot disagree. No test
    only proves the migration.
13. The render of a deactivated teacher's import finishes. Reason: the data stays theirs and the
    retention removes it.
14. The 409 `IMPORT_NOT_READY` of crop and extraction comes after the ownership of the import and
    before the page and course checks, also for a `failed` import. Reason: a foreign teacher must
    not learn that an id exists.
15. `sizeBytes` is the counted size (point 7). Reason: the list and the quota say the same; the
    retention run counts it once as bytes freed.
16. `%PDF-` must lie wholly within the first 1024 bytes.
17. The command of the render process is built from a classpath value given to the renderer (the
    backend's own by default), so the CI test of point 10 runs the production branch with the boot
    jar's path.
18. A run directory has a unique name `render-run-<uuid>`; the daily cleanup deletes only
    directories of that form older than the grace, and tests use a work directory per JVM. Reason:
    a configured directory may hold other files.

Deviations from the issue's text, by the orchestrator: `ImageIO.scanForPlugins()` runs at the
start of the child, not of the backend, because only the child decodes PDFs; the child opens a
copy of the stored file in its own run directory, because the storage gives streams, not paths.

Read contract kept for #1159: list items keep exactly `id`, `contentType`, `sizeBytes`,
`status`, `pageCount`, `createdAt`, `expiresAt`.

## Research

Decided by the main agent on the engineer's delegation:

- Code, jobs, libraries, licences and fixtures: buildable; three gaps (a job that dies unrun
  leaves `processing`, a page of a PDF import must be `image/jpeg`, in-process rendering has no
  hard time or memory bound).
- Probe on JDK 25 in `eclipse-temurin:25-jre` (arm64): a second main class starts from the fat
  jar and finds the nested codecs; fonts need no extra package; only `-Xmx` with
  `ExitOnOutOfMemoryError` and a kill bound a hostile file; A4 JPEG 2000 at 600 dpi needs 768m;
  PDFBox is silent only with both logging properties.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `content-import`: R4 and R5 added; R1 and R2 changed for PDFs; R6 and R17 changed only in
  the order of checks (409 for an import that is not ready). The Purpose is updated at archive.

## Out of scope

OCR, text extraction from a PDF, password-protected PDFs, any frontend, serving the PDF,
resuming a partial render, more than one render at a time, #438, #549 and #443.

## Impact

- `backend/`: `imports` (new render package, API, cleanup), `media` (multipart limit report),
  `common` (error code), build, `application.properties`, both Dockerfiles, migration `V51`.
- `docs/deployment.md`: memory and settings.
- New API values: `status` `processing` and `failed`, `failureCode`, `pagesRendered`, error
  code `IMPORT_NOT_READY`, `application/pdf` in the limits.
