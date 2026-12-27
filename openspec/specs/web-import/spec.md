# web-import Specification

## Purpose
Lets a teacher bring a photo or PDF of a textbook page into the web client: upload it, see and delete the imported files, view their pages as stored pixels, draw a region around one exercise, get a draft item of it from the recognition service, titled with the task line read from the page, check, edit and save that draft as an item of a lesson, and save the region itself as an image item, alone or together with its exercise; or draft whole chosen pages into a lesson, added page by page as parts and items, with progress, a stop and a way to convert what was kept as an image by region.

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
- **THEN** the rows keep that order; each has a link with the upload date and time to `/teacher/imports/{id}?courseId=c1&lessonId=l1`, under it "PDF", "PDF, 12 pages", "Image, 1 page" and "PDF", a badge with icon and word "Processing", "Ready" or "Failed", "Will be deleted on <date>" and a button named "Delete: file of <date and time>"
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

`/teacher/imports/{importId}` SHALL show a ready import's pages: the selected page fitted to the width, never enlarged, with its stored pixels as they are (`image-orientation: none`), and for several pages thumbnails, a pager and, outside the selection mode, Left and Right keys, with no thumbnails or pager while a draft is open. A processing import SHALL be followed until ready or failed. A failed one SHALL say why, and a missing one SHALL say it is not available.

#### Scenario: web-import/R3-S1 A ready import of several pages
- **GIVEN** a ready import of 3 pages, one of 1240 by 1754 pixels
- **WHEN** the teacher opens it
- **THEN** the h1 reads "Imported file", "Back to imports" leads to the list, the page shows "Will be deleted on <date>", thumbnail buttons "Page 1" to "Page 3" with the first marked current, a pager "Page 1 of 3" and the image "Page 1 of 3"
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
- **THEN** the order is "Back to imports", the thumbnails, the pager, the button "Select exercise", the button "Add pages to a lesson", then the image area, a group named "Page 1 of 3"
- **AND** the current thumbnail has `aria-current="true"`

#### Scenario: web-import/R3-S14 The viewer fits a phone and a wide screen
- **GIVEN** (Playwright, the import requests mocked) a ready import of 30 drawn pages, portrait and landscape, the last narrower than the image column, and in a second run a failed one, in `ru`
- **WHEN** the viewer is shown at 360 CSS px and at 1280 CSS px, and opened with `n=30`
- **THEN** there is no horizontal scroll of the page, the image is no wider than its column or than its stored width, and at 360 CSS px the thumbnails are one row that scrolls by itself
- **AND** at 1280 CSS px the thumbnail column is no higher than the window, scrolls by itself and stays in view while the document scrolls
- **AND** with `n=30` the current thumbnail is visible inside its strip, the document not scrolled, and the narrow page is drawn at its stored width

### Requirement: R4 The teacher selects a region of the page

On a shown page, "Select exercise" SHALL start a mode in which the teacher marks one rectangle by dragging, by two opposite corners or by keyboard, and moves and resizes it. The mode SHALL stop one-finger scrolling on the selection surface only, SHALL offer "Done" to leave, and SHALL announce the region in percent. A region with a side under 32 pixels of the stored page SHALL be refused with a message.

#### Scenario: web-import/R4-S1 Starting and leaving the mode
- **GIVEN** a ready import of 3 pages whose page image has loaded, and in further runs one whose image is still loading or has failed
- **WHEN** the teacher presses "Select exercise", and later "Done"
- **THEN** the button reads "Done", and the image holds one tab stop, named "Selection on page 1" and described by the text "Drag a rectangle or tap two opposite corners. Keyboard: arrows move, Shift and arrows resize, Enter goes on, Escape cancels."; the image area group is no tab stop
- **AND** "Done" removes the selection, the region and the mode's selects, restores the tab order of R3-S13, puts focus on "Select exercise", and keeps the chosen type and course for the next time
- **AND** while the image is loading or has failed there is no selection surface

#### Scenario: web-import/R4-S2 Dragging draws, moves and resizes
- **GIVEN** the mode on a page of 1000 by 2000 pixels drawn 500 by 1000 CSS px
- **WHEN** the pointer drags from (50, 100) to (250, 300) of the image, then drags inside the region past the page's edge, then drags a handle, also across the opposite edge
- **THEN** the first drag makes the region left 100, top 200, width 400, height 400 in page pixels, and on release "Left 10%, top 10%, width 40%, height 20%" is announced, with nothing announced during the drag
- **AND** a move stops at the page's edges with the size kept, and a resize follows the handle, the region staying a rectangle inside the page
- **AND** the click that follows a drag changes nothing, and `pointercancel`, lost capture, the window losing focus or a second pointer ends the drag with the region as it was before it

#### Scenario: web-import/R4-S3 Two corners without dragging
- **GIVEN** the mode with no region, and in a second run with one
- **WHEN** the teacher clicks a point of the image and then another
- **THEN** the first click removes any region, marks the corner and announces "Now tap the opposite corner.", and the second makes the region between the two points, announced as in R4-S2
- **AND** Escape after the first click removes the mark and leaves the mode on

#### Scenario: web-import/R4-S4 The keyboard
- **GIVEN** focus on the selection of a page of 1000 by 2000 pixels with no region, in a second run Enter as the first key, and in a further run a region under 32 px drawn by pointer
- **WHEN** the teacher presses an arrow key once and waits 500 ms, then presses arrows, Shift and arrows, Enter, Escape and Escape again
- **THEN** the first arrow or Enter makes a centred region of half the width and a quarter of the height, and 500 ms after that key "Left 25%, top 38%, width 50%, height 25%" is announced once
- **AND** an arrow moves the region by 1% of the page's side, and Shift with an arrow moves its right or bottom edge by the same, stopping at the page's edge (the left and top edge never move) and at 32 px
- **AND** on a region under 32 px a shrinking key does nothing and a growing one adds its step
- **AND** Enter pressed on an existing region puts focus on "Get draft" when the key is released, so a held Enter never presses it, and sends nothing; with no "Get draft" shown it does nothing
- **AND** the first Escape removes the region and announces "Selection removed.", the second leaves the mode with focus on "Select exercise"
- **AND** a key with Ctrl, Alt or Meta is left to the browser

#### Scenario: web-import/R4-S5 The page keys and a page change in the mode
- **GIVEN** the mode on page 1 of 3 with a region, a type and a course
- **WHEN** the teacher presses Left and Right on the selection, a thumbnail and the pager, and then presses thumbnail "Page 2"
- **THEN** no arrow key changes the page
- **AND** the thumbnail shows page 2 with no region, the mode, type and course kept

#### Scenario: web-import/R4-S6 A region or a page that is too small
- **GIVEN** the mode, and in a second run a page with a side under 32 pixels
- **WHEN** the teacher marks a region 31 by 40 page pixels, presses "Get draft", and then makes it 32 by 40
- **THEN** the region stays drawn with "The region is too small. Make each side at least 32 pixels of the page.", no request is sent and focus is on the selection, and at 32 by 40 the message is gone
- **AND** in the second run "Select exercise" is disabled, with "This page is too small to select from."

#### Scenario: web-import/R4-S7 A rectangle drawn with the mouse is what is sent
- **GIVEN** (Playwright, desktop, the import requests mocked) a ready import of one drawn page in the mode, with type and course chosen
- **WHEN** the teacher drags with the mouse from 10% across and 20% down the image to 60% across and 45% down, and presses "Get draft"
- **THEN** the request's `rect` is x 0.1, y 0.2, width 0.5, height 0.25, each within 0.01, and each of its four values times the page's side is within 0.000001 of a whole number

#### Scenario: web-import/R4-S8 Two corners and the scroll lock in a browser
- **GIVEN** (Playwright in the three projects, the import requests mocked) a ready import of one drawn page at the project's width
- **WHEN** the teacher presses "Select exercise", taps (on the desktop clicks) two points of the image, and then presses "Done"
- **THEN** the region is shown and announced, the computed `touch-action` of "Selection on page 1" is `pinch-zoom`, after "Done" there is no selection surface, and there is no horizontal scroll

#### Scenario: web-import/R4-S9 A tap is left to the browser, a mouse press is not
- **GIVEN** the mode with no region
- **WHEN** the teacher taps two points of the image with a finger, in a second run with a pen, and in a third run clicks them with a mouse
- **THEN** in each run the first tap or click marks one corner and the second makes the region between the two points, as in R4-S3, and focus is on the selection
- **AND** the press of a finger or a pen is not canceled by the page; the press of a mouse is canceled

### Requirement: R5 The teacher chooses type and course and requests the draft

In the mode, the teacher SHALL choose an item type that the server can extract and the client can edit, and one of their courses. "Get draft" SHALL send the region of that page as fractions of whole stored pixels, and nothing without a region, a type and a course. While the request runs, page, region, type and course SHALL be locked and "Cancel" SHALL abort it. An answer after a cancel or after leaving SHALL be ignored.

#### Scenario: web-import/R5-S1 The lists are read when the mode is first opened
- **GIVEN** the viewer of an import with no page draft to show, the pages dialog not opened, and in a second run the course list failing and then answering
- **WHEN** the teacher starts the mode, and in the second run presses "Try again"
- **THEN** before the mode is started no extractor or course request is sent, and starting it again after "Done" sends none
- **AND** while they are read the mode shows "Loading…", and a failure of either shows "The exercise types and courses could not be loaded." with "Try again"
- **AND** the retry shows the selects "Exercise type" and "Course", and focus, if it was on "Try again", is on the selection

#### Scenario: web-import/R5-S2 The offered types
- **GIVEN** the extractors answering `dropdown`, `gap-fill`, `gap-fill-word-box`, `matching`, `riddle`, `test`, `theory` and `true-false`, and in a second run only `theory`
- **WHEN** the mode shows the type select
- **THEN** it offers, in the order of the item type picker, "Theory", "Gap fill", "List choice", "Gap fill with a word box", "Multiple choice", "True or false" and "Matching", with nothing chosen ("Choose a type…"), and never `riddle`, which has no editor
- **AND** in the second run "Theory" is chosen

#### Scenario: web-import/R5-S3 No type or no course
- **GIVEN** the extractors answering an empty list or only unknown codes, and in a second run no courses
- **WHEN** the mode is shown
- **THEN** in the first run it reads "No exercise types can be read from a page yet.", and in the second "You have no courses yet. Create one first." with a link "Go to courses"
- **AND** neither run has "Get draft", and the region can still be marked

#### Scenario: web-import/R5-S4 The course is preselected from the address
- **GIVEN** the courses "English B1" (`c1`, target `en`) and "Russian A2" (`c2`, target `ru`), and in a further run only one course
- **WHEN** the mode is opened with `courseId=c2`, with `courseId=nope` and with no `courseId`
- **THEN** `c2` is chosen in the first run, and in the others the select reads "Choose a course…"
- **AND** an only course is chosen, and each option has its course's content language as `lang`

#### Scenario: web-import/R5-S5 Nothing is sent without a region, a type and a course
- **GIVEN** the mode with nothing chosen
- **WHEN** the teacher presses "Get draft", and again after giving each in turn
- **THEN** no request is sent while one is missing, and "Select a region first.", "Choose a type." and "Choose a course." stand by the image and the selects for what is missing
- **AND** focus goes to the first of the missing ones, in that order, and each message goes when its value is given

#### Scenario: web-import/R5-S6 The request
- **GIVEN** page 2, 1000 by 2000 pixels, with the region left 100, top 200, width 400, height 400, type `theory` and course `c1`
- **WHEN** the teacher presses "Get draft" twice at once
- **THEN** exactly one `POST /api/teacher/imports/{id}/pages/2/extract` is sent, with the CSRF header and the body `{"courseId":"c1","rect":{"x":0.1,"y":0.1,"width":0.4,"height":0.2},"type":"theory"}`
- **AND** nothing of the page, the region or the draft is written to the console, `localStorage` or `sessionStorage`

#### Scenario: web-import/R5-S7 Busy while the request runs
- **GIVEN** the request held
- **WHEN** the teacher tries to use the mode
- **THEN** "Get draft" is disabled, reads "Reading the region…" and keeps its width, "This can take up to two minutes." is shown, and "Cancel" has focus
- **AND** the thumbnails, the pager, "Done", both selects and the selection take no change, and Escape does nothing

#### Scenario: web-import/R5-S8 Cancel, leaving and a late answer
- **GIVEN** the request held, and in a second run the teacher about to leave by a link
- **WHEN** the teacher presses "Cancel" or leaves, and the old request is then answered
- **THEN** "Cancel" aborts the request, "Request canceled." is announced, region, type and course are kept, and focus is on "Get draft"
- **AND** leaving asks no question and aborts it
- **AND** in both runs the late answer opens no draft and shows no error

#### Scenario: web-import/R5-S9 The mode reads in Russian
- **GIVEN** the UI language `ru`
- **WHEN** the mode is started, a region is made by keyboard and a request is held
- **THEN** the texts read «Готово», «Выделение на странице 1», «Тип упражнения», «Курс», «Получить черновик», «Распознавание…», «Это может занять до двух минут.», «Отмена» and «Слева 25%, сверху 38%, ширина 50%, высота 25%»

### Requirement: R6 The teacher edits and saves the draft

An answer SHALL open as an unsaved draft in the type's item editor, beside the page from 64rem and below it narrower, with pickers for a lesson and a part of the chosen course. "Save" SHALL create the item there, one exercise create for one press. "Discard" and leaving SHALL ask before the draft is lost. An unknown outcome of "Save" SHALL be said, and nothing sent again unasked. After a save the mode SHALL return to selecting.

#### Scenario: web-import/R6-S1 The draft opens in the editor
- **GIVEN** a course with target language `ru`, type `theory` and a held request, in `en` and in a second run in `ru`
- **WHEN** the answer arrives with the payload text «Мой дом стоит у реки.», `answerSource` null and `title` null
- **THEN** the editor of "Theory" shows that text with `lang="ru"`, an empty Title field, "Save", "Discard" and "Not saved yet" («Ещё не сохранено»), no position line, no suggestion banner, and "The draft is ready." is announced
- **AND** focus is on the editor's heading, and the page image stays with the region drawn and no handles
- **AND** the lesson and part selects stand in the editor, under its head
- **AND** the thumbnails, pager, "Done", type and course are not shown, and Left and Right change nothing

#### Scenario: web-import/R6-S2 Proposed answers are flagged
- **GIVEN** a `gap-fill` draft answered with `answerSource` `suggested`, and in further runs `page`
- **WHEN** the draft is shown, edited, its lesson changed, and then saved
- **THEN** in the first run a banner above the editor reads "The model proposed the answers. Check them before you save." until the save succeeds
- **AND** in the first run the announcement is "The draft is ready." followed by the banner's text
- **AND** in the other runs there is no banner

#### Scenario: web-import/R6-S3 Lesson and part are chosen
- **GIVEN** a draft for `c1`, and the address with `lessonId=l2` and `partId=p2`, in further runs without them, with ids that name nothing, and with the lessons or parts request failing
- **WHEN** the pickers are shown and the teacher changes the lesson
- **THEN** `l2` and `p2` are chosen; otherwise the only lesson is chosen or none ("Choose a lesson…"), and the lesson's only part, else its last one
- **AND** options carry the course's content language as `lang`, a late answer for the lesson left behind changes nothing, and with a part chosen the editor's head reads "New item in “{part title}”"
- **AND** a failed read shows "Lessons and parts could not be loaded." with "Try again", and the draft stays
- **AND** after a successful "Try again" focus, if it was on it, is on the first select that appeared

#### Scenario: web-import/R6-S4 No lesson or no part
- **GIVEN** a draft whose chosen lesson has no part, and in a second run a course with no lesson
- **WHEN** the teacher reads the message, adds the part or lesson elsewhere and presses "Check again"
- **THEN** it reads "This lesson has no parts." with the link "Add a part in the lesson" to that lesson, or "This course has no lessons." with "Add a lesson in the course" to the course, each opening in a new tab and each named with "(opens in a new tab)"
- **AND** "Check again" reads the list again and offers what was added, the draft unchanged
- **AND** focus goes to the select that appeared, or stays on "Check again" when nothing was added, and is not moved if the teacher has moved it elsewhere

#### Scenario: web-import/R6-S5 Save creates the item
- **GIVEN** an edited draft with lesson `l1` and part `p1`, and in a first run none chosen
- **WHEN** the teacher presses "Save", with a part chosen twice at once while the create request is held
- **THEN** with none chosen "Choose a lesson." or "Choose a part." stands at the select, which takes focus, and nothing is sent
- **AND** otherwise one create request goes to that part with the type, the edited payload and the title, "Save" reads "Saving…", "Discard" and both selects are disabled, and the Title field and the type's editor are inert, so nothing can be typed
- **AND** on 201 "Item saved." is shown with the link "Open the item" to `/teacher/courses/c1/lessons/l1?item={id}`, the draft and region are gone, the mode, type and course stay, and focus is on the selection
- **AND** "Item saved." goes with the next region started, the next request, a page change or "Done"
- **AND** the next draft of `c1` opens with `l1` and `p1` chosen, whatever the address says; a draft of another course does not take them

#### Scenario: web-import/R6-S6 A refused save keeps the draft
- **GIVEN** a draft that the editor's own check refuses, and in further runs a create answered 400 with a field error, and 409 `ITEM_LIMIT_REACHED`
- **WHEN** the teacher presses "Save", corrects or picks another part, and presses it again
- **THEN** the check's and the server's errors show at their fields as in the lesson editor, the check's with nothing sent
- **AND** after each failed "Save" focus is on the first invalid field or select, else on "Save", unless the teacher has moved it elsewhere
- **AND** the 409 shows "You have reached the item limit for this part." in the footer
- **AND** what was typed stays and the next "Save" sends it

#### Scenario: web-import/R6-S7 The lesson or part is gone
- **GIVEN** a draft whose create request answers 404, and in a second run whose course is gone too
- **WHEN** the lessons and parts are read again, and in a third run that read is held and then fails
- **THEN** the draft stays, "That choice no longer exists. The list has been updated." is shown, and the teacher chooses again and saves
- **AND** in the second run it reads "“English B1” no longer exists. The list has been updated.", "Save" sends nothing and "Discard" works
- **AND** in the third "Save" reads "Saving…" while the read is held, and then "Lessons and parts could not be loaded." with "Try again" is shown
- **AND** focus is then on the first invalid field or select, else on "Save"

#### Scenario: web-import/R6-S8 A save with an unknown outcome
- **GIVEN** a draft
- **WHEN** the create request ends, in separate runs, with a network error, a 500 and a 201 that is not an item
- **THEN** the footer reads "The item may have been saved. Check the lesson before you save again.", with a link "Open the lesson (opens in a new tab)" under it, and the draft stays
- **AND** the link leads to the lesson the request was sent to, also after another lesson is chosen
- **AND** nothing is sent again until the teacher presses "Save", which sends one request, and focus after the failure is on "Save"

#### Scenario: web-import/R6-S9 Discard asks first
- **GIVEN** an open draft
- **WHEN** the teacher presses Escape, then "Discard", "Keep editing", "Discard" again and "Discard changes"
- **THEN** Escape in the editor discards nothing, and "Discard" opens "Discard changes?" with "The draft is not saved and will be lost."; "Keep editing" keeps the draft with focus on "Discard"
- **AND** "Discard changes" sends nothing and returns to selecting with region, type and course kept and focus on "Get draft"
- **AND** the next draft of the same course opens with the lesson and part that were chosen

#### Scenario: web-import/R6-S10 The draft is not lost by leaving or by a change around it
- **GIVEN** an open draft with typed changes, and in a second run its save held
- **WHEN** the teacher presses "Back to imports" or the phone back button or a rail link, presses "Keep editing"; the window crosses 64rem; the import read answers 404 after an image "Try again"; a tab close or reload is tried
- **THEN** each in-app way out asks "Discard changes?" first, and keeping stays on the page
- **AND** in the second run the question reads "The item is being saved and may already be in the lesson.", and a 201 answered after leaving does nothing
- **AND** the typed values survive the width change and the 404, after which the draft can still be saved
- **AND** `beforeunload` is cancelled while the draft is open or saving, and not while only selecting, requesting or after a save

#### Scenario: web-import/R6-S11 The draft fits beside and below the page
- **GIVEN** (Playwright, the import requests mocked) an open draft in `ru` with a long title
- **WHEN** it has opened at 1280, 900 and 360 CSS px, in windows at least 720 px high
- **THEN** at 1280 the editor stands beside the image with its top at the window's top, and at 900 and 360 below it
- **AND** there is no horizontal scroll, and "Save" is inside the window, above the tab bar where there is one

### Requirement: R7 A failed draft request says what happened and how to go on

A failed draft request SHALL show a translated text of its own for its cause, in an alert that takes focus (for a refused region, the field message with focus on the selection), with a way on: try again, change the region or type, or go to the imports. Region, type and course SHALL be kept, except that a type or course that no longer exists is cleared, and that where the file is gone or not ready the viewer SHALL show its own state.

#### Scenario: web-import/R7-S1 What the recognition could not do
- **GIVEN** a sent request
- **WHEN** it answers 422, in separate runs, with `NOTHING_RECOGNISED`, `NOT_THIS_TYPE` and `EXTRACTION_INVALID`
- **THEN** the alert reads, in turn, "Nothing was recognised in the region. Change the region.", "The region is not an exercise of this type. Choose another type or change the region." and "The draft could not be made from this region. Try again, choose another type or select a smaller region."
- **AND** only the last has "Try again"; region, type and course are kept and can be changed, and focus is on the alert

#### Scenario: web-import/R7-S2 The service, its limits and the network
- **GIVEN** a sent request
- **WHEN** it fails, in separate runs, with 503 `LLM_UNAVAILABLE`, 429 `LLM_LIMIT_REACHED`, 503 `LLM_BUDGET_EXHAUSTED`, 429 `RATE_LIMITED`, 504 `LLM_TIMEOUT`, 502 `LLM_PROVIDER_ERROR`, a 500, an unknown code, an unreadable 200 and a network error
- **THEN** the alert reads, in turn, "Recognition is not available right now. Try again later.", "You have used today's recognition limit. Try again tomorrow.", "The service has used its recognition limit for today. Try again tomorrow.", "Two requests are still running; a canceled one counts until it ends. Try again in a minute.", "Recognition took too long. Try again or select a smaller region.", "The draft could not be made. Try again." (for the 502, the 500, the unknown code and the unreadable 200) and "The connection was lost. Try again."
- **AND** all but the two daily limits have "Try again", and in every run region, type and course are kept

#### Scenario: web-import/R7-S3 A page that cannot be read
- **GIVEN** a sent request
- **WHEN** it answers 422 `PAGE_UNREADABLE`
- **THEN** the alert reads "This page cannot be read. Upload the file again." with the link "Back to imports", and no "Try again"

#### Scenario: web-import/R7-S4 A region or type the server refuses
- **GIVEN** a sent request
- **WHEN** it answers 400 `VALIDATION_FAILED`, in one run for `rect.width` and in another for `type` with `UNKNOWN_TYPE`
- **THEN** the first shows the too-small message of R4-S6 by the image as the client's own check does, with focus on the selection and no alert, the region, type and course kept
- **AND** the second reads "This type is no longer available. Choose another.", reads the types again and leaves none chosen unless only one is left

#### Scenario: web-import/R7-S5 Something is gone
- **GIVEN** a sent request answered 404, and in further runs the read that follows held, or failing with a 500 or a network error
- **WHEN** the import is read again and answers, in turn: 404; the import, with the course no longer listed; the import and the course
- **THEN** the first run shows "This file is not available. It may have been deleted or it expired." as R3-S8
- **AND** the second reads "“English B1” no longer exists. The list has been updated." with the courses read again and none chosen, and the third "The draft could not be made. Try again." with "Try again"
- **AND** while a follow-up read runs, here and after a refused type or `IMPORT_NOT_READY`, the busy state of R5-S7 stays; "Cancel" aborts the read and its late answer is ignored
- **AND** a failed follow-up read shows "The draft could not be made. Try again." or, for a network error, "The connection was lost. Try again.", with "Try again"

#### Scenario: web-import/R7-S6 The file is not ready
- **GIVEN** a sent request answered 409 `IMPORT_NOT_READY`
- **WHEN** the import is read again and answers, in turn: `processing`; `failed`; `ready`
- **THEN** the first two show the viewer's own state (R3-S9, R3-S10) and the mode ends
- **AND** the third keeps the mode and reads "This file is not ready yet. Try again in a moment." with "Try again"

#### Scenario: web-import/R7-S7 Try again and focus
- **GIVEN** an alert with "Try again", and in a second run focus moved elsewhere while the request ran
- **WHEN** the request fails, and the teacher presses "Try again"
- **THEN** the alert's wrapper takes focus, except in the second run, where focus stays
- **AND** "Try again" removes the alert and sends one request with the region, type and course as they are now, with the busy state of R5-S7
- **AND** an alert not acted on goes with a page change and with "Done"

#### Scenario: web-import/R7-S8 Failures in Russian
- **GIVEN** the UI language `ru` and an alert for `LLM_TIMEOUT`, then the language switched to `en`
- **WHEN** the alert is shown
- **THEN** it reads «Распознавание заняло слишком много времени. Повторите или выделите область поменьше.» with «Повторить попытку», and after the switch the English text

### Requirement: R8 The teacher chooses pages and starts drafting them into a lesson

The viewer of a ready import SHALL offer "Add pages to a lesson": choose 1-40 pages that are not yet drafted, a course and a lesson, and start one page draft. A drafted page SHALL be marked and not selectable. A lesson with no free part SHALL send nothing. The dialog SHALL say that added pages are hidden from students until the teacher shows them. A refused or unanswered start SHALL be said, and no second draft made of the same press.

#### Scenario: web-import/R8-S1 The select mode marks the pages
- **GIVEN** a ready import of 4 pages whose drafts list is empty with `draftedPages` [2]
- **WHEN** the teacher presses "Add pages to a lesson", opens page 3 by its thumbnail, ticks pages 1 and 3, presses "Cancel" and enters the mode again
- **THEN** in the mode "Select exercise" is gone, focus is on "Choose a lesson", pages 1, 3 and 4 have checkboxes "Add page 1", "Add page 3" and "Add page 4", page 2 has the badge "Added" and none, and "Selected: 2" counts the ticks
- **AND** a thumbnail press still changes the page and ticks nothing
- **AND** "Cancel" restores "Select exercise", puts focus on "Add pages to a lesson" and drops the ticks, so the mode starts again with none
- **AND** in the mode Left and Right change the page as in the viewer

#### Scenario: web-import/R8-S2 Select all, the limit of 40 and nothing selected
- **GIVEN** the select mode on an import of 45 pages with page 1 drafted
- **WHEN** the teacher presses "Choose a lesson", then "Select all", then "Clear"
- **THEN** with nothing ticked "Select at least one page." is shown and no dialog opens
- **AND** "Select all" ticks pages 2 to 41, the other checkboxes are disabled, "Up to 40 pages at a time." is shown and the error is gone
- **AND** "Clear" unticks all and enables them again
- **AND** "Select at least one page." is also announced, and it describes "Choose a lesson"

#### Scenario: web-import/R8-S3 When the button is not offered or is disabled
- **GIVEN** in separate runs a processing import, the drafts list held, the list failing, every page drafted (with and without a running draft), and a one-page import with its page not drafted
- **WHEN** the viewer is shown, and "Try again" pressed in the failed run
- **THEN** a processing import has no button and sends no drafts request; while the list is held the button is disabled
- **AND** the failed run shows an alert "The added pages could not be loaded." with "Try again", the button disabled and "Select exercise" working; the retry enables it and puts focus on it, or on the page area when it stays disabled, unless the teacher moved focus elsewhere
- **AND** with every page drafted it is disabled and described by "All pages are already added.", but with a draft running by "Pages of this file are being added."
- **AND** on one page it opens the dialog at once with that page
- **AND** the button is not shown in the region mode, its image form and an open draft

#### Scenario: web-import/R8-S4 The dialog offers a course and a lesson
- **GIVEN** courses "English B1" (`c1`, target `en`) and "Russian A2" (`c2`, target `ru`), a lesson of `c2` with 20 parts and one with 18, the address naming `c2` and the second, and in further runs 2 pages ticked, one course with one lesson, no course, a course with no lesson, and a failing course read
- **WHEN** the dialog is opened with 3 pages ticked, "Add pages" pressed with nothing chosen and with the full lesson chosen, and "Check again" or "Try again" pressed where offered, the read then answering
- **THEN** the address's course and lesson are chosen, an only course and lesson too, titles carry the course's `lang`, and the notice "Added pages are hidden from students. Check them, then show them on the lesson page. Exercises that could not be read are added as images, which can show printed answers." is shown (Russian «Добавленные страницы скрыты от учеников. Проверьте их и откройте на странице урока. Упражнения, которые не удалось распознать, добавляются картинками, на них могут быть напечатаны ответы.»), for a lesson with parts and for one with none
- **AND** the lesson with 18 parts shows "This lesson has room for 2 more parts. Later pages will not be added.", and with 2 pages ticked no such line
- **AND** "Choose a course." or "Choose a lesson." stands at a missing select, the full lesson shows "This lesson already has 20 parts. Choose another lesson.", no POST is sent, and focus is on the first such select, which the message describes
- **AND** no course, no lesson (with its link and "Check again") and the failed read ("Try again") each say so
- **AND** after "Check again" or "Try again" focus is on the select that appeared, unless the teacher moved it elsewhere

#### Scenario: web-import/R8-S5 One press starts one draft
- **GIVEN** pages 3 and 1 ticked, a course and a lesson chosen, and the POST held
- **WHEN** the teacher presses "Add pages" twice, presses Escape, and the POST then answers 202
- **THEN** exactly one `POST /api/teacher/imports/{id}/draft` is sent, with the CSRF header and `{"courseId":"c1","lessonId":"l1","pages":[1,3]}`
- **AND** while held the button reads "Starting…", the selects and "Cancel" are disabled and the dialog stays
- **AND** on 202 the dialog and the select mode close, focus is on the panel heading "Adding pages to “Unit 1”", and "Pages of this file are being added." is announced
- **AND** no page text or lesson title is written to the console or browser storage

#### Scenario: web-import/R8-S6 An unanswered start is looked up
- **GIVEN** the POST ending, in separate runs, with a network error, a 500, an unreadable 202, 409 `DRAFT_RUNNING` and 409 `PAGE_ALREADY_DRAFTED`
- **WHEN** the reads after it give, in turn: a draft not known before the press, of the chosen lesson, whose own read has exactly the chosen pages, one of them failed with nothing saved; such a draft with other pages; no new draft; a failing list read; a failing read of the new draft
- **THEN** in the first case the dialog closes and the draft is shown as after a 202
- **AND** in the others the dialog stays with its values, focus on "Add pages", with "The pages could not be added. Try again.", or for `DRAFT_RUNNING` "Pages are already being added to this lesson. Wait until that ends or choose another lesson."; `PAGE_ALREADY_DRAFTED` goes as in R8-S8, but with a failing list read it reads "The pages could not be added. Try again." and unticks nothing
- **AND** nothing is sent again until the teacher presses "Add pages"

#### Scenario: web-import/R8-S7 A draft found from another tab
- **GIVEN** a 409 `DRAFT_RUNNING` and a list that then holds a running draft of the import that does not match the press, in a second run while an ended result is shown
- **WHEN** the teacher reads the message and presses "Cancel"
- **THEN** the dialog and the select mode close, the panel of that draft is shown and followed, and focus is on its heading
- **AND** "Add pages to a lesson" is disabled with "Pages of this file are being added."
- **AND** in the second run the ended result stays until the dialog is closed, and the running draft then replaces it
- **AND** after a 500 instead of the 409, that list leaves the ended result shown

#### Scenario: web-import/R8-S8 Pages drafted elsewhere are unticked
- **GIVEN** pages 1 and 2 ticked, the POST answering 409 `PAGE_ALREADY_DRAFTED`, and the list then naming in `draftedPages` page 1, in a second run both, with no queued or running draft
- **WHEN** the teacher presses "Add pages"
- **THEN** the first run marks and unticks page 1, keeps the dialog with "Some pages are already added and are no longer selected." and puts focus on "Add pages"
- **AND** the second closes the dialog and the mode, announces that message and puts focus on "Add pages to a lesson", or on the page area when it is disabled
- **AND** had the list held another tab's running draft, the second would show it and focus its heading instead

#### Scenario: web-import/R8-S9 Other refusals
- **GIVEN** the POST answering, in separate runs, 404 with the import gone, 404 with the chosen lesson gone, 409 `IMPORT_NOT_READY` and 400 `VALIDATION_FAILED`
- **WHEN** the teacher presses "Add pages"
- **THEN** the import is read again and, gone, the viewer says it is not available and no dialog is left
- **AND** with the lesson gone the lists are read again, "That choice no longer exists. The list has been updated." is shown and no lesson is chosen
- **AND** the others read "This file is not ready yet. Try again in a moment." and "The pages could not be added. Try again.", the values kept and focus on "Add pages"

### Requirement: R9 The teacher follows and stops a page draft

The viewer SHALL show one page draft of the import in a panel: the newest queued or running one, else the newest. It SHALL read a queued or running draft, or a cancelled one with a page still running, again 3 seconds after each answer, and show each page's status, counts and failure text. "Stop adding pages" SHALL cancel it, promising nothing for the running page. A reload SHALL bring the panel back.

#### Scenario: web-import/R9-S1 The progress of a running draft
- **GIVEN** a queued draft of 3 pages into the lesson "Unit 1", then running with page 1 `done` (`items` `{saved: 3, asImage: 1, failed: 0}`) and page 2 `running`, one read unchanged and one failing, then page 2 `failed` and page 3 `running`
- **WHEN** the panel follows it
- **THEN** it reads "Adding pages to “Unit 1”" with the title in the course's `lang`, "Waiting to start…", then "Pages processed: 1 of 3" with a progress bar, rows "Page 1 Added", "Page 2 Reading" and "Page 3 Waiting", and "Items: 3, as images: 1, not saved: 0"
- **AND** the thumbnails of pages 1 to 3 are marked "Added", "Reading" and "Waiting", and page 2 "Failed" once it failed
- **AND** each read follows 3 seconds after the last answer, and a failed one keeps what is shown
- **AND** "Pages processed: 1 of 3" is announced once, and nothing for the unchanged or failed read

#### Scenario: web-import/R9-S2 When following stops
- **GIVEN** a followed draft, and in separate runs its end, a hidden tab, the teacher leaving while a read is held, and a read answering 404 with the import gone or still there
- **WHEN** time passes and held answers arrive
- **THEN** after the end the drafts list is read once more and no draft read follows
- **AND** no read is sent while hidden or after leaving, and the late answer changes nothing
- **AND** a 404 reads the import again: gone shows "This file is not available. It may have been deleted or it expired.", else the panel closes and the list is read again
- **AND** if the closed panel held focus, it goes to "Add pages to a lesson", or to the page area when that is disabled; focus the teacher moved elsewhere stays

#### Scenario: web-import/R9-S3 A reload brings the right draft back
- **GIVEN** drafts lists holding, in separate runs: a newer `done` and an older `running` draft; only ended drafts; a newest `cancelled` one with a page `running`; none
- **WHEN** the viewer is loaded
- **THEN** the running draft is shown in the first run, the newest in the second, and in the third the panel follows it until that page ends, "Add pages to a lesson" disabled meanwhile: with no reason until its own read answers, then with "Page 2 is still being read." for a running page 2
- **AND** nothing is announced for the state found on load
- **AND** with none there is no panel and no course or lesson request

#### Scenario: web-import/R9-S4 Stopping
- **GIVEN** a running draft of 3 pages with page 1 `done` (one image item) and page 2 `running`, a read of it held, and the DELETE held
- **WHEN** the teacher presses "Stop adding pages" twice, the DELETE answers 204, the held read answers as before, the read after the 204 fails, the next answers `cancelled` with page 2 `running`, and page 2 later ends; in a second run the read after the 204 answers `done`
- **THEN** one DELETE is sent, the draft is read at once after the 204, the held answer changes nothing, and the button reads "Stopping…" until a read succeeds
- **AND** then focus is on the panel heading and the banner reads "Stopped. Added pages stay in the lesson. Page 2 is still being read and may still be added."
- **AND** page 3 reads "Not added" and its thumbnail has no mark, there is no "Open the lesson", "Convert by region" or "Close", and "Add pages to a lesson" is disabled and described by "Page 2 is still being read."
- **AND** when page 2 has ended the banner loses that sentence; "Open the lesson", "Check the new items and their answers, then show the pages to students. You can rename the pages before you show them.", "Convert by region" for page 1 and "Close" appear, and the button is enabled and, pressed, gives page 3 a checkbox
- **AND** the second run shows "Pages added:" with its counts, not "Stopped", with focus on the panel heading

#### Scenario: web-import/R9-S5 A stop that fails
- **GIVEN** a running draft
- **WHEN** "Stop adding pages" is pressed and the DELETE fails
- **THEN** "Could not stop. Try again." is shown under the button, focus stays on the button, and the draft is still followed

#### Scenario: web-import/R9-S6 Each failed page has its own text
- **GIVEN** a `done` draft, in `en` and `ru`, whose pages fail with each page failure code of `content-import` R15 and R16, `LLM_TIMEOUT` on two pages, one unknown code, and `LIBRARY_FULL` with a `partId`
- **WHEN** the panel is shown
- **THEN** each failed row reads "Failed" and its code's text in the UI language, the two timeouts too, and the unknown code the text of `IMPORT_DRAFT_FAILED`
- **AND** the `LIBRARY_FULL` page with a part reads "Added" with its counts and the library text
- **AND** after the end no thumbnail of a page without a part has a mark

#### Scenario: web-import/R9-S7 A draft that stopped early
- **GIVEN** a running draft of 4 pages that ends `failed`: page 1 `done` (one image item), page 2 `failed` `PAGE_UNREADABLE`, pages 3 and 4 `failed` `LLM_LIMIT_REACHED`, and in a second run already `failed` on load
- **WHEN** the end is read
- **THEN** one alert reads "You have used today's recognition limit. Try again tomorrow.", pages 3 and 4 read "Not added" with no text of their own, and page 2 keeps its text
- **AND** the alert is the only announcement of the end, and focus does not move unless it was on "Stop adding pages", which hands it to the heading
- **AND** the panel has "Open the lesson", "Check the new items and their answers, then show the pages to students. You can rename the pages before you show them." and "Convert by region" for page 1, and only page 1's thumbnail keeps a mark, "Added"

#### Scenario: web-import/R9-S8 The lesson of the draft is gone
- **GIVEN** a shown draft whose lesson or course is no longer listed or whose page failed `LESSON_DELETED`, in a second run a failing lesson read, and in a third a draft that ends `failed` with `LESSON_DELETED`
- **WHEN** the panel is shown
- **THEN** its heading is "Added pages", it reads "The lesson no longer exists." and has no "Open the lesson" and no "Convert by region", with the rows and "Close" kept
- **AND** the failing read gives the same heading and keeps the links
- **AND** in the third run the alert reads "The lesson no longer exists.", and the panel does not say it a second time

#### Scenario: web-import/R9-S9 Where the panel stands
- **GIVEN** a running draft at 1280 CSS px, and in a second run below 64rem
- **WHEN** the teacher uses the viewer, starts the region mode, the draft ends, and "Done" is pressed
- **THEN** wide, the panel is beside the page; narrow, it is above the viewer and its rows are folded behind a "Pages" button with `aria-expanded`
- **AND** in the region mode, its image form and an open draft the panel is hidden, the draft still followed and nothing announced for it; after "Done" it is shown as it is now

#### Scenario: web-import/R9-S10 The flow fits a phone and a wide screen
- **GIVEN** (Playwright, the import and draft requests mocked) a ready import of 3 drawn pages, in `ru` at 360 CSS px and in `en` at 1280 CSS px
- **WHEN** the teacher selects two pages, starts them, follows the draft to its end and presses "Convert by region"
- **THEN** the select mode, the dialog and the panel cause no horizontal scroll at 360 CSS px, and at 1280 CSS px the panel is in the column beside the page
- **AND** the region mode opens on that page
- **AND** at 360 CSS px each mark under a thumbnail is on one line and not clipped

### Requirement: R10 A page draft's result leads to the lesson and to "Convert by region"

An ended page draft SHALL stay until "Close", a new start, or a running draft found by a 409 replaces it, with a link to its lesson and, for each page with image items, "Convert by region". It SHALL say to check the items and answers, then show the pages. That link, `select=1`, SHALL start the region mode on the page with that course, lesson and part, the parameter removed; a link without `select=1` SHALL NOT start it, as before. The image items SHALL be kept.

#### Scenario: web-import/R10-S1 The summary of a finished draft
- **GIVEN** a draft of 3 pages that ends `done`: page 1 `done` `{saved: 3, asImage: 1, failed: 0}`, page 2 `failed` `LIBRARY_FULL` with a `partId` and `{saved: 2, asImage: 0, failed: 1}`, page 3 `failed` with nothing saved; and in a second run all failed with nothing saved
- **WHEN** the end is read
- **THEN** the heading is "Pages for “Unit 1”" and a banner reads "Pages added: 2 of 3." and "Items: 5, as images: 1, not saved: 1", "Open the lesson" leads to the lesson, and "Check the new items and their answers, then show the pages to students. You can rename the pages before you show them." (Russian «Проверьте новые элементы и ответы, затем откройте страницы ученикам. До этого страницы можно переименовать.») is shown
- **AND** only the banner announces the end, focus does not move, and page 3 has no thumbnail mark and can be ticked again
- **AND** with all failed the banner is neutral and there is no "Open the lesson"

#### Scenario: web-import/R10-S2 Items kept as images are listed
- **GIVEN** an ended draft with 2 image items on page 1 (part `p1`), none on page 2 and 1 on page 3
- **WHEN** the panel is shown, and in a second run for a draft with no image item
- **THEN** it lists "Page 1: images: 2" and "Page 3: images: 1", each with a link "Convert by region" named "Convert by region: page 1" or "…page 3", whose address is the import with `n`, `courseId`, `lessonId`, `partId` and `select=1`
- **AND** "Delete the image in the lesson after you save the new item." is shown once
- **AND** the second run has none of these

#### Scenario: web-import/R10-S3 Following the link in place
- **GIVEN** a finished draft into `c1`, `l1` with image items on page 2 (part `p2`), the teacher having earlier chosen another course, lesson and part in the region mode, and in a second run after a save had found a course gone
- **WHEN** the teacher presses "Convert by region", marks a region, gets a draft, and later presses "Done" and reloads
- **THEN** with no new history entry page 2 opens in the region mode with `select=1` gone, focus on the selection (on the page area while the image loads), and no delete request sent
- **AND** in both runs course `c1` is chosen, and the draft opens with `l1` and `p2`
- **AND** "Back to imports" holds `courseId=c1&lessonId=l1`, and neither "Done" nor a reload starts the mode again

#### Scenario: web-import/R10-S4 When select=1 starts nothing
- **GIVEN** in separate runs: an address with `select=1` on a processing import that becomes ready; one on a page too small to select from; one with a wrong `n`; a failed and a missing import; an address without `select=1`; and `select=1` for the shown page arriving while the mode is open with a region or a draft
- **WHEN** the viewer handles the address
- **THEN** the processing run starts the mode once ready
- **AND** the too-small, wrong-page, failed and missing runs only lose the parameter, each showing its usual state
- **AND** without `select=1` the mode is not started
- **AND** the open mode keeps its course, lesson, part, region and draft, and loses only the parameter

#### Scenario: web-import/R10-S5 The result stays until Close
- **GIVEN** a draft followed to its end, and the list read then also holding an older ended draft, in a second run a running draft of another tab
- **WHEN** the teacher ticks further pages, presses "Cancel", then "Close", and in a third run starts a new draft instead
- **THEN** until then the result stays, also with another tab's draft running
- **AND** "Close" removes the panel, puts focus on "Add pages to a lesson" or on the page area when it is disabled, and shows no older ended draft, only the running one
- **AND** the new start replaces the result

### Requirement: R11 The teacher saves a region as an image item

In the mode, "Save as image" SHALL be offered whatever item types are listed, and SHALL open a form with a course, lesson, part and optional caption in place of the type and "Get draft". "Save image" SHALL crop the region and create an `image` item there, and send nothing while a value is missing or invalid. While it runs, the form, page and region SHALL be locked. After a save the mode SHALL return to selecting. Leaving the page SHALL ask before a typed caption or a running save is lost.

#### Scenario: web-import/R11-S1 "Save as image" opens the form
- **GIVEN** the mode with types and courses, the address with `courseId=c1`, `lessonId=l2` and `partId=p2`
- **WHEN** the teacher presses "Save as image" with no region, then with a region 31 by 40 page pixels, then with a region of 400 by 400, and then presses "Cancel" after typing a caption
- **THEN** "Save as image" stands beside "Get draft" as a secondary button, and the first two presses show "Select a region first." and the too-small message of R4-S6 by the image, with focus on the selection and no form
- **AND** the third shows "Course", "Lesson", "Part", "Caption (optional)", "Save image" and "Cancel" in place of the type and "Get draft", with `c1`, `l2` and `p2` chosen and focus on "Course"; no extract, crop or create request is sent
- **AND** "Cancel" asks nothing and brings the type and "Get draft" back with focus on "Save as image", and the form opened again has an empty caption
- **AND** choosing another course in the form reads its lessons and offers them in "Lesson" and their parts in "Part"

#### Scenario: web-import/R11-S2 Nothing is sent while a value is missing or too long
- **GIVEN** the form with a region and no course, and then with each value given in turn
- **WHEN** the teacher presses "Save image", last with a caption of 1001 characters and then of 1000
- **THEN** "Choose a course.", "Choose a lesson." or "Choose a part." stands at the select that is missing, focus is on the first of them, and no item, crop or create request is sent
- **AND** with no course, "Lesson" and "Part" are empty and disabled, neither reads "Loading…", and no lesson or part request is sent
- **AND** with 1001 characters "The caption is longer than 1000 characters. Shorten it." stands at the caption, which has focus, and nothing is sent; with 1000 the save starts

#### Scenario: web-import/R11-S3 The requests of one save
- **GIVEN** page 2, 1000 by 2000 pixels, with the region left 100, top 200, width 400, height 400, the form with `c1`, `l1`, `p1` and the caption "Page 14, task 2", and a second run with a caption of spaces
- **WHEN** the teacher presses "Save image" twice at once
- **THEN** exactly three requests follow, in this order: the items of `p1` are read; `POST /api/teacher/imports/{id}/pages/2/crop` with the CSRF header and the body `{"rect":{"x":0.1,"y":0.1,"width":0.4,"height":0.2}}`; one create in `p1` with the body `{"type":"image","payload":{"mediaId":"{id of the crop}","caption":"Page 14, task 2"}}`
- **AND** in the second run the payload is exactly `{"mediaId":"{id of the crop}"}`, and in neither run has it `alt` or the body `title`
- **AND** nothing of the page, the region or the caption is written to the console, `localStorage` or `sessionStorage`

#### Scenario: web-import/R11-S4 After the image is saved
- **GIVEN** a save of R11-S3 that answers 201
- **WHEN** the mode is shown, and the teacher marks a new region and presses "Save as image"
- **THEN** "Image saved." is announced and shown with the link "Open the item" to `/teacher/courses/c1/lessons/l1?item={id}`, the form and the region are gone, the mode, type and course stay, and focus is on the selection
- **AND** "Image saved." goes with the new region
- **AND** the form opens with `c1`, `l1` and `p1` chosen and an empty caption, and a draft of `c1` opened next has `l1` and `p1` chosen
- **AND** with a second lesson in `c1`, after another course is chosen in the form and then `c1` again, no lesson is chosen: the place is remembered for the course used last only

#### Scenario: web-import/R11-S5 Busy while the image is saved
- **GIVEN** the save held at the item read, and in further runs at the crop and at the create
- **WHEN** the teacher tries to use the mode
- **THEN** "Save image" is disabled, reads "Saving…" and keeps its width, and "Course", "Lesson", "Part", the caption and "Cancel" are disabled
- **AND** the thumbnails, the pager, "Done" and the selection take no change, and Escape does nothing

#### Scenario: web-import/R11-S6 The region and the page change around the open form
- **GIVEN** the form on page 1 of 3 with a region and a typed caption
- **WHEN** the teacher presses thumbnail "Page 2", presses "Save image", draws a region by keyboard, presses Enter on it, and then presses Escape twice on the selection
- **THEN** on page 2 the form, the lesson, the part and the caption are kept and there is no region
- **AND** "Save image" shows "Select a region first." with focus on the selection, and nothing is sent
- **AND** the region can be drawn and changed, and Enter on it moves no focus and sends nothing
- **AND** the first Escape removes the region; the second leaves the mode with no question, and the form opened later has an empty caption

#### Scenario: web-import/R11-S7 With no type, no course, and beside a draft request
- **GIVEN** the extractors answering an empty list, in a second run no courses, in a third the lists still loading, and in a fourth a draft request held
- **WHEN** the mode is shown, and in the first run the teacher presses "Save as image" and saves
- **THEN** in the first run "No exercise types can be read from a page yet." stays, "Save as image" is the primary button, the image is saved, and no extract request is sent
- **AND** in the second and third runs there is no "Save as image"
- **AND** in the fourth "Save as image" is disabled

#### Scenario: web-import/R11-S8 A typed caption is not lost unasked
- **GIVEN** the form with a typed caption, in a second run with a blank one, and in a third run a save held
- **WHEN** the teacher presses "Back to imports" or a rail link or the phone back button, presses "Keep editing", tries to reload, then leaves again with "Discard changes"; and in the first run also presses "Done" instead
- **THEN** in the first run each way out asks "Discard changes?" with "The image is not saved and the caption will be lost.", "Keep editing" stays with the caption, `beforeunload` is cancelled, and "Done" leaves the mode with no question
- **AND** in the second run nothing is asked and `beforeunload` is not cancelled
- **AND** in the third the question reads "The item is being saved and may already be in the lesson." and `beforeunload` is cancelled
- **AND** in a fourth run, where the import is then read as 404 with the caption typed, the viewer says the file is not available, the form is gone, nothing is asked on leaving and `beforeunload` is not cancelled

#### Scenario: web-import/R11-S9 The import is gone while the image is saved
- **GIVEN** a save held at the create request
- **WHEN** the image's "Try again" reads the import, which answers 404, and the create then answers 201
- **THEN** the viewer reads "This file is not available. It may have been deleted or it expired.", and "Image saved." with "Open the item" is shown with it
- **AND** while the create is still held, leaving asks "The item is being saved and may already be in the lesson."

#### Scenario: web-import/R11-S10 The form reads in Russian
- **GIVEN** the UI language `ru` and a course whose content language is `en`
- **WHEN** the form is opened, filled, and saved
- **THEN** the texts read «Сохранить как изображение», «Курс», «Урок», «Часть», «Подпись (необязательно)», «Сохранить изображение», «Отмена» and «Изображение сохранено.»
- **AND** the caption field and the titles in the selects have `lang="en"`

#### Scenario: web-import/R11-S11 The form and the checkbox fit the window
- **GIVEN** (Playwright in the three projects, the import requests mocked) the UI language `ru`, at the project's width, a long lesson and part title
- **WHEN** the image form is opened with a region, and then, in the same test, a draft is opened
- **THEN** there is no horizontal scroll, "Save image" and the checkbox with its label lie within the window's width, and on a phone "Save image", scrolled to the end of the page, and "Save" of the draft stand above the tab bar

### Requirement: R12 The image is saved with its exercise and never twice

A draft SHALL offer "Also save the region as an image above this exercise", unchecked. With it checked, "Save" SHALL create the image item before the exercise item, only when the part has room for both. A step whose result still stands SHALL NOT be repeated: while the region stays, this "Save" and "Save image" SHALL reuse the cropped file, and SHALL find out whether an unanswered image create succeeded before creating again. Once the page is left, no further request SHALL start.

#### Scenario: web-import/R12-S1 The checkbox is unchecked and changes nothing until checked
- **GIVEN** a draft, in `en` and in a second run in `ru`, and in a third run a draft opened after one saved with the box checked
- **WHEN** the draft is shown and saved with the box unchecked
- **THEN** the checkbox "Also save the region as an image above this exercise" («Также сохранить область как изображение над этим упражнением») stands after the part select and before any suggestion banner, unchecked in every run
- **AND** "Save" sends exactly the one create request of R6-S5: no items are read and nothing is cropped
- **AND** while a draft is open there is no "Save as image"

#### Scenario: web-import/R12-S2 One Save makes the image and then the exercise
- **GIVEN** an edited `theory` draft with the box checked, lesson `l1`, part `p1`, and the requests held one after another
- **WHEN** the teacher presses "Save" twice at once, and each request is answered
- **THEN** exactly these follow, in this order: the items of `p1` are read; one crop of the region's `rect`; one create `{"type":"image","payload":{"mediaId":"{id of the crop}"}}` in `p1`; one create of the exercise in `p1`
- **AND** while they run "Save" reads "Saving…" and the checkbox, "Discard" and both selects are disabled, and the Title field and the type's editor are inert
- **AND** then "The image and the exercise are saved." is shown with "Open the item" to the exercise item, the draft and region are gone, and focus is on the selection

#### Scenario: web-import/R12-S3 The part needs room for both
- **GIVEN** a draft with the box checked, and part "Warm-up" holding, in separate runs, 48, 49 and 50 items
- **WHEN** the teacher presses "Save", and in the run with 49 then clears the box and presses it again
- **THEN** with 48 the save goes on
- **AND** with 49 the footer reads "“Warm-up” has one free place, and the image and the exercise need two. Choose another part, delete an item or clear the checkbox.", only the items were read, focus is on "Save", and the second "Save" creates the exercise alone
- **AND** with 50 the footer reads "“Warm-up” has reached the item limit. Choose another part or delete an item there." and only the items were read
- **AND** from the form, with 50 the alert reads the same, only the items were read and no crop is sent; with 49 the image is saved

#### Scenario: web-import/R12-S4 The image is saved and the exercise is refused
- **GIVEN** a draft with the box checked, whose exercise create answers 400 with a field error, and in a second run 409 `ITEM_LIMIT_REACHED`
- **WHEN** the teacher presses "Save", corrects the draft, chooses part `p2`, and presses "Save" again
- **THEN** after the first press the checkbox is replaced by "The image is saved in the part “Warm-up”." with "Open the item" (the image item, new tab), announced once through the page's status region with no live role of its own, and the error is shown as in R6-S6
- **AND** the second press sends only the read of the items of `p2` and one create of the exercise in `p2`: no crop and no image create
- **AND** then "The image is saved in the part “Warm-up”. Item saved." is shown, with "Open the item" to the exercise item

#### Scenario: web-import/R12-S5 The image is saved and the exercise's outcome is unknown
- **GIVEN** a draft with the box checked, whose exercise create ends with a network error
- **WHEN** nothing is done, and then the teacher presses "Save"
- **THEN** the footer and the link of R6-S8 are shown, with the status line of R12-S4, and no request is sent unasked
- **AND** "Save" sends only the items read and one create of the exercise

#### Scenario: web-import/R12-S6 A refused image create keeps the cropped file
- **GIVEN** a crop that succeeds and an image create that answers 409 `ITEM_LIMIT_REACHED`, from the form, and in a second run from a draft with the box checked
- **WHEN** the teacher chooses another lesson and part and saves again
- **THEN** after the refusal "“Warm-up” has reached the item limit. Choose another part or delete an item there." is shown and no exercise is created
- **AND** the second save sends no crop and creates one image item with the same `mediaId` in the new part, then, in the second run, the exercise

#### Scenario: web-import/R12-S7 An image create with no answer that did succeed
- **GIVEN** an image create sent to `p1` that ends, in separate runs, with a network error, a 500 and a 201 that is not an item, though `p1` now holds an image item with that `mediaId`
- **WHEN** the teacher saves again, with `p1` chosen and, in further runs, `p2`, from the form and from the draft
- **THEN** after the first save "The image may have been saved. Save again: the lesson is checked first." is shown and no exercise is created
- **AND** the second save reads the items of `p1` and sends no crop and no image create
- **AND** with `p1` chosen and the caption unchanged the form ends as a save ("Image saved.", as R11-S4) and the draft goes on to create the exercise
- **AND** with `p2` chosen the form reads "The image is saved in the part “Warm-up”." and keeps the region and caption, a further "Save image" creating one image item in `p2` with the same `mediaId`; the draft creates the exercise in `p2` and shows "The image is saved in the part “Warm-up”. Item saved."

#### Scenario: web-import/R12-S8 An image create with no answer that did not succeed
- **GIVEN** an image create sent to `p1` that ends with a network error, and `p1` holding no item with that `mediaId`, and in a second run `p1` answering 404
- **WHEN** the teacher saves again with `p1` chosen, in the second run `p2`
- **THEN** the items of the part it was sent to are read, once when it is the chosen one, else followed by a read of the chosen part's items
- **AND** no crop is sent, and one image create with the same `mediaId` goes to the chosen part

#### Scenario: web-import/R12-S9 A crop with no answer
- **GIVEN** a crop that ends with a network error, from the form and from a draft with the box checked
- **WHEN** nothing is done, and then the teacher saves again
- **THEN** after the failure no item is created, the network message is shown, and nothing is sent unasked
- **AND** the second save sends one new crop, and exactly one image item is created in all

#### Scenario: web-import/R12-S10 The same region is not cropped again
- **GIVEN** an image create refused with 409 in the form, and in a second run in a draft
- **WHEN** the teacher presses "Cancel" and gets a draft of the unchanged region and saves it with the box checked, in the second run presses "Discard" and saves the unchanged region as an image
- **THEN** the other flow sends no crop and creates the image item with the same `mediaId`

#### Scenario: web-import/R12-S11 A changed region or page is cropped anew
- **GIVEN** a region whose image create was refused, and in further runs ended with a network error
- **WHEN** the teacher changes the region, or in a second run goes to page 2 and draws there, and saves
- **THEN** a crop is sent with the new page and `rect`, and the image item is created with the new `mediaId`
- **AND** no items of the part of the earlier create are read for it

#### Scenario: web-import/R12-S12 An image already saved for the region
- **GIVEN** a draft saved with the box checked whose exercise was refused
- **WHEN** the teacher presses "Discard", "Discard changes", gets a draft of the unchanged region and saves it; and in a further run saves the region with "Save as image" after "Discard", into the part that holds it and into another part
- **THEN** the question reads "The draft is not saved and will be lost. The image stays in the part."
- **AND** the new draft shows the status line of R12-S4, announced after "The draft is ready.", and no checkbox, and "Save" sends only the items read and the exercise create
- **AND** in the form with a blank caption, the part that holds the image gets no create: "The image is saved in the part “Warm-up”." with "Open the item" is shown and the mode returns to selecting as after a save
- **AND** another part gets one image create with the same `mediaId` and no crop
- **AND** with the image item deleted elsewhere meanwhile, the form saving into the part that held it creates it again with the same `mediaId`

#### Scenario: web-import/R12-S13 One free place is enough once the image is saved
- **GIVEN** a draft with the status line of R12-S4, and the chosen part holding 49 items, in a second run 50
- **WHEN** the teacher presses "Save"
- **THEN** with 49 the exercise is created
- **AND** with 50 the footer reads that the part has reached the item limit, and nothing is created

#### Scenario: web-import/R12-S14 Leaving stops the chain
- **GIVEN** a save from the form, and in further runs from a draft with the box checked, held at the items read, at the crop or at the image create
- **WHEN** the teacher leaves with "Discard changes", and the held request is then answered
- **THEN** no further request is sent, in each run, and nothing is shown of the late answer

#### Scenario: web-import/R12-S15 Leaving a draft that saves both
- **GIVEN** a draft with the box checked, not yet saved, and in a second run its save held at the crop
- **WHEN** the teacher leaves
- **THEN** the first asks with "The draft is not saved and will be lost."
- **AND** the second asks with "The image and the exercise are being saved and may already be in the lesson."
- **AND** in a third run, a draft with the status line of R12-S4 whose exercise create is held asks with "The item is being saved and may already be in the lesson."

#### Scenario: web-import/R12-S16 The editor's own check comes first
- **GIVEN** a draft with the box checked that the editor's own check refuses, and in a second run no part chosen
- **WHEN** the teacher presses "Save"
- **THEN** the messages and focus of R6-S6 and R6-S5 are shown, and no items are read and nothing is cropped or created

#### Scenario: web-import/R12-S17 The part of an unanswered create cannot be read
- **GIVEN** an image create sent to `p1` that ended with a network error, from the form and from a draft with the box checked, and then `p2` chosen
- **WHEN** the teacher saves again while the read of the items of `p1` fails, in separate runs with a network error and a 500, and saves once more when it succeeds
- **THEN** the failed save sends that one read and nothing else, and shows the text of R13-S6
- **AND** the next save reads the items of `p1` again, and no image item is created before that read succeeds

#### Scenario: web-import/R12-S18 The unanswered create took the last place
- **GIVEN** part "Warm-up" with 49 items, an image create there that ends with a network error, and the part then holding 50 items, one of them the image
- **WHEN** the teacher saves again with "Warm-up" chosen, from the form and from a draft, and in the draft then chooses `p2` and saves
- **THEN** the form ends as a save with "Image saved.", with no crop and no create
- **AND** the draft shows the status line of R12-S4 and "“Warm-up” has reached the item limit. Choose another part or delete an item there.", and creates nothing
- **AND** the save with `p2` creates the exercise only

#### Scenario: web-import/R12-S19 A caption typed for an image that is already there
- **GIVEN** an image item of the region in "Warm-up", in one run saved by a draft with no caption, in another by an unanswered create with the caption "A", and the form with "Warm-up" chosen
- **WHEN** the teacher types a non-blank caption other than the stored one, presses "Save image", and then tries to leave the page
- **THEN** only items are read, and the form, region and caption stay with focus on "Save image" and "The image is already saved in the part “Warm-up”. This caption was not added: open the item to change it." («Изображение уже сохранено в части «Warm-up». Эта подпись не добавлена: откройте элемент, чтобы изменить её.» in `ru`) and "Open the item" (new tab)
- **AND** leaving asks with "The caption is not saved and will be lost." («Подпись не сохранена и будет потеряна.»)
- **AND** with the stored caption typed, "A" in the second run, or a blank one in either run, the save ends as in R12-S12 or, for the unanswered create, with "Image saved."
- **AND** that message, and the one of R12-S7 in the form, goes with a changed region, another page's thumbnail, "Cancel", "Done" and the next "Save image"

#### Scenario: web-import/R12-S20 A hint when the region has printed answers
- **GIVEN** drafts answered, in separate runs, with `answerSource` `page`, in `en` and `ru`, with `suggested` and with null
- **WHEN** the draft is shown, and in the `page` run the box is checked and "Save" pressed
- **THEN** with `page` the unchecked checkbox has under it, as its description, "The answers are printed in this region: students will see them in the image." («В этой области напечатаны ответы: ученики увидят их на изображении.»), and the save goes on as R12-S2
- **AND** with `suggested` or null there is no such hint, and the form of "Save as image" never has it

#### Scenario: web-import/R12-S21 The part that held the image is gone
- **GIVEN** a draft with the box checked whose image is created in "Warm-up", and an exercise create that answers 404 because, in separate runs, that part or its lesson was deleted
- **WHEN** the lessons and parts are read again, in further runs only by "Try again" after that read failed, and the teacher chooses another part and presses "Save"
- **THEN** the status line is gone and the checkbox is back, checked
- **AND** the save sends the read of the chosen part's items, one image create there with the same `mediaId`, no crop, and then the exercise create

#### Scenario: web-import/R12-S22 A draft of another course
- **GIVEN** an image of the region saved in course `c1` by a draft whose exercise was refused
- **WHEN** the teacher presses "Discard", "Discard changes", chooses course `c2`, gets a draft of the unchanged region, checks the box and saves
- **THEN** that draft opens with the unchecked checkbox and no status line
- **AND** the save sends no crop and creates one image item with the same `mediaId` in the part of `c2`, then the exercise

### Requirement: R13 A failed draft offers the image and a failed image save says why

A failed draft request that another draft attempt or a crop could get past SHALL offer "Save the region as an image instead" in its alert, opening the form of R11. A failed image save SHALL show a translated text of its own for its cause, create nothing more, keep the draft or the form and what was typed, and be sent again only when the teacher asks. A failure or note not yet shown when a gone or not ready import closes the form SHALL still be shown on any page of the file, R13-S5 aside.

#### Scenario: web-import/R13-S1 The alert of a failed draft offers the image
- **GIVEN** a draft request answered, in separate runs, with `NOTHING_RECOGNISED`, `NOT_THIS_TYPE`, `EXTRACTION_INVALID`, `LLM_UNAVAILABLE`, `LLM_LIMIT_REACHED`, `LLM_BUDGET_EXHAUSTED`, `RATE_LIMITED`, `LLM_TIMEOUT`, a 500, a network error and a refused `type`
- **WHEN** the alert is shown, and the teacher presses "Save the region as an image instead"
- **THEN** the alert holds that secondary button, beside "Try again" where R7 gives one and else alone, and the button row has no "Save as image"
- **AND** the press removes the alert and opens the form of R11-S1 with focus on "Course", sends no extract request, and the saved image is an `image` item as in R11-S3
- **AND** with the region removed meanwhile, the press shows "Select a region first." with focus on the selection, and the alert stays

#### Scenario: web-import/R13-S2 Failures that do not offer it
- **GIVEN** a draft request answered, in separate runs, with 422 `PAGE_UNREADABLE`, a refused `rect`, 409 `IMPORT_NOT_READY` with the import ready, a course that is gone, and an import that is gone
- **WHEN** the answer is shown
- **THEN** there is no "Save the region as an image instead", and where the mode stays with a course listed, the button row keeps "Save as image"

#### Scenario: web-import/R13-S3 A crop that the server refuses, in the form
- **GIVEN** the form, and a crop answering, in separate runs, 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` 524288000 and without it, 429 `RATE_LIMITED` with `Retry-After` 30, 422 `PAGE_UNREADABLE`, 413 and 500
- **WHEN** the teacher presses "Save image", and in a second run has moved focus elsewhere meanwhile
- **THEN** the alert above the fields reads, in turn, "Your library is full: the limit is 500 MB. Delete items with files you do not need; the space is freed later, not at once.", "Your library is full.", "Other images are still being saved. Try again in half a minute.", "This page cannot be read, so the image cannot be saved. Upload the file again.", and for the 413 and the 500 "The image could not be saved. Try again."
- **AND** the alert takes focus, except in the second run; no item is created; region and caption are kept; the next "Save image" sends the requests again

#### Scenario: web-import/R13-S4 A crop that the server refuses, under a draft
- **GIVEN** a draft of page 2 with the box checked, and a crop answering as in R13-S3, and also 404, 409 `IMPORT_NOT_READY` and a 400 on `rect.width`; in a further run the import was read as 404 before the first "Save"
- **WHEN** the teacher presses "Save"
- **THEN** the footer reads the texts of R13-S3, except "This page cannot be read, so the image cannot be saved. Clear the checkbox to save the exercise alone." for the 422, "This file is no longer available. Clear the checkbox to save the exercise without the image." for the 404, and "The image could not be saved. Try again." for the 400
- **AND** no item is created, the draft and what was typed stay, focus is on "Save", and with the box cleared "Save" creates the exercise
- **AND** the 409 reads "This file is not ready yet. Try again in a moment." and the import is not read again
- **AND** in the further run the crop is still sent, for page 2 with the region's `rect`, and its 404 shows the 404 text

#### Scenario: web-import/R13-S5 A refused region or a gone file in the form
- **GIVEN** the form, and a crop answering a 400 on `rect.width`, and in further runs 404 with the import then answering 404 or `ready`, and 409 `IMPORT_NOT_READY` with the import then answering `processing` or `ready`
- **WHEN** the teacher presses "Save image"
- **THEN** the 400 shows the too-small message of R4-S6 by the image, with focus on the selection and no alert
- **AND** an import that is gone or `processing` shows the viewer's own state and ends the mode
- **AND** a 404 with a `ready` import reads "The image could not be saved. Try again.", and a 409 with a `ready` one "This file is not ready yet. Try again in a moment.", each with the form and caption kept
- **AND** the form stays busy while the import is read, and a failed read shows the generic text or, for a network error, "The connection was lost. Try again."

#### Scenario: web-import/R13-S6 The network and a failed item read
- **GIVEN** the form, and in a second run a draft with the box checked
- **WHEN** the items read fails, in separate runs, with a network error and a 500, and in further runs the crop with a network error
- **THEN** "The connection was lost. Try again." for a network error and "The image could not be saved. Try again." for the 500 is shown, in the alert or the footer
- **AND** no further request is sent until the teacher saves again

#### Scenario: web-import/R13-S7 The image create is refused for its content
- **GIVEN** a crop that succeeds and an image create answering, in separate runs, 400 on `payload.mediaId`, 400 on `payload.caption` with `TOO_LONG`, and another 400
- **WHEN** the teacher presses "Save image", and then again
- **THEN** the first reads "The image could not be saved. Try again." and the next press sends a new crop
- **AND** the second shows "The caption is longer than 1000 characters. Shorten it." at the caption, which has focus
- **AND** the third reads "The image could not be saved. Try again."; after the second and third the next press sends no crop

#### Scenario: web-import/R13-S8 The lesson or part is gone
- **GIVEN** the items read, and in further runs the image create, answering 404, from the form and from a draft with the box checked, and in a last run the course gone too
- **WHEN** the lessons and parts are read again
- **THEN** "That choice no longer exists. The list has been updated." is shown, the teacher chooses again and saves, and after a 404 of the items read nothing was cropped
- **AND** focus is on the first invalid field or select, else on "Save image" or "Save"
- **AND** in the last run it reads "“English B1” no longer exists. The list has been updated.", and nothing more is sent; the draft can still be discarded, and the form canceled
- **AND** in the form's last run focus is on "Course", also after a "Try again" or "Check again" that finds the course gone

#### Scenario: web-import/R13-S9 Failed image saves in Russian
- **GIVEN** the UI language `ru` and a crop answering 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` 524288000, and then 429
- **WHEN** the alert is shown, and the language is switched to `en`
- **THEN** it reads «Библиотека заполнена: лимит 500 МБ. Удалите элементы с ненужными файлами; место освободится позже, не сразу.», then «Другие изображения ещё сохраняются. Повторите через полминуты.», and after the switch the English text

#### Scenario: web-import/R13-S10 The form's message goes
- **GIVEN** the form showing the alert of a failed save
- **WHEN** the teacher, in separate runs, presses "Save image" again, "Cancel", "Done" and another page's thumbnail
- **THEN** the alert is gone in each, and a form opened again after "Cancel" or "Done" shows none

#### Scenario: web-import/R13-S11 A failure that lands with the import's answer
- **GIVEN** a save from the form, held, while the import is read again, and, in separate runs, an image create answering 500, no answer, 404 and 400 on `payload.caption` with `TOO_LONG`, and a crop answering 409 `MEDIA_QUOTA_EXCEEDED` with `limitBytes` 524288000, 422 `PAGE_UNREADABLE` and a 400 on `rect.width`
- **WHEN** the save's answer and the import's answer, 404 or `processing`, arrive before the screen updates, in separate runs the save's first and the import's first
- **THEN** the viewer's own state is shown with the mode ended, an alert at the top of the page, and focus on the page heading
- **AND** the alert reads "The image may have been saved. Check the lesson." for the 500 and for no answer, "The image could not be saved." for the create 404, the long caption and the refused `rect`, and for the quota and the unreadable page the text of R13-S3

#### Scenario: web-import/R13-S12 A note that lands with the import's answer
- **GIVEN** an image create sent to `p1` with no answer, and a second save, held at the read of that part's items, which holds an item with that `mediaId`, with, in separate runs, `p2` chosen, and `p1` chosen with a caption the item does not have
- **WHEN** that read and the import's 404 arrive before the screen updates, in either order
- **THEN** the top of the page shows, in turn, "The image is saved in the part “Warm-up”." and "The image is already saved in the part “Warm-up”. This caption was not added: open the item to change it.", each with "Open the item"
- **AND** no image create is sent by the second save

#### Scenario: web-import/R13-S13 The import goes while the lists are read again
- **GIVEN** a save from the form whose image create answered 404, with the reading of the lessons and parts held
- **WHEN** the import is read as 404, and the held read then answers
- **THEN** the top of the page shows the alert "The image could not be saved."

#### Scenario: web-import/R13-S14 A gone part's read while the import goes
- **GIVEN** an image create with no answer, and a second save held at the read of that part's items, with the same part chosen
- **WHEN** the import is read as 404, and the held read then answers 404
- **THEN** the top of the page shows the alert "The image could not be saved."

#### Scenario: web-import/R13-S15 A message already shown goes with the form
- **GIVEN** the form after, in separate runs, a failed save shown by its alert, at the caption (400 `TOO_LONG`), by the image (a 400 on `rect.width`) and by the lists (an image create answering 404, the lists read again), and the note of R13-S12, with no save running
- **WHEN** the import is read as 404
- **THEN** the viewer's own state is shown, with no alert or note at the top of the page

#### Scenario: web-import/R13-S16 On a later page of the file
- **GIVEN** page 2 of the import, at `?n=2`
- **WHEN** an image save fails or ends in a note as the import turns gone or not ready, in either order of R13-S11, or after the import is read so
- **THEN** the alert or note of R13-S11 and R13-S12 stays at the top of the page, although the viewer no longer has a page 2
- **AND** "Item saved." of a draft, shown before the import is read as 404, stays too
- **AND** "Image saved." with "Open the item" stays too

### Requirement: R14 The draft opens with the title of the answer

The draft of an answer SHALL open with that answer's `title` in the Title field, as it is, for the teacher to edit or clear. A `title` that is null, missing or not a string SHALL leave the field empty, and the draft SHALL still open. "Save" SHALL send what the field holds, and no `title` when the field is empty.

#### Scenario: web-import/R14-S1 The returned title is in the field and is saved
- **GIVEN** a course with target language `ru` and an answer whose `title` is a Russian line with Markdown marks and whose `answerSource` is `suggested`, and in a second run a course in `en` with no target language, an English title and `answerSource` null
- **WHEN** the draft is shown and "Save" is pressed, in one run unedited and in another after the title is edited
- **THEN** the Title field holds the returned string exactly, with the course's content language as `lang`, and the create request's `title` is what the field holds
- **AND** focus, the announcement and the banner are as in R6-S1 and R6-S2, with no mark on the title
- **AND** "Discard" on the untouched draft asks "Discard changes?" as on any draft
- **AND** with "Also save the region as an image" checked, the image's create request has no `title`
- **AND** a returned title of 201 UTF-16 units is shown whole and sent as it is

#### Scenario: web-import/R14-S2 No usable title opens an empty field
- **GIVEN** answers whose `title` is, in separate runs, null, missing, a number, an object, an array and a boolean
- **WHEN** each arrives
- **THEN** the draft opens with its payload and an empty Title field

#### Scenario: web-import/R14-S3 A cleared title stays cleared
- **GIVEN** a draft opened with a returned title, whose first create request fails
- **WHEN** the teacher clears the field, presses "Save", and after the failure presses it again
- **THEN** the field stays empty, and neither create request has a `title`

#### Scenario: web-import/R14-S4 The next draft has its own title
- **GIVEN** a draft whose returned title was edited
- **WHEN** it ends, in separate runs, by "Discard changes" and by a successful save, and the next answer has another title, and in further runs `title` null
- **THEN** the new draft's field holds the new answer's title, or is empty, and nothing of the earlier title
