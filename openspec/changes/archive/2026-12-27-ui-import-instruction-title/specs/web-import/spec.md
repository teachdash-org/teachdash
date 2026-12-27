# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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

