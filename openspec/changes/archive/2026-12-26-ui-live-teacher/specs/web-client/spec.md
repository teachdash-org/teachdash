# Spec Delta

## MODIFIED Requirements

### Requirement: R50 Confirmation dialogs

A confirmation dialog (one that asks before an action and has no fields) SHALL have its body text as its accessible description, except the lesson, part and item delete dialogs. Its body and count line SHALL be in the normal text colour. Its top SHALL be anchored, not centred. Its request error SHALL stand below the footer buttons, and where the dialog with the error fits below its anchored top the buttons SHALL NOT move when the error appears or goes away. Form dialogs are not covered.

#### Scenario: web-client/R50-S1 The body text is the dialog's description
- **GIVEN** the confirmations: start an item again, start a lesson again, unassign a student from a course, remove a student, turn off the join link, deactivate a teacher, remove an entry, column, question, statement or picture, discard changes, delete a course, close all lessons, close a lesson for all students, end a live lesson, and move an item to another lesson (its confirm step)
- **WHEN** each dialog opens
- **THEN** its accessible name is its title, its accessible description is its body text, and focus is on the safe choice
- **AND** the course delete dialog's description is the body paragraph only, without the count line, also when the count has arrived
- **AND** the lesson, part and item delete dialogs have no `aria-describedby` (web-content-structure R13-S7)

#### Scenario: web-client/R50-S2 The body and the count line are not muted
- **GIVEN** the unassign dialog, the item delete dialog and the course delete dialog, each with its count answered where it has one
- **WHEN** each dialog is shown
- **THEN** every paragraph of its body, the item's position line included, and the count line have the normal text colour, the colour of the dialog's title, not the muted colour

#### Scenario: web-client/R50-S3 A confirmation's top is anchored
- **GIVEN** the lesson delete dialog and the discard changes dialog, which sends no request, in a window of 1280x800 CSS px and in one of 640x360
- **WHEN** each dialog opens
- **THEN** at 1280x800 its top edge is 12% of the window's height from the top of the window, within 1 CSS px
- **AND** in the window shorter than 30rem its top edge is the group spacing from the top, within 1 CSS px
- **AND** in both the dialog's box is inside the window, and content that does not fit scrolls inside the dialog

#### Scenario: web-client/R50-S4 The request error is below the footer buttons
- **GIVEN** the request fails with 500 in each confirmation that shows a request error: start an item again, start a lesson again, unassign, remove a student, turn off the join link, delete an item, delete a lesson (the same dialog as part and course delete), close all lessons, close a lesson for all students, end a live lesson, and move an item to another lesson (its confirm step)
- **WHEN** the danger button is pressed
- **THEN** the dialog stays open and its one alert, with the dialog's error text, comes after both footer buttons in reading order
- **AND** pressing the danger button again takes the alert away while the request runs

#### Scenario: web-client/R50-S5 The buttons do not move with the error
- **GIVEN** the lesson delete dialog with its count answered, in English at 1280x800 and in Russian at 360x640, and a `DELETE` that answers 500, its second answer held
- **WHEN** the teacher presses "Delete lesson", waits for the alert, and presses it again
- **THEN** the dialog's top edge and both buttons are where they were before the first press, within 1 CSS px, both while the alert is shown and after it has gone for the second request
- **AND** the alert is shown below the buttons

#### Scenario: web-client/R50-S6 In a short window the error is scrolled into view
- **GIVEN** the lesson delete dialog in a window of 640x360 CSS px, where the dialog with the error is taller than the window, and a `DELETE` that answers 500
- **WHEN** the teacher presses "Delete lesson"
- **THEN** the alert is scrolled into view and is wholly visible inside the dialog, also after focus is back on the dialog's button
