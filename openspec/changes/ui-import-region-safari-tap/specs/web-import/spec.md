# Spec Delta

## MODIFIED Requirements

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
- **AND** the press of a finger or a pen is not canceled by the page, so the browser still sends the click that sets the corner; the press of a mouse is canceled
