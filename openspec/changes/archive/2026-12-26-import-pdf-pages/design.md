# Design: import-pdf-pages

## Context

See proposal.md "Why" and "Clarifications". Today an import is an image: `ImportService.upload`
stores the file and one page row in one transaction, `status` is the constant `ready`,
`pageCount` is the number of page rows, and `openPage` serves a page with the import's content
type. `jobs` gives at-least-once delivery, 5 attempts, a lease (default 5 minutes) that
`extendLease()` moves, and a per-type limit counted in the database. It has no cancel, no
failure callback, and `extendLease` does not say that the claim was lost. No change to `jobs`.

## Goals / Non-Goals

**Goals:** page images from an untrusted PDF; a hostile file cannot stop or exhaust the backend;
every state ends, and nothing is left behind.

**Non-Goals:** rendering fidelity tuning (#438), detecting every damaged file, a render cancel
API, resuming a partial render, parallel renders.

## Decisions

### D-1 The render runs in a child JVM

One process per job run, started with `ProcessBuilder`. PDFBox has no cancel, no memory bound
and no time bound; only a process with its own `-Xmx` that can be killed gives all three.

Alternatives:
- *PDFBox in the backend's JVM* (a deadline in a `PageDrawer`): cannot stop one large image
  decode, and an `OutOfMemoryError` hits every request.
- *`pdftoppm` subprocess* (poppler-utils): isolated too, but adds an apt package and native
  parser code to the image, a different behaviour on developer machines and in tests, and its
  own GPL licence; page count, encryption and missing images would be read from its text output.
- *Rendering in the browser* (pdf.js): the teacher's device would carry a 30 MB file and 40
  renders, the server would have to trust the uploaded pages, and #549 and #443 need pages
  that exist without a browser.

### D-2 Dependencies and licences (constitution section 7)

Reason: the JDK cannot read PDF. PDFBox is the owner's choice.

```kotlin
implementation("org.apache.pdfbox:pdfbox:3.0.8")
runtimeOnly("org.apache.pdfbox:jbig2-imageio:3.0.5")
runtimeOnly("com.github.jai-imageio:jai-imageio-jpeg2000:1.4.0")
```

| Artifact | Version | Licence | Conditions |
| --- | --- | --- | --- |
| `pdfbox` (with `pdfbox-io`, `fontbox`, and `commons-logging`, already present through Spring) | 3.0.8 | Apache-2.0 | keep the licence and NOTICE (inside the jars) |
| `jbig2-imageio` | 3.0.5 | Apache-2.0 | the same |
| `jai-imageio-jpeg2000` | 1.4.0 | Sun BSD-3-Clause and the JJ2000 licence | see below |
| `jai-imageio-core` (transitive) | 1.4.0 | BSD-3-Clause and a notice that it is not designed or licensed for use in a nuclear facility | keep the notice and the disclaimer |

The JPEG 2000 licence, plainly: the JJ2000 part is **not an OSI-approved licence**. Its authors
waive copyright claims only for use in products that claim conformance to the JPEG 2000
standard and give no right for a non-conforming product; the notice must be in all copies or
derived works; it warns that use may infringe patents and disclaims all liability; the project
states it is not GPL-3 compatible. Conditions met here: the codec is used unchanged and only to
decode JPEG 2000 (the conformance condition); the notice (`META-INF/LICENSE`) stays inside the
nested jar, so every copy of the application jar and of the Docker image carries it; the patent
warning is recorded here. The owner allowed the codec after this check.

To remove the JPEG 2000 codec alone: delete its `runtimeOnly` line (`jai-imageio-core` goes
with it) and its fixtures and assertions. A page with a JPEG 2000 image then fails the import
with `PDF_UNREADABLE` (D-5); nothing else changes.

BouncyCastle (optional in PDFBox) is not added: every encrypted PDF is refused anyway. Without it
a certificate-encrypted file makes `Loader.loadPDF` throw `NoClassDefFoundError`; D-5 maps it.
`jai-imageio-core` also registers TIFF, BMP, PNM and raw ImageIO plugins; the upload and crop
paths accept JPEG and PNG by signature only, so none of them is reachable.

### D-3 Command line of the child

Working directory: the run directory. Environment: cleared (no database password, no
`JAVA_TOOL_OPTIONS`), then only `LC_ALL=C.UTF-8`: without a locale a Linux JVM reads the
command line as ASCII, and a non-ASCII `work-dir` or classpath would break every render.
stderr: `Redirect.DISCARD`. stdin and stdout: pipes.

```
<java.home>/bin/java
  -Xmx<teachdash.import.render.max-heap>
  -XX:+ExitOnOutOfMemoryError
  -XX:+DisplayVMOutputToStderr
  -Xlog:disable
  -Xlog:all=off
  -Djava.awt.headless=true
  -Djava.io.tmpdir=<runDir>
  -Dpdfbox.fontcache=<runDir>
  -Dorg.apache.commons.logging.LogFactory=org.apache.commons.logging.impl.LogFactoryImpl
  -Dorg.apache.commons.logging.Log=org.apache.commons.logging.impl.NoOpLog
  <launch>
  <runDir>/source.pdf <runDir> <max-pdf-pages> <render-dpi> <max-render-side> <max-pixels>
```

The child process renderer gets the **classpath value** in its constructor; the application
passes the backend's own `java.class.path`. `<launch>` has two forms, chosen from that value:
- boot jar (one entry, a jar that holds `org.springframework.boot.loader.launch.PropertiesLauncher`):
  `-cp <absolute jar> -Dloader.main=com.teachdash.imports.render.PdfRenderMain
  org.springframework.boot.loader.launch.PropertiesLauncher` (in production the value is the
  relative `app.jar`: it is made absolute against the backend's working directory);
- anything else, the exploded classpath (Gradle tests, `bootRun`): `-cp <each entry absolute>
  com.teachdash.imports.render.PdfRenderMain`.

So R4-S7 runs the production branch: the same renderer, given the boot jar's path relative to the
working directory. The command is built by one method of the renderer (`command(runDir, limits)`),
which R5-S22 also uses to start a child of its own.

The run directory as working directory also keeps a foreign `loader.properties` away from
PropertiesLauncher. Start and exit take about 0.5 s. `-XX:+DisplayVMOutputToStderr` keeps the
JVM's out-of-memory message off the protocol; `-Xlog:disable -Xlog:all=off` keeps the JVM's own
warnings (unified logging writes them to stdout) off it too; both logging properties are needed, or
PDFBox prints names from the file to stdout.

### D-4 Protocol, line by line

ASCII lines ending in `\n`. The child writes nothing else to stdout (it moves `System.out`
aside and writes the protocol to the original stream).

| # | Direction | Line | Meaning |
| --- | --- | --- | --- |
| 1 | child | `pages <count>` | opened; 1 <= count <= max-pdf-pages |
| 1' | child | `fail <code>` | `PDF_ENCRYPTED`, `PDF_UNREADABLE` or `PDF_TOO_MANY_PAGES`; exit 0 (also in place of line 3: `PDF_UNREADABLE`) |
| 2 | parent | `next` | render the next page |
| 3 | child | `page <n> <width> <height>` | `<runDir>/page-<n>.jpg` is written and closed |
| 3' | child | `fail PDF_UNREADABLE` | the page cannot be drawn; exit 0 |
| 4 | parent | closes stdin after the last page | the child exits 0 |

Lines 2 and 3 repeat for every page. A reader thread of the child reads stdin; at end of input
it halts the process (`Runtime.halt`), also in the middle of a page, so the child does not
outlive a dead or stopping backend. A `@PreDestroy` of the renderer also destroys live children.

The parent accepts only these lines, in this order, with `n` counting up from 1 and sizes within
the caps; anything else is an ordinary error.

How an end is read:

| End | Result |
| --- | --- |
| `fail <code>` | refusal with that code (permanent) |
| exit code 3 (`ExitOnOutOfMemoryError`) | `PDF_UNREADABLE` (permanent) |
| page limit or run limit reached (parent kills with `destroyForcibly`) | `PDF_UNREADABLE` (permanent) |
| any other `Error` or exception at opening or drawing, `StackOverflowError` included (the child catches it and writes `fail`) | the code of the `fail` line (permanent) |
| anything else: killed from outside, could not start, exit 4 (the child could not write a page file), an unknown line, a storage or database failure | ordinary exception, retried by `jobs`; on the last attempt `IMPORT_RENDER_FAILED` |

The page limit counts from the start of the process for page 1 (opening included) and from
`next` for each later page; the run limit from the start of the process. While it waits, the
parent wakes at least once a second and asks the handler whether the render is still wanted
(row present, `processing`, `render_attempt` = its own); if not, it kills the child. A delete therefore stops
the work within about 2 seconds.

### D-5 What the child does, and what fails

- `ImageIO.scanForPlugins()` once at start (the codecs sit in nested jars). The issue asks for
  it at application start; only the child decodes PDFs, so it is here.
- Opens `source.pdf` with `Loader.loadPDF(new RandomAccessReadBufferedFile(path), ...)` and a
  temp-file-only stream cache, never as a byte array. The stream cache does not bound decoding;
  `-Xmx` does.
- `InvalidPasswordException`, `isEncrypted()` after a successful open, or a
  `NoClassDefFoundError` for an `org/bouncycastle/` class at open (a certificate-encrypted file,
  `/Filter /Adobe.PubSec`): `PDF_ENCRYPTED`. Any other failure to open, zero pages, or a page whose
  crop box has no area: `PDF_UNREADABLE`.
  More pages than the limit: `PDF_TOO_MANY_PAGES`, before any page is drawn.
  The reported count is the file's own `/Count`, so the child also walks the page tree (every node
  once, up to one page past the limit, so a cyclic tree ends it) and refuses a tree that holds
  another number of pages: `PDF_UNREADABLE`, or `PDF_TOO_MANY_PAGES` past the limit.
  A missing page object (a kid that resolves to nothing) is refused too, also when the number
  matches, instead of being drawn blank: `PDF_UNREADABLE`, unless the tree is past the limit.
- Scale per page: `min(dpi / 72, maxSide / longSidePt, sqrt(maxPixels / (widthPt * heightPt)))`
  from the crop box, width and height swapped for rotation 90 and 270; `renderImage` applies
  crop box and rotation; `ImageType.RGB`; JPEG quality 85.
- A `PageDrawer` subclass overrides `operatorException` and rethrows, so a missing image
  decoder, a missing or unreadable image and a missing resource fail the page; it also overrides
  `shadingFill`, because PDFBox only logs a shading that the resources do not hold. The default is
  kept for `EmptyGraphicsStackException` and `MissingOperandException`, which harmless files
  have. A page with more than 64 bytes of encoded content of which no known operator was run is
  a broken content stream and fails. A page with no content is blank and accepted.
- Any other `Error` or exception at opening or drawing is `fail PDF_UNREADABLE`: the child catches
  `Throwable`. Two ends are apart: out of memory (the JVM exits 3 by its flag) and a failed write
  of a page file (exit 4).

### D-6 States of an import

| Column | `processing` (PDF only) | `ready` | `failed` (PDF only) |
| --- | --- | --- | --- |
| `id`, `teacher_id`, `created_at` | set at upload | unchanged | unchanged |
| `content_type` | `application/pdf` | `image/jpeg`, `image/png` or `application/pdf` | `application/pdf` |
| `sha256` | of the PDF | of the uploaded file | of the PDF |
| `size_bytes` | the larger of the PDF and the sum of its pages | image: the file; PDF: the sum of its pages | 0 |
| `storage_key` | the PDF | image: the file (also its page's); PDF: null | null |
| `status` | `processing` | `ready` | `failed` |
| `failure_code` | null | null | set |
| `render_job_id` | the job | null | null |
| `render_attempt` | null before the first run, then the latest run's `attempt()` | null | null |
| `import_pages` rows | 0 to count | 1 (image) or count | none |

`sizeBytes` in the API is `size_bytes`, so for a PDF it is the PDF, then possibly larger, then
the pages, or 0: always what the quota counts.

API: list items keep exactly `id, contentType, sizeBytes, status, pageCount, createdAt,
expiresAt`. `pageCount` is null unless `ready`. The detail has `pages: []` unless `ready`, adds
`pagesRendered` (the number of page rows; no column) only while `processing` and `failureCode`
only when `failed` (`@JsonInclude(NON_NULL)` on these two fields only). `openPage` is 404 unless
`ready` and serves a PDF import's pages as `image/jpeg`; `requirePage` (crop, extract) gives 404
for a foreign import, then 409 `IMPORT_NOT_READY`, then 404 for the page. The PDF key is in no
page row, so no endpoint can serve it.

Upload: the image signatures are read first (64 bytes, `MediaSniffer`, unchanged); without one,
`%PDF-` lying wholly within the first 1024 bytes makes it `application/pdf`. `MediaSniffer` does not
learn PDF, so the media library keeps refusing it. No pixel check and no PDF parsing at upload.
The limit is `teachdash.import.pdf-max-bytes`; `limits` gives each type its own `maxBytes`, and
`MediaService.limitFor` reports the larger import limit for a body over the multipart limit.

### D-7 The job handler

Type `import.render`, payload `{"importId": ...}`; the teacher comes from the row.

1. Read the row. Gone, not `processing`, or another `render_job_id`: return (the job is `done`).
2. Create the run directory `work-dir/render-run-<random uuid>`, a new one for every run; copy
   the stored PDF to `source.pdf` (streamed; a copy, because `FileStorage` gives streams, not
   paths). Its length is the PDF size.
3. **start**: only when `attempt()` is greater than the row's `render_attempt` (null counts as 0),
   else return as in step 1; store `attempt()`; delete the page rows of earlier runs; `size_bytes`
   = PDF size. After the commit delete those page bytes.
4. Render. For each page: put the bytes under a new key and delete the page file, so that the
   run directory holds one page at a time; then **save page**; then
   `ctx.extendLease()`.
5. **finish**.
6. Delete the run's own directory in a `finally`.

A refusal runs **fail** with its code and throws `PermanentJobFailure` with the same code. Any
other exception on the last attempt (`attempt() >= maxAttempts()`) runs **fail** with
`IMPORT_RENDER_FAILED` and is rethrown; earlier it is just rethrown, the import stays
`processing` and the next run removes the partial pages. A stale or deleted import ends the run
quietly (`done`, or discarded by `jobs` when the claim moved on). A run that did not get past
**start** cannot **fail** the row, also on the last attempt: the repair run does.

One log line per run: `Render of import {id} attempt {n}: outcome {ready|<code>|stopped|retry},
{pages} pages, {ms} ms`. No exception message is logged.

### D-8 Transactions, locks and order

Lock order everywhere: **user row, then import row**. No path takes them the other way round.

| Transaction | Locks | Order of statements |
| --- | --- | --- |
| upload (PDF) | user (`findActiveByIdForUpdate`) | quota check; enqueue; insert the row with the job id. Bytes are written before, and deleted if the transaction fails as today |
| start | import | select for update; require `processing`, this job id and `coalesce(render_attempt, 0) < attempt`; delete page rows; set `render_attempt` and size |
| save page | user (`findByIdForUpdate`), import | require the row, `processing`, `render_attempt` = the run's own; `new = max(pdf, pages + this)`; refuse when `usage - size_bytes + new > quota` (exactly the quota passes); insert the page; set `size_bytes`. Refused or stale: delete the new bytes after the transaction; over quota then runs **fail** |
| finish | import | require `processing`, `render_attempt` = the run's own and as many page rows as reported; `ready`, `size_bytes` = sum of pages, null key, job id and `render_attempt`. After the commit delete the PDF bytes |
| fail | import | require `processing` (and `render_attempt` = the run's own, when a run calls it); delete page rows; `failed`, code, size 0, null key, job id and `render_attempt`. After the commit delete PDF and page bytes |
| delete | import | select for update by teacher and id, then read the keys, delete the row; bytes after the commit (null keys skipped) |
| repair | import, one per transaction | re-check `processing` and that the job is not `queued` or `running`; then as **fail** with `IMPORT_RENDER_FAILED` |
| retention cleanup | user, then its expired import rows (`for update`) | read keys, delete; null keys skipped; bytes freed per import is its `size_bytes`, once |

`render_attempt` fences the runs with the job's own count. `JobRepository.claim` adds 1 to
`attempts` on every claim; `release` takes 1 back only from a claim that never ran its handler. So
no two runs that reach **start** have the same number, and a newer run has a greater one. An older
run that wakes late is refused at **start**, or at its next write when a newer run started after
it: it ends quietly and deletes nothing of the newer run. The parent's "still wanted?" check reads
the same column.

The retention run counts "bytes freed" for an import as `size_bytes`, once: a stored key of the
row carries `size_bytes` and its page keys then add nothing; without one (a ready PDF) the page
sizes are added, and their sum is `size_bytes`. A processing import's pages are not counted twice.

`usage` is `sum(size_bytes)` as today. The finish only lowers it. The save of a page uses
`findByIdForUpdate`: a deactivated teacher's render finishes (the data stays theirs and the
retention removes it), as the retention run also locks such a teacher.

The repair run is a `@Scheduled` task with a fixed delay of one minute. It selects the
`processing` imports with no `jobs` row of their `render_job_id` in `queued` or `running` (a
read of the `jobs` table from the import repository; `jobs` does not change). A successful run
commits `ready` before its job ends, so the repair cannot fail it.

A failed byte delete is logged by class name and left: no row refers to the key, so the orphan
sweep of R3 removes it after the grace. The daily cleanup also deletes, in `work-dir`, the
directories whose name is `render-run-<uuid>` and that are older than the grace
(`teachdash.import.cleanup.grace`, at least 1 hour, above the 30 minute run limit), and nothing
else there, so a `work-dir` shared with other files loses none of them; its counted log line does
not change.

### D-9 Crash points

| Dies after | Left | Cleaned by |
| --- | --- | --- |
| PDF bytes written, before the upload commit | bytes with no row | orphan sweep |
| upload commit, before a run | queued job | the job runs |
| start, or in the middle of the render | partial pages, run directory, `running` job | lease expiry, the next run (step 3); run directory by the daily cleanup; the child halts at end of stdin |
| page bytes written, before the row | bytes with no row | orphan sweep |
| all pages saved, before finish | `processing` | the next run renders again |
| finish or fail committed, before the byte delete | bytes with no key on a row | orphan sweep |
| finish committed, before `markDone` | `running` job | the next run sees not `processing` and returns |
| the last attempt, anywhere (lease expired, job failed unrun, an error before **start**) | `processing` with a `failed` job | repair run |

### D-10 Configuration

| Property | Default | Start check |
| --- | --- | --- |
| `teachdash.import.pdf-max-bytes` | 31457280 | at least 1 |
| `teachdash.import.max-pdf-pages` | 40 | at least 1 |
| `teachdash.import.render-dpi` | 150 | at least 1 |
| `teachdash.import.max-render-side` | 2500 | at least 32 |
| `teachdash.import.max-pixels` (of #439, unchanged) | 40000000 | unchanged |
| `teachdash.import.render.max-heap` | 768MB | positive |
| `teachdash.import.render.page-timeout` | 2m | positive and shorter than the lease of `import.render` |
| `teachdash.import.render.run-timeout` | 30m | positive |
| `teachdash.import.render.work-dir` | `${java.io.tmpdir}/teachdash-render` | none |
| `teachdash.import.render.repair.enabled` | true | none |
| `teachdash.jobs.concurrency.[import.render]` | 1, set in `application.properties` | that of `jobs` |

Test profile: `pdf-max-bytes=1500` (unlike every other limit, so R1-S16 can tell them apart)
and `repair.enabled=false`; `ApiTest` sets `render.work-dir` to a directory per test JVM, as it does
for the media and import directories. It keeps `max-pixels=10000` and a multipart limit of 2500, so the
job tests that render real pages or upload larger fixtures override those in their own class.

### D-11 Image

`ENTRYPOINT ["java", "-XX:MaxRAMPercentage=40", "-Djava.awt.headless=true", "-jar", "app.jar"]`
in `backend/Dockerfile` and `Dockerfile.ci`; `Dockerfile.ci` also creates and owns
`/data/imports`. The base image already has fontconfig and DejaVu fonts, and PDFBox bundles
LiberationSans as fallback (probe): no new package.

`backend/build.gradle.kts`: `test` depends on `bootJar` and passes its path as the system
property `teachdash.test.boot-jar`, for R4-S7. CI otherwise runs exploded classes and would not
see a codec missing from the nested jar.

### D-12 Tests

A `PdfRenderer` interface separates the handler from the process:
`render(pdf, runDir, limits, listener)`, where the listener takes the page count and each page
file and answers "still wanted?"; the classpath value of D-3 is a constructor argument of the child
process renderer, not of the interface. Job tests use a scripted renderer (`@TestConfiguration`,
`@Primary`) that can hold, throw or refuse; renderer tests use the real child. Time is moved
with `MutableClock`; jobs are run by calling `JobWorker.runDue()`; limits are configured small.
Fixtures are built in the test with PDFBox from invented English and Russian text (Cyrillic with
PDFBox's bundled LiberationSans embedded); JPEG 2000 bytes with the codec's writer from a
`TYPE_3BYTE_BGR` image; JBIG2 by wrapping G4 data in a page-info and a generic-region segment;
the endless page is a form XObject that draws itself twice; the certificate-encrypted file is a
hand-written PDF whose trailer names `/Filter /Adobe.PubSec` (the test classpath has no
BouncyCastle either). No binary fixture is committed. The catch of any other `Error` has no fixture
of its own (no file is known to raise one reliably); the certificate file proves that an `Error` at
opening reaches a `fail` line.

How the hard THENs are triggered without waiting for real timeouts or luck:

| Scenario | Trigger |
| --- | --- |
| R4-S2 | the failing insert repository config, extended to the PDF insert |
| R4-S8, S10, R5-S14 | the scripted renderer holds (in S8 its first page file is larger than the PDF); S14 also moves the clock past the lease and runs a second worker |
| R4-S7 | the child process renderer built with the boot jar's relative path as its classpath value |
| R5-S18 | the three imports are written directly (rows, page row and bytes) |
| R5-S20 | a test import storage holds the first read of the stored PDF; the clock moves past the lease and a second worker runs, held in the scripted renderer |
| R5-S23 | the scripted renderer holds both runs after a saved page and, once released, gives the first run's next page or refusal without asking "still wanted?"; for the stale finish both are held after the last page, since with fewer pages in the newer run the page count alone would refuse it |
| R5-S21 | the application is started again with and without the property; the registered fixed-delay tasks are read, as in R3-S12 |
| R5-S22 | the test starts the real child with the renderer's command and writes `next`, then closes stdin; for the shutdown case the renderer's `@PreDestroy` method is called during a render on the endless page |
| R4-S11, R5-S9 | the crashed state is written directly (job row, page row, bytes), then `runDue` |
| R4-S13 | the application is started again with the property |
| R5-S4, S10 | the endless page, S4 with limits of 2 s and S10 with the default limits, so that only the delete can end it; `ProcessHandle.current().descendants()` shows no child |
| R5-S5 | `max-heap` 64MB and a large blank Flate image (a file of under 100 KB, so the job test raises the upload limits) |
| R5-S7, S12, S13 | a second database connection of the test holds the row lock; the test waits until `pg_locks` shows the other transaction waiting (or ended), then commits. Without the lock S7 does not wait and passes the quota; S12's insert fails on the foreign key and is retried (`attempts` 2); S13's delete has read the keys too early and leaves the page bytes |
| R5-S8 | a renderer that delegates to the real child in the first run, whose process the test destroys, and throws in the later runs; the clock moves by the backoff |
| R5-S15 | the failing import storage config |
| R5-S16 | directories with a set modification time |

### D-13 Files

- New: `imports/render/PdfRenderMain` and its `PageDrawer`; `imports/domain/render/` (handler,
  `PdfRenderer`, child process renderer, properties, repair task); `V51__import_pdf.sql`.
- Changed: `ImportService`, `ImportFile`, `ImportFileRepository`, `ImportCleanupService`,
  `ImportController` and its DTOs, `common/ApiException` (`IMPORT_NOT_READY`),
  `media/domain/MediaService`, `build.gradle.kts`, `application.properties`,
  `application-test.properties`, `Dockerfile`, `Dockerfile.ci`, `docs/deployment.md`.

Existing tests that change, each because a scenario changed; none loses an assertion:

| Test | Change |
| --- | --- |
| `ImportUploadTest` (R1-S4) | the PDF in the refused files becomes a `%PDF-` at offset 1020; accepting a PDF is asserted by R1-S23 |
| `ImportUploadLimitsTest` (R1-S16) | `limitBytes` 1000 to 1500 |
| the R2-S9 limits test | `application/pdf` added to the expected types |
| `ImportProductionLimitsTest` | the expected production types gain `application/pdf` 31457280 |
| `FailingImportInsertRepositoryConfig` | also fails the PDF insert (support code) |
| `ApiTest` | a per-JVM `teachdash.import.render.work-dir` (support code) |

## Migration Plan

`V51__import_pdf.sql` (compare the number with `main` again before the code gate): replace the
`content_type`, `status` and `size_bytes` checks; add `failure_code text`, `render_job_id uuid`
(no foreign key: finished jobs are deleted), `render_attempt integer`; drop `not null` of
`storage_key`; add checks: `size_bytes >= 0` and zero exactly when `failed`; `failure_code` set
exactly when `failed`; `render_job_id` set exactly when `processing`; `render_attempt` only when
`processing`, and at least 1; `processing` and `failed` only for `application/pdf`; `storage_key` null exactly
when `failed`, or `ready` and `application/pdf`. Existing rows satisfy all of them. No
`pages_rendered`. Rollback: the old code cannot read PDF rows; delete them before going back.

## Risks / Trade-offs

- [Damage that is not detected] a truncated DCT, Flate or CCITT image gives a partial picture;
  an inline image with bad Flate data, a missing font (fallback or boxes) and form recursion
  (cut at depth 50) pass; a broken content stream of 64 bytes or less gives a blank page.
  A missing graphics state (`/Name gs`) is only logged, and an error inside the painting of a
  shading is swallowed by PDFBox's paint classes, so such a figure can be missing from the page. →
  The teacher sees the page before using it; nothing is published from it.
- [Damage that is not detected] an invalid tree that lists a branch twice, with a `/Count` that
  happens to match, can repeat a page and lose another. → no real writer is known to do this.
- [JPEG 2000 above A4 600 dpi] may need more than 768 MB and fails as `PDF_UNREADABLE`. →
  `max-heap` is configurable.
- [Memory] the child may take about 1 GB beside a backend heap of 40% on the 4 GB server, with
  Postgres, Caddy and Alloy. → one render at a time; documented; checked by the 40-page proof.
- [The child has the backend's user] a flaw in a parser could read what that user reads. → an
  empty environment and no shell; no further sandbox.
- [One render for all teachers] a queue of large files waits, up to 30 minutes each. → accepted
  for now; progress is visible.
- [Disk] the run directory holds a copy of the PDF and one page at a time beyond the stored
  ones. → deleted in a `finally` and by the daily cleanup.
- [A run limit set above the cleanup grace] the cleanup could remove a live run directory. →
  the defaults are 30 minutes and 1 day.
