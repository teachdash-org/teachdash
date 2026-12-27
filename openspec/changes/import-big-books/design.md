## Context

Line numbers are of `origin/main` 55f9b1b6f. Short names: `J` = `backend/src/main/java/com/teachdash`, `T` = `backend/src/test/java/com/teachdash/imports`. No new dependency.

The upload already streams: Caddy does not buffer, Tomcat writes a part to disk (`file-size-threshold=0`), the service copies it into the storage, the render reads a copy on disk in its own process. So 250 MB needs new limits, not a new path.

## Path of the choice

1. `ImportController.upload` (`J/imports/api/ImportController.java:53-60`) takes `HttpServletRequest` instead of `@RequestParam MultipartFile`, so that the place is taken before the body is parsed (as `MediaController:52-60` does). It reads the part with `getFile("file")` first (this parses, and Spring wraps the parse errors), then `getParameterValues("pages")` and `getFiles("pages")`.
2. `ImportService.upload` (`J/imports/domain/ImportService.java:138-178`): file, type, then for a PDF only the choice. A new `PageChoice` (`J/imports/domain`) gives a sorted list or nothing. It refuses a file part named `pages`, more than one value, more than 500 characters (first), and then anything outside `sp* item (sp* "," sp* item)* sp*`, `item = num (sp* "-" sp* num)?`, `num = [0-9]+`, `sp` = U+0020. Numbers are bounded by `max-pdf-document-pages` before they are turned into an int, and the pages of the ranges are counted against `max-pdf-pages` before any list is built. Every refusal is `ApiException.fields([pages, INVALID_FORMAT])`.
3. The row: `import_files.page_choice` (null = whole file), written by `insertProcessing` as `cast(:choice as integer[])`, read by `RENDER_ROW` (`ImportFileRepository.java:69-72, 113-151`).
4. `ImportRenderHandler` (`:64-65, :127-186`) puts the choice and `max-pdf-document-pages` into `RenderLimits` only when the row has a choice (D24). `RenderLimits` keeps its present constructor, which means no choice and no document limit, and the handler uses it for a row without one, so `ImportRenderJobTest:104`, which compares the whole record, stays as it is.
5. `ChildProcessPdfRenderer` (`:103-127`): with a choice, the max-pages argument is the document limit and a 7th argument holds the numbers, comma separated. Without one, the command line is as today.
6. `PdfRenderMain.render` (`:113-156`), with a choice: encrypted, page count, document limit, tree count (as today), then the largest number past the count: `fail PDF_PAGE_OUT_OF_RANGE`; then the wrong-page check; then scales for the chosen pages only; then `pages <k>`, and `page <number in the file> <w> <h>` with the file `page-<number>.jpg` for each.
7. Parent (`:236-299`): `count` must equal the size of its own list and the number of line k must be `chosen[k-1]`, else "out of protocol". `PDF_PAGE_OUT_OF_RANGE` joins `OPENING_CODES` (`:39`), so it is not retried. `RenderListener.page` still gets `n` = k; the handler sets `sourcePage = chosen[k-1]`. The render never checks the choice against `max-pdf-pages` (D16).

## Wrong page

For a PDF whose inner `/Count` values are wrong but add up, `document.getPage(i)` can return another page than the i-th of the tree. Today such a file fails at its last page; rendering only chosen pages could deliver the wrong one as if right. So the child walks `document.getPages()` in order up to the largest chosen number and requires, for each chosen number, `getPage(number - 1)` to be the same `COSDictionary`. Else, or if the lookup throws, `PDF_UNREADABLE` (D12).

## Order of checks and uploads in progress

Order: (place) file, type, `pages`, size, quota, processing limit. The last two run unlocked before the store (refuses early, no write) and again in `insert` (`:218-240`) under the teacher row lock, which decides. The processing limit counts the teacher's rows with status `processing`; images do not ask it.

Places: a request is large when `getContentLengthLong()` is -1 or above `image-max-bytes + 65536`. A large one takes a place in a `TeacherPlaces` of 2 (`J/imports/domain/TeacherPlaces.java`) around the whole handler, in try-with-resources, so every way out gives it back. `TeacherPlaces.acquire` throws 429: add `tryAcquire` returning an `Optional<Place>`, used by `acquire`, and throw 409 `IMPORT_PROCESSING_LIMIT` (`ApiException.conflict`) here. About 45 production lines; the ceiling is 80.

- Counted in memory, per instance; a restart clears it.
- A stalled client holds its place until Tomcat's read timeout (60 s idle). A very slow one holds it for as long as it sends. It blocks only that teacher.
- The 409 of a third large upload is sent before its body is read, and Tomcat swallows only 2 MB of the rest: the browser may see a closed connection and not the 409, and the web app then shows "The connection was lost" with "Try again". Not measured; task 8.1 measures it through Caddy with 200 MB over HTTP/2 (D25).
- So the 409 can have two causes, two imports in work or two uploads in progress (also a stalled one with nothing in the list). The notice text names both (D23).
- Nothing before the controller may read a parameter of this request (the CSRF token is read from the header only).

## Quota

`usage` (`ImportFileRepository.java:232-240`) becomes:

```sql
select coalesce(sum(case when f.status = 'processing'
         then (select coalesce(sum(p.size_bytes), 0) from import_pages p where p.import_id = f.id)
         else f.size_bytes end), 0) as bytes, count(*) as count
from import_files f where f.teacher_id = :teacher
```

- PDF upload (`requireRoom`, `ImportService.java:337-342`): refused when `bytes >= quota` or `count >= max`. Image: unchanged, `bytes + size > quota`.
- Render (`ImportRenderTransactions.java:116-130`), under the teacher and import locks: over the quota when `usage.bytes + page.sizeBytes > quota`. The usage already holds the earlier pages of this import. `size_bytes` stays `max(pdf, pages)`. Changing the query without this line would count the pages short by the PDF size.
- `finish` sets `size_bytes` to the page total, so the usage does not move at `ready`. Every write of counted bytes is checked under the teacher lock: ready imports never pass the quota.
- An image accepted while a PDF is in work can make that render end `IMPORT_QUOTA_EXCEEDED`.

## Migration V61

```sql
alter table import_files add column page_choice integer[]
    check (cardinality(page_choice) >= 1 and 1 <= all (page_choice));
alter table import_pages add column source_page integer check (source_page >= 1);
```

Both nullable, no backfill, no table rewrite. The mapper reads `source_page` null as `n`. The number is 40 nowhere in the database.

Renumbering: the next free number against `origin/main`, looked at when the branch is made, before the code gate (with `git merge-tree --write-tree HEAD origin/main`) and right before the merge. Main ends at V60 and no open PR has a migration (2026-12-27). A renumbered file must be above the highest number on main; a migration on main is never edited.

## `sourcePage` and the part name

`ImportPage` gets `sourcePage` (the present 6-argument constructor stays, with `sourcePage = n`); `insertPage` writes it; `ImportPageResponse` returns it; the limits get `maxPdfPages`. `n` stays the key of the image URL, the crop and the drafts. `PageSaver.save` (`J/imports/domain/draft/PageSaver.java:180-216`) keeps its signature and gets a second one with the number for the name; `DraftRunTransactions:149` reads the page row's `sourcePage` and passes it.

## Limits per layer

| Layer | Limit | Over it |
| --- | --- | --- |
| Caddy `@importUpload` | `max_size 265MB` (265000000) | with a length, the backend's JSON still arrives (Caddy does not refuse on the header); chunked: usually Caddy's empty 413 (6 of 7 runs), sometimes the JSON (D9) |
| Tomcat / Spring multipart | 263192576 (file and request) | 413 `FILE_TOO_LARGE`, `limitBytes` 262144000 (also for an image); with a length at once and the connection is closed, chunked after the whole body |
| Service, PDF | 262144000 | 413, same body, after the whole upload |
| Service, image | 10485760 | 413, `limitBytes` 10485760 |
| Other upload routes | Caddy 32MB, their own service limits | unchanged (D8); direct to the backend a body up to 263192576 is now parsed before the kind limit answers |

Measured in research with the new limits: every answer above, 262144000 passes and 262144001 is 413.

The default of `pdf-max-bytes` stands in three places: `ImportRenderProperties.java:13`, `J/media/domain/MediaService.java:79`, `docs/deployment.md:45`. Also `application.properties:64-65` (multipart) and its comment at `:90`, `infra/Caddyfile:47-57` (comment and `max_size` of `@importUpload` only).

## Risks / Trade-offs

- **Disk, not memory.** An upload holds at most 2 copies (Tomcat temp and storage, later storage and work copy). Two uploads of 227 MB at once peaked at 957 MB. A `processing` import keeps up to 250 MB in the storage outside the quota. Nothing bounds all teachers together; the free disk of the VPS is not known.
- **Memory** stays: backend peak RSS 460-474 MB, Caddy 46-49 MB, render process about 890 MB.
- **A kill during an upload** leaves `upload_*.tmp` under `/tmp/tomcat.*` until the container is recreated (D13).
- **Rollback.** The old version starts on V61 (Flyway ignores a later migration) and its inserts name their columns. A queued choice is ignored: it renders the whole file, more than 40 pages fail `PDF_TOO_MANY_PAGES` (upload again), up to 40 become `ready` with all pages (more than asked, nothing lost; null `source_page` then reads rightly as `n`). It counts PDF bytes again, so a large one may fail `IMPORT_QUOTA_EXCEEDED`, and it names parts "Page n". The Caddyfile is rolled back with it.
- **Two versions for a moment** (`docker compose up -d`, one backend): either may claim a queued render, with the same effects as above. The places are per instance.
- **The declared length** (`researcher-5.md`): Caddy passes `Content-Length` on over HTTP/1.1, 2 and 3 and Chromium sends it, so a small image from the browser takes no place. A body sent without a length takes one, also a small image. Not measured: Safari, Firefox, sizes above 33 MB.
- **Over Caddy's limit on HTTP/3**, Chromium got no answer at all in the measurement (cause not determined).
- **An upload longer than the session timeout**, and a slow real network, were not tried.

`docs/deployment.md`, "PDF import" (the text to add; the table gets `max-pdf-document-pages` 2000 and the new default):

> A PDF above 263192576 bytes also needs a higher `spring.servlet.multipart.max-file-size` and `max-request-size`, and above 265 MB (decimal) a higher `max_size` of the import upload in `infra/Caddyfile`.
>
> Disk: for a moment an upload takes twice the file (the temporary file and the stored copy), and a render twice the file (the stored PDF and its work copy) and the pages. Two uploads of 227 MB at once took 957 MB; a teacher's two PDFs in work keep up to 500 MB outside the quota, and nothing checks the free space or limits all teachers together. A backend killed during an upload leaves `upload_*.tmp` in its temporary directory until the container is recreated. A body over 265 MB that the backend does not refuse first gets an empty 413 from Caddy (seen with a chunked body), over HTTP/3 perhaps no answer.

## Logs

No new line. A refusal logs nothing about `pages` or the file name; the render line is as today (ids, counts, outcome).

## Not done, and why

No free-space check or global cap (D7); no sweep of Tomcat's part files (D13); no change to the other upload routes (D8); `spring.servlet.multipart.location` stays; no `web-import` scenario (D15). A repeated upload and a broken file behave as on `main` (D20).

## Tests: how each state is held, what is red on `main`, and the break of each scenario

One test method per scenario; every method fails on `main` at its THEN (D22). New helpers in `T/support`: a raw-socket multipart sender for the import route (any parts, a declared or chunked length, a body sent in part and then held, completed or closed, a read timeout for an answer), a put gate and a put failure switch in the test storage configs, and new invented fixtures in `PdfFixtures` (numbered pages of distinct widths, wrong inner counts, a page of no area as page 2). "Held upload" tests wait until two server threads more than before are in Tomcat's `parseParts` (`org.apache.catalina.connector.Request`, on the stack while a body is read, on `main` and in the new code; found by looking at stacks, as `support/HeldBodyRequest` does). The wait has a deadline of 20 s and then goes on. A read of an answer also ends after 20 s, below Tomcat's 60 s read timeout, and gives "no answer" as a value that the assertion of the THEN compares, so nothing fails in the set-up. Choices and page rows are read and, for old or queued states, written by SQL. Render tests use `ImportRenderTestBase` (`max-pdf-pages` 39, quota 10000000, 100 imports, PDF 200000) with the scripted renderer delegating to the real child, or holding.

| Scenario | Test (`T/api`) | State | First assertion red on `main` | Break that fails it |
| --- | --- | --- | --- | --- |
| R24-S1 | `ImportPdfSizeTest`; production app as `ImportProductionLimitsTest` | multipart 201000 | the 200000-byte PDF is 201 (409: over the quota) | `>=` for `>`; old multipart value; the multipart limit as the media kind limit |
| R24-S2 | `ImportPdfQuotaTest` | rows by SQL | teacher A gets 201 (409) | `>` for `>=`; old rule `used + size` |
| R24-S3 | same | worker off | `usedBytes` 1000 (2500) | count `size_bytes` of processing rows; drop the row from `count` |
| R24-S4 | `ImportPdfRenderQuotaTest` | scripted pages | the upload is 201 (409) | render check compares `usage + max(pdf, pages)` |
| R24-S5 | same | PDF row and job by SQL | the PNG is 201 (409) | leave the render check out |
| R24-S6 | same | render held after page 1 | `usedBytes` 0 after the delete (the other PDF's size) | count `size_bytes` of processing rows |
| R24-S7 | same | `support/Parallel` | both uploads are 201 (409) | keep `used - row.sizeBytes + size` in the render check |
| R24-S8 | `ImportProcessingLimitTest` | `support/Parallel`, puts held at the gate so all three pass the early check | exactly 2 of the three are 201 (3) | remove the locked check |
| R24-S9 | `ImportProcessingLimitRenderTest` | every job but the one to end postponed by SQL; scripted runs | the first further PDF is 409 (201) | count failed or ready rows |
| R24-S10 | `ImportUploadPlacesTest` | held sockets | first line of the THEN: the header-only request with `Content-Length: 100000` is 409 (no answer after 20 s) | take the place after parsing |
| R24-S11 | same | held sockets | the `Content-Length: 66537` request is 409 (no answer after 20 s); the 66536 one before it is 413 on `main` too | `>=` for `>`; treat unknown length as small |
| R24-S12 | same; `multipart.location` set to a test directory | held, closed and refused requests; after a close, retry until a deadline | first line of the THEN: the third, sent first while two are held, is 409 (no answer after 20 s) | give the place back only on success |
| R25-S1 | `ImportPageChoiceRenderTest`, media limits raised | real child | `n` 1 has `sourcePage` 2 (5 pages, no `sourcePage`) | store `source_page = n` |
| R25-S2 | same | real child | `sourcePage` 1 and 2 (absent) | leave `source_page` out of the response for images |
| R25-S3 | `ImportReadTest` | rows without the column | `sourcePage` 1 and 2 (absent) | read null as 0 |
| R25-S4 | `ImportDraftSourcePageTest` (a file of its own) | rows by SQL, draft jobs | the parts are "Page 7" and "Page 200" ("Page 1", "Page 2") | name by `n` |
| R36-S1 | `ImportPagesUploadTest` | row by SQL | the choice on the row is [12] (none) | drop the sort, or the blank rule |
| R36-S2 | same | | the first answer is 400 (201) | loosen the grammar (`trim()`, `\s`, `\d` with Unicode) |
| R36-S3 | same | | the first answer is 400 (201) | remove, one at a time: below 1, descending, repeated, document limit, overflow guard |
| R36-S4 | `ImportPageChoiceRenderTest` (39) | | "1-40" is 400 (201) | count against 40; remove the length check; a fixed 40 in `maxPdfPages` |
| R36-S5 | `ImportPagesUploadTest` | raw sender | "12" and "13" is 400 (201) | use `@RequestParam String`; drop the file-part rule |
| R36-S6 | same | | the PDF with "abc" is 400 (201) | check `pages` before the type branch |
| R36-S7 | `ImportPdfOrderTest` | recording storage | the third answer is 400 at `pages` (413) | swap two checks; remove the early processing check (a write appears) |
| R36-S8 | `ImportPageChoiceRenderTest` | real child | the import is `ready` (`PDF_TOO_MANY_PAGES`) | render by position instead of by choice |
| R36-S9 | same | | the first import has 1 page (3) | remove the past-the-last check |
| R36-S10 | `ImportDocumentLimitTest` (property 3) | real child | the 4-page import is `failed` (`ready`) | use `max-pdf-pages` for a chosen document |
| R36-S11 | `ImportPageChoiceRenderTest` | real child | the import of page 1 is `ready` (`failed`) | compute scales for all pages |
| R36-S12 | same | real child | the import of "1" is `ready` (`failed`) | remove the same-object check |
| R36-S13 | same | running job, expired lease, by SQL | two pages with `sourcePage` 2 and 4 (five pages) | read the choice only at the first attempt |
| R36-S14 | same | row by SQL | `ready` with 40 pages (`PDF_TOO_MANY_PAGES`) | check the choice against `max-pdf-pages` in the render |

In R24-S12 the claim that a closed connection leaves no file rests on Tomcat, which deletes its part files itself, and on the service never being reached: no line of this change can be broken to fail that claim alone. The method is proven by its break. R1-S20 must stay green; its client sends a length.

## Estimate of production lines

Grammar 60; upload, order, processing limit, quota rule 65; places 45; properties, limits, responses 35; repository, migration, `ImportPage` 70; handler, transactions, limits, parent 90; `PdfRenderMain` 50; drafts and names 20; web app 10. About 445, under the 800 for one PR.

## Migration Plan

Deploy as usual: Flyway adds the two columns at start. Rollback: see Risks.

## Open Questions

None.

## UI design

### screens touched
The upload block of the import page (`ui/ImportUpload.tsx:261-266`): only the text of a 409 notice.
### layout (desktop and 360 px)
No change.
### states per screen (empty, error, loading, disabled, success)
Error: a 409 with `IMPORT_PROCESSING_LIMIT` shows the new text in the present notice, at the same place, with the same look and focus and no "Try again". Other 409 codes keep the quota texts. All other states: no change.
### copy (i18n keys and text)
`imports.errors.processingLimit`: en "Two files are still being uploaded or prepared. Wait for one to finish.", ru "Два файла ещё загружаются или готовятся. Дождитесь, пока один из них будет готов." (D23).
### a11y (focus order, keyboard, aria-*)
No change.
### components and tokens (reused or new)
The present error notice. No new component or token.
### visual plan
No change of hierarchy, tokens, layout or density.
### live-check items
The 409 `IMPORT_PROCESSING_LIMIT` notice in ru at 360 px, on `/teacher/imports`, as a teacher with 2 PDFs in work.
### design rules in play
valid for this change only; on a conflict `design-code.md` wins

- `.agents/design/design-code.md#States`: "A form-level error is a banner."
- `.agents/design/design-code.md#Copy and languages`: "UI copy is neutral, sentence case, second person, no apologies (project rules C1, C10)." Russian: "messages are in the imperative"; "No «пожалуйста», even where the English copy keeps \"Please\"."; "Always write ё"; "text wraps and is never truncated".
- `.agents/design/project-rules.md#Resolved conflicts`, C10: "Copy is neutral, in the second person, with no apologies. A message says what happened and how to fix it."
### shot list
- 409 processing-limit notice: no shot: only a text in an existing notice, covered by Vitest.
