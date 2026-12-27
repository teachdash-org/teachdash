## Why

A PDF import takes at most 30 MB and 40 pages. The two textbooks tried on 2026-12-26 have 71 MB / 177 pages and 221 MB / 226 pages, so neither can be uploaded (#1226, split from #1220).

## Clarifications

The run is unattended: the engineer was not asked. Questions and decisions were taken on the engineer's delegation by the main agent (M) or the orchestrator (O). The issue's "Decisions" stand. The deviations from it are listed below.

### Checks against main

- Checked on `origin/main` 852b2cb51 (2026-12-27). `content-import` has R1-R23, R26 and R33: R24 and R25 are free. Reserved by open issues: R27-R29 #1233, R30 #1237, R31-R32 #1234, R34 and R35 #1285.
- Checked again on 31ce7b94d (only #1329, web-media, merged since): V59 is still free, and the draft PR #1339 holds R34 and R35. R24, R25 and R36 are held by nobody else (checked against all 9 open PRs and the open issues that name `content-import`, D27). R36 is beyond the two numbers the issue reserves (D21); compared again at the branch.
- #1335 (merged) adds R26 and changes no upload or render file.
- Checked at the branch, `origin/main` 55f9b1b6f (2026-12-27): #1339, #1336 and #1337 are merged. R34 and R35 are on main; R1, R2, R4, R5 and R15 are unchanged there; none of the 4 open PRs touches `content-import` or has a migration. R24, R25 and R36 are still free.
- Migration: main ends at V60 (V59 #1337, V60 #1336). V61 is used here (D18).
- #1285 (PR #1339, merged since) adds R34 and R35 and modifies R11 and R26; this change modifies neither R11 nor R26. No open PR changes R1, R2, R4 or R5. The open issues #1234 (R2, R3) and #1180 (wording of R5-S1) have no PR yet; whoever merges second takes both edits.
- Limits today: PDF 31457280, multipart 31522816, Caddy 32MB (32000000). New: 262144000 < 263192576 < 265000000.

### Decisions

- D1 (M) `pages`: items split by commas, an item is a number or `a-b`; only U+0020 as space, only ASCII digits, leading zeros allowed; the raw text is at most 500 characters, checked first; a range is counted before any list is built. Blank is absent.
- D2 (M) The field twice, a query value plus a body value, or a file part named `pages`: 400 `VALIDATION_FAILED` at `pages` `INVALID_FORMAT`. The raw values are read, never a joined string. For an image nothing of it is looked at. (O) One value in the query string alone counts as the field.
- D3 (M) Order: file, type, `pages`, size, quota, processing limit. Quota and processing limit are decided under the teacher's row lock; an unlocked check before the store only refuses early.
- D4 (M) With `pages`, a document of more than `max-pdf-document-pages` (2000) pages fails with `PDF_TOO_MANY_PAGES`, and a chosen number above that property is 400 at the upload. **Engineer must look: the issue lists neither as a cause of 400.**
- D5 (M) The most pages of a choice is the property `max-pdf-pages`, not the number 40.
- D6 (M) The choice is sorted ascending; `n` is 1..k in that order.
- D7 (M) At most 2 uploads of one teacher in progress, taken before the body is parsed, given back on every way out, answered 409 `IMPORT_PROCESSING_LIMIT` (which requests take one: D19). No free-space check and no global cap. **Engineer must look: each upload holds 2 copies for a moment (two 227 MB uploads at once: 957 MB), teachers together are not bounded, and the free disk of the VPS is not known.** Not in the issue.
- D8 (M) The other upload routes keep their own checks and Caddy's 32MB; one test per route shows that its own limit still answers (both claims are in the method of R24-S1, D22).
- D9 (M) The empty 413 of Caddy for a chunked body over 265 MB is accepted and documented (6 of 7 runs; a browser sends a length).
- D10 (M) `import_pages.source_page` is nullable and read as `coalesce(source_page, n)`; the choice is a nullable `integer[]` on `import_files`. The issue says "existing rows: n": they read as `n`, without a backfill.
- D11 (M) Quota: `size_bytes` of a processing PDF stays the file size (or the page total when larger) and is what the API returns as `sizeBytes`. The usage leaves the PDF in work out and counts its rendered pages. The check per rendered page changes with it. A PDF upload is refused when the used bytes already reach the quota; an image keeps its rule.
- D12 (M) Each chosen page must be the same object as the page at that position of the document's own page iteration, else `PDF_UNREADABLE`. A broken page that is not chosen does not fail the import.
- D13 (M) `upload_*.tmp` of Tomcat after a kill: documented, no sweep in this change.
- D14 (O, on M's rule) R15 is not modified: it says "Page N" and never says what N is, and all its scenarios have source page = `n`. R25 says N is the source page.
- D15 (M) A small frontend fix in this change: `ImportUpload.tsx` branches on the code of a 409; one text (D23). Vitest cases for both codes. No `web-import` scenario (a change has one layer of scenarios; #1227 plans this one); the Vitest titles carry no scenario ID. `web-import` R1-S16 stays true.
- D16 (O) The render does not check the choice against `max-pdf-pages` again. The child checks a chosen document only against the document limit; the parent compares each page with its own list.
- D17 (O) The in-progress limit, the processing limit and the quota rule belong to R24. MODIFIED: R1, R2, R4, and R5 by D28. (The number of ADDED requirements: D21.) R15 stays, although the issue lists it as MODIFIED.
- D18 (O) The migration is V61 here (V59 in the drafts, taken on main since); compared again before the code gate and right before the merge.
- D19 (M) A request takes a place only when its `Content-Length` is above the image limit plus 65536 bytes (10551296 in production) or is not given. Measured (`researcher-5.md`): Caddy passes the length on over HTTP/1.1, 2 and 3 and Chromium sends it, so an image from the browser takes no place. Not measured: Safari, Firefox, sizes above 33 MB. Images and `content-import` R1-S20 stay as they are.
- D20 (M) `main`'s behaviour stays for a repeated and for a broken upload. The same file sent twice makes two imports, each with its file. A broken file that starts with `%PDF-` is 201 and then a `failed` row with no stored file, which counts as one import until it is deleted or its retention ends. **Engineer must look: the engineer's data check reads "no row" for both.**
- D21 (M) A third ADDED requirement, R36 (the number: D27): the closed list of the `pages` field and what a wrong choice does. R24 keeps the size, the places, the processing limit and the quota; R25 the page numbers.
- D22 (M) No exception to the Red rule: every test method of pass 1 fails on `main` at its THEN.
- D23 (M's rule, text by O) One text for both causes of the 409: en "Two files are still being uploaded or prepared. Wait for one to finish.", ru "Два файла ещё загружаются или готовятся. Дождитесь, пока один из них будет готов." **Engineer must look: it differs from the wording in #1227, which did not know uploads in progress.**
- D24 (O) The document limit goes into `RenderLimits` only with a choice, so `ImportRenderJobTest:104` stays as it is.
- D25 (M) The experiment of the code phase does not measure the `Content-Length` again; it measures the early 409 through Caddy while a large body is still being sent.
- D26 (M) At the archive, not before: one comment on #1227 with `scripts/flow/issue-comment`, with what is done and that a body over Caddy's limit gets an empty 413, on HTTP/3 perhaps no answer, so the size check before sending must stay.
- D27 (M) The third ADDED requirement is R36: the draft PR #1339 (#1285) adds R34 and R35. Checked 2026-12-27 against `origin/main` 31ce7b94d, all 9 open PRs and the open issues that name `content-import`: R24, R25 and R36 are held by nobody else. This replaces the number first taken in D21; D21 is right in the rest.
- D28 (M) R5 is MODIFIED too, as the issue says: its first sentence is false with a choice. This replaces "R5 stays" in D17. No open PR changes R1, R2, R4 or R5: #1339 modifies R11 and R26. The open issues #1234 (R2, R3) and #1180 (wording of R5-S1) have no PR yet; whoever merges second takes both edits.
- D29 (O) A test that holds uploads waits until two server threads are in Tomcat's `parseParts` (a frame that main and the new code both have); the wait has a deadline and then goes on, so that a missing behaviour fails at the THEN and not in the set-up.
- D30 (M) R24 says that the refusals for size and quota keep their limit fields, and that the processing limit is checked after the quota.

### Deviations from the issue

- D4: a second and third cause of failure for a chosen import: 400 for a number above 2000, `PDF_TOO_MANY_PAGES` for a longer document.
- D7: a limit of uploads in progress, which the issue does not have.
- D14, D17: R15 is not modified, although the issue lists it as MODIFIED.
- D20: the engineer's data check asks that a repeated upload, or one that is no real PDF, leaves no file and no row. A repeat makes a second import with its file; a broken `%PDF-` file leaves a `failed` row with no file.
- D21: three ADDED requirements, one more than the numbers the issue reserves.
- D23: the 409 text is not the wording of #1227.
- D15: a small frontend fix, although the issue leaves the UI to #1227.
- The issue asks the docs for disk space of "about three times the file". That is not enough for two uploads at once; the docs give the measured numbers.

### Research angles and conclusions

Agreed by the orchestrator (no engineer in an unattended run).

- The upload, request to row: nothing holds the file in memory; 2 disk copies in the request and 2 in the render. The usage query and the render's quota check must change together. Tomcat's part file left by a kill is swept by nobody.
- A PDF of 217 MiB and 226 pages, measured: backend peak RSS 460-474 MB, Caddy 46-49 MB, render 43 s, render process about 890 MB. Every oversize answer is 413; a chunked body over 265000000 through Caddy usually gets an empty 413.
- The `pages` grammar and how it arrives: a `String` parameter would join repeated values into a valid list, so the raw values are read. Research found R1, R2 and R4 becoming false; R5 does too (D28).
- The render of chosen pages: rendering only chosen pages can silently give the wrong page for a PDF with wrong inner page counts, so D12. `source_page` NOT NULL would break a rolled-back version, so D10.
- The length of an upload through Caddy: passed on over HTTP/1.1, 2 and 3; Chromium sends it, so D19.
- The web app: it shows every upload 409 as "no space", so D15. Everything else is ignored or has a clear text.

## What Changes

- A PDF up to 250 MiB is accepted. The upload may name pages (`pages`); only those are rendered and kept.
- New failure code `PDF_PAGE_OUT_OF_RANGE`, new conflict code `IMPORT_PROCESSING_LIMIT`, new property `teachdash.import.max-pdf-document-pages`.
- A teacher has at most 2 `processing` imports and at most 2 large uploads in progress.
- A PDF import fails only when a page it has to take cannot be rendered: a broken page that is not chosen does not fail it.
- The PDF in work no longer counts in the quota.
- Each page returns `sourcePage`; the limits return `maxPdfPages`; a drafted part is named by the page's number in the file.
- Migration V61.
- The web app shows its own text for `IMPORT_PROCESSING_LIMIT`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `content-import`: ADDED R24, R25 and R36; MODIFIED R1, R2, R4, R5.

## Impact

- `backend/` (imports, media's copy of the PDF limit, migration, configuration).
- `infra/Caddyfile` (`@importUpload` only), `docs/deployment.md`.
- Three places in `frontend/src`: `ui/ImportUpload.tsx`, `i18n/en.json`, `i18n/ru.json` (and their Vitest file).
- No new dependency.

## Out of scope

- The page choice in the web app, `sourcePage` in the viewer, the text for `PDF_PAGE_OUT_OF_RANGE` (#1227).
- Adding pages to a ready PDF import; resumable upload.
- A free-space check, a cap over all teachers, a sweep of Tomcat's part files.
- As on main today: a full disk in Tomcat's temp directory answers 400 `MALFORMED_REQUEST`; a field of 2 MB or more, or more than 50 parts, answers 413 `FILE_TOO_LARGE`; the same file twice makes two imports, and a broken `%PDF-` file leaves a `failed` import with no stored file (D20).
