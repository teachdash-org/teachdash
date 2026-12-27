## MODIFIED Requirements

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
