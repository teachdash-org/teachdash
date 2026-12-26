# Spec Delta

## MODIFIED Requirements

### Requirement: R6 The result and the stored answer of a free-text item

The `AnswerResult` of `free-text` SHALL show the sent text read-only under the frame's waiting line (the icon `clock`, "Waiting for the teacher"; the result is always `unchecked`): a group named "Sent answer" holding a box that keeps the whitespace and the line breaks. It draws nothing for an answer that is not a string. The teacher's results page shows the same box. After a reload the stored text fills the field, editable. The box fills the item column; its text is at most 50ch wide.

#### Scenario: web-item-free-text/R6-S1 After a send the item shows the waiting line and the sent text
- **GIVEN** the item of R5-S4 on the lesson page over the real backend (a browser test; the component part is over a stubbed lesson), UI language `en` and in a second run `ru`, and the student sending the text `First line\n\nSecond line` (the real backend stores it and gives it back with the result `unchecked` and `marks` and `acceptedAnswers` `null`; the component part has a stub answer `{answer: "First line\n\nSecond line", result: "unchecked", marks: null, acceptedAnswers: null}`)
- **WHEN** the student sends the text and the re-read comes back
- **THEN** under "Send" the frame's result line shows the icon `clock` and "Waiting for the teacher" («Ждёт проверки учителем») in neutral text, and under it stands a group named by a visible label "Sent answer" («Отправленный ответ», weight 600, `--text-base`) wired by `role="group"` and `aria-labelledby`, holding a box with the text "First line", an empty line and "Second line"
- **AND** the text area above keeps the typed text and stays editable, the box and the line follow the stored answer and not what is typed (web-student-content R5-S6), nothing is announced by the entry for the box, and the frame's own `role="status"` speaks the result word once

#### Scenario: web-item-free-text/R6-S2 The box keeps the whitespace and the line breaks, shows the text literally and never clips it
- **GIVEN** the `AnswerResult` of the entry (a component test, and a browser test of the look) given the answers `"  indented\n\nthree lines\n    and spaces"`, `"<b>bold</b> & <script>x</script> **not strong** # not a heading"`, a word of 60 letters with no space, a text of 10,000 characters, with the content language `en` and in a run `ru`
- **WHEN** it is shown
- **THEN** the text is drawn as plain text exactly: leading and inner spaces and every line break are kept (`white-space: pre-wrap`), the markup, the `&` and the Markdown marks are shown literally (no element is made from them), and no `<br>` or paragraph is added
- **AND** the box has `--color-surface-sunken` as its fill, `--radius`, the padding `--space-group` (at the end side at least that: in a wide column it grows so that the text stays at most 50ch wide), `--text-base` and `--line-height`, no border and no shadow, is as wide as the item column, wraps the long word with `overflow-wrap: anywhere` and is never clamped, truncated or made a scroll area; the label stands `--space-adjacent` above it
- **AND** the group and the box carry the content language as `lang`, the label (UI text) carries the UI language, and no `lang` attribute is set on the content when the language is `''`

#### Scenario: web-item-free-text/R6-S3 An answer that is not a string draws nothing
- **GIVEN** the `AnswerResult` of the entry (a component test) with the answers `undefined`, `null`, the number 5, `true`, an array and an object, then `""` and `"   "`, and with each of `marks` and `acceptedAnswers` `null`, a list and garbage, UI language `en`
- **WHEN** it is rendered
- **THEN** with a non-string it draws nothing (no label, no box, no empty element) and never throws, whatever `marks` and `acceptedAnswers` are, since the marks of a free-text item are `null` and the entry reads neither
- **AND** with any string, a blank one too (`""`, `"   "`), it draws the label and the box, the box holding the string exactly: only a non-string is no answer (the backend never stores a blank one, item-free-text R3)
- **AND** the same holds on the teacher's results page through `AnswerResultItem` when the stored answer is a non-string (R6-S6), where the item line stands alone

#### Scenario: web-item-free-text/R6-S4 A reload shows the stored text in the field and the result under it
- **GIVEN** a lesson page whose stored answer for the free-text item of the limits 5 and 500 is `{answer: "  Stored text\nline two", result: "unchecked"}` (a component test over the page, and a browser test over the real backend after a reload), UI language `en`
- **WHEN** the page is shown
- **THEN** the text area holds the stored text exactly (the two leading spaces and the line break kept), is editable, and the counter is computed from it ("22 of 500, at least 5"); no message, no banner and no mark are shown, and the hidden status holds no text (nothing is announced for the stored text)
- **AND** the result block is as stored: the waiting line and the box of R6-S1; a stored text that the check would refuse (under the minimum, over the maximum, with a NUL) is shown as it is, a text over the maximum with the live error counter of R3-S4, and is refused only at the next send

#### Scenario: web-item-free-text/R6-S5 A new send replaces the box and the line goes back to waiting
- **GIVEN** the page of R6-S4 and, in a further run over the real backend, the stored result of an earlier send
- **WHEN** the student edits the text and presses "Send", the `PUT` being held for a moment, and then the answer comes back
- **THEN** while the request runs the old block stays (`aria-busy`, not dimmed) with the old text, and after the re-read the box shows the new text and the line reads "Waiting for the teacher"; the stored text is the text as sent, untrimmed, so a reload shows the same box
- **AND** an edit made after a send changes neither the box nor the line until the next send is read back, and the text area carries no result mark

#### Scenario: web-item-free-text/R6-S6 A changed item shows the note and no box, and the field keeps the stored text
- **GIVEN** a stored answer sent before the teacher changed the item (the prompt or a limit), so that the page shows `itemChanged` true (a component test over the page, and a browser test over the real backend with two sessions), UI language `en` and `ru`; and in a second run a stored text longer than the new maximum; the teacher's results page `/courses/<courseId>/students/<studentId>/lessons/<lessonId>` for a free-text answer at 1280 and 360 CSS px, with the stored answer of R6-S1, and a stub with a non-string answer (a component test over `AnswerResultItem` with `lang` `''` and `en`, and a browser test that stubs the course read)
- **WHEN** the student page and the teacher's page are shown
- **THEN** the student page shows the neutral note "The teacher changed this item after your answer." above the waiting line and no box (the frame renders `AnswerResult` only when the item is not changed, web-student-content R5-S5), while the text area holds the stored text, which in the second run shows the live error counter of R3-S4, and the View speaks nothing at the mount
- **AND** the teacher's page shows the item heading, the item line "Waiting for the teacher", and the label "Sent answer" with the box of R6-S2, with no `View` above them and no page code changed; with the non-string stub it shows the item line alone; no `lang` attribute is set on the content when the language is `''`

#### Scenario: web-item-free-text/R6-S7 A long sent text fits a phone screen in English and Russian
- **GIVEN** the item of R5-S4 with a stored answer of 2,000 characters in several lines with a word of 60 letters, and in a further run a stored answer of 10,000 characters, a student page at 360 CSS px and at 320 CSS px, UI language `en` and `ru` (a browser test, `phone-chrome` and `phone-safari`)
- **WHEN** the result is shown
- **THEN** the box is one column as wide as the item column, the text wraps anywhere and is never clamped, the label and the waiting line wrap between words, the text of the line starts under its icon's word as web-student-content R5-S9 says, and the page has no horizontal scroll
- **AND** "Send" is full width below 64rem, and with the 10,000 characters the page scrolls as a page and not inside the box

#### Scenario: web-item-free-text/R6-S8 A long sent text keeps a readable line length in a box as wide as the column
- **GIVEN** the item of R5-S4 with the limits 5 and 5000 and a stored answer of about 900 characters in several lines, the student's lesson page and the teacher's results page of that lesson over the real backend, at 1280x800, UI language `en` and in a second run `ru` (a browser test)
- **WHEN** each page shows the box of R6-S2
- **THEN** on both pages the column is wider than the cap and the text width, the box's width less its computed inline paddings, is 50ch of the box's own font within 0.5 CSS px, the box is as wide as the item column (the text area on the lesson page, the item's section on the results page), and its start, top and bottom paddings are `--space-group`
- **AND** when the window on each page is then made 360 CSS px wide, so that the column is narrower than the cap, the box's end padding is `--space-group` too (the same browser test reads the computed padding after the resize)
