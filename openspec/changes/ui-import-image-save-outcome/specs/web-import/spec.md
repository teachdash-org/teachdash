# Spec Delta

## MODIFIED Requirements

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
