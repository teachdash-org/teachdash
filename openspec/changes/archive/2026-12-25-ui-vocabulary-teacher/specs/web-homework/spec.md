## MODIFIED Requirements

### Requirement: R18 The homework counts in Russian, on phones and by keyboard
With the UI language `ru` the counts and the failure line SHALL read in Russian with Russian number format. The page SHALL fit 360 and 320 CSS px without horizontal scroll, course titles wrapped, never truncated. Every count link SHALL be reachable by keyboard before its row's buttons, with visible focus and a name telling the student and course; its target SHALL be at least 24 CSS px high or spaced to meet WCAG 2.5.8.

#### Scenario: web-homework/R18-S1 The counts read in Russian
- **GIVEN** the UI language `ru`, the student «Анна Иванова» with 1000 in one course «Литература 9 класс», the student «Борис Орлов» with 3 in that course (1) and "English B1" (2), and `total` 1003; in a second run the count request fails
- **WHEN** the teacher looks at the Students page
- **THEN** Анна's link reads «Задания на проверке: 1 000», named «Задания на проверке: 1 000, Анна Иванова»; Борис's line reads «Задания на проверке: 3» and his links «Литература 9 класс: 1» and «English B1: 2», named «{курс}: {число}, задания на проверке, Борис Орлов»; the header reads «Задания на проверке: 1 003», the thousands separated as `Intl.NumberFormat` does for `ru`
- **AND** in the second run the line reads «Не удалось загрузить число заданий на проверке.»
- **AND** course titles are shown unchanged

#### Scenario: web-homework/R18-S2 Long titles and many courses fit a phone
- **GIVEN** a student with a long name and homework in 20 courses, one of them with a title of 200 characters without spaces, in `en` and `ru`, at 360 and 320 CSS px
- **WHEN** the teacher scrolls through the page
- **THEN** the page has no horizontal scroll, every course link is shown, the titles wrap inside the name cell and none is truncated or clipped
- **AND** the row's buttons and the last row can be scrolled clear of the tab bar

#### Scenario: web-homework/R18-S3 The count links come before the row's buttons by keyboard
- **GIVEN** a student with homework in two courses and another with homework in one, at 64rem and wider and below 64rem
- **WHEN** the teacher tabs from the header through the table and presses Enter on a count link
- **THEN** in each row the stops are its count links in the order shown, then "Dictionary", then "Password reset link", then "Remove"; the lead line and the header total are not stops
- **AND** Enter opens the homework page of that link's course and student

#### Scenario: web-homework/R18-S4 A focused count link has a visible ring
- **GIVEN** a one-course link and course links, one of them wrapped over several lines, at 1280 and 360 CSS px
- **WHEN** each takes focus by keyboard
- **THEN** each shows the `:focus-visible` outline around its own text, not clipped by the row

#### Scenario: web-homework/R18-S5 Count links are spaced for touch
- **GIVEN** a student with homework in three courses with short titles, at 360 CSS px
- **WHEN** the link boxes are measured
- **THEN** each count link is at least 24 CSS px high, or a circle 24 CSS px across centred on it meets no other link or button and no other such circle
