# Spec Delta

## MODIFIED Requirements

### Requirement: R40 Russian actions line

In Russian, with a main container of at most 72rem, row actions from 64rem SHALL by default take their own line under the name, from its column to the end, with icon and word. Above 72rem, and in English at every width, they SHALL stay beside it. A table MAY opt in (Students SHALL, exactly while a shown student has `hasPassword` `false`); its actions SHALL then take that line from 64rem: at every width in Russian, at 72rem or less in English. Widths are fixed per language, no measuring script.

#### Scenario: web-client/R40-S1 Russian actions drop under the name at 72rem and go back above it
- **GIVEN** the table in a browser fixture with Russian copy and long Russian action labels, with the main column exactly 72rem wide and then 1 CSS px wider, at 64rem and wider
- **WHEN** it is rendered
- **THEN** at 72rem the actions of a row sit on a second line directly under the name, starting at the name column's left edge, and the actions track no longer takes width beside the name
- **AND** at 1 CSS px wider the actions sit beside the name again on the same line
- **AND** in no run is any label truncated or clipped
- **AND** in every run the header row has no overflow: the visible header cells do not overflow the table and the table's `scrollWidth` equals its `clientWidth` (the visually hidden actions `th` is excluded from the box check)

#### Scenario: web-client/R40-S2 English actions stay beside the name
- **GIVEN** the table in a browser fixture with English copy and the same long action labels, in separate runs with a main column of 64rem, 72rem and 90rem
- **WHEN** it is rendered
- **THEN** the actions sit on the name's line, beside it, in every run

#### Scenario: web-client/R40-S3 Russian actions of the Courses table drop under the title
- **GIVEN** the Courses table in a browser fixture with Russian copy and the action «Переименовать», with the main column exactly 72rem wide and then 1 CSS px wider, at 64rem and wider, and in further cases with English copy and a 64rem, a 72rem and a 90rem main column
- **WHEN** it is rendered
- **THEN** at 72rem the actions of a row sit on a second line directly under the title, starting at the title column's left edge, and the Language column keeps its place beside the title
- **AND** at 1 CSS px wider, and in English at every width, the actions sit beside the title on the same line
- **AND** in no run is any label truncated or clipped, and the table's `scrollWidth` equals its `clientWidth`

#### Scenario: web-client/R40-S4 A table that opted in puts its actions under the name
- **GIVEN** the Students table that opted in, in a browser fixture with the actions "Dictionary", "Send invite again", "Change email" and "Remove" of an invited row, in English copy and in Russian copy, with the main column exactly 72rem wide and then 1 CSS px wider, at 64rem and wider
- **WHEN** it is rendered
- **THEN** in Russian at both widths, and in English at 72rem, the actions of a row sit on a second line directly under the name, starting at the name column's left edge, the actions track takes no width beside the name, and the language and time zone cells keep their columns
- **AND** in English at 1 CSS px wider the actions sit beside the name on the same line
- **AND** in no run is any label truncated or clipped, and the table's `scrollWidth` equals its `clientWidth`
