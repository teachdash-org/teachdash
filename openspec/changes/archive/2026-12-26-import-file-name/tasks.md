## 1. Failing tests

Each new or changed test is proven able to fail; the red run of pass 1 is that proof except where a task names a
break. No test only proves that V55 ran.

- [x] 1.1 Stubs and migration: `V55__import_file_name.sql`; `ImportFileName.clean` returning null, marked `STUB`;
      the component `fileName` of `ImportFile`, passed null at its two call sites, marked `STUB`. Verify:
      `./gradlew compileTestJava` passes; list the stubs and the migration in `stubs.md`.
- [x] 1.2 `support/TestClient`: an own helper for a UTF-8 multipart upload and one for a hand-built body; the
      existing `postMultipart` does not change (D14). Verify: a sent Cyrillic name arrives exactly (1.3).
- [x] 1.3 New `imports/api/ImportFileNameTest`, one method per scenario: R33-S1 to S10, S13 to S15 and S18, with raised
      `max-imports` and quota. S13 is green in pass 1: break by answering `MultipartException` otherwise (or by
      expecting it after removing the part check), see it fail, restore.
- [x] 1.4 New `imports/api/ImportLongFileNameTest` with raised multipart limits: R33-S11 and S12. S12 is green in
      pass 1: break with `server.tomcat.max-part-header-size=16KB` on the class, see it fail, restore.
- [x] 1.5 R33-S16 in `ImportFileNameTest` or `ImportIsolationAndLogTest` (captured log, error bodies, storage key,
      `toString` of an `ImportFile` that carries the name); R33-S17 in new `imports/domain/ImportFileNameTest` on
      `ImportFileName.clean`.
- [x] 1.6 Changed tests: `ImportUploadTest.teacherUploadsJpeg` (R1-S1) and `nameAndTeacherAreNotInKeyRowsOrResponse`
      (R1-S6: UTF-8 helper, new THEN, `@DisplayName` "[content-import/R1-S6] The key holds no upload name or teacher
      id, and the name is only in fileName and file_name", checking that neither "Страница" nor "42.png" is in another
      text column or the storage key); `ImportReadTest.anotherTeachersImportIsNotFound` (R2-S7: I gets "secret.png" in
      `file_name` by SQL, and no 404 body holds it); `ImportListTest.listShowsOwnImportsNewestFirst` (R2-S1);
      `ImportReadTest.importIsReadWithItsPages` (R2-S3, stores "lesson 3.jpg" in `file_name` by SQL);
      `ImportPdfUploadTest` `SUMMARY` and `aPdfUploadAnswersProcessingAndQueuesOneJob` (R4-S1, `fileName`
      "page.pdf"); `ImportRenderJobTest` `SUMMARY` and `aProcessingImportShowsItsProgressAndNoPage` (R4-S8);
      `ImportPdfAccessTest` `DETAIL` and the property list of `assertHidden`, both with `fileName` (R5-S18; its spec
      text does not change). R2-S7 and `assertHidden` are green in pass 1: break by adding a `fileName` property to
      the 404 body, see both fail, restore.
- [x] 1.7 Run the new and changed classes in one Gradle run: each test fails at its THEN step, except R33-S12, S13
      and R2-S7 (1.3, 1.4, 1.6). Push.

## 2. Test review

- [x] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Backend implementation

- [x] 3.1 `ImportFileName.clean` as design "One pure function"; verify R33-S17 passes.
- [x] 3.2 `ImportService.upload` calls it for both paths; `ImportFileRepository` reads and writes `file_name`;
      `ImportFile.toString` leaves it out; verify `./gradlew compileJava` passes.
- [x] 3.3 `server.tomcat.max-part-header-size=8KB` in `application.properties`, with its comment; verify
      `./gradlew compileJava` passes. PR #1301 (another lane) adds one line to the same file: add only this property,
      and `git merge-tree --write-tree HEAD origin/main` before the code gate (4.2).
- [x] 3.4 `ImportSummaryResponse`, `ImportDetailResponse` and `ImportController` give `fileName`; verify R33-S1 to
      S16 and S18, R1-S1, R1-S6, R2-S1, R2-S3, R2-S7, R4-S1, R4-S8 and R5-S18 pass.
- [x] 3.5 Break each cleaning step (escapes, last separator, removal, NFC, trim, cut with extension, invisible to
      null), the column write and the header property, one break per failure where possible; see the matching test
      fail, restore. Then every row of `.agents/reports/import-file-name/pass2-breaks.md` not yet seen red, first the
      "nothing stored", temp-file and no-`errors` claims of S12 and S13. The report names every break and failure.

## 4. Verification

- [x] 4.1 `scripts/full-build` is green, scenario coverage included.
- [x] 4.2 Fetch `origin/main`; V55 is still the next free migration and
      `git merge-tree --write-tree HEAD origin/main` is clean.

## Workflow follow-up

- Code gate review (`code-gate-reviewer`); compare the migration number again right before the merge.
- Archive in the same PR: sync R33 and the MODIFIED R1, R2 and R4; retitle `content-import/R1-S6` in the main spec
  to "The key holds no upload name or teacher id, and the name is only in fileName and file_name" (the delta keeps
  the old title, as openspec requires; its `@DisplayName` changes in 1.6); update the Purpose of `content-import`
  with the file name of an import. Delete and retention need no test of their own for the name: it is a column of
  the row that R3-S1 and R3-S5 delete.
- Mark the PR ready for the final code owner review.
