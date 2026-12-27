## ADDED Requirements

### Requirement: R52 One left edge on pages with a side panel

On a page with the homework layout (the teacher's live page and the student's homework page) the content under the title bar and the text column SHALL start at one left edge at every width, with and without a side panel. Below 64rem the title bar SHALL stay as wide as the main area. On the teacher's live page the head under the title bar SHALL end no further right than the text column.

#### Scenario: web-client/R52-S1 The running live page with its panel
- **GIVEN** the teacher's page of a running live lesson, with its participants panel, a lesson with a part and no part or exercise shown to students, in a window of 1023x800 with no classic scrollbar
- **WHEN** the page has loaded
- **THEN** the "Started: …" line, the "End live lesson" button and the line "Students do not see what you enter here." start at the same left edge
- **AND** the "Started: …" and "Connected: …" lines end no further right than the text column of the lesson
- **AND** the title bar starts at the left edge of the main area and is as wide as it
- **AND** the three left edges are also equal in windows 943 px wide, with the panel under the text, 944 px wide, the first with the panel beside the text, and 1024 and 1280 px wide, where the title is not a bar

#### Scenario: web-client/R52-S2 The ended live page with no panel
- **GIVEN** the teacher's page of a live lesson that had already ended when the page was opened, so it has no side panel, in a window of 1023x800
- **WHEN** the page has loaded
- **THEN** the banner of the notice "The live lesson has ended." (its box, not its text), the "Started: …" line and the link "Go to the lesson" start at the same left edge
- **AND** the banner ends no further right than the text column, which is 40rem wide
- **AND** the title bar starts at the left edge of the main area and is as wide as it
- **AND** the three left edges are also equal in windows 943 and 1280 px wide

#### Scenario: web-client/R52-S3 The student's homework page
- **GIVEN** a student's homework with an instruction, opened in a window of 1023x800, in one run with questions and in a second with none
- **WHEN** the page has loaded
- **THEN** the title bar starts at the left edge of the main area and is as wide as it
- **AND** the course line and the instruction start at the same left edge as the first question's number, or as the text of the empty homework
