# Spec Delta

## ADDED Requirements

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

### Requirement: R5 The teacher chooses type and course and requests the draft

In the mode, the teacher SHALL choose an item type that the server can extract and the client can edit, and one of their courses. "Get draft" SHALL send the region of that page as fractions of whole stored pixels, and nothing without a region, a type and a course. While the request runs, page, region, type and course SHALL be locked and "Cancel" SHALL abort it. An answer after a cancel or after leaving SHALL be ignored.

#### Scenario: web-import/R5-S1 The lists are read when the mode is first opened
- **GIVEN** the viewer, and in a second run the course list failing and then answering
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

An answer SHALL open as an unsaved draft in the type's item editor, beside the page from 64rem and below it narrower, with pickers for a lesson and a part of the chosen course. "Save" SHALL create the item there, one request for one press. "Discard" and leaving SHALL ask before the draft is lost. An unknown outcome of "Save" SHALL be said, and nothing sent again unasked. After a save the mode SHALL return to selecting.

#### Scenario: web-import/R6-S1 The draft opens in the editor
- **GIVEN** a course with target language `ru`, type `theory` and a held request, in `en` and in a second run in `ru`
- **WHEN** the answer arrives with the payload text «Мой дом стоит у реки.» and `answerSource` null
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
- **THEN** the order is "Back to imports", the thumbnails, the pager, the button "Select exercise", then the image area, a group named "Page 1 of 3"
- **AND** the current thumbnail has `aria-current="true"`

#### Scenario: web-import/R3-S14 The viewer fits a phone and a wide screen
- **GIVEN** (Playwright, the import requests mocked) a ready import of 30 drawn pages, portrait and landscape, the last narrower than the image column, and in a second run a failed one, in `ru`
- **WHEN** the viewer is shown at 360 CSS px and at 1280 CSS px, and opened with `n=30`
- **THEN** there is no horizontal scroll of the page, the image is no wider than its column or than its stored width, and at 360 CSS px the thumbnails are one row that scrolls by itself
- **AND** at 1280 CSS px the thumbnail column is no higher than the window, scrolls by itself and stays in view while the document scrolls
- **AND** with `n=30` the current thumbnail is visible inside its strip, the document not scrolled, and the narrow page is drawn at its stored width
