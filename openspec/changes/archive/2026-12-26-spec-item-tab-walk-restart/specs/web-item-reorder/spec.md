## MODIFIED Requirements

### Requirement: R5 The student sends a reorder answer

On the student page the `View` of `reorder` SHALL be controlled by the answer frame over `string[][]`: per entry the placed unit texts in line order. "Send" sends `{answer: value}` once every entry holds all of its units; else each incomplete entry's answer box is marked with its message, the first takes focus and nothing is sent. A 400 at `answer[i]` shows at entry `i`.

#### Scenario: web-item-reorder/R5-S1 The controlled View shows the answer and reports the fitted value
- **GIVEN** the `View` of the content `{"mode": "words", "entries": [{"units": ["apples", "I", "green", "like"]}, {"units": ["books", "She", "reads"]}]}` (a component test) with `onAnswer`, `disabled` false, `errors` `{}` and `answer` `[["I", "like"], []]`, UI language `en`, in a second run `ru`; in further runs `answer` missing, `[null, ["She"]]`, `[["I", "I", "nope", "like"]]`, `"x"`, and `[["I"], [], ["x"]]`
- **WHEN** it is shown, and in the first run the student presses "green" with a parent that keeps `answer` as it is, and then with a parent that stores what `onAnswer` gives
- **THEN** exercise 1's line reads "I", "like" and its bank "apples", "green", exercise 2's line is empty, from `answer` alone, and no `onAnswer` call and no status text is made on mount, since the value already fits
- **AND** the press calls `onAnswer` once with `[["I", "like", "green"], []]`; with the static parent the line still reads "I", "like", with the storing parent it reads "I", "like", "green"
- **AND** a value that does not fit is reported once on mount as one list of texts per entry: missing and `"x"` give `[[], []]`; `[null, ["She"]]` gives `[[], ["She"]]` (a `null` entry is `[]`, a partial list stays); `[["I", "I", "nope", "like"]]` gives `[["I", "like"], []]` (a text with no free unit is dropped); `[["I"], [], ["x"]]` gives `[["I"], []]`; so a first "Send" never posts `{answer: undefined}`
- **AND** without `onAnswer` the `View` keeps its own picks as R3-S14 says

#### Scenario: web-item-reorder/R5-S2 Send sends the placed texts of each entry in line order
- **GIVEN** a lesson with a reorder item of the content of R5-S1 and every unit of both entries placed (a component test over stubbed requests, and Playwright against the real backend), UI language `en` and in a second run `ru`; and, for Tab, Enter and Space, a Playwright keyboard test on the same item that starts with one unit of each entry placed, so that line units, bank units and "Start again" are all there
- **WHEN** the student presses "Send"
- **THEN** exactly one `PUT /api/student/courses/<courseId>/lessons/<lessonId>/items/<itemId>/answer` is sent with the body `{"answer": [["I", "like", "green", "apples"], ["She", "reads", "books"]]}` for that order of presses: one list per entry, the texts in line order, never slots or indexes, and the entry has no `answerBody`
- **AND** the 200 is followed by one `GET .../answers`, no request is sent for another item, and with the real backend the answer is stored and read back as the same value; an item with one entry sends a list of one list
- **AND** Tab visits, per entry, the units of the line, the units of the bank and "Start again", then "Send" and, when the item shows one, the frame's "Answer again" (web-student-content R4-S15, which also gives the order after a right answer, with no "Send"); messages, rows and live regions are no tab stops
- **AND** Enter and Space on a unit act as a press and never send the form; only "Send" sends it

#### Scenario: web-item-reorder/R5-S3 Incomplete entries stop the send and every one is marked
- **GIVEN** a reorder item with three entries in the mode `words`: entry 1 partly placed, entry 2 with every unit placed, entry 3 with none; a log of every request; UI language `en`, in a second run `ru`; in further runs an item with one entry and nothing placed, and an entry `["go", "go", "went"]` with "go", "went" placed (a component test; the border in a browser test); and the entry's `check` in a unit test over content with the units `["go", "went", "go"]` and the values `["go", "go", "went"]`, `["went", "go", "go"]`, `[]`, `["go", "went"]`, `["go", "went", "went"]`, `["go", "go", "went", "go"]`, a `null` entry and a missing entry
- **WHEN** the student presses "Send" from the keyboard (Tab to it, then Space)
- **THEN** no request is sent; the answer boxes of entries 1 and 3 are each a `role="group"` named "Your answer" («Ваш ответ») with `tabindex="-1"`, `aria-invalid="true"`, the strong danger border (`--border-width-strong`, `--color-danger-text`, the padding reduced by one border width, so neither the text nor the height of the box changes) and `aria-describedby` naming the message of their entry; entry 2 is not marked
- **AND** each message reads "Place all the parts." (Russian «Расставьте все части.», no number, the same in every mode), with the alert icon and no `role="alert"`, below the box and the hint inside its exercise
- **AND** focus is on the answer box of entry 1, the first marked one in document order, with its focus ring; Enter there places nothing and sends nothing; "Send" stays enabled with its label, no banner is shown, the live regions are not written and the lines and banks stay as they were
- **AND** the mark sits on the box whatever the bank holds: full (nothing placed), partly emptied or empty; no unit button carries `aria-invalid`
- **AND** `check` returns `REQUIRED` for the index of every entry whose value does not equal its units as a multiset (`[]`, `["go", "went"]`, `["go", "went", "went"]`, the four texts, `null`, missing) and nothing for `["go", "go", "went"]` and `["went", "go", "go"]`, so no body that the backend would refuse at `answer[i]` is sent

#### Scenario: web-item-reorder/R5-S4 A change of an entry's line clears its mark only, and the next send checks everything again
- **GIVEN** an item of three entries after a failed send with all three marked
- **WHEN** the student places one unit in entry 1 (still incomplete), takes a unit back in entry 2, leaves entry 3, and presses "Send" again
- **THEN** after the press in entry 1 its box has no `aria-invalid`, no `aria-describedby`, no danger border and no message, while entries 2 and 3 stay marked; the change in entry 2 (also by "Start again") clears entry 2 only; no request is sent by the presses
- **AND** the second send finds the entries still incomplete, sends nothing, marks them again, also when the codes are the same as before, and focuses the box of the first of them, with no banner "The answer could not be sent. Try again."
- **AND** the same holds for a message from a 400 (R5-S6): it goes when its entry's line changes
- **AND** once every entry holds all of its units the next "Send" sends the value (R5-S2)

#### Scenario: web-item-reorder/R5-S5 While busy or held the units are disabled and focus comes back
- **GIVEN** a reorder item with every unit placed in one entry and, in a further run, a partly emptied bank shown by a component test of the `View` given `onAnswer` and `disabled`; the `PUT` held, in a second run the re-read held, and in a third run the stored answers failing to load (web-student-content R4-S14)
- **WHEN** the student presses "Send", and a second submit is dispatched in code while the first is in flight
- **THEN** every unit button of every line and bank and every "Start again" is natively disabled with `--opacity-disabled` and `cursor: not-allowed` and no change of border under a hover (a browser test with computed styles), "Send" reads "Sending…" (Russian «Отправка…») with its width kept, and one `PUT` only is sent
- **AND** after the re-read the units are enabled again in the same lines, and focus is on "Send", never on `<body>`; the third run shows every unit and "Send" natively disabled and a press sends nothing

#### Scenario: web-item-reorder/R5-S6 A 400 at an entry is shown at that entry, a 400 at the answer is the changed item
- **GIVEN** a reorder item with two entries, every unit placed (both banks empty), and a `PUT` answering 400 `VALIDATION_FAILED` with `errors` `[{"field": "answer[0]", "code": "INVALID_FORMAT"}, {"field": "answer[1]", "code": "INVALID_TYPE"}]`, in a second run `[{"field": "answer[1]", "code": "TOO_SHORT"}]`, in a third run `answer[1]` `TOO_LONG`, in a fourth `answer[1]` `NO_SUCH_CODE`, in a fifth `[{"field": "answer", "code": "TOO_SHORT"}, {"field": "answer[0]", "code": "INVALID_FORMAT"}]` (a component test; with the real backend the teacher rewords a unit after the page loaded, which gives INVALID_FORMAT at that `answer[i]`), UI language `en` and `ru`
- **WHEN** the student sends
- **THEN** in the first run both answer boxes are marked as R5-S3 says, each with "This order is not valid. Reload the lesson and place the parts in order again." (Russian «Этот порядок недопустим. Загрузите урок заново и снова расставьте части по порядку.»), focus is on the first box, and the lines stay
- **AND** the second and third runs show the text of `fieldErrors.TOO_SHORT` and `fieldErrors.TOO_LONG` alone under entry 2, and the fourth shows the not-valid text of the first run, never the raw key
- **AND** the fifth run shows the frame's danger banner "This item changed. Reload the lesson and answer again." with "Reload" and no entry marked (web-student-content R4-S16), and focus stays on "Send"
- **AND** the marks and messages are cleared when the next send starts, and an `answer[i]` at or past the entry count marks nothing (web-student-content R4-S17)

#### Scenario: web-item-reorder/R5-S7 Equal units keep their slots in the controlled View, and a change of units refits the value
- **GIVEN** the `View` with `onAnswer` over a parent that stores what it gives (a component test), one entry `["go", "went", "go"]`, UI language `en`; and in a further run a stored `answer` `[["went", "go"]]` from outside
- **WHEN** the steps of R3-S7 are made (the third "go", then the first "go", then both taken back), and in the last step of a further run the content changes so that the entry's units are `["goes", "went", "go"]` while "go", "go" are placed
- **THEN** the line, the bank and the focus after every press are those of R3-S7: the echo of the View's own report never moves a unit to another slot
- **AND** the stored `[["went", "go"]]` shows the line "went", "go" and one "go" in the bank, each text taking the lowest free place that holds it in the received order
- **AND** after the change of units the line keeps the one "go" that is still a unit, `onAnswer` is called once with `[["go"]]`, and the status keeps its text

#### Scenario: web-item-reorder/R5-S8 A missing item, a locked answer, a too large body and any other failure are the frame's banners
- **GIVEN** a reorder item with every unit placed and a `PUT` answering 404 (the re-read of the lesson answering 404 in the first run and 200 in the second), 409 `HOMEWORK_LOCKED`, 413 `FILE_TOO_LARGE`, 500 and a network failure; and in a further run a corrupt content with no usable entry (`{"mode": "words", "entries": []}`)
- **WHEN** the student sends
- **THEN** each outcome is the one web-student-content R4-S12 and R4-S13 give, the lines stay, no entry is marked, and the banner clears when the next send starts
- **AND** the corrupt content shows the muted empty line of R3-S16 and "Send", `check` returns nothing and never throws, and "Send" sends `{"answer": []}`, after which the frame's flow applies to whatever the response is

#### Scenario: web-item-reorder/R5-S9 The messages and Send fit a phone in English and Russian
- **GIVEN** a reorder item of 25 entries, among them a unit of 100 letters with no space, nothing placed, at 360 CSS px and in a second run at 320 CSS px, UI language `en` and in further runs `ru` (a browser test against the real backend)
- **WHEN** the student presses "Send"
- **THEN** the 25 messages stand in their exercises and wrap, none is clipped, and the page has no horizontal scroll
- **AND** focus is on the first answer box, its ring whole and not hidden by the tab bar (WCAG 2.4.11), and "Send" is full width and not hidden when focused

#### Scenario: web-item-reorder/R5-S10 With a parent that stores the value, focus, status and "Start again" hold per case
- **GIVEN** the `View` of the content of R5-S1 with `onAnswer` over a parent that stores what it gives (a component test), exercise 2 holding "She", each case on a fresh copy, UI language `en`
- **WHEN** in exercise 1 the presses of R3-S3, R3-S4, R3-S5, R3-S6 and R3-S8 (the last also with the bank empty) are made, each from the line that scenario names
- **THEN** after every press the line, the bank and the focus are those the named scenario gives, and focus is never on `<body>`
- **AND** the status reads the text of R3-S9 for the action with the prefix "Exercise 1: ", with "All words are placed." after the last bank unit
- **AND** each press calls `onAnswer` once with a value whose second list is still `["She"]`; "Start again" of exercise 1 gives `[[], ["She"]]`, reporting only its own entry as `[]`, and the line of exercise 2 stays
