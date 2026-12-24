# Spec Delta

## ADDED Requirements

### Requirement: R50 Confirmation dialogs

A confirmation dialog (one that asks before an action and has no fields) SHALL have its body text as its accessible description, except the lesson, part and item delete dialogs. Its body and count line SHALL be in the normal text colour. Its top SHALL be anchored, not centred. Its request error SHALL stand below the footer buttons, and where the dialog with the error fits below its anchored top the buttons SHALL NOT move when the error appears or goes away. Form dialogs are not covered.

#### Scenario: web-client/R50-S1 The body text is the dialog's description
- **GIVEN** the confirmations: start an item again, start a lesson again, unassign a student from a course, remove a student, turn off the join link, deactivate a teacher, remove an entry, column, question, statement or picture, discard changes, and delete a course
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
- **GIVEN** the request fails with 500 in each confirmation that shows a request error: start an item again, start a lesson again, unassign, remove a student, turn off the join link, delete an item, and delete a lesson (the same dialog as part and course delete)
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

## MODIFIED Requirements

### Requirement: R38 Data table wide layout

At 64rem and wider the data table SHALL be one grid with gutter tracks, so dividers (above, between and below rows; the first data row owns the top one) and hover fill reach the main edge and content stops at 72rem; surface rows, no outer box. Spare width after any fit column SHALL be shared 2 : 1 : 1 (two secondary columns) or 2 : 1 (one). The sunken row fill SHALL apply only where hover is supported; there a quiet control in a hovered data row SHALL take the surface fill on its own hover.

#### Scenario: web-client/R38-S1 Dividers and fill reach the main edge while content stops at the list width
- **GIVEN** the table in a browser fixture whose main column is offset by the rail width, in separate runs at 1280 px and at 1920 px, with at least three rows
- **WHEN** it is rendered
- **THEN** each row's box, its dividers and the divider above the first row and below the last row run from the left edge to the right edge of the main column
- **AND** the first header cell's and first data cell's content start at the page's left padding, and the content right edge is at most 72rem from the left content edge
- **AND** at 1920 px the content is left-aligned beside the rail, not centred
- **AND** an unhovered row's computed background is the surface colour
- **AND** the table has no border or shadow around it

#### Scenario: web-client/R38-S2 Spare width is shared 2 : 1 : 1 after the fit column
- **GIVEN** a table with a primary, two secondary and one fit-to-content column in a browser fixture at 1280 px
- **WHEN** it is rendered with rows whose content is shorter than every column
- **THEN** the primary column is twice as wide as each secondary column within 1 CSS px, and the two secondary columns have equal width
- **AND** the fit column is as wide as its widest cell, with no wrapping of an English action label beside the name

#### Scenario: web-client/R38-S3 Hover fills the whole row, to the edge, only where hover exists
- **GIVEN** the table in a browser fixture, in a run with a hovering pointer (desktop project) and in a run whose primary input has no hover (phone projects)
- **WHEN** the pointer is placed over a row, and in the second run a row is tapped
- **THEN** with a hovering pointer the whole row, its gutters included, takes the sunken fill and the other rows keep the surface fill
- **AND** without hover support no row takes the sunken fill

#### Scenario: web-client/R38-S4 The Courses table shares spare width 2 : 1
- **GIVEN** the table with the Courses preset (a primary Title, one secondary Language and a fit actions column) in a browser fixture at 1280 px
- **WHEN** it is rendered with rows whose content is shorter than every column
- **THEN** the Title column is twice as wide as the Language column within 1 CSS px
- **AND** the actions column is as wide as its widest cell, with no wrapping of an English action label beside the title

#### Scenario: web-client/R38-S5 A table with no actions column shares its width 2 : 1 : 1
- **GIVEN** the table with a primary column and two secondary columns, no fit column and no actions column, in a browser fixture at 1280 px
- **WHEN** it is rendered with rows whose content is shorter than every column
- **THEN** the primary column is twice as wide as each secondary column within 1 CSS px, and the two secondary columns have equal width
- **AND** the dividers and hover fill reach the main column's edge as in R38-S1, and the header has no empty or hidden actions cell

#### Scenario: web-client/R38-S6 The no-actions table keeps its three columns in Russian at 64rem to 72rem
- **GIVEN** the table of R38-S5 with Russian copy and a long Russian time zone cell, in a browser fixture whose main column is exactly 64rem, 72rem and 1 CSS px wider than 72rem (a viewport of about 1024 to 1232 px with the rail)
- **WHEN** it is rendered
- **THEN** in every run the name, language and time zone cells stay in three columns on the row's lines (the name cell's email line under the name), with none moved under the name by the Russian actions rule (R40)
- **AND** no cell is truncated or clipped, and the table's `scrollWidth` equals its `clientWidth`

#### Scenario: web-client/R38-S7 A quiet control shows its own hover in a hovered row
- **GIVEN** the Courses table with at least one course, in a run with a hovering pointer (desktop project) and in a run whose primary input has no hover (phone projects)
- **WHEN** the pointer is placed over the row's "Rename" and then pressed and held on it, and in the second run "Rename" is hovered or tapped
- **THEN** with a hovering pointer the row keeps the sunken fill and "Rename" takes the surface fill, and while pressed it takes the neutral background, the pressed fill it has everywhere
- **AND** without hover support neither the row nor "Rename" takes a hover fill
- **AND** the surface fill in a data row is the one exception to the quiet control's `--color-surface-sunken` hover fill of R27-S5 and R27-S7, which holds everywhere else
