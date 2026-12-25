# Spec Delta

## ADDED Requirements

### Requirement: R15 Attempts used and the hidden marker in an entry
An entry of the results page SHALL show the badge "Hidden from students" under its heading when its `teacherOnly` is `true`, and the line "Attempts: {used} of {max}" under its result line when `attempts` and `maxAttempts` are both positive integers, with the numbers as sent. Both show whatever the result and the item's type, also where the type draws nothing. Otherwise the entry gains nothing and no error shows.

#### Scenario: web-course-students/R15-S1 A limited, a hidden and a plain entry
- **GIVEN** (Playwright against the real backend) UI language `en`, a lesson of an `en` course with the gap-fill item "Cats" (gaps ("cat", "kitty") and ("mat", "rug")) with `maxAttempts` 3, answered wrong twice with ["kitty", "dog"]; a free-text item "Describe your room", answered and then hidden from students; and the gap-fill item "Dogs" (one gap ("dog")) with no limit, not hidden, answered with ["dog"]
- **WHEN** the teacher opens the results page
- **THEN** "Cats" is an `h2`, the result line "Not correct", the line "Attempts: 2 of 3" and the rows of R6-S1, with no badge
- **AND** "Describe your room" is an `h2`, the badge "Hidden from students", the result line "Waiting for the teacher" and the sent answer, with no attempts line
- **AND** "Dogs" is as in R6-S1, with neither the badge nor the line

#### Scenario: web-course-students/R15-S2 An item that is both hidden and limited
- **GIVEN** (Playwright against the real backend) a gap-fill item with `maxAttempts` 3, answered wrong once and then hidden from students
- **WHEN** the teacher opens the results page
- **THEN** the entry reads in this order: the `h2`, the badge "Hidden from students", the result line "Not correct", the line "Attempts: 1 of 3", the answer rows

#### Scenario: web-course-students/R15-S3 A correct answer to a limited item
- **GIVEN** (Playwright against the real backend) a gap-fill item with `maxAttempts` 3, answered correctly at the first attempt
- **WHEN** the teacher opens the results page
- **THEN** the result line "Correct" is followed by the line "Attempts: 1 of 3"

#### Scenario: web-course-students/R15-S4 A lowered limit, then no limit and not hidden
- **GIVEN** (Playwright against the real backend) a gap-fill item with `maxAttempts` 3, answered wrong twice, then hidden from students, its limit lowered to 1
- **WHEN** the teacher opens the results page
- **THEN** the entry shows the badge and the line "Attempts: 2 of 1"
- **AND** after the teacher removes the limit and shows the item to students, a reload of the page shows the entry with neither the line nor the badge

#### Scenario: web-course-students/R15-S5 Missing and malformed values
- **GIVEN** (Vitest tests of the parser and of the results page with stubbed answers) entries whose `attempts`, `maxAttempts` or `teacherOnly` are missing, `null` or malformed: a string, 0, a negative number, a fraction or an object for a number, and "true" or 1 for `teacherOnly`; among them an entry with an unusable `attempts` and a valid `maxAttempts`, one with a valid `attempts` and an unusable `maxAttempts`, and a valid control entry that is hidden and limited
- **WHEN** the entries are read and shown
- **THEN** no attempts line shows when either number is unusable, and no badge unless `teacherOnly` is `true`
- **AND** neither of the two entries with one usable number shows the line, and the control entry shows both the line and the badge
- **AND** no error shows, and each entry keeps its heading, result line and answer

#### Scenario: web-course-students/R15-S6 The type or the result shows nothing
- **GIVEN** (Vitest tests with a stub registry) hidden and limited entries: of an unknown type, of a type without `AnswerResult`, of a type whose `AnswerResult` throws, of a type whose `project` throws, one with no title, and one whose `result` is unknown
- **WHEN** they are rendered
- **THEN** each shows, in this order, its heading (the catalogue name for the untitled one), the badge, the result line where the result is known, and the attempts line
- **AND** the entry with the unknown result has no result line and still shows the badge and the attempts line

### Requirement: R16 Attempts and the marker in Russian, on phones and by keyboard
The badge and the line of R15 SHALL be in the UI language, also in a course of another language, SHALL wrap when they do not fit and never be cut off at 360 and 320 CSS px and at 200% zoom, and SHALL be plain text in reading order after the heading: neither is focusable or has a role or a name of its own.

#### Scenario: web-course-students/R16-S1 Both texts read in Russian in an English course
- **GIVEN** (Playwright against the real backend) the UI language `ru`, a course with the target language `en`, and a hidden gap-fill item with `maxAttempts` 3, answered wrong twice
- **WHEN** the teacher opens the results page
- **THEN** the entry shows the badge «Скрыт от учеников» and the line «Попытки: 2 из 3», with no English text among them
- **AND** neither carries the course's `lang`, on itself or on an element around it in the page's content

#### Scenario: web-course-students/R16-S2 Phones, wider text and 200% zoom
- **GIVEN** (Playwright against the real backend) in `en` and in `ru`, a hidden and limited gap-fill item whose title is 60 letters without spaces, answered wrong
- **WHEN** the teacher opens the results page at 360 and at 320 CSS px, at 200% zoom of a 1280 px window and at a 1280 px window
- **THEN** with the normal font at 360, at 320 and at 200% zoom the page has no horizontal scroll, the badge and the line are complete and inside the reading column, and the attempts text starts where the result word starts
- **AND** with the letter spacing widened to 0.12em and to 0.2em at 360 and at 320, the badge and the line are complete and inside the column
- **AND** with the letter spacing widened to 1em at 320, where the words cannot fit on one line with any font, the badge and the line are still complete and inside the column
- **AND** with the normal font at the 1280 px window, where the words fit on one line with any font, the badge is not stretched: its width equals the width of its words plus its two inline paddings, within 1 px

#### Scenario: web-course-students/R16-S3 Keyboard and reading order
- **GIVEN** (Playwright against the real backend) the results page with a hidden and limited entry
- **WHEN** the entry is read in document order and the badge and the line are inspected
- **THEN** the order is the heading, the badge, the result line, the attempts line
- **AND** neither the badge nor the line is focusable or holds anything focusable, so they add no tab stop, and neither has a `role` or an `aria-label`
