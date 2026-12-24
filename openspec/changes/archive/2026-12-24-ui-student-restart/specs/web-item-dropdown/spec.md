## MODIFIED Requirements

### Requirement: R5 The student sends a dropdown answer

On the student page the `View` of `dropdown` SHALL be controlled by the answer frame (`answer`, `onAnswer`, `disabled`, `errors`) over `(number | null)[]`: per gap the 0-based option index in the stored order, `null` for "Choose". "Send" sends `{answer: value}` once every gap is chosen; else each empty gap is marked and the first takes focus, with no request. A 400 at `answer[i]` shows at gap `i`.

#### Scenario: web-item-dropdown/R5-S1 The controlled View shows the answer by option index
- **GIVEN** the `View` of a dropdown content with two gaps, "is", "was", "are" and "dog", "cat" (a component test), with `answer` `[2, 0]`, `onAnswer`, `disabled` false and `errors` `{}`, UI language `en`, in a second run `ru`
- **WHEN** it is shown, the student picks "was" in "Gap 1" and then "Choose" in "Gap 2", then `disabled` becomes true
- **THEN** "Gap 1" shows "are" and "Gap 2" shows "dog" from `answer`, and they keep no value of their own: with `answer` static, the first pick calls `onAnswer` with `[1, 0]` and the second with `[2, null]` (each report is the fitted `answer` with that one gap replaced, an index or `null`, never an option text; the report on mount is not counted) and the selects keep showing `[2, 0]` until the parent changes `answer`; with `disabled` both selects are natively disabled
- **AND** `answer` missing, `[]` or `[2]` shows "Choose" in the gaps it does not cover, `[2, 0, 1]` ignores the extra, and an index with no option (`[7, -1]`, `[1.5, null]`) shows "Choose"; the `View` reports the fitted array of one value per gap, `null` where nothing is chosen, through `onAnswer` when it mounts and when the gap count changes
- **AND** without `onAnswer` it keeps its own state as R3-S2 says, whatever the other props, and the markup holds no `correct`

#### Scenario: web-item-dropdown/R5-S2 Send sends the option index of each gap, in the stored order
- **GIVEN** a lesson with a dropdown item of two gaps, "is", "was", "are" and "dog", "cat", and the student has picked "are" in "Gap 1" and "dog" in "Gap 2" (a component test over stubbed requests, and Playwright against the real backend)
- **WHEN** the student presses "Send"
- **THEN** exactly one `PUT /api/student/courses/<courseId>/lessons/<lessonId>/items/<itemId>/answer` is sent with the body `{"answer": [2, 0]}` (the entry has no `answerBody`, the default is used, and the indexes are the stored order, never an option text)
- **AND** the page sends nothing else for another item, the 200 is followed by one `GET .../answers`, and with the real backend the answer is stored and read back as `[2, 0]`
- **AND** Enter in a select does not send the form, only the "Send" button does

#### Scenario: web-item-dropdown/R5-S3 Empty gaps stop the send and every empty gap is marked
- **GIVEN** a dropdown item of three gaps with "Gap 2" chosen and "Gap 1" and "Gap 3" left on "Choose", a log of every request, UI language `en`, in a second run `ru`, and in a third run all three gaps empty
- **WHEN** the student presses "Send" from the keyboard (Tab to it, then Space; with a mouse click the danger border and the messages carry the state, and no focus ring is drawn)
- **THEN** no request is sent, "Gap 1" and "Gap 3" have the strong danger border (`--border-width-strong`, `--color-danger-text`, the padding reduced by one border width, the chevron not moving) that a hover does not change, `aria-invalid="true"` and `aria-describedby` naming their message, and "Gap 2" is not marked
- **AND** under the text, in one block, stand the messages "Gap 1: choose an option." and "Gap 3: choose an option." (Russian «Пропуск 1: выберите вариант.» and «Пропуск 3: выберите вариант.»), each with the alert icon and no `role="alert"`, and focus is on "Gap 1", the first empty gap in document order, with its focus ring
- **AND** "Send" stays enabled with its label, no banner is shown, the live region is not written, the chosen answers stay, and the third run marks all three gaps

#### Scenario: web-item-dropdown/R5-S4 A choice clears the mark of its gap only, and the next send checks everything again
- **GIVEN** the item of R5-S3 after a failed send, with "Gap 1" and "Gap 3" marked
- **WHEN** the student picks "was" in "Gap 1", and then presses "Send" with "Gap 3" still empty
- **THEN** after the pick "Gap 1" has no strong border, no `aria-invalid` and no `aria-describedby`, its message is gone and "Gap 3" stays marked with its message; no request is sent by the pick
- **AND** the second send finds "Gap 3" empty, sends nothing, marks it again and moves focus to it; a pick in "Gap 3" and a third send then sends the body of R5-S2
- **AND** the same holds for a message that came from a 400 (R5-S6): it goes as soon as the choice of its gap changes
- **AND** a gap picked so its message is hidden, then emptied again ("Choose"), then "Send": `check` returns the same errors again, the frame gives the `View` a new `errors` value, the `View` resets its changed-set on that new value (not on different content), so "Gap 1" is marked again with its message and focus goes to it; a 400 repeating the same codes does the same
- **AND** the reset happens in the render that receives the new `errors` (derived from the identity, not in an effect), so in an item of one gap, marked, picked (mark hidden), emptied again and sent, the first commit after the check already draws the marked select: focus goes to it, and no banner "The answer could not be sent. Try again." is shown and no request is sent; with two gaps focus goes to the first marked one, not to the other

#### Scenario: web-item-dropdown/R5-S5 While busy or held the selects are disabled and focus comes back
- **GIVEN** a dropdown item with every gap chosen, the `PUT` held, and in a second run the `PUT` answered and the re-read `GET .../answers` held, and in a third run the stored answers failing to load (web-student-content R4-S14)
- **WHEN** the student presses "Send", and in the first runs a second submit of the form is dispatched in code while the first is in flight
- **THEN** every select is natively disabled with `--opacity-disabled` and `cursor: not-allowed`, its chevron dimmed with it and its border unchanged by a hover, "Send" reads "Sending…" (Russian «Отправка…») with its width kept (web-student-content R4-S5), and one `PUT` only is sent
- **AND** after the re-read the selects are enabled again and focus is on "Send" when it had it at the send, and on the select that had it at the send when the submit came from a select (the frame restores it once the select is enabled); the third run shows every select and "Send" natively disabled and a press sends nothing
- **AND** a select picked while the item shows its result is enabled and editable (R6-S3)

#### Scenario: web-item-dropdown/R5-S6 A 400 at a gap is shown at that gap, a 400 at the answer is the changed item
- **GIVEN** a dropdown item of three gaps and a `PUT` answering 400 `VALIDATION_FAILED` with `errors` `[{"field": "answer[0]", "code": "INVALID_FORMAT"}, {"field": "answer[2]", "code": "INVALID_TYPE"}]` (a component test; with the real backend, a teacher having removed an option the student picked after the page loaded), in a second run `[{"field": "answer[1]", "code": "TOO_LONG"}]`, and in a third run `[{"field": "answer", "code": "TOO_SHORT"}]` after the teacher added a gap
- **WHEN** the student sends
- **THEN** in the first run "Gap 1" and "Gap 3" are marked as R5-S3 says, with the messages "Gap 1: this option is not valid. Reload the lesson and choose again." and "Gap 3: this option is not valid. Reload the lesson and choose again." (Russian «Пропуск 1: этот вариант недопустим. Загрузите урок заново и выберите снова.» and «Пропуск 3: …»), focus is on "Gap 1", and the picks stay
- **AND** in the second run any other code reads "Gap 2: " followed by the text of `fieldErrors.<code>`, and a code with no `fieldErrors` key (a fourth run, `answer[1]` with `NO_SUCH_CODE`) reads "Gap 2: " followed by the tailored not-valid text of the first run, never the raw key
- **AND** the third run shows the danger banner "This item changed. Reload the lesson and answer again." with "Reload" and no select marked (web-student-content R4-S11 and R4-S16), focus stays on "Send", and "Reload" shows the lesson with the new content and the stored answers
- **AND** the marks and messages are cleared when the next send starts, and an `answer[i]` at or past the current gap count marks nothing (web-student-content R4-S17)

#### Scenario: web-item-dropdown/R5-S7 A missing item, a locked answer, a too large body and any other failure are the frame's banners
- **GIVEN** a dropdown item with every gap chosen and a `PUT` answering 404 (the re-read of the lesson answering 404 in the first run and 200 in the second), in a third run 409 `HOMEWORK_LOCKED`, in a fourth 413 `FILE_TOO_LARGE`, in a fifth 500 and in a sixth a network failure
- **WHEN** the student sends
- **THEN** each outcome is the one web-student-content R4-S12 and R4-S13 give (the not-available state; in the third run the locked state of web-student-content R8, the line "This item is in homework you sent" with focus as R4-S13 says; then the banners "The answer could not be sent. Try again." and "The answer is too large to send. Shorten it and send again."), with focus as they say
- **AND** the chosen options stay in the selects, no select is marked, and the banner clears when the next send starts

#### Scenario: web-item-dropdown/R5-S8 The messages and Send fit a phone in English and Russian
- **GIVEN** a dropdown item of 25 gaps with a long option (100 letters) among the options and a text segment holding a 500-letter word, all gaps left empty, at 360 CSS px and in a second run at 320 CSS px, UI language `en` and in further runs `ru` (a browser test against the real backend)
- **WHEN** the student presses "Send"
- **THEN** the 25 messages wrap inside the block under the text (`overflow-wrap: anywhere`) and none is clipped, the selects wrap with the text, no select is wider than the line, and the page has no horizontal scroll
- **AND** focus is on the first select, not hidden by the tab bar (WCAG 2.4.11), "Send" is full width and not hidden when focused, and the chevron of a marked select stays at its inset
