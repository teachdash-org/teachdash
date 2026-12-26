# Spec Delta

## ADDED Requirements

### Requirement: R8 The teacher chooses pages and starts drafting them into a lesson

The viewer of a ready import SHALL offer "Add pages to a lesson": choose 1-40 pages that are not yet drafted, a course and a lesson, and start one page draft. A drafted page SHALL be marked and not selectable. A lesson with no free part SHALL send nothing. The dialog SHALL say that students with the lesson open see each page as it is added. A refused or unanswered start SHALL be said, and no second draft made of the same press.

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
- **THEN** the address's course and lesson are chosen, an only course and lesson too, titles carry the course's `lang`, and the notice "Students who can open this lesson see each page as soon as it is added. Exercises that could not be read are added as images, which can show printed answers." is shown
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
- **AND** when page 2 has ended the banner loses that sentence; "Open the lesson", "Check the new items and their answers before students use them.", "Convert by region" for page 1 and "Close" appear, and the button is enabled and, pressed, gives page 3 a checkbox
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
- **AND** the panel has "Open the lesson", "Check the new items and their answers before students use them." and "Convert by region" for page 1, and only page 1's thumbnail keeps a mark, "Added"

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

An ended page draft SHALL stay until "Close", a new start, or a running draft found by a 409 replaces it, with a link to its lesson and, for each page with image items, "Convert by region". That link, `select=1`, SHALL start the region mode on the page with that course, lesson and part, the parameter removed; a link without `select=1` SHALL NOT start it, as before. The image items SHALL be kept.

#### Scenario: web-import/R10-S1 The summary of a finished draft
- **GIVEN** a draft of 3 pages that ends `done`: page 1 `done` `{saved: 3, asImage: 1, failed: 0}`, page 2 `failed` `LIBRARY_FULL` with a `partId` and `{saved: 2, asImage: 0, failed: 1}`, page 3 `failed` with nothing saved; and in a second run all failed with nothing saved
- **WHEN** the end is read
- **THEN** the heading is "Pages for “Unit 1”" and a banner reads "Pages added: 2 of 3." and "Items: 5, as images: 1, not saved: 1", "Open the lesson" leads to the lesson, and "Check the new items and their answers before students use them." is shown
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

## MODIFIED Requirements

### Requirement: R3 The teacher views the pages of an import

`/teacher/imports/{importId}` SHALL show a ready import's pages: the selected page fitted to the width, never enlarged, with its stored pixels as they are (`image-orientation: none`), and for several pages thumbnails, a pager and, outside the selection mode, Left and Right keys, with no thumbnails or pager while a draft is open. A processing import SHALL be followed until ready or failed. A failed one SHALL say why, and a missing one SHALL say it is not available.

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
- **THEN** the order is "Back to imports", the thumbnails, the pager, the button "Select exercise", the button "Add pages to a lesson", then the image area, a group named "Page 1 of 3"
- **AND** the current thumbnail has `aria-current="true"`

#### Scenario: web-import/R3-S14 The viewer fits a phone and a wide screen
- **GIVEN** (Playwright, the import requests mocked) a ready import of 30 drawn pages, portrait and landscape, the last narrower than the image column, and in a second run a failed one, in `ru`
- **WHEN** the viewer is shown at 360 CSS px and at 1280 CSS px, and opened with `n=30`
- **THEN** there is no horizontal scroll of the page, the image is no wider than its column or than its stored width, and at 360 CSS px the thumbnails are one row that scrolls by itself
- **AND** at 1280 CSS px the thumbnail column is no higher than the window, scrolls by itself and stays in view while the document scrolls
- **AND** with `n=30` the current thumbnail is visible inside its strip, the document not scrolled, and the narrow page is drawn at its stored width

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
