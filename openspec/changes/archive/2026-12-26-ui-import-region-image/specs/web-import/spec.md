# Spec Delta

## ADDED Requirements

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

A failed draft request that another draft attempt or a crop could get past SHALL offer "Save the region as an image instead" in its alert, opening the form of R11. A failed image save SHALL show a translated text of its own for its cause, create nothing more, keep the draft or the form and what was typed, and be sent again only when the teacher asks.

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

## MODIFIED Requirements

### Requirement: R6 The teacher edits and saves the draft

An answer SHALL open as an unsaved draft in the type's item editor, beside the page from 64rem and below it narrower, with pickers for a lesson and a part of the chosen course. "Save" SHALL create the item there, one exercise create for one press. "Discard" and leaving SHALL ask before the draft is lost. An unknown outcome of "Save" SHALL be said, and nothing sent again unasked. After a save the mode SHALL return to selecting.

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
