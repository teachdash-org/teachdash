# web-import Specification

## Purpose
Lets a teacher bring a photo or PDF of a textbook page into the web client: upload it, see and delete the imported files, and view their pages as the stored pixels that later import steps work on.

## Requirements

### Requirement: R1 The teacher uploads a file for import

The teacher page `/teacher/imports`, opened by "Import from a file" on the lesson page, SHALL upload one chosen, dropped or pasted JPEG, PNG or PDF of a type the import limits list, and show those limits. An image SHALL be sent re-encoded: upright, without Exif, at most 4000 px long. The upload SHALL show progress and be cancellable, and each failure SHALL have its own text. Nothing of a file SHALL be logged, stored in the browser or sent elsewhere.

#### Scenario: web-import/R1-S1 The lesson page has "Import from a file"
- **GIVEN** the lesson "Greetings" (id `l1`) of the course `c1` loaded, and in further runs the lesson held, failed, not found, in select mode, and in the phone editor view
- **WHEN** the lesson page is shown
- **THEN** in the loaded run a quiet link "Import from a file" with the `plus` icon stands after "Select" in the outline head's row, is the next tab stop after it, and has the address `/teacher/imports?courseId=c1&lessonId=l1`
- **AND** while held or failed an unseen placeholder keeps its place, not focusable and not in the accessibility tree
- **AND** in the not-found, select-mode and editor-view runs there is no such link

#### Scenario: web-import/R1-S2 The link asks before unsaved changes are lost
- **GIVEN** the lesson page with an item open with unsaved changes
- **WHEN** the teacher presses "Import from a file", presses "Keep editing", presses it again and then "Discard changes"
- **THEN** each plain press opens the "Discard changes?" dialog with the address unchanged, "Keep editing" keeps the typed values with focus on the link, and "Discard changes" opens the imports page
- **AND** a Cmd, Ctrl, Shift, Alt or middle click opens no dialog and is not prevented

#### Scenario: web-import/R1-S3 The page, its upload area and the way back
- **GIVEN** the limits answer JPEG and PNG of 10 MB each, 200 MB quota with 12 MB used, 100 imports with 3 used and retention of 14 days
- **WHEN** the teacher opens `/teacher/imports?courseId=c1&lessonId=l1`, in a second run `/teacher/imports`, and in a third run with only `courseId`
- **THEN** the h1 reads "Import from a file", the primary button "Choose file" stands in an area with the hint "Drop a file here or paste a screenshot", and the page shows "JPEG or PNG, up to 10 MB.", "Used: 12 MB of 200 MB, 3 of 100 files" and "Files are deleted after 14 days."
- **AND** in the first run "Back to the lesson" (at 360 CSS px the title bar's back button) leads to `/teacher/courses/c1/lessons/l1`, and in the other runs there is no way back
- **AND** no rail item is current, and a student, an admin and a signed-out visitor do not get the page

#### Scenario: web-import/R1-S4 The limits are loading or cannot be read
- **GIVEN** the limits request held, and then failing, with the list answering
- **WHEN** the page is shown, and the teacher then presses "Try again" with the limits answering
- **THEN** while held the upload part reads "Loading…" and has no "Choose file"
- **AND** after the failure an alert "The upload limits could not be loaded." with "Try again" stands in its place, no file can be picked, dropped or pasted, and the list works
- **AND** the retry shows the upload area

#### Scenario: web-import/R1-S5 Only the types the server lists are offered
- **GIVEN** limits that list JPEG and PNG, and in a second run also `application/pdf` with 30 MB, and a type the client does not know
- **WHEN** the upload area is shown
- **THEN** the file picker accepts JPEG and PNG and the line reads "JPEG or PNG, up to 10 MB."
- **AND** in the second run it also accepts PDF, never the unknown type, and the line reads "JPEG or PNG up to 10 MB, PDF up to 30 MB."

#### Scenario: web-import/R1-S6 An image is re-encoded and a PDF is sent as it is
- **GIVEN** a JPEG and a PNG of 6000 by 3000 pixels with Exif data, a PNG of 800 by 600 and, with PDF listed, a PDF
- **WHEN** the teacher picks each in turn
- **THEN** each image is decoded with its Exif orientation applied and sent as the multipart part `file`: the JPEG as JPEG at quality 0.92 and 4000 by 2000 with no Exif segment, the large PNG as PNG at 4000 by 2000, the small PNG as PNG at 800 by 600
- **AND** the PDF's bytes are sent unchanged, a file is typed by its first bytes and not by its name, and no request carries the file's own name

#### Scenario: web-import/R1-S7 Progress and the busy state
- **GIVEN** the page with a picked file "page.jpg", its preparation held and then its upload held
- **WHEN** the file is picked with "Choose file" and the upload reports half of the bytes
- **THEN** while preparing the page reads "Preparing page.jpg…", and while uploading it shows the name, the size, a progress bar named "Upload progress: page.jpg" at 50%, and "Cancel"
- **AND** "Choose file" is disabled, focus is on "Cancel", "Uploading page.jpg…" is announced once and no percentage is announced

#### Scenario: web-import/R1-S8 A successful upload
- **GIVEN** the page on `?courseId=c1&lessonId=l1&page=2`
- **WHEN** an upload answers 201
- **THEN** a success status reads "page.jpg uploaded." with a link "Open" to `/teacher/imports/{id}?courseId=c1&lessonId=l1`
- **AND** the teacher stays on the list, which shows page 1 with `courseId` and `lessonId` kept, the limits are read again, and focus, if it was in the upload part or on `<body>`, is on "Choose file"
- **AND** in a second run, with focus moved to "Back to the lesson" before the answer, focus stays there
- **AND** in a third, with focus on a row's link of page 2, that row leaves the list and focus goes to "Choose file"

#### Scenario: web-import/R1-S9 Cancel and leaving stop the upload
- **GIVEN** an upload in progress on `?page=2`, and in a second run one being prepared
- **WHEN** the teacher presses "Cancel", and in further runs leaves the page by a link
- **THEN** after "Cancel" the request is aborted or never sent, a status reads "Upload canceled.", no error is shown, focus is on "Choose file", the list shows page 1 and the limits are read again
- **AND** leaving aborts it with no question, and nothing from it shows on a later visit

#### Scenario: web-import/R1-S10 Paste
- **GIVEN** the upload area shown, with focus on the page
- **WHEN** the teacher pastes, in separate runs: a screenshot; an image file copied from a file manager; a text file; plain text; an image while focus is in a text field; an image while a dialog is open
- **THEN** the screenshot is sent as PNG and the copied image in its own type, both at once without a further press
- **AND** the text file is refused with the unsupported-type message
- **AND** in the last three runs nothing is sent, no message appears and the paste is not prevented

#### Scenario: web-import/R1-S11 Drop
- **GIVEN** the upload area shown
- **WHEN** a file is dragged over the area and dropped there, and in a second run dragged and dropped elsewhere on the page
- **THEN** over the area it is highlighted, and the dropped file is uploaded at once
- **AND** a drop elsewhere sends nothing and its default is prevented, so the browser does not open the file, also while the limits are loading or failed

#### Scenario: web-import/R1-S12 One file at a time
- **GIVEN** the upload area shown
- **WHEN** two files are dropped or pasted together, and in a second run a file is dropped or pasted while another is being prepared or uploaded
- **THEN** in the first run only the first is sent, and in the second the running upload goes on and the new file is not sent
- **AND** in both a status reads "Only one file at a time.", which goes when the next upload starts

#### Scenario: web-import/R1-S13 A file that cannot be used is refused before sending
- **GIVEN** the upload area with JPEG and PNG listed
- **WHEN** the teacher picks, in separate runs: a GIF; a WebP; a PDF; a text file named `.jpg`; a file with a JPEG signature that the browser cannot decode
- **THEN** nothing is sent, and an alert above the upload area reads "Use a JPEG or PNG image" (with PDF listed: "Use a JPEG or PNG image, or a PDF"), for the last file "This image could not be read. Save it again and upload it."
- **AND** focus is on the alert's wrapper, there is no "Try again", and a new pick clears the alert

#### Scenario: web-import/R1-S14 The size is checked on what would be sent
- **GIVEN** a limit of 10 MB for images and 30 MB for PDF
- **WHEN** the teacher picks, in separate runs: a 12 MB JPEG that re-encodes to 2 MB; a PNG that re-encodes to exactly 10 485 760 bytes; a PNG that re-encodes to one byte more; a PDF of 31 MB
- **THEN** the first two are sent
- **AND** the last two are not, and the alert reads "The file is larger than 10 MB" and "The file is larger than 30 MB", with focus on its wrapper

#### Scenario: web-import/R1-S15 The server refuses the type or the size
- **GIVEN** a sent JPEG
- **WHEN** the answer is, in separate runs: 415 `UNSUPPORTED_FILE_TYPE`; 413 `FILE_TOO_LARGE` with `limitBytes` 5242880; a bare 413 with no JSON body
- **THEN** the alert reads the unsupported-type message, "The file is larger than 5 MB", and "The file is larger than 10 MB" from the loaded limits
- **AND** focus is on the alert's wrapper and there is no "Try again"

#### Scenario: web-import/R1-S16 The quota is full
- **GIVEN** a sent file answered 409 `IMPORT_QUOTA_EXCEEDED` with `limitBytes` 209715200
- **WHEN** the limits read again answer, in separate runs: 100 of 100 imports; 199 MB used with 7 imports; a failure
- **THEN** the limits are read again and the alert reads, in turn, "You already have 100 of 100 files. Delete files you no longer need.", "No space left: 199 MB of 200 MB used. Delete files you no longer need." and "No space left. The limit is 200 MB and 100 files. Delete files you no longer need."
- **AND** focus is on the alert's wrapper and there is no "Try again"
- **AND** a full quota in the limits alone refuses no pick on the client

#### Scenario: web-import/R1-S17 A network or unknown failure can be retried
- **GIVEN** a sent file
- **WHEN** the request fails, in separate runs, with a network error, a 500, a 403 `CSRF_INVALID` and a 201 that is not an import
- **THEN** an alert above the upload area reads "The connection was lost. Check the list before you try again." for the network error and "The upload may not have finished. Check the list before you try again." for the others, with "Try again" and focus on the alert's wrapper
- **AND** in every run, also from `?page=2`, the list shows page 1 and the limits are read again
- **AND** "Try again" sends the same bytes again with progress and "Cancel"

#### Scenario: web-import/R1-S18 The upload part reads in Russian
- **GIVEN** the UI language `ru`
- **WHEN** the page is shown, an upload succeeds, and another is refused as too large
- **THEN** the texts read «Импорт из файла», «Выбрать файл», «Перетащите файл сюда или вставьте снимок экрана», «JPEG или PNG, до 10 МБ.», «Занято: 12 МБ из 200 МБ, файлов: 3 из 100», «Файлы удаляются через 14 дней.», «Открыть» and «Файл больше 10 МБ», and no text is English

#### Scenario: web-import/R1-S19 Nothing of a file leaves the page's own requests
- **GIVEN** the console and the browser's storage watched
- **WHEN** the teacher uploads a file, one upload fails, and the teacher opens the import's viewer and deletes the import
- **THEN** no file name, content or import id is written to the console, `localStorage` or `sessionStorage`
- **AND** every request goes to the app's own origin, page images are loaded by `<img>` from `/api/teacher/imports/{id}/pages/{n}/image`, and no `blob:` or `data:` URL is made from the file

#### Scenario: web-import/R1-S20 A rotated photo is stored upright
- **GIVEN** (Playwright against the real backend) a logged-in teacher and a drawn JPEG of 80 by 40 pixels with Exif orientation 6
- **WHEN** the teacher uploads it with the file picker, opens it from the success line and then deletes it from the list
- **THEN** the viewer's image has a natural size of 40 by 80 pixels and a computed `image-orientation` of `none`, and after the delete the list is empty

### Requirement: R2 The teacher sees and deletes the imports

`/teacher/imports` SHALL list the teacher's imports, newest first, 20 per page, each with its upload date and time, type, page count, status, expiry and a "Delete" that asks first. A row SHALL link to the import's viewer. While a shown row is processing, the list SHALL be read again until it is ready or failed.

#### Scenario: web-import/R2-S1 The rows
- **GIVEN** the list answers, newest first, a processing PDF with `pageCount` null, a ready PDF of 12 pages, a ready JPEG and a failed PDF, two of them uploaded within one minute, in `en` and in `ru`
- **WHEN** the page is shown on `?courseId=c1&lessonId=l1`
- **THEN** the rows keep that order; each has a link with the upload date and time to `/teacher/imports/{id}?courseId=c1&lessonId=l1`, under it "PDF", "PDF, 12 pages", "Image, 1 page" and "PDF", a badge with icon and word "Processing", "Ready" or "Failed", "Deleted on <date>" and a button named "Delete: file of <date and time>"
- **AND** the time shows seconds, so the two links of one minute, and their "Delete" names, differ
- **AND** in `ru` the badges read «Обрабатывается», «Готово», «Ошибка» and the page counts use Russian plural forms

#### Scenario: web-import/R2-S2 Loading, empty and a failed read
- **GIVEN** the list request held, in a second run answering no items, in a third failing, and in a fourth answering an item with an unknown status
- **WHEN** the page is shown
- **THEN** while held it reads "Loading…", and with no items "No imported files yet. Add one with Choose file above." with no table and no pager
- **AND** in the third and fourth runs an alert "Your files could not be loaded." with "Try again" is shown, which reads the list again
- **AND** when that read succeeds, focus is on "Choose file", or on the h1 while the limits are loading or failed

#### Scenario: web-import/R2-S3 Paging
- **GIVEN** 41 imports and the page on `?courseId=c1&lessonId=l1`
- **WHEN** the teacher pages forward with the pager and presses Back
- **THEN** each page requests `size=20` and shows its rows under `?page=`, announced as "Page 2 of 3", with `courseId` and `lessonId` kept
- **AND** a pager stands above and below the table, and no count stands beside the h1
- **AND** a page past the end shows the last page, and a pager button that became disabled hands focus to the other one
- **AND** a focused pager that disappears hands focus to "Try again" if shown, else to "Choose file", or to the h1 when "Choose file" is absent or disabled

#### Scenario: web-import/R2-S4 Delete asks first, then removes the row
- **GIVEN** a list with rows
- **WHEN** the teacher presses a row's "Delete", then "Keep file", then "Delete" again and "Delete file", with the response held
- **THEN** the dialog "Delete this file?" reads "The file and its pages are removed. Exercises you already saved stay.", with "Keep file" first and focused, and keeping sends nothing and returns focus to "Delete"
- **AND** confirming sends one `DELETE`, the button reading "Deleting…", then the row is gone, "File deleted." is shown, the list and the limits are read again
- **AND** focus is on the next row's link, else the previous row's, else "Choose file", else the h1, never on `<body>`
- **AND** in further runs that delete the only row, with the limits failed or an upload running, "Choose file" is absent or disabled and focus is on the h1

#### Scenario: web-import/R2-S5 A file that is already gone
- **GIVEN** the delete dialog of an import deleted elsewhere
- **WHEN** "Delete file" answers 404
- **THEN** the dialog closes, the row is gone, a banner reads "This file no longer exists.", the list is read again and focus moves as in R2-S4

#### Scenario: web-import/R2-S6 A delete that fails
- **GIVEN** the delete dialog
- **WHEN** the request fails with a network error or a 500
- **THEN** the translated error stands in the dialog, which stays open, and the row stays

#### Scenario: web-import/R2-S7 The last row of the last page
- **GIVEN** 21 imports and page 2 with its one row, and in a second run an upload running
- **WHEN** the teacher deletes it
- **THEN** the URL is replaced with page 1, its rows are shown with no empty text, "File deleted." stays and focus is on "Choose file", in the second run on the h1

#### Scenario: web-import/R2-S8 A processing row is followed
- **GIVEN** a shown page with a processing row
- **WHEN** 3 seconds pass repeatedly, and then the row is answered `ready`, in a second run `failed`
- **THEN** the current page is read again 3 seconds after each answer, one request at a time, with no announcement and no "Loading…" while nothing changes
- **AND** when the row's status changes "File of <date and time>: Ready" (or "Failed") is announced once, and with no processing row shown no further request is sent
- **AND** when a read drops the row that holds focus (newer files push it off the page), focus goes to "Choose file", or to the h1 when "Choose file" is absent or disabled

#### Scenario: web-import/R2-S9 Following stops and resumes
- **GIVEN** a shown page with a processing row
- **WHEN** the tab is hidden and shown again, in a second run a repeated read fails, and in a third the teacher leaves the page
- **THEN** while hidden no request is sent, and on return the list is read at once
- **AND** a tab hidden and shown while a read is running starts no second one
- **AND** after the failure "Your files could not be loaded." with "Try again" is shown and nothing more is read until a "Try again" succeeds
- **AND** after leaving, no request is sent

#### Scenario: web-import/R2-S10 The list fits a phone
- **GIVEN** (Playwright, the import requests mocked) rows of every status, the UI language `ru` and a width of 360 CSS px
- **WHEN** the page is shown, and then its delete dialog
- **THEN** every text wraps, each "Delete" can be reached and the page has no horizontal scroll

### Requirement: R3 The teacher views the pages of an import

`/teacher/imports/{importId}` SHALL show a ready import's pages: the selected page fitted to the width, never enlarged, with its stored pixels as they are (`image-orientation: none`), and for several pages thumbnails, a pager and Left and Right keys. A processing import SHALL be followed until ready or failed. A failed one SHALL say why, and a missing one SHALL say it is not available.

#### Scenario: web-import/R3-S1 A ready import of several pages
- **GIVEN** a ready import of 3 pages, one of 1240 by 1754 pixels
- **WHEN** the teacher opens it
- **THEN** the h1 reads "Imported file", "Back to imports" leads to the list, the page shows "Deleted on <date>", thumbnail buttons "Page 1" to "Page 3" with the first marked current, a pager "Page 1 of 3" and the image "Page 1 of 3"
- **AND** the image's address is `/api/teacher/imports/{id}/pages/1/image`, it has the stored width and height as attributes, `image-orientation: none` and no upscaling, and thumbnails load lazily

#### Scenario: web-import/R3-S2 One page
- **GIVEN** a ready import of one page
- **WHEN** the teacher opens it
- **THEN** the image is shown with no thumbnails and no pager, and Left and Right do nothing

#### Scenario: web-import/R3-S3 Changing the page
- **GIVEN** the viewer of 3 pages
- **WHEN** the teacher presses a thumbnail, "Next page" and "Previous page"
- **THEN** the image, the current thumbnail and the pager follow, the URL's `n` is replaced (absent for page 1) with no new history entry, and "Page 2 of 3" is announced
- **AND** focus stays on the pressed control, and a pager button that became disabled hands focus to the other one

#### Scenario: web-import/R3-S4 A wrong page number
- **GIVEN** a ready import of 3 pages
- **WHEN** it is opened with `n` equal to `0`, `abc`, `-1`, `4` and `99999999`, one per run, and with `n=3`
- **THEN** each wrong value shows page 1 and is removed from the URL by replace, the other parameters kept
- **AND** `n=3` shows page 3

#### Scenario: web-import/R3-S5 Left and Right keys
- **GIVEN** the viewer of 3 pages
- **WHEN** the teacher presses Right and Left with focus on the image, on a thumbnail and on the pager, then with a modifier key, then with focus outside the viewer
- **THEN** inside the viewer each press changes the page and focus stays, and at the first and last page it does nothing
- **AND** when a press disables the focused pager button, focus goes to the other one
- **AND** with a modifier or outside the viewer the key is left to the browser

#### Scenario: web-import/R3-S6 The course and lesson are kept
- **GIVEN** `/teacher/imports?courseId=c1&lessonId=l1`
- **WHEN** the teacher opens an import, changes the page, goes to "Back to imports", pages the list and returns to the lesson
- **THEN** every address between the two pages holds `courseId=c1&lessonId=l1`, and "Back to the lesson" leads to that lesson
- **AND** values that name no course or lesson change nothing on the import pages, and the way back then shows the lesson page's own not-found state

#### Scenario: web-import/R3-S7 Loading and a failed read
- **GIVEN** the import read held, in a second run failing with a 500, and in a third answering an unknown status
- **WHEN** the viewer is opened, and "Try again" pressed with the read answering
- **THEN** while held it reads "Loading…", and in the other runs an alert "This file could not be loaded." with "Try again"
- **AND** the retry shows the import, and focus, if it was on "Try again", is on the h1

#### Scenario: web-import/R3-S8 The file is not available
- **GIVEN** an expired, deleted, unknown or malformed import id, or another teacher's
- **WHEN** the viewer is opened and the read answers 404
- **THEN** the page reads "This file is not available. It may have been deleted or it expired." with a link to the list, with no "Try again" and no further request
- **AND** a student, an admin and a signed-out visitor do not get the viewer page

#### Scenario: web-import/R3-S9 A processing import
- **GIVEN** an import answered `processing` with no `pagesRendered`, then with 4, then `ready`
- **WHEN** the viewer is open
- **THEN** it reads "Preparing pages…", then also "4 pages so far", with no image, thumbnails or pager, and reads the import again 3 seconds after each answer
- **AND** when ready the pages are shown, "Pages are ready." is announced and reading stops
- **AND** only the start, ready and failure are announced, not the count

#### Scenario: web-import/R3-S10 A failed import
- **GIVEN** a failed import, in separate runs with `failureCode` `PDF_ENCRYPTED`, `PDF_UNREADABLE`, `PDF_TOO_MANY_PAGES`, `IMPORT_QUOTA_EXCEEDED`, `SOMETHING_NEW` and none, in `en` and `ru`
- **WHEN** the viewer shows it, at once or after `processing`
- **THEN** an alert reads the code's own text, and for the last two "The file could not be processed. Upload it again."
- **AND** there is no image and no further request

#### Scenario: web-import/R3-S11 Following stops and survives a failure
- **GIVEN** the viewer of a processing import
- **WHEN** a repeated read fails, then answers 404, in other runs the tab is hidden and shown, or the teacher leaves the page
- **THEN** a failed read keeps what is shown and the next read follows 3 seconds later, and a 404 shows the state of R3-S8 and stops
- **AND** while hidden no request is sent, on return one is sent at once unless one is still running, and after leaving none

#### Scenario: web-import/R3-S12 A page image that does not load
- **GIVEN** a ready import of several pages whose page image and one thumbnail fail to load
- **WHEN** the viewer shows it, and the teacher presses "Try again" with the image loading, and in further runs with the import read answering 404 or a lost session
- **THEN** an alert "This page could not be loaded." with "Try again" stands in the image's place, with the pager and thumbnails working, and the failed thumbnail shows its page number
- **AND** the retry reads the import again, then shows the image, and focus, if it was on "Try again", is on the image area group
- **AND** on 404 the state of R3-S8 is shown, and with a lost session the login page

#### Scenario: web-import/R3-S13 Names and tab order
- **GIVEN** a ready import of 3 pages at 1280 CSS px
- **WHEN** the teacher moves through the page with Tab
- **THEN** the order is "Back to imports", the thumbnails, the pager, then the image area, a group named "Page 1 of 3"
- **AND** the current thumbnail has `aria-current="true"`

#### Scenario: web-import/R3-S14 The viewer fits a phone and a wide screen
- **GIVEN** (Playwright, the import requests mocked) a ready import of 30 drawn pages, portrait and landscape, the last narrower than the image column, and in a second run a failed one, in `ru`
- **WHEN** the viewer is shown at 360 CSS px and at 1280 CSS px, and opened with `n=30`
- **THEN** there is no horizontal scroll of the page, the image is no wider than its column or than its stored width, and at 360 CSS px the thumbnails are one row that scrolls by itself
- **AND** at 1280 CSS px the thumbnail column is no higher than the window, scrolls by itself and stays in view while the document scrolls
- **AND** with `n=30` the current thumbnail is visible inside its strip, the document not scrolled, and the narrow page is drawn at its stored width
