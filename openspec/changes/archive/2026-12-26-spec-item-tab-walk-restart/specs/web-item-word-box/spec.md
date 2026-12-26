## MODIFIED Requirements

### Requirement: R5 The student sends a word-box answer

On the student page the `View` of `gap-fill-word-box` SHALL be controlled by the answer frame (`answer`, `onAnswer`, `disabled`, `errors`) over `(string | null)[]`: per gap its word, `null` if empty. A pressed slot stays the used one; a word from outside takes the first unused equal slot. "Send" sends `{answer: value}` once every gap is filled; else each empty gap is marked and the first takes focus, with no request. A 400 at `answer[i]` shows at gap `i`.

#### Scenario: web-item-word-box/R5-S1 The controlled View shows the words of the answer and reports each change
- **GIVEN** the `View` of the content of R3-S1 (two gaps, the box "dog", "bird", "cat"; a component test) with `answer` `["cat", null]`, `onAnswer`, `disabled` false and `errors` `{}`, UI language `en`, in a second run `ru`
- **WHEN** it is shown, the student picks "dog" and presses the second gap, presses the first gap, presses "Start again", and then `disabled` becomes true
- **THEN** the first gap holds "cat", the box word "cat" is used and the second gap is empty, from `answer` alone: with `answer` static the placing calls `onAnswer` with `["cat", "dog"]`, emptying the first gap with `[null, null]` and "Start again" with `[null, null]` (a word or `null` per gap, never a slot index), the `View` keeps showing `answer` until the parent changes it, and a pick alone calls nothing
- **AND** with the parent passing each report back, the placements, the used words, the focus target and the status of every action are those of R3-S2 to R3-S9
- **AND** `answer` missing or `[]` shows both gaps empty, and the `View` reports one value per gap through `onAnswer` when it mounts and when the gap count or the box words change, only when `answer` does not already fit (a stored answer that fits causes no call), so a first Send never posts `{answer: undefined}`; a press made before that report is not overwritten by it, and the report writes no status and moves no focus
- **AND** without `onAnswer` it keeps its own state as R3 says, whatever the other props

#### Scenario: web-item-word-box/R5-S2 Equal words keep the slot that was pressed
- **GIVEN** the `View` of three gaps with the box `["go", "went", "go"]` under a parent that passes each report back as `answer` (a component test), UI language `en`
- **WHEN** the student picks the third word and presses gap 1, then picks the first word and presses gap 2, then presses gap 2 again, and in a second run the `View` is mounted fresh with `answer` `["go", null, null]`, and in a third run with `["go", "went", "go"]`
- **THEN** after the first placing the third word is used and the first is enabled, though the report is only `["go", null, null]`; after the second both "go" words are used; after gap 2 is emptied the first "go" returns and the third stays used: the used mark never jumps to an equal word
- **AND** focus after each press is where R3-S3 and R3-S5 say, always on an enabled control
- **AND** words that come from outside take the first unused equal slot in gap order: the second run marks the first "go" as used, and the third marks gap 1 the first word, gap 2 "went" and gap 3 the third word

#### Scenario: web-item-word-box/R5-S3 A word that the box cannot give shows an empty gap and is reported as null
- **GIVEN** the `View` of three gaps with the box `["go", "went"]` (a component test) with `onAnswer`, over these values of `answer`: `["go", "go", "swim"]`; `["Go", " went", 5]`; `["went"]`; `["go", null, "went", "go"]`; and in a further run with the box `["go", "went", "to"]` and `["go", null, "went"]` that fits, after which the content changes to the box `["go", "ran", "to"]` with the same three gaps
- **WHEN** the `View` is shown, and in the further run the student picks "to" and the `View` is then re-rendered with the new content
- **THEN** the first value shows "go" in gap 1 only, gaps 2 and 3 empty, and reports `["go", null, null]` (a word there fewer times than asked goes to the earlier gap; a word not in the box shows nothing); the second reports `[null, null, null]` (the compare is exact); the third shows "went" in gap 1 and reports `["went", null, null]`; the fourth drops the extra value and reports `["go", null, "went"]`
- **AND** in the further run no report is made at first; after the content change the pick is dropped, "go" stays in gap 1, gap 3 is empty, `["go", null, null]` is reported, so a word that left the box is never sent

#### Scenario: web-item-word-box/R5-S4 Send sends one word per gap, and only "Send" sends
- **GIVEN** a lesson with a word-box item of three gaps and the box holding "go" twice, "ran" and "swim", and the student has filled gap 1 with "go", gap 2 with "ran" and gap 3 with "go" (a component test over stubbed requests, and Playwright against the real backend)
- **WHEN** the student presses "Send"
- **THEN** exactly one `PUT /api/student/courses/<courseId>/lessons/<lessonId>/items/<itemId>/answer` is sent with the body `{"answer": ["go", "ran", "go"]}` (the entry has no `answerBody`, the default is used; the order is the order of the gaps, each word exactly as the box holds it)
- **AND** the page sends nothing else for another item, the 200 is followed by one `GET .../answers`, and with the real backend the answer is stored and read back as the same array
- **AND** the box words, the gaps and "Start again" are `type="button"` with no key handler: Enter and Space on them act as a press and never send the form, and only the "Send" button does
- **AND** Tab visits the enabled box words, the gaps in text order, "Start again" when enabled, then "Send" and, when the item shows one, the frame's "Answer again" (web-student-content R4-S15, which also gives the order after a right answer, with no "Send"); no message, row or live region is a tab stop

#### Scenario: web-item-word-box/R5-S5 Empty gaps stop the send, every one is marked, and a change of a gap clears its mark only
- **GIVEN** a word-box item of three gaps with gap 2 filled and gaps 1 and 3 empty, a log of every request, UI language `en`, in a second run `ru`, and in a third run all three gaps empty (a component test; the border in a browser test); the `check` of the entry in a unit test over `[null, "x", "go"]` and `["go", "go", "go"]` with the box `["go", "went", "go"]`
- **WHEN** the student presses "Send" from the keyboard, then presses gap 3 with nothing picked, fills gap 1, empties it again, and presses "Send", then presses "Start again"
- **THEN** the first press sends no request: gaps 1 and 3 have the strong danger border (`--border-width-strong`, `--color-danger-text`, `padding-inline` reduced by one border width, the height unchanged, kept under hover), `aria-invalid="true"` and `aria-describedby` naming their message, their names unchanged, and gap 2 is not marked; under the text, in one block, stand "Gap 1: select a word." and "Gap 3: select a word." (Russian «Пропуск 1: выберите слово.» and «Пропуск 3: выберите слово.»), with the alert icon and no `role="alert"`; focus is on gap 1, "Send" keeps its label and is enabled, no banner is shown, and the third run marks all three gaps
- **AND** filling gap 1 clears its mark and message only, and it stays unmarked when emptied again; picking a word clears nothing, and a press on a marked empty gap with nothing picked says "Select a word first." and keeps the mark
- **AND** the next "Send" finds gaps 1 and 3 empty, marks both again and focuses gap 1, also when `check` or a 400 repeats the same codes, with no banner "The answer could not be sent. Try again."; "Start again" empties gap 2, and the empty marked gaps 1 and 3 stay marked
- **AND** `check` returns `REQUIRED` for every gap that the words cannot fill by the rule of R5-S3 (`null`, a word not in the box, a copy too many): gaps 1 and 2 of the first value, gap 3 of the second (two "go" in the box), and nothing when every gap is filled

#### Scenario: web-item-word-box/R5-S6 While busy or held the View is disabled and focus comes back
- **GIVEN** a word-box item with every gap filled and an extra word picked, the `PUT` held, and in a second run the `PUT` answered and the re-read `GET .../answers` held, and in a third run the stored answers failing to load (web-student-content R4-S14), and in a further run, as the first, the form is submitted in code while gap 1 has focus
- **WHEN** the student presses "Send" (in the further run the code submit takes its place), and in the first runs a second submit of the form is dispatched in code while the first is in flight
- **THEN** every box word, gap and "Start again" is natively disabled with `--opacity-disabled` and `cursor: not-allowed` and no change of border under a hover, the placements, used words and the pick stay shown, "Send" reads "Sending…" (Russian «Отправка…») with its width kept (web-student-content R4-S5), and one `PUT` only is sent
- **AND** after the re-read the gaps, the unused words and "Start again" are enabled again with the same placements, and focus is on "Send" when it had it at the send, and in the further run on gap 1, the control of the `View` that had it at the submit (the frame restores it once it is enabled)
- **AND** the third run shows every box word, gap, "Start again" and "Send" natively disabled and a press sends nothing

#### Scenario: web-item-word-box/R5-S7 A 400 at a gap is shown at that gap, and the other failures are the frame's banners
- **GIVEN** a word-box item of three filled gaps and a `PUT` answering 400 `VALIDATION_FAILED` with `errors` `[{"field": "answer[0]", "code": "INVALID_FORMAT"}, {"field": "answer[1]", "code": "INVALID_TYPE"}, {"field": "answer[2]", "code": "TOO_LONG"}]` (a component test), in a second run `[{"field": "answer[1]", "code": "TOO_SHORT"}]`, in a third run `answer[1]` with `NO_SUCH_CODE`, in a fourth `[{"field": "answer", "code": "TOO_SHORT"}]`, and further runs answering 404, 409 `HOMEWORK_LOCKED`, 413 `FILE_TOO_LARGE`, 500 and a network failure
- **WHEN** the student sends, and in the first run then presses "Start again"
- **THEN** the first run marks all three gaps as R5-S5 says with "Gap n: this word is not valid. Reload the lesson and select again." (Russian «Пропуск n: это слово недопустимо. Загрузите урок заново и выберите снова.»), focus is on gap 1 and the words stay until "Start again", which empties the three gaps and clears their marks and messages
- **AND** the second run reads "Gap 2: " followed by the text of `fieldErrors.TOO_SHORT`, and the third, a code with no `fieldErrors` key, the not-valid text, never the raw key
- **AND** the fourth run shows the banner "This item changed. Reload the lesson and answer again." with "Reload" and no gap marked, and each further run shows the outcome of web-student-content R4-S12 and R4-S13; the words stay in the gaps, no gap is marked, and the marks and banners clear when the next send starts

#### Scenario: web-item-word-box/R5-S8 The View, the messages and Send fit a phone in English and Russian
- **GIVEN** a word-box item of 25 gaps with a 100-letter word among the box words, all gaps empty, at 360 CSS px and in a second run at 320 CSS px, UI language `en` and in further runs `ru` (a browser test against the real backend)
- **WHEN** the student presses "Send"
- **THEN** the box, the text and the 25 messages wrap, none is clipped, no gap is wider than the line, and the page has no horizontal scroll
- **AND** focus is on the first gap, scrolled into view and not hidden by the tab bar (WCAG 2.4.11), and "Send" is full width and not hidden when focused
