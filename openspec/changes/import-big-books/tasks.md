## 1. Failing tests

Backend, one test method per scenario; what is red on `main` and the breaks are in the table of the design. Pass 1 adds only the migration, test helpers and fixtures; the tests speak HTTP and SQL, so no stub is needed.

- [ ] 1.1 `V61` (number per design "Migration V61"): `import_files.page_choice`, `import_pages.source_page`.
- [ ] 1.2 Test helpers: the raw-socket import sender, whose read of an answer ends after 20 s as "no answer"; the wait for two held uploads in `parseParts`, which goes on after 20 s (design "Tests"); a put gate and a put failure switch in the test storage configs; `PdfFixtures`: numbered pages of distinct widths, wrong inner counts, a page of no area as page 2. All invented.
- [ ] 1.3 `ImportPagesUploadTest`: R36-S1 `theAcceptedForms`, S2 `outsideTheGrammar`, S3 `badValues`, S5 `howTheFieldArrives`, S6 `ignoredForAnImage`. `ImportPdfOrderTest`: S7 `theOrderOfTheChecks`.
- [ ] 1.4 `ImportPageChoiceRenderTest`: R36-S4 `countAndLength`, S8 `page200Alone`, S9 `pastTheLastPage`, S11 `aBrokenPage`, S12 `neverTheWrongPage`, S13 `afterACrash`, S14 `aLoweredProperty`; R25-S1 `chosenPagesKeepTheirNumbers`, S2 `wholeFileAndImage`. `ImportDocumentLimitTest`: R36-S10 `theDocumentLimit`.
- [ ] 1.5 `ImportPdfSizeTest`: R24-S1 `exactlyAtTheLimit`. `ImportPdfQuotaTest`: S2 `refusedAtTheQuota`, S3 `aPdfInWorkCountsNoBytes`. `ImportPdfRenderQuotaTest`: S4 `largerThanTheFreeQuota`, S5 `anImageMeanwhile`, S6 `deleteDuringTheRender`, S7 `twoAtOnce`.
- [ ] 1.6 `ImportProcessingLimitTest`: R24-S8 `threeAtOnce`. `ImportProcessingLimitRenderTest`: S9 `freeAgain`. `ImportUploadPlacesTest`: S10 `theThirdIsRefusedUnread`, S11 `onlyALargeRequest`, S12 `comesBackOnEveryWayOut`.
- [ ] 1.7 `ImportReadTest`: R25-S3 `anOldPage`. `ImportDraftSourcePageTest`: R25-S4 `thePartIsNamedBySourcePage`.
- [ ] 1.8 Change these assertions of existing tests, and only these:
  - `ImportProductionLimitsTest.productionImageLimitIs10Mib` (R1-S15) and `productionPdfLimitIs30Mib` (R1-S24, renamed): PDF 31457280 to 262144000 (new default).
  - `ImportPdfUploadTest.theSizeLimitAndTheQuotaOfAPdfAreCheckedAtTheUpload` (R1-S24): the teacher holds 5000, not 4000 (refused only once the quota is reached).
  - `ImportPdfUploadTest.aPdfUploadAnswersProcessingAndQueuesOneJob` (R4-S1): `usedBytes` N to 0 (the PDF in work is not counted).
  - `ImportRenderJobTest.aRunAfterACrashRemovesPartialPages` (R4-S11): the usage after removal N to 0 and after page one N to the page's size, with the comment "the PDF was counted" (same reason; the scenario text does not change).
  - `ImportRenderJobTest.aBilingualPdfBecomesTwoPageImages` (R4-S3), `ImportReadTest.importIsReadWithItsPages` (R2-S3), `ImportPdfAccessTest.onlyTheOwnerReachesAPdfImportInAnyState` (R5-S18, `:108`): the page objects get `sourcePage`.
  - `ImportAccessAndLimitsTest.teacherReadsLimitsAndUsage` (R2-S9): `maxPdfPages` 40 in the key set.
- [ ] 1.9 Existing tests that upload three or more PDFs of one teacher with no render, and would now be refused: searched `backend/src/test` for uploads of PDFs, none found (`ImportPdfUploadTest` R1-S23 deletes each before the next; the others upload at most two; `PdfImportRows` writes rows directly). Search again on the branch.
- [ ] 1.10 Run the new and changed tests: each fails at its THEN, the new ones at the assertion the design table names.

## 2. Test review

- [ ] 2.1 Engineer approves tests in the PR. HARD STOP

## 3. Backend: upload, limits, quota, places

- [ ] 3.1 `PageChoice`, `max-pdf-document-pages`, the new PDF default (two places in code) and multipart limits, `maxPdfPages` in the limits; the controller reads the request; the choice is stored.
- [ ] 3.2 Places of uploads in progress, the processing limit, the usage query with the render's quota check and the PDF rule.
- [ ] 3.3 Green: R24-S1 to S12, R36-S1 to S3 and S5 to S7, R1-S15, R1-S24, R2-S9, R4-S1, R4-S11. Each new test proven able to fail by its break; name it in the report.

## 4. Backend: render of the chosen pages

- [ ] 4.1 `RenderLimits`, child arguments, `PdfRenderMain` (range, wrong-page check, scales of chosen pages), the parent's comparison, the new code. `ImportRenderJobTest:104` stays unchanged.
- [ ] 4.2 Green: R36-S4, S9 to S12, S14; breaks as in 3.3. R36-S8 and S13 read `sourcePage` and turn green with 5.1.

## 5. Backend: `sourcePage` and the part name

- [ ] 5.1 `ImportPage.sourcePage`, the response, the part name.
- [ ] 5.2 Green: R25-S1 to S4, R36-S8 and S13, R2-S3, R4-S3, R5-S18; breaks as in 3.3.

## 6. Frontend: the text of the processing limit

- [ ] 6.1 `ui/ImportUpload.tsx` branches on the code of a 409; `imports.errors.processingLimit` in `en.json` and `ru.json`, next to the quota keys.
- [ ] 6.2 Vitest in `pages/ImportsPage.test.tsx`, titles without a scenario ID: a 409 `IMPORT_PROCESSING_LIMIT` shows the new text in `en` and `ru` with no "Try again"; a 409 `IMPORT_QUOTA_EXCEEDED` keeps the quota text. Prove each by a break. `tsc -p` of the test project.
- [ ] 6.3 Search `frontend/e2e` and `frontend/src` for tests and texts of the 409 and update what changes (research found none in `e2e`).

## 7. Caddyfile and docs

- [ ] 7.1 `infra/Caddyfile`: `max_size 265MB` for `@importUpload` only, and its comment. Proof: task 8.1.
- [ ] 7.2 `docs/deployment.md` and the comments of `application.properties`, as in the design. Proof: review against the design.

## 8. Proofs, build, reviews

- [ ] 8.1 Repeat the experiment with a self-made PDF of about 220 MB on the branch's images and Caddyfile: the upload through Caddy, peak memory of backend and Caddy, disk peak, 262144000 and one byte more, a broken-off upload, an upload that is no PDF, and the early 409: a third upload of 200 MB over HTTP/2 while two are in progress, whether the client gets the 409 or a closed connection. The `Content-Length` is not measured again (D25). Write it in "Proofs"; a lost 409 goes to the PR block "Decisions to check".
- [ ] 8.2 Live-check item of the design.
- [ ] 8.3 Before the code gate: fetch `origin/main`, migration number, `git merge-tree`, and open PRs that touch `content-import`.
- [ ] 8.4 `scripts/full-build`, once.

## 9. Workflow follow-up

- [ ] 9.1 Code review gate (reviewers, visual review for the changed text).
- [ ] 9.2 Archive in this PR; update the Purpose of `content-import` (large PDFs, the page choice, page numbers of the file).
- [ ] 9.3 At the archive, one comment on #1227 with `scripts/flow/issue-comment` (D26): the 409 branch is done, with the text of D23, which differs from #1227's wording; the client uses the same grammar with `[0-9]` and `' '` only, not `\s` or `trim()`; it cannot know 2000 and shows a 400 at `pages`; `maxPdfPages` and `sourcePage` exist; a body over Caddy's limit gets an empty 413, on HTTP/3 perhaps no answer, so the size check before sending (`ImportUpload.tsx:240-244`) stays.
- [ ] 9.4 Right before the merge: the migration number again; mark the PR ready for the final code owner review.
