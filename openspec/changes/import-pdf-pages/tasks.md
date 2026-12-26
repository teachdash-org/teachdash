# Tasks

## 1. Failing tests

Pass 1 adds only tests, test support, stubs marked `STUB`, `V51`, and what the tests need to
compile: the three dependencies and the boot jar property (list them in the stubs report).

- [x] 1.1 `build.gradle.kts`: the three dependencies of design D-2; `test` depends on `bootJar`
  and passes `teachdash.test.boot-jar`; verify `./gradlew compileTestJava bootJar` passes
- [x] 1.2 `V51__import_pdf.sql` (design "Migration Plan"; take the next free number on `main`);
  stubs: the `PdfRenderer` interface with its types, the child process renderer, the handler,
  cleanup and repair methods the tests call; verify the existing import tests still pass
- [x] 1.3 Test support: PDF fixtures (design D-12, English and Russian), the scripted renderer,
  the lock helper, row readers for the new columns, the failing insert config also for the PDF
  insert, the per-JVM `work-dir` in `ApiTest`, the storage that holds a read; verify with a test
  of the fixtures that PDFBox in the test JVM draws the JBIG2 and JPEG 2000 images not blank and
  that loading the certificate-encrypted file throws `NoClassDefFoundError`
- [x] 1.4 Upload, read and access: `content-import/R1-S23`, `R1-S24`, `R4-S1`, `R4-S2`,
  `R5-S18`, and the changed tests of design D-13; add `teachdash.import.pdf-max-bytes=1500` and
  `render.repair.enabled=false` to the test profile; verify each fails at its THEN
- [x] 1.5 Renderer with the real child: `R4-S4`, `S5`, `S6`, `S7`, `S9`, `S13`, `R5-S22`; verify
  each fails at its THEN
- [x] 1.6 Job runs: `R4-S3`, `S8`, `S10`, `S11`, `S12`, `R5-S1` to `S6`, `S8`, `S9`, `S19`,
  `S21`; verify each fails at its THEN
- [x] 1.7 Races and cleanup: `R5-S7`, `S10` to `S17`, `S20`, `S23`; verify each fails at its THEN

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR (approved by the main agent on the engineer's delegation). HARD STOP

## 3. Render process (backend)

- [x] 3.1 `PdfRenderMain` and its page drawer (design D-4, D-5); verify through the renderer of
  3.2
- [x] 3.2 The child process renderer and the render properties with their start checks (design
  D-3, D-4, D-10), the classpath value in its constructor; verify `R4-S4`, `S5`, `S6`, `S7`, `S9`,
  `S13`, `R5-S22` pass, and by breaking the stdin
  reader, the `@PreDestroy`, the boot jar branch and the codec dependencies that their tests fail (the
  `operatorException` override alone is not needed here: its test is the job test `R5-S3`, task 5.1)

## 4. Upload and read (backend)

- [x] 4.1 Upload of a PDF with the job enqueued in its transaction, the PDF limit,
  `MediaService.limitFor`, per-type limits (design D-6); verify `R1-S23`, `R1-S24`, `R4-S1`,
  `R4-S2` and the changed R1 and R2 tests pass
- [x] 4.2 List and detail of non-ready imports, 404 page image, 409 `IMPORT_NOT_READY` for crop
  and extraction; verify the existing R2, R6 and R17 tests and `R5-S18` pass

## 5. The job (backend)

- [x] 5.1 The handler and its start, save page, finish and fail transactions (design D-7, D-8);
  `teachdash.jobs.concurrency.[import.render]=1`; verify `R4-S3`, `S8`, `S10`, `S11`, `S12`,
  `R5-S1` to `S6`, `S8`, `S19` pass and
  that `R5-S4` fails without the parent's kill at the time limit and `R5-S3` without the
  `operatorException` override
- [x] 5.2 Verify `R5-S7`, `S12`, `S14`, `S20`, `S23` pass, and remove in turn the user lock (`S7`) and
  the import lock (`S12`) of save page and the `render_attempt` check of start (`S20`) and of save page,
  fail and finish (`S23`) to see its test fail; restore. No test fails without the import lock of start,
  finish or fail: each keeps a newer run's start from committing between the check and the write

## 6. Delete and cleanup (backend)

- [x] 6.1 Delete with the import-row lock and null keys; verify `R5-S10`, `S11`, `S13` pass,
  that `S13` fails without the lock and `S10` without the kill of a render no longer wanted
- [x] 6.2 Retention cleanup (import rows locked, null keys), run directory sweep, repair task;
  verify `R5-S9`, `S15`, `S16`, `S17`, `S21` and the R3 tests pass. No test
  fails without the import lock of retention (it keeps a finish from changing the sizes and keys
  between the read and the delete) or of repair (it keeps a last run that lost its lease from
  ending the import between the check and the write)

## 7. Image and documents (backend)

- [x] 7.1 `Dockerfile` and `Dockerfile.ci` (design D-11); verify both images build
- [x] 7.2 `application.properties` comments for every property of design D-10, and a "PDF
  import" section in `docs/deployment.md`: the backend heap of 40% of the host RAM, one render
  process of up to about 1 GB beside it, the settings, and what to lower on a small server;
  verify the text against design D-10

## 8. Proofs and verification

- [ ] 8.1 In the built image, through a real upload: a text PDF, a JBIG2 page and a JPEG 2000
  page, and a text page in Russian (all generated) end `ready` and are not blank; record it in the PR block "Proofs"
- [ ] 8.2 A generated 40-page scan (invented text as images) through the built image: record
  time, peak memory of the container and the RAM of the machine in the PR block "Proofs"
- [ ] 8.3 `scripts/check-scenario-coverage.sh` and `scripts/full-build` once, green, before the
  code gate

## Workflow follow-up

- Code review gate.
- Before the code gate compare the migration number with `main` again.
- Archive the change in the same PR (PR description has `Closes #548`); in the archive also
  update the Purpose of `content-import`: an import is a photo (JPEG or PNG) or a PDF rendered
  by a job into page images.
- Mark the PR ready for the final code owner review.
