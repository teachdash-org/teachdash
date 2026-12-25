## MODIFIED Requirements

### Requirement: R4 The answer frame sends an answer and keeps it

An item with an `AnswerResult` SHALL be a form of its controlled `View` and a submit button: "Check", or "Send" for a teacher-checked type; none after a right answer (R4-S21). In any capability, "Send"/"Sending…" of an auto-checked type mean "Check"/"Checking…", and R4-S21 wins over a button expected after a result. Stored answers fill it. It `PUT`s `answerBody(value)`, re-reading after a 200. Errors show at units (`answer[i]`, `mediaIds[i]`) or banners; `check(value, content)` may stop it.

#### Scenario: web-student-content/R4-S1 An answerable item has a form with one Send button
- **GIVEN** a lesson holding a gap-fill item (an entry with `AnswerResult`), a theory item and an unregistered item
- **WHEN** the page is shown
- **THEN** the gap-fill item is one `<form>` holding its text, its inputs and one primary text-only button "Check" (Russian «Проверить») directly under the text, start-aligned at its natural width at 1280 and full width at 360 CSS px, with a hidden `role="status"` live region that is always rendered
- **AND** the theory item and the unregistered item have no form, no send button and no live region, and the page has one primary button per answerable item that is neither locked (R8-S8) nor answered right (R4-S21)
- **AND** in a second run the button of an unanswered free-text, voice recording and photo answer item, types the teacher checks, is "Send" (Russian «Отправить»), with the busy label "Sending…" («Отправка…»)

#### Scenario: web-student-content/R4-S2 The gap-fill `View` in controlled mode
- **GIVEN** the gap-fill `View` over the content text "I ", gap, text " and ", gap, text "." (a component test) with `answer` `["go", "x"]`, `onAnswer`, `disabled` false and `errors` `{}`
- **WHEN** it is shown, the student types "y" at the end of "Gap 2", then `disabled` becomes true, then `errors` becomes `{1: ["TOO_LONG"]}`
- **THEN** the inputs "Gap 1" and "Gap 2" show "go" and "x" from `answer` and keep no value of their own, the typing calls `onAnswer` once with `["go", "xy"]`, and with `disabled` every input is natively disabled
- **AND** with `errors` the input "Gap 2" has `aria-invalid="true"` and `aria-describedby` naming a message under the text, "Gap 2: the answer is too long: at most 200 characters." (Russian «Пропуск 2: ответ слишком длинный: не больше 200 символов.», the number and the unit separated by U+00A0), with the alert icon, no `role="alert"`, and the input "Gap 1" is not marked
- **AND** a code other than `TOO_LONG` shows "Gap n: " followed by the text of `fieldErrors.<code>`
- **AND** `answer` missing or with another length than the gap count shows the first answers in the first inputs and empty inputs for the rest (extra answers are ignored), and the `View` reports the fitted array of one string per gap through `onAnswer` when it mounts and when the gap count changes, so a send with nothing typed has `""` for each gap; a keystroke made before that report is not overwritten by it, and while `answer` is still the one the keystroke was made over, a later report carries the typed text at the gaps that remain
- **AND** without `onAnswer` it is the preview of web-content-items R11-S1, whatever the other props

#### Scenario: web-student-content/R4-S3 Stored answers fill the inputs after a reload
- **GIVEN** a lesson with a gap-fill item of two gaps whose `GET .../answers` entry holds `answer` `["go", "walk"]` with the result `wrong`, and a second gap-fill item with no entry, and `[]` in a second run
- **WHEN** the page is shown
- **THEN** the first item's inputs hold "go" and "walk" and the second item's inputs are empty, with no "unsaved" marker
- **AND** `[]` gives empty inputs for every item and no result, and the answers are read once with the lesson and never skipped

#### Scenario: web-student-content/R4-S4 Send sends the answer in gap order, blanks as empty strings
- **GIVEN** a gap-fill item of three gaps, with "kitty" typed into "Gap 1" and "Gap 3" left empty
- **WHEN** the student presses "Check"
- **THEN** exactly one `PUT /api/student/courses/<courseId>/lessons/<lessonId>/items/<itemId>/answer` is sent with the body `{"answer": ["kitty", "", ""]}` (the entry has no `answerBody`, the default `{answer: value}` is used), and the text typed is sent as typed, with no client check of the length
- **AND** the button is enabled whatever the inputs hold, including three empty gaps (sent as `["", "", ""]`), and the page sends nothing else for another item

#### Scenario: web-student-content/R4-S5 The frame is busy until the answers are read again
- **GIVEN** a gap-fill item with a typed answer, the `PUT` held, and in a second run the `PUT` answered and the re-read `GET .../answers` held
- **WHEN** the student presses "Check", and then, while the first send is in flight, a second submit of the form is dispatched in code (a test; a user cannot press Enter in a gap, as the `View` is disabled)
- **THEN** the button reads "Checking…" (Russian «Проверка…») with `aria-busy="true"` and is natively disabled, its width unchanged, the `View` is disabled (`--opacity-disabled`), and the old result block, if any, stays with `aria-busy="true"` and no dimming
- **AND** the frame stays busy through the `PUT` and the re-read, so in the second run the button still reads "Checking…" until the re-read has answered
- **AND** the second submit while busy sends nothing: one `PUT` only, as the ref guard of the frame ignores it

#### Scenario: web-student-content/R4-S6 Enter in a gap sends the form once
- **GIVEN** a gap-fill item with typed gaps and focus in "Gap 2"
- **WHEN** the student presses Enter
- **THEN** the form submits as the "Check" button does, with one `PUT`, and a second submit of the form while the frame is busy sends nothing (R4-S5)
- **AND** no key handler is added to the button or the inputs: the submit is the native one of the form (while the button is not shown, Enter sends nothing: R4-S25)

#### Scenario: web-student-content/R4-S7 After a 200 the answers are read again, focus returns and the result is announced
- **GIVEN** a gap-fill item answered `wrong`, the `PUT` answering 200 `{itemId, result: "wrong", submittedAt}` and the re-read answering the entry with `result` `wrong`, `marks` and `acceptedAnswers`, with focus on "Check", and in a second run with focus in "Gap 2" when Enter sent it
- **WHEN** the student sends and the re-read answers
- **THEN** one `GET .../answers` is sent after the 200, and the result block, the marks and the right answers come from that read, not from the `PUT` response
- **AND** focus is on the control that had it when the send started ("Check", or "Gap 2" in the second run), and on "Check" when that control is gone; nothing is restored when the student moved focus to another control during the request (a result of `correct` takes the button away: R4-S26)
- **AND** the live region of the item is cleared and then written with the result word ("Not correct"), so an identical second result is announced again

#### Scenario: web-student-content/R4-S8 After a result the View stays editable and a new send replaces the answer
- **GIVEN** the item of R4-S7 with its result shown
- **WHEN** the student changes "Gap 2" and presses "Check" again
- **THEN** the inputs stayed editable after the result and hold what was typed, "Check" has the same label and is enabled, and the second `PUT` carries the new answer
- **AND** while it is held the result block of the last stored answer stays under the `View`; when the re-read returns, the result, marks and right answers are replaced together

#### Scenario: web-student-content/R4-S9 The re-read fails after a 200
- **GIVEN** a `PUT` answering 200 `{result: "correct"}`, in a second run `wrong`, in a third `correct` to an answer sent by Enter in "Gap 2", and the re-read `GET .../answers` failing with a server error
- **WHEN** the student sends, with "Check" in the first two runs
- **THEN** the item result of the `PUT` ("Correct", or "Not correct") is shown alone, and under it the text "Your answer was sent, but the details of the result could not be loaded." (Russian «Ответ отправлен, но подробности результата не удалось загрузить.») with a secondary "Try again"
- **AND** the value that was sent and the result of the `PUT` are the checked answer of R4-S21, and such a partial result counts as not `itemChanged`: in the first and third runs no submit button is shown and focus goes as R4-S26 says; in the second "Check" is shown, idle
- **AND** while the retry is pending "Try again" keeps its label, is `aria-disabled="true"`, a press sends no second request and focus stays on it; a successful retry replaces the block with the stored result, marks and right answers and moves focus to the result line in the first and third runs (in the third not back to "Gap 2") and to "Check" in the second, never to `<body>`, unless the student moved focus to another control, an input too, while the retry was pending: then it stays there; a failed retry keeps the text and focus on "Try again"; a retry answering 404 shows the not-available state of R3-S9, with focus on the h1

#### Scenario: web-student-content/R4-S10 A 400 at a gap is shown at that gap
- **GIVEN** a gap-fill item of three gaps and a `PUT` answering 400 `VALIDATION_FAILED` with `errors` `[{"field": "answer[1]", "code": "TOO_LONG"}, {"field": "answer[2]", "code": "INVALID_FORMAT"}]`, and in a second run at 360 CSS px with a text long enough that "Gap 2" is above the window when the student sends
- **WHEN** the student sends
- **THEN** the inputs "Gap 2" and "Gap 3" are marked as R4-S2 says, with their messages under the text ("Gap 2: the answer is too long: at most 200 characters." and "Gap 3: This value is not valid. Check it."), focus is on "Gap 2", the first invalid input in document order, which is scrolled into view and not hidden by the tab bar (WCAG 2.4.11), also when it was above the window at the send, and the typed answers stay
- **AND** no banner is shown and the field messages have no `role="alert"`; the marks and messages are cleared when the next send starts
- **AND** a mark and a message are shown only for an `answer[i]` with `i` below the current gap count; an `answer[i]` at or past it shows none (R4-S17)

#### Scenario: web-student-content/R4-S11 A 400 at the answer means the item changed
- **GIVEN** a gap-fill item whose gap count the teacher has changed, and a `PUT` answering 400 with `errors` `[{"field": "answer", "code": "TOO_SHORT"}]`, in a second run `TOO_LONG`
- **WHEN** the student presses "Check"
- **THEN** a danger banner "This item changed. Reload the lesson and answer again." (Russian «Элемент изменился. Загрузите урок заново и ответьте снова.») with `role="alert"` and a secondary "Reload" (Russian «Загрузить заново») is shown between the `View` and the send row, and focus stays on "Check"
- **AND** "Reload" reads the lesson and the answers again as a first open does (R3-S8), shows the lesson with the new content and the stored answers, and moves focus to the h1
- **AND** the typed answers stay until "Reload" is pressed, and a 400 that carries an `answer` code together with `answer[i]` codes is this outcome (R4-S16)

#### Scenario: web-student-content/R4-S12 A 404 on send is read again to tell a closed lesson from a lost item
- **GIVEN** a `PUT` answering 404, and the re-read of the lesson answering 404 in the first run, 200 in the second and a server error or a network failure in the third
- **WHEN** the student sends
- **THEN** in the first run the page shows the not-available state of R3-S9 (the typed answers are lost, as the lesson cannot be answered), and in the second and third runs the banner "The answer could not be sent. Try again." (Russian «Не удалось отправить ответ. Попробуйте ещё раз.») is shown with the typed answers kept; a failed re-read is not read as a closed lesson
- **AND** focus is on the h1 in the first run and on "Check" in the second and third

#### Scenario: web-student-content/R4-S13 A locked answer, a too large body and any other failure are banners
- **GIVEN** a `PUT` answering 409 `HOMEWORK_LOCKED`, in a second run 413 `FILE_TOO_LARGE`, in a third run 500, in a fourth run a network failure
- **WHEN** the student sends
- **THEN** the first run shows the locked state of R8-S8 (no banner: the title names the other failures) and moves focus as R8-S9 says, the second run shows the danger banner "The answer is too large to send. Shorten it and send again." (Russian «Ответ слишком большой для отправки. Сократите его и отправьте снова.») and the third and fourth "The answer could not be sent. Try again.", each `role="alert"` between the `View` and the send row
- **AND** in every run the typed answers stay; in the second to fourth runs focus stays on "Check", the button is idle again and the banner clears when the next send starts
- **AND** a 400 whose errors map to no unit and carry no `answer` code shows the third banner too (R4-S17)

#### Scenario: web-student-content/R4-S14 The stored answers fail to load, so the frames are held
- **GIVEN** the lesson response succeeds and `GET .../answers` fails with a server error
- **WHEN** the page is shown
- **THEN** the lesson text is shown, and above the parts an alert "Your earlier answers could not be loaded." (Russian «Не удалось загрузить ваши прежние ответы.») with a secondary "Try again", and every answer frame is held: its `View` is disabled and its submit button ("Check", or "Send" for a teacher-checked type) is natively `disabled` with no `busy` label, so a press sends nothing (no pending retry keeps focus there, so design-code "States / Disabled" holds without its exception)
- **AND** a successful retry fills the inputs, releases the frames and, when the student has not moved focus meanwhile, moves focus to the h1; a failed retry keeps the alert, and focus is on "Try again" while the retry is pending and, on the same condition, after it
- **AND** a retry answering 404 shows the not-available state of R3-S9, as a 404 of the answers read does on a first open, with focus on the h1 when the student has not moved focus meanwhile

#### Scenario: web-student-content/R4-S15 Keyboard order and the phone
- **GIVEN** the lesson of R3-S1 with a result shown for one gap-fill item, at 1280 CSS px and in a second run at 360 CSS px
- **WHEN** the student tabs through the page
- **THEN** the order is the back link (wide only), then for each answerable item its inputs in the order of the text, then its "Check" and, when it shows one, its "Answer again" (R8-S1), and no result row, message or live region is a tab stop
- **AND** at 360 CSS px "Check" is full width and, when focused, is not hidden by the tab bar, and the page has no horizontal scroll
- **AND** in a run where the shown result is `correct` (R4-S21) that item has no submit button: its inputs are followed by its "Answer again"

#### Scenario: web-student-content/R4-S16 A 400 with a code at the answer and codes at the units shows the changed item
- **GIVEN** a gap-fill item of three gaps whose gap count the teacher has changed, and a `PUT` answering 400 `VALIDATION_FAILED` with `errors` `[{"field": "answer", "code": "TOO_SHORT"}, {"field": "answer[1]", "code": "TOO_LONG"}]`
- **WHEN** the student sends
- **THEN** the banner and "Reload" of R4-S11 are shown, focus stays on "Check", and no input is marked and no unit message is shown
- **AND** the typed answers stay

#### Scenario: web-student-content/R4-S17 A 400 that maps to nothing is the generic banner
- **GIVEN** a gap-fill item of three gaps and a `PUT` answering 400 with `errors` `[{"field": "answer[5]", "code": "TOO_LONG"}]`, in a second run a 400 with no `errors` list
- **WHEN** the student sends
- **THEN** the banner "The answer could not be sent. Try again." with `role="alert"` is shown between the `View` and the send row, focus stays on "Check", and no input is marked
- **AND** the typed answers stay and the button is idle again

#### Scenario: web-student-content/R4-S18 An entry's check stops the send and shows its unit errors, and an entry without one is unchanged
- **GIVEN** a lesson of a test registry with two answerable entries (a component test over stubbed requests): entry A has a `check(value, content)` that returns the errors `{1: ["REQUIRED"], 2: ["REQUIRED"]}` when units 1 and 2 of its value are blank and nothing when none is, and entry B, gap fill, has none; the frame of A with value `["x", "", ""]`
- **WHEN** the student presses "Check" in A, then fills the blank units and presses "Check" again, and then presses "Check" in B with its inputs empty
- **THEN** the first press sends no request: the units 1 and 2 of A's `View` get `errors` `{1: ["REQUIRED"], 2: ["REQUIRED"]}` as a 400 at those units would give them (R4-S10), focus goes to the first `[aria-invalid="true"]` control, which is scrolled into view and not hidden by the tab bar as R4-S10 says, no banner is shown, the live region is not written, "Check" keeps its label and is enabled, and the typed answers stay
- **AND** the second press calls `check` with the current value and the current content, finds nothing, clears the errors and sends `answerBody(value)` or `{answer: value}` as R4-S4 says
- **AND** a press whose `check` fails first clears a banner or unit errors left by an earlier send (a `check` result of `{}` or `undefined` counts as nothing: the send goes on), and errors that draw no control are the entry's duty: `check` returns only units its `View` marks, and the frame adds no behaviour for the case (its existing path of R4-S17 applies)
- **AND** the press in B sends `{"answer": ["", "", ""]}` at once: an entry with no `check` behaves exactly as R4-S4 says, with "Check" always enabled and blanks sent, and the gap-fill tests are unchanged

#### Scenario: web-student-content/R4-S19 The View stands apart from the banner and "Send"
- **GIVEN** a lesson with a gap-fill, a dropdown and a matching item, at 1280 CSS px and in a second run at 360 CSS px
- **WHEN** each form is shown idle, then with unit messages after a refused send (gap fill has no client `check`: a stubbed 400 `VALIDATION_FAILED` with `errors` `answer[0]` `TOO_LONG`), and then with a banner (a `PUT` answering 500)
- **THEN** without a banner the send row starts `--space-block` below the end of the `View`, the unit messages under a `View` being part of it, for every answer type
- **AND** with a banner the banner starts `--space-block` below the end of the `View` and the send row starts `--space-group` below the banner
- **AND** in a run where each item has a stored result `wrong`, the result block starts `--space-block` below the send row
- **AND** in a run where each stored result is `correct` (R4-S21) there is no send row and no empty space for it: the result block starts `--space-block` below the end of the `View`

#### Scenario: web-student-content/R4-S20 A 400 at `mediaIds[i]` is shown at unit i like a 400 at `answer[i]`
- **GIVEN** an answerable item of a stub entry in a component test over `LessonItemView`, whose `answerBody` returns `{mediaIds}` and whose View marks the unit of each index it receives in `errors` below its three units (the stub has no `teacherChecked`, so its button is "Check"), and a `PUT` answering 400 `VALIDATION_FAILED` with `errors` `[{"field": "mediaIds[1]", "code": "INVALID_FORMAT"}]`; in a second run `mediaIds[5]` `INVALID_FORMAT`, in a third `mediaIds` `TOO_LONG` alone, and in a fourth `mediaIds[1]` `INVALID_FORMAT` together with `answer` `TOO_SHORT`
- **WHEN** the student sends
- **THEN** in the first run the View receives `errors` `{1: ["INVALID_FORMAT"]}`, marks its unit 1, the frame focuses the first `[aria-invalid="true"]`, no banner is shown, the typed answer stays, and the mark and its message leave when the next send starts, as R4-S10 says for `answer[i]`
- **AND** in the second run nothing is drawn, so the generic banner of R4-S17 is shown and focus stays on "Check"
- **AND** in the third run `mediaIds` alone maps to nothing and the generic banner of R4-S17 is shown (only the unit paths `answer[i]` and `mediaIds[i]` are read), and in the fourth the `answer` code wins and the changed-item banner of R4-S11 and R4-S16 is shown
- **AND** `answerProblem` of `api/studentLessons.ts` reads `mediaIds[i]` exactly as `answer[i]` (a unit test): the index is a decimal integer of the path, any other shape of path maps to nothing

#### Scenario: web-student-content/R4-S21 A right answer hides the button, after a send and on first load
- **GIVEN** a gap-fill item, in one run sent and re-read with the result `correct`, in a second run loaded with a stored `correct` answer, both with `itemChanged` false
- **WHEN** the result is shown with the inputs holding the checked answer
- **THEN** no submit button is rendered: not a disabled one, no reserved space and no empty wrapper, so the result line starts `--space-block` below the end of the `View`; "Answer again" is shown as R8 says
- **AND** an answer is right while the stored result is `correct`, the item is not `itemChanged`, the frame holds no banner and no unit errors, no take is pending (R4-S28) and the body of the current answer equals the body of the checked one; a send in flight keeps the button (R4-S5)

#### Scenario: web-student-content/R4-S22 Editing brings the button back and restoring the answer hides it
- **GIVEN** the item of R4-S21 with the checked answer "go"
- **WHEN** the student changes the input to "gone", then back to "go", then to "go " with a trailing space
- **THEN** "Check" is shown and enabled for "gone", is not rendered for "go", and is shown for "go ": the answers are compared as typed, with no trimming
- **AND** no request is sent by any of these changes

#### Scenario: web-student-content/R4-S23 A changed item keeps the button
- **GIVEN** a stored `correct` answer whose entry has `itemChanged` true
- **WHEN** the page is shown with the inputs holding that answer
- **THEN** "Check" is shown under the `View`, with the note of R5-S5 in the result block

#### Scenario: web-student-content/R4-S24 A banner or unit errors keep the button
- **GIVEN** a gap-fill item with the checked answer "go" (`correct`), changed to "gone", and a `PUT` answering 500, in a second run 400 `answer[0]` `TOO_LONG`
- **WHEN** the student presses "Check" and then types "go" again
- **THEN** the banner, or the unit message, stays and "Check" stays shown, although the answer equals the checked one, so "Try again" never stands without a button
- **AND** pressing "Check" now sends one `PUT`

#### Scenario: web-student-content/R4-S25 Enter sends nothing while the button is hidden
- **GIVEN** a gap-fill item of one gap answered right, so with no button, and focus in its input
- **WHEN** the student presses Enter
- **THEN** no `PUT` is sent, the result block is unchanged, the live region is not written and focus stays in the input
- **AND** after the student changes the text, Enter sends one `PUT` (R4-S6)

#### Scenario: web-student-content/R4-S26 Focus is never lost when the button goes
- **GIVEN** a send that ends with the result `correct`: with focus on "Check" at the send; in a second run sent by Enter with focus in an input; in a third with focus moved by the student to the "Teachers" link while the request is held; in a fourth by a mouse click that leaves focus on `main` or `<body>`, as in Safari
- **WHEN** the re-read answers and the button is gone
- **THEN** focus is on the result line in the first and fourth runs, stays in the input in the second and stays on "Teachers" in the third; it is never on `<body>`
- **AND** the result line takes this focus through a wrapper with the global focus ring that is not a tab stop (`tabindex="-1"`)

#### Scenario: web-student-content/R4-S27 A right verdict of the teacher hides "Send"
- **GIVEN** a free-text item whose stored answer the teacher marked `correct`
- **WHEN** the page is shown, the student then edits the text, and then restores it
- **THEN** "Send" is not rendered at first, is shown while the text differs and is not rendered again when it is restored, with no request

#### Scenario: web-student-content/R4-S28 A pending take brings "Send" back
- **GIVEN** a photo answer item and a voice recording item, each with a stored answer the teacher marked `correct`, so with no "Send"
- **WHEN** the student adds a second photo that is still uploading beside the attached one, and in a second run presses "Record" (a stored answer offers "Record") and records a take that is not attached yet
- **THEN** "Send" of that item is shown: a take that is not attached never equals the checked answer
- **AND** when the pending photo is removed, so the photos are the checked ones again, "Send" is not rendered

### Requirement: R5 The result view shows the marks and the right answers

An answered item SHALL show its result once as an icon and a word (correct, wrong, waiting for the teacher), then the `AnswerResult` of its entry over the stored `answer`, `marks` and `acceptedAnswers`. Gap fill gets a row per gap with its mark and, under a wrong gap, the right answers. `marks` null, or units that do not line up with the content, show the item result alone; `itemChanged` adds a note and drops the rows. An edited answer adds a "previous answer" line (R5-S6).

#### Scenario: web-student-content/R5-S1 The three results are an icon and a word
- **GIVEN** answers entries with the result `correct`, `wrong` and `unchecked` for three items of a test registry whose entries have an `AnswerResult` (a component test; gap fill never has `unchecked`)
- **WHEN** the page is shown, in `en` and in `ru`
- **THEN** the item result is one line under the send row, or under the `View` when the answer is right and no button is shown (R4-S21): the `right` icon at `--icon-size` and "Correct" (Russian «Верно») in `--color-success-text`, the `wrong` icon and "Not correct" («Неверно») in `--color-danger-text`, the `clock` icon and "Waiting for the teacher" («Ждёт проверки учителем») in `--color-neutral-text`, the word at `--text-base` and weight 600, with no fill
- **AND** each result word is visible once for the item: a row of the per-unit result adds no second visible word

#### Scenario: web-student-content/R5-S2 The gap-fill result has a row for every gap
- **GIVEN** a gap-fill item of two gaps answered `["cat", "dog"]` with `marks` `["correct", "wrong"]` and `acceptedAnswers` `[["cat", "kitty"], ["mat", "rug"]]`, `itemChanged` false
- **WHEN** the result is shown (and in a component test of the entry's `AnswerResult` over `content`, `answer`, `marks`, `acceptedAnswers` and `lang`)
- **THEN** under the item result "Not correct" an ordered list named "Result per gap" (Russian «Результат по пропускам») has two rows, one for each gap, whatever the item result is, and a correct item shows its rows too
- **AND** each row has the mark icon (`right` or `wrong` at `--icon-size-small`, `aria-hidden`), the visually hidden word "Correct" or "Not correct", the label "Gap 1" or "Gap 2" in weight 600 and the answer sent in the content `lang`; the second row adds the line "Right answer: mat or rug" (Russian «Правильный ответ: mat or rug»), muted at `--text-base`, and the first row adds none
- **AND** an empty sent answer shows the label alone, and a wrong row of it still shows the right answers

#### Scenario: web-student-content/R5-S3 The right answers of a gap are listed in the content language
- **GIVEN** a wrong gap with `acceptedAnswers` `[["котёнок", "кот", "кошка"]]` in a course whose content language is `ru` with the UI language `en`, and in a second run one accepted answer, and in a third run an accepted answer of 200 characters without spaces at 360 CSS px
- **WHEN** the result is shown
- **THEN** the line reads "Right answer: котёнок, кот или кошка" (the list joined by `Intl.ListFormat` of the content language, type disjunction, in a span with `lang="ru"`), the second run "Right answer: кот", and the third wraps without a horizontal scroll
- **AND** the answers are never clipped or ended with an ellipsis, and a correct gap shows no right answer

#### Scenario: web-student-content/R5-S4 Units that do not line up, or marks that are null, show the item result alone
- **GIVEN** the `AnswerResult` of gap fill over content with two gaps (a unit test, one case per row): `marks` null; `marks` of one element; `acceptedAnswers` of three arrays; `answer` of one string; `marks` not an array; `marks` `["correct", 5]`; `acceptedAnswers` `[["a"], "b"]`; `answer` null; all of them null
- **WHEN** it is rendered for each case
- **THEN** it renders nothing and never throws, so the page shows the item result line alone (and the note, if `itemChanged` is true)
- **AND** with `marks` `["correct", "wrong"]`, `acceptedAnswers` of two arrays and `answer` of two strings it renders the rows of R5-S2

#### Scenario: web-student-content/R5-S5 A changed item shows a note
- **GIVEN** an entry with `itemChanged` true, `marks` and `acceptedAnswers` of one gap and `answer` of one string, while the item now has two gaps, and in a second run the item now has one gap, the same as the stored answer
- **WHEN** the page is shown
- **THEN** a neutral status message with the `info` icon and `role="status"`, "The teacher changed this item after your answer." (Russian «Учитель изменил этот элемент после вашего ответа.»), stands above the result block in both runs
- **AND** both runs show the item result line and no rows, although in the second the units line up; the inputs show the stored answer, in the first run fitted to two gaps (the second empty)
- **AND** with `itemChanged` false no note is shown

#### Scenario: web-student-content/R5-S6 The result belongs to the stored answer, not to what is typed
- **GIVEN** the item of R5-S2 shown with its result, and the student then types "dogs" into "Gap 2" without sending, later restores "dog", types "dogs" again and presses "Check"
- **WHEN** each of these happens
- **THEN** the rows keep the answers sent ("cat", "dog") and the marks, the result line and the right answers do not change, and the live region is not written
- **AND** while the text differs from the checked answer, the first line of the result block is "Result of your previous answer" (Russian «Результат предыдущего ответа»), muted (`--color-text-muted`) at `--text-base`, with no role and no live region; the line, rows and comment below keep their full colour
- **AND** restoring "dog" removes the line with no request; after the press of "Check" it stays with the old block while the request is in flight and is gone when the new result is shown

#### Scenario: web-student-content/R5-S7 The result fits a phone screen in Russian
- **GIVEN** a gap-fill item of 25 gaps all wrong with accepted answers of 20 characters each, in `ru`
- **WHEN** the result is shown at 360 and 320 CSS px
- **THEN** the labels «Пропуск n», the sent answers and the lines «Правильный ответ: …» wrap and are not clipped, the item result «Ждёт проверки учителем» or «Неверно» wraps whole, and the page has no horizontal scroll
- **AND** no row of the result is a tab stop

#### Scenario: web-student-content/R5-S8 A malformed language and an unknown result never break the result
- **GIVEN** a wrong gap with `acceptedAnswers` `[["cat", "kitty"]]` and a content `lang` that is malformed (`"e n"`), the UI language `en`, and in a second run an answers entry whose `result` is the string `"other"`
- **WHEN** the result is shown
- **THEN** in the first run the right answers are listed with the format of the UI language ("Right answer: cat or kitty") and nothing throws
- **AND** in the second run no item result line is shown, the rest of the item is shown as usual, and nothing throws

#### Scenario: web-student-content/R5-S9 The row text starts where the result word starts
- **GIVEN** answered gap-fill, dropdown and matching items with a `correct` and a `wrong` mark in each, on the student's lesson page and on the teacher's results page, at 1280 CSS px and in a second run at 360 CSS px
- **WHEN** the result is shown
- **THEN** in every row every line (the label line, matching's "Your match" line and, for a wrong mark, the right-answer line) starts at the same horizontal position as the word of the item result line above the rows
- **AND** each row's mark icon stays at `--icon-size-small` and is centred under the icon of the item result line

#### Scenario: web-student-content/R5-S10 A changed gap-fill item shows no rows
- **GIVEN** (Playwright against the real backend) a gap-fill item of two gaps answered `["cat", "dog"]`, and the teacher then swaps the two gaps, so the counts still line up
- **WHEN** the student opens the lesson
- **THEN** the note of R5-S5 and the item result line are shown, with no list "Result per gap" and no "Right answer" line
- **AND** the two inputs still hold "cat" and "dog"

#### Scenario: web-student-content/R5-S11 The previous-answer line for every kind of result
- **GIVEN** in turn: a right answer (R4-S21); a partial `correct` result with a failed re-read (R4-S9); a free-text answer waiting for the teacher with a comment; and an entry with `itemChanged` true
- **WHEN** the student edits the answer
- **THEN** in the first three the line of R5-S6 is first in the result block, above the result line, and the rest of the block is unchanged; in the first two "Check" is back (R4-S22), and restoring the answer removes the line and hides it again
- **AND** with `itemChanged` true only the note of R5-S5 is shown, with no previous-answer line

### Requirement: R8 A student starts one item again, and an item in sent homework is read-only

An answered item that is not locked SHALL have a muted "Answer again" button after its result block. It opens a confirmation dialog; confirming sends `DELETE .../items/<itemId>/answer`, and the item can be answered again. An answers entry with `locked` true, or a 409 `HOMEWORK_LOCKED` on a send or a restart, SHALL make the item read-only, with no submit button and no "Answer again", and the line "This item is in homework you sent". A failed request shows its error in the dialog.

#### Scenario: web-student-content/R8-S1 "Answer again" stands after the result block of an answered item that is not locked
- **GIVEN** a lesson with a titled gap-fill item "Colours" answered with a stored `wrong` result, a gap-fill item with no title answered with a stored `wrong` result, a gap-fill item with no stored answer, a theory item, and a gap-fill item whose entry has `locked` true; at 1280 CSS px and in a second run at 360 CSS px
- **WHEN** the page is shown
- **THEN** "Colours" and the untitled item each have one muted word button "Answer again" (Russian «Ответить заново») inside the form, after the result block and `--space-group` below it, start-aligned at its natural width at both widths, with no icon; "Check" stays the only primary button of the item (R4-S1) and its width and place are unchanged
- **AND** the accessible name of the button of "Colours" is "Answer again: Colours" (Russian «Ответить заново: Colours») and that of the untitled item is "Answer again"
- **AND** the item with no stored answer, the theory item and the locked item have no such button, and nor has an item while its send or its answers read is in flight, or while the frames are held (R4-S14)
- **AND** in a run where a send answered 400 `answer` (R4-S11) and the student presses "Reload" with the answers read held, the button is not shown while the read is in flight, and a restart dialog opened before the remount and confirmed during the read reports nothing to the new frame (the lesson button and the item stay in step)
- **AND** an item answered right (R4-S21) has "Answer again" after its result block and no primary button

#### Scenario: web-student-content/R8-S2 The dialog names what is removed, and Cancel changes nothing
- **GIVEN** the answered item "Colours" of R8-S1 with its result shown, in `en`
- **WHEN** the student presses "Answer again", and then presses "Cancel", in a second run presses Escape, and in a third run presses the head close button
- **THEN** a modal dialog titled "Answer this item again?" opens with the text "Your answer, the teacher's check and the comment will be removed. This cannot be undone. Then you can answer the item again.", a head close button, a secondary "Cancel" (Russian «Отмена») with the first focus, and after it a danger "Answer again"; no request is sent
- **AND** in each of the three runs the dialog closes, focus returns to the "Answer again" button, the typed answer and the result block are as they were, and no request is sent

#### Scenario: web-student-content/R8-S3 While the delete runs the dialog stays open
- **GIVEN** the dialog of R8-S2 open and the `DELETE` held
- **WHEN** the student presses the danger "Answer again", then presses Escape (twice in Chrome), then presses the head close button and "Cancel"
- **THEN** the danger button reads "Removing…" (Russian «Удаление…») with `aria-busy="true"` and is natively disabled with its width unchanged, "Cancel" and the head close button are natively disabled, and the dialog stays open and modal after every Escape, the second included
- **AND** exactly one `DELETE .../items/<itemId>/answer` is sent, with the CSRF header and no body

#### Scenario: web-student-content/R8-S4 A 204 gives the item back unanswered and leaves the rest of the page as it is
- **GIVEN** the dialog of R8-S2 open, the item "Colours" with a stored answer, a result block, marks and right answers, a second answered item with a typed, unsent change, and the `DELETE` answering 204
- **WHEN** the student confirms
- **THEN** the dialog closes, the inputs of "Colours" are empty and editable, its result block and "Answer again" are gone, "Check" is enabled, and focus is on its "Check"
- **AND** in a second run "Colours" was answered right and had no button (R4-S21): after the 204 "Check" is shown again and has focus
- **AND** the live region of "Colours" reads "Answer removed. You can answer again." (Russian «Ответ удалён. Вы можете ответить снова.»), written after being cleared
- **AND** no `GET` of the lesson or of the answers is sent, and the second item keeps its typed text and its result; sending "Colours" now sends a `PUT` as R4-S4 says

#### Scenario: web-student-content/R8-S5 A failed delete shows its error in the dialog and keeps focus there
- **GIVEN** the dialog of R8-S2 open, the `DELETE` answering 500, and in a second run failing at the network
- **WHEN** the student confirms
- **THEN** in each run the dialog stays open and shows a danger message "The answer could not be removed. Try again." (Russian «Не удалось удалить ответ. Попробуйте ещё раз.») with `role="alert"` below its buttons, with no server text, the danger button is idle again with its label "Answer again" and focus is on it, and "Cancel" and the head close button are enabled
- **AND** the item behind the dialog is unchanged, and a second press on the danger button clears the message and sends the request again; its 204 ends as R8-S4 says

#### Scenario: web-student-content/R8-S6 A 404 on the delete is read again to tell a closed lesson from a lost item
- **GIVEN** the dialog of R8-S2 open, the `DELETE` answering 404, and the re-read of the lesson answering 404 in the first run, 200 in the second (the item is gone or no longer answerable, and the lesson is there) and a server error or a network failure in the third
- **WHEN** the student confirms
- **THEN** in the first run the dialog is gone and the page shows the not-available state of R3-S9, with focus on the h1
- **AND** in the second run the dialog closes, the lesson and the answers are read again as "Reload" does (R4-S11), the page shows them with the item as the re-read says (or without it), and focus is on the h1; the student is never left in a dialog whose retry cannot succeed
- **AND** in the third run the dialog stays open with the message of R8-S5 (a failed re-read is not read as a closed lesson)

#### Scenario: web-student-content/R8-S7 A 409 on the delete locks the item
- **GIVEN** the dialog of R8-S2 open for an item whose homework has just been sent from another tab, and the `DELETE` answering 409 `HOMEWORK_LOCKED`
- **WHEN** the student confirms
- **THEN** the dialog closes and the item shows the locked state of R8-S8 with its stored answer and result block as they were, and focus is on the line of that state (R8-S9)
- **AND** the lesson page shows no banner and no other message, and no `GET` is sent

#### Scenario: web-student-content/R8-S8 A locked item is read-only with one line
- **GIVEN** `GET .../answers` holding an entry with `locked` true for a gap-fill item with the result `wrong` and its marks, an entry with `locked` false, an entry without a `locked` property, and a gap-fill item of the same homework with no entry; in `en`, and in a second run in `ru`
- **WHEN** the page is shown
- **THEN** the locked item shows its `View` with every input natively disabled (`--opacity-disabled`) and holding the stored answer, and no "Check" and no "Answer again"; in the place of the send row it shows the neutral status line "This item is in homework you sent" (Russian «Этот элемент входит в отправленное домашнее задание», with U+00A0 after «в») with the info icon, `role="status"`, `--space-block` below the `View`, and its result block `--space-block` below the line
- **AND** the entries with `locked` false and without the property show the normal frame of R4 and "Answer again", and the item with no entry shows the normal frame with "Check", as an unanswered item does
- **AND** the locked item has no tab stop, and when the answers read failed the frames are held as R4-S14 says, with no line

#### Scenario: web-student-content/R8-S9 A 409 on a send switches the item to the locked state
- **GIVEN** a gap-fill item with no stored answer in sent homework, with an answer typed, and a `PUT` answering 409 `HOMEWORK_LOCKED`; in a second run an answered item that was not locked when the page loaded, with its answer changed
- **WHEN** the student presses "Check"
- **THEN** the item shows the locked state of R8-S8 at once: the `View` is disabled and holds the typed text, "Check" and "Answer again" are gone, the line "This item is in homework you sent" is shown, and the second run's result block stays; no banner is shown and no `GET` is sent
- **AND** focus moves to the line (a focusable wrapper that is not a tab stop), never to `<body>`, and no second send is possible, as the item has no "Check"
- **AND** a re-read after a 200, or the "Try again" re-read of R4-S9, that returns the entry with `locked` true is treated like the 409: the locked line is shown and focus goes to its wrapper, never to `<body>`
- **AND** the item frame reports its change to the page at once, so that a stored answer the frame has sent or has locked is counted as the lesson button of R9-S1 needs; the page does no read of its own and the frame reports the change
