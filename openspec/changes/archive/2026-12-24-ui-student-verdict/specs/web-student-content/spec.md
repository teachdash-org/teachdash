## ADDED Requirements

### Requirement: R6 The teacher's verdict and comment on the result
A correct or wrong result the teacher checked SHALL show a line under the result word saying so, with its date. A teacher's comment SHALL show at the end of the result block, with its date, whatever the result is. Both are plain text, never clipped, never repeat the result word, and are gone once a new send replaces the answer.

#### Scenario: web-student-content/R6-S1 A checked result shows the verdict line under the word
- **GIVEN** (a component test, browser time zone UTC, UI language `en`) free-text answers entries with `result` `wrong`, `checkedAt` "2026-12-21T09:30:00Z", and with `result` `correct` and the same `checkedAt`
- **WHEN** the page is shown
- **THEN** under "Not correct" (and under "Correct") a paragraph reads "Checked by your teacher on December 21, 2026" at `--text-base`, weight regular, in `--color-text-muted`, starting at the horizontal position of the result word (the offset of web-student-content/R5-S9)
- **AND** the result word is shown once and the paragraph holds neither "Correct" nor "Not correct"

#### Scenario: web-student-content/R6-S2 A comment follows the rows in a box
- **GIVEN** a gap-fill entry of two gaps with `marks` `["correct", "wrong"]`, `checkedAt` null, `comment` "Check the second gap", `commentedAt` "2026-12-22T18:00:00Z", UI language `en`, time zone UTC
- **WHEN** the page is shown
- **THEN** the block reads, in this order, the item result "Not correct", the list "Result per gap", then a box with the label "Comment from your teacher on December 22, 2026" and the text "Check the second gap"
- **AND** the box has the `--color-surface-sunken` fill, `--radius`, padding `--space-group`, no border, no shadow and no side bar, the text is `--text-base` in `--color-text` and the label is muted, and no "Checked by your teacher" line is shown

#### Scenario: web-student-content/R6-S3 No verdict line without a teacher's check
- **GIVEN** entries (a unit test, one case per row): `result` `correct` with `checkedAt` null (auto-checked); `unchecked` with `checkedAt` "2026-12-21T09:30:00Z"; `wrong` with `checkedAt` ""; `wrong` with `checkedAt` 5 (not a string); `wrong` with `checkedAt` absent; `result` "other" with a `checkedAt`
- **WHEN** each is rendered
- **THEN** no case shows a "Checked by your teacher" line, the `unchecked` case reads "Waiting for the teacher" alone, the "other" case shows no result line (web-student-content/R5-S8) and nothing throws

#### Scenario: web-student-content/R6-S4 The comment shows for every result and when the item changed
- **GIVEN** entries with a comment "Well done" and `commentedAt` null, with `result` `unchecked`, `correct` (auto-checked, `checkedAt` null) and `wrong`, and a gap-fill entry with `itemChanged` true, `result` `wrong`, `checkedAt` "2026-12-21T09:30:00Z" and a comment, and an entry with an unknown `result` "other" and a comment
- **WHEN** the page is shown
- **THEN** each shows its box with the label "Comment from your teacher" (no date) and "Well done", the `unchecked` one under "Waiting for the teacher" and with no verdict line
- **AND** the changed item shows the note, the result line, the verdict line "Checked by your teacher on December 21, 2026" (the teacher checked the stored answer), no rows (web-student-content/R5-S5) and the comment box
- **AND** the "other" entry shows no result line and no verdict line, and shows the comment box

#### Scenario: web-student-content/R6-S5 A blank comment and a malformed date never break the result
- **GIVEN** entries with `comment` null, "", "   \n ", and 7 (not a string); entries with `checkedAt` "not a date" and `commentedAt` "31.31.2026" with a comment; the UI language `en`
- **WHEN** each is rendered
- **THEN** a missing, blank or non-string comment shows no box and no label
- **AND** `checkedAt` "not a date" on a `wrong` result shows the line "Checked by your teacher" without a date, and the comment with `commentedAt` "31.31.2026" shows the label "Comment from your teacher" without a date and the text
- **AND** nothing throws and the result word is shown as usual

#### Scenario: web-student-content/R6-S6 Dates are shown in the browser's time zone
- **GIVEN** `checkedAt` and `commentedAt` "2026-12-21T23:30:00Z", the browser time zone Pacific/Auckland (Playwright `timezoneId`), UI language `en`, and a second run with time zone UTC
- **WHEN** the page is shown
- **THEN** the first run reads "Checked by your teacher on December 22, 2026" and "Comment from your teacher on December 22, 2026", the second the 21st
- **AND** neither shows a time of day

#### Scenario: web-student-content/R6-S7 A long comment is kept whole as text
- **GIVEN** a comment of 2000 characters with line breaks, an emoji, a 60-letter word without spaces, the text `<b>bold</b> **x** https://example.com`, at 360 CSS px
- **WHEN** the page is shown
- **THEN** the text is complete in the box with its line breaks, the long word breaks inside the box, the markup, the asterisks and the address appear as typed (no bold, no link, no new element, no tab stop), the box is no wider than the column, the page has no horizontal scroll, and no part is clipped or ended with an ellipsis
- **AND** the box has no `lang` attribute

#### Scenario: web-student-content/R6-S8 A new send removes the verdict and the comment
- **GIVEN** a free-text item shown with "Not correct", the verdict line and a comment, and the student sends a new answer, the PUT answered 200 and the re-read answer having `result` `unchecked`, `checkedAt`, `comment` and `commentedAt` null (backend answers R11, R13)
- **WHEN** the student presses "Send" and the answers are read again
- **THEN** during the request the old block stays with `aria-busy` as web-student-content/R4-S5 says, and after the re-read the block reads "Waiting for the teacher" alone, with no verdict line and no box
- **AND** when the PUT answers 200 but the re-read fails, the partial result line shows alone, with no stale verdict line and no box

#### Scenario: web-student-content/R6-S9 The student sees the teacher's verdict and comment from the real backend
- **GIVEN** (Playwright against the real backend) a student who answered a free-text item, and the teacher then sets the result `wrong` and the comment "See the second sentence" for that answer through the teacher's endpoints (answers R10, R12)
- **WHEN** the student opens the lesson
- **THEN** the item shows "Not correct", the line "Checked by your teacher on" and the date of the check, computed in the test with the same `Intl.DateTimeFormat` options (`dateStyle: 'long'`, UI language) in the browser's time zone, and the comment box with "See the second sentence" and its date
- **AND** after the student sends a new answer the block reads "Waiting for the teacher" with no verdict line and no box

### Requirement: R7 The verdict and the comment in Russian, on phones and by keyboard
With the UI language `ru` the verdict line and the comment SHALL read in Russian in neutral tone (`design-code.md` "Copy and languages"). They SHALL fit 360 and 320 CSS px and 200% zoom in both languages, add no tab stop, heading, ARIA role or live region, and read in the order of the result word, the verdict line, the rows and the comment.

#### Scenario: web-student-content/R7-S1 The verdict and the comment read in Russian
- **GIVEN** the UI language `ru`, the browser time zone UTC, a free-text entry `wrong` with `checkedAt` "2026-12-21T09:30:00Z", `comment` "Проверьте второе предложение" and `commentedAt` "2026-12-22T18:00:00Z", and in a second run `checkedAt` "not a date", `commentedAt` null
- **WHEN** the page is shown
- **THEN** the first run reads «Неверно», «Проверено учителем: 21 декабря 2026 г.», the label «Комментарий учителя от 22 декабря 2026 г.» and the text
- **AND** the second run reads «Проверено учителем» and the label «Комментарий учителя», and no text of the lines is English

#### Scenario: web-student-content/R7-S2 The verdict and the comment fit a phone in both languages
- **GIVEN** the UI language `en` in one run and `ru` in another, at 360 and 320 CSS px and at 200% zoom, an answered item with a verdict, the date line and a comment of 2000 characters with a 60-letter word without spaces
- **WHEN** the page is shown
- **THEN** the verdict line wraps under the word's offset, the box fills the column, the text wraps, nothing is clipped, the page has no horizontal scroll, and the last answer is not hidden by the fixed tab bar

#### Scenario: web-student-content/R7-S3 No new tab stop, role or announcement, and the reading order
- **GIVEN** a lesson page with a teacher-checked answer with a comment, once with the keyboard and once as the accessibility tree
- **WHEN** the student tabs through the page, and a re-send runs
- **THEN** the tab order is the same as for the same page without the verdict and the comment, and no tab stop is inside the result block
- **AND** the verdict line and the comment have no heading and no `role` of their own, the DOM order is the result word, the verdict line, the rows and the comment
- **AND** the live region announces only the result word after the send, and no new live region exists
