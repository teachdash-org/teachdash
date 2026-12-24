## MODIFIED Requirements

### Requirement: R3 The lesson page reads a lesson through the registry views

`/student/courses/<courseId>/lessons/<lessonId>` SHALL show the lesson from `GET /api/student/courses/<courseId>/lessons/<lessonId>`: the h1 is the lesson title, each part is a section headed by its title, and each item shows its title, when it has one, as a heading above the `View` of its registry entry over `items[].content`, in the course language. An item of an unregistered type shows a muted line. The page has a back link to the course and fits 360 and 320 CSS px in `en` and `ru`.

#### Scenario: web-student-content/R3-S1 The lesson is shown in order through the registry views
- **GIVEN** an open lesson "Greetings" of the course "English B1" with the part "Warm-up" holding a theory item titled "Hello" (text "Say **hello**.") and a gap-fill item with no title (content: text "I have a ", gap, text "."), and the part "Practice" holding a gap-fill item titled "Colours" with two gaps
- **WHEN** the student opens the lesson page from the lesson list
- **THEN** the h1 is "Greetings", under it the sections "Warm-up" and "Practice" are h2 headings in the response's order, and each item stays in its part in the response's order
- **AND** the theory item shows an h3 "Hello" and then its Markdown rendered by the registry `View`, the untitled gap-fill item shows no heading and its text with one input "Gap 1", and "Colours" shows an h3 and its text with the inputs "Gap 1" and "Gap 2"
- **AND** exactly one `GET` of the lesson, one `GET` of the answers and one `GET /api/student/courses` are sent, and no accepted answer appears anywhere on the page

#### Scenario: web-student-content/R3-S2 An untitled item, an empty part and an empty lesson
- **GIVEN** a lesson with a part holding no item, an item with the title `null`, and in a second run a lesson with no part
- **WHEN** the page is shown
- **THEN** the empty part shows its h2 and under it the muted `--text-base` line "Nothing in this part yet." (Russian «В этой части пока ничего нет.»), with no box, and the untitled item shows no heading element
- **AND** the lesson with no part shows under the h1 the line "This lesson has no content yet." (Russian «В этом уроке пока нет материалов.»), and no list or button

#### Scenario: web-student-content/R3-S3 An item of an unregistered type is a muted line
- **GIVEN** a lesson holding an item of the type `unregistered-type` titled "Odd" and, after it, an item of the type `theory`, and in a second run the registered type `theory`, which has no `AnswerResult`
- **WHEN** the page is shown
- **THEN** the unregistered item shows its h3 "Odd" and under it the muted `--text-base` line "This item cannot be shown yet." (Russian «Этот элемент пока нельзя показать.»), in the UI language, with no send button and no frame
- **AND** the theory item after it is shown as usual, and an item whose registry entry has no `AnswerResult` is shown through its `View` with no send button

#### Scenario: web-student-content/R3-S4 A view that throws does not take the page down
- **GIVEN** a registry with an entry whose `View` throws while rendering, one whose `AnswerResult` throws, and the working theory entry, and a lesson holding one item of each
- **WHEN** the page is shown, and in a second run an answer with a stored result is shown for the item whose `AnswerResult` throws
- **THEN** the item whose `View` throws shows its title and the line "This item cannot be shown yet." and the other items are shown as usual, with the h1 and the back link still there
- **AND** the item whose `AnswerResult` throws shows its `View` and its item result, and no row of the per-unit result; the page never shows an empty screen, and nothing about the item content is written to the console or a log (constitution section 5)

#### Scenario: web-student-content/R3-S5 The content language is the course's target language, else its instruction language
- **GIVEN** `GET /api/student/courses` returns the course with `instructionLanguage` `ru` and `targetLanguage` `en`, in a second run `targetLanguage` `null` with `instructionLanguage` `ru`, and the UI language is `en`
- **WHEN** the lesson page is shown with a gap-fill item and a theory item
- **THEN** in the first run the `View` of each item receives the `lang` `en` and the item's text and inputs carry `lang="en"` while the page text carries the UI language, and in the second run `ru`
- **AND** the course title in the back link and the lookup for the languages are read from the same `GET /api/student/courses`, which `listMyCourses` in `frontend/src/api/studentCourses.ts` returns with the two language fields

#### Scenario: web-student-content/R3-S6 A slow or failing courses lookup never blocks the page
- **GIVEN** the lesson and the answers responses succeed, and in a first run `GET /api/student/courses` is held, in a second run it fails with a server error, in a third run it does not contain the course
- **WHEN** the student opens the page directly
- **THEN** the lesson is shown as soon as the lesson and the answers have answered, with the UI language as `lang` and the back label "Back: Course" (Russian «Назад: Курс») until the lookup answers
- **AND** in the first run the page updates `lang` and the course title when the lookup answers, in the second and third runs nothing is added, and no message is shown for the lookup

#### Scenario: web-student-content/R3-S7 The back link, the title bar and the title
- **GIVEN** the lesson page opened from the link of web-student-content R2-S13 (router state with the titles), in a second run opened directly with no state, and viewports of 1023 and 1024 CSS px
- **WHEN** the page is shown
- **THEN** from 64rem (1024) a link "Back: English B1" (Russian «Назад: English B1») to `/student/courses/<courseId>` stands above the h1 at `--text-base`, and no title-bar back button is shown; below 64rem (1023) the title bar holds a back button to the same address with the muted parent line "English B1" and the lesson title, and the wide link is not shown, so never both
- **AND** the h1 is the title from the router state when it is a non-empty string, else the title of the lesson response, else "Lesson" (Russian «Урок») while it loads; the course title is from the state, else the lookup, else "Course"
- **AND** the rail's Home item has `aria-current="page"`, and the h1 is `--text-title` wide and `--text-large` in the title bar

#### Scenario: web-student-content/R3-S8 The page waits for the lesson and the answers
- **GIVEN** the lesson response is held, and in a second run the answers response is held while the lesson has answered
- **WHEN** the student opens the page
- **THEN** the h1 (the state title or "Lesson") and the plain localized loading text under it are shown, with no part, no item and no input, until both responses have answered, so no empty input is filled afterwards
- **AND** neither the empty, the not-available nor an error text is shown while loading

#### Scenario: web-student-content/R3-S9 A closed or unknown lesson is not available
- **GIVEN** the lesson request answers 404 (a closed lesson, a lesson removed, a lesson of another course, a malformed id), and in a second run the answers request answers 404
- **WHEN** the student opens the page
- **THEN** the h1 "Lesson" (Russian «Урок»), also when the title came in the router state, a danger status message "This lesson is not available. It may be closed or removed." (Russian «Этот урок недоступен. Возможно, он закрыт или удалён.») with `role="alert"`, and a link "Go to the course" (Russian «К курсу») to `/student/courses/<courseId>` are shown, with no part and no item
- **AND** the same state is shown when a retry answers 404, with focus on the h1 when the student has not moved focus meanwhile

#### Scenario: web-student-content/R3-S10 The lesson fails to load and Try again works
- **GIVEN** the lesson request fails with a server error, and in a second run answers 200 with a body that is not an object
- **WHEN** the student opens the page
- **THEN** an alert "The lesson could not be loaded." (Russian «Не удалось загрузить урок.») and a separate secondary "Try again" button are shown under the h1, with no part
- **AND** while the retry is pending the button keeps its label, is `aria-disabled="true"`, a press sends no second request and focus stays on it; a successful retry shows the lesson and, when the student has not moved focus meanwhile, moves focus to the h1, also when the lesson has no parts and the answers request fails; a failed retry keeps the alert and, on the same condition, focus on "Try again"

#### Scenario: web-student-content/R3-S11 The reading column on a wide screen
- **GIVEN** the lesson page loaded at 1280 and at 1920 CSS px wide, with a gap-fill item and a theory item
- **WHEN** it is shown
- **THEN** the page area beside the rail is white (`--color-surface`), the text column is `--reading-width` (40rem) wide and centred in it, at `--text-reading` on `--line-height-reading`, and no side panel, lesson tree or progress bar is shown
- **AND** the h1 and the sections are in that column, the part headings are `--text-large` at weight 600, and the item titles are `--text-reading` at weight 600

#### Scenario: web-student-content/R3-S12 The page fits a phone screen
- **GIVEN** a lesson with a 200-character title without spaces, a part title of 100 characters, a gap-fill item of 25 gaps and a text segment of 500 letters with no space, in `en` and in `ru`
- **WHEN** the page is shown 360 and 320 CSS px wide with the tab bar below
- **THEN** the titles and the long word wrap and are not clipped, the inputs wrap with the text, and the page has no horizontal scroll
- **AND** the title bar shows the back button and the parent line, and a focused gap input is not hidden by the tab bar (WCAG 2.4.11)

#### Scenario: web-student-content/R3-S13 Only a student reaches the page, and a session end is handled
- **GIVEN** a logged-in admin, a logged-in teacher and a signed-out visitor, one at a time, and a student whose "Try again" gets 401
- **WHEN** each opens `/student/courses/<courseId>/lessons/<lessonId>`, and the student presses "Try again"
- **THEN** the admin and the teacher go where the guard sends their role, the visitor goes to the login page, and no lesson request is sent
- **AND** the student's 401 shows the login page with the translated "your session has ended" message

#### Scenario: web-student-content/R3-S14 An answers entry of an item that is not in the lesson is ignored
- **GIVEN** `GET .../answers` holds an entry for an item of the lesson and an entry whose `itemId` is in no part of the lesson
- **WHEN** the page is shown
- **THEN** the item shows its stored answer and result, and the other entry shows nowhere and raises no error
- **AND** an item of an unknown shape in the lesson is kept as an unregistered item (R3-S3)

#### Scenario: web-student-content/R3-S15 A retry leaves focus where the student moved it
- **GIVEN** the lesson request failed, and in other runs the lesson loaded and the answers request failed (R4-S14), with the retried request held, answering 200 in one run, 500 in a second and 404 in a third, for each of the two "Try again" buttons
- **WHEN** the student presses "Try again", moves focus to the "Teachers" link of the rail or tab bar while the request runs, and the answer then arrives
- **THEN** focus stays on "Teachers"
- **AND** the first run shows the lesson with its stored answers, the second the alert of the button that was pressed with "Try again", and the third the not-available state of R3-S9

### Requirement: R4 The answer frame sends an answer and keeps it

An item whose registry entry has an `AnswerResult` SHALL be a form: its `View` in controlled mode (`answer`, `onAnswer`, `disabled`, `errors`) and one "Send" button. The stored answers fill it after a reload. A send calls `PUT .../items/<itemId>/answer` with `answerBody(value)`, by default `{answer: value}`, and after a 200 reads the answers again. Errors show at the unit or as a banner. An entry's optional `check(value, content)` may stop the send with unit errors. Gap fill is the first type.

#### Scenario: web-student-content/R4-S1 An answerable item has a form with one Send button
- **GIVEN** a lesson holding a gap-fill item (an entry with `AnswerResult`), a theory item and an unregistered item
- **WHEN** the page is shown
- **THEN** the gap-fill item is one `<form>` holding its text, its inputs and one primary text-only button "Send" (Russian «Отправить») directly under the text, start-aligned at its natural width at 1280 and full width at 360 CSS px, with a hidden `role="status"` live region that is always rendered
- **AND** the theory item and the unregistered item have no form, no send button and no live region, and the page has one primary button per answerable item that is not locked (R8-S8)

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
- **WHEN** the student presses "Send"
- **THEN** exactly one `PUT /api/student/courses/<courseId>/lessons/<lessonId>/items/<itemId>/answer` is sent with the body `{"answer": ["kitty", "", ""]}` (the entry has no `answerBody`, the default `{answer: value}` is used), and the text typed is sent as typed, with no client check of the length
- **AND** the button is enabled whatever the inputs hold, including three empty gaps (sent as `["", "", ""]`), and the page sends nothing else for another item

#### Scenario: web-student-content/R4-S5 The frame is busy until the answers are read again
- **GIVEN** a gap-fill item with a typed answer, the `PUT` held, and in a second run the `PUT` answered and the re-read `GET .../answers` held
- **WHEN** the student presses "Send", and then, while the first send is in flight, a second submit of the form is dispatched in code (a test; a user cannot press Enter in a gap, as the `View` is disabled)
- **THEN** the button reads "Sending…" (Russian «Отправка…») with `aria-busy="true"` and is natively disabled, its width unchanged, the `View` is disabled (`--opacity-disabled`), and the old result block, if any, stays with `aria-busy="true"` and no dimming
- **AND** the frame stays busy through the `PUT` and the re-read, so in the second run the button still reads "Sending…" until the re-read has answered
- **AND** the second submit while busy sends nothing: one `PUT` only, as the ref guard of the frame ignores it

#### Scenario: web-student-content/R4-S6 Enter in a gap sends the form once
- **GIVEN** a gap-fill item with typed gaps and focus in "Gap 2"
- **WHEN** the student presses Enter
- **THEN** the form submits as the "Send" button does, with one `PUT`, and a second submit of the form while the frame is busy sends nothing (R4-S5)
- **AND** no key handler is added to the button or the inputs: the submit is the native one of the form

#### Scenario: web-student-content/R4-S7 After a 200 the answers are read again, focus returns and the result is announced
- **GIVEN** a gap-fill item answered `wrong`, the `PUT` answering 200 `{itemId, result: "wrong", submittedAt}` and the re-read answering the entry with `result` `wrong`, `marks` and `acceptedAnswers`, with focus on "Send", and in a second run with focus in "Gap 2" when Enter sent it
- **WHEN** the student sends and the re-read answers
- **THEN** one `GET .../answers` is sent after the 200, and the result block, the marks and the right answers come from that read, not from the `PUT` response
- **AND** focus is on the control that had it when the send started ("Send", or "Gap 2" in the second run), and on "Send" when that control is gone; nothing is restored when the student moved focus to another control during the request
- **AND** the live region of the item is cleared and then written with the result word ("Not correct"), so an identical second result is announced again

#### Scenario: web-student-content/R4-S8 After a result the View stays editable and a new send replaces the answer
- **GIVEN** the item of R4-S7 with its result shown
- **WHEN** the student changes "Gap 2" and presses "Send" again
- **THEN** the inputs stayed editable after the result and hold what was typed, "Send" has the same label and is enabled, and the second `PUT` carries the new answer
- **AND** while it is held the result block of the last stored answer stays under the `View`; when the re-read returns, the result, marks and right answers are replaced together

#### Scenario: web-student-content/R4-S9 The re-read fails after a 200
- **GIVEN** a `PUT` answering 200 `{result: "correct"}` and the re-read `GET .../answers` failing with a server error
- **WHEN** the student sends
- **THEN** the item result of the `PUT` ("Correct") is shown alone, and under it the text "Your answer was sent, but the details of the result could not be loaded." (Russian «Ответ отправлен, но подробности результата не удалось загрузить.») with a secondary "Try again", and the button is idle again
- **AND** while the retry is pending the button keeps its label, is `aria-disabled="true"`, a press sends no second request and focus stays on it; a successful retry replaces the block with the stored result, marks and right answers and moves focus to the "Send" button; a failed retry keeps the text and focus on "Try again"; a retry answering 404 shows the not-available state of R3-S9, with focus on the h1

#### Scenario: web-student-content/R4-S10 A 400 at a gap is shown at that gap
- **GIVEN** a gap-fill item of three gaps and a `PUT` answering 400 `VALIDATION_FAILED` with `errors` `[{"field": "answer[1]", "code": "TOO_LONG"}, {"field": "answer[2]", "code": "INVALID_FORMAT"}]`, and in a second run at 360 CSS px with a text long enough that "Gap 2" is above the window when the student sends
- **WHEN** the student sends
- **THEN** the inputs "Gap 2" and "Gap 3" are marked as R4-S2 says, with their messages under the text ("Gap 2: the answer is too long: at most 200 characters." and "Gap 3: This value is not valid. Check it."), focus is on "Gap 2", the first invalid input in document order, which is scrolled into view and not hidden by the tab bar (WCAG 2.4.11), also when it was above the window at the send, and the typed answers stay
- **AND** no banner is shown and the field messages have no `role="alert"`; the marks and messages are cleared when the next send starts
- **AND** a mark and a message are shown only for an `answer[i]` with `i` below the current gap count; an `answer[i]` at or past it shows none (R4-S17)

#### Scenario: web-student-content/R4-S11 A 400 at the answer means the item changed
- **GIVEN** a gap-fill item whose gap count the teacher has changed, and a `PUT` answering 400 with `errors` `[{"field": "answer", "code": "TOO_SHORT"}]`, in a second run `TOO_LONG`
- **WHEN** the student sends
- **THEN** a danger banner "This item changed. Reload the lesson and answer again." (Russian «Элемент изменился. Загрузите урок заново и ответьте снова.») with `role="alert"` and a secondary "Reload" (Russian «Загрузить заново») is shown between the `View` and the send row, and focus stays on "Send"
- **AND** "Reload" reads the lesson and the answers again as a first open does (R3-S8), shows the lesson with the new content and the stored answers, and moves focus to the h1
- **AND** the typed answers stay until "Reload" is pressed, and a 400 that carries an `answer` code together with `answer[i]` codes is this outcome (R4-S16)

#### Scenario: web-student-content/R4-S12 A 404 on send is read again to tell a closed lesson from a lost item
- **GIVEN** a `PUT` answering 404, and the re-read of the lesson answering 404 in the first run, 200 in the second and a server error or a network failure in the third
- **WHEN** the student sends
- **THEN** in the first run the page shows the not-available state of R3-S9 (the typed answers are lost, as the lesson cannot be answered), and in the second and third runs the banner "The answer could not be sent. Try again." (Russian «Не удалось отправить ответ. Попробуйте ещё раз.») is shown with the typed answers kept; a failed re-read is not read as a closed lesson
- **AND** focus is on the h1 in the first run and on "Send" in the second and third

#### Scenario: web-student-content/R4-S13 A locked answer, a too large body and any other failure are banners
- **GIVEN** a `PUT` answering 409 `HOMEWORK_LOCKED`, in a second run 413 `FILE_TOO_LARGE`, in a third run 500, in a fourth run a network failure
- **WHEN** the student sends
- **THEN** the first run shows the locked state of R8-S8 (no banner: the title names the other failures) and moves focus as R8-S9 says, the second run shows the danger banner "The answer is too large to send. Shorten it and send again." (Russian «Ответ слишком большой для отправки. Сократите его и отправьте снова.») and the third and fourth "The answer could not be sent. Try again.", each `role="alert"` between the `View` and the send row
- **AND** in every run the typed answers stay; in the second to fourth runs focus stays on "Send", the button is idle again and the banner clears when the next send starts
- **AND** a 400 whose errors map to no unit and carry no `answer` code shows the third banner too (R4-S17)

#### Scenario: web-student-content/R4-S14 The stored answers fail to load, so the frames are held
- **GIVEN** the lesson response succeeds and `GET .../answers` fails with a server error
- **WHEN** the page is shown
- **THEN** the lesson text is shown, and above the parts an alert "Your earlier answers could not be loaded." (Russian «Не удалось загрузить ваши прежние ответы.») with a secondary "Try again", and every answer frame is held: its `View` is disabled and its "Send" is natively `disabled` with no `busy` label, so a press sends nothing (no pending retry keeps focus there, so design-code "States / Disabled" holds without its exception)
- **AND** a successful retry fills the inputs, releases the frames and, when the student has not moved focus meanwhile, moves focus to the h1; a failed retry keeps the alert, and focus is on "Try again" while the retry is pending and, on the same condition, after it
- **AND** a retry answering 404 shows the not-available state of R3-S9, as a 404 of the answers read does on a first open, with focus on the h1 when the student has not moved focus meanwhile

#### Scenario: web-student-content/R4-S15 Keyboard order and the phone
- **GIVEN** the lesson of R3-S1 with a result shown for one gap-fill item, at 1280 CSS px and in a second run at 360 CSS px
- **WHEN** the student tabs through the page
- **THEN** the order is the back link (wide only), then for each answerable item its inputs in the order of the text, then its "Send" and, when it shows one, its "Answer again" (R8-S1), and no result row, message or live region is a tab stop
- **AND** at 360 CSS px "Send" is full width and, when focused, is not hidden by the tab bar, and the page has no horizontal scroll

#### Scenario: web-student-content/R4-S16 A 400 with a code at the answer and codes at the units shows the changed item
- **GIVEN** a gap-fill item of three gaps whose gap count the teacher has changed, and a `PUT` answering 400 `VALIDATION_FAILED` with `errors` `[{"field": "answer", "code": "TOO_SHORT"}, {"field": "answer[1]", "code": "TOO_LONG"}]`
- **WHEN** the student sends
- **THEN** the banner and "Reload" of R4-S11 are shown, focus stays on "Send", and no input is marked and no unit message is shown
- **AND** the typed answers stay

#### Scenario: web-student-content/R4-S17 A 400 that maps to nothing is the generic banner
- **GIVEN** a gap-fill item of three gaps and a `PUT` answering 400 with `errors` `[{"field": "answer[5]", "code": "TOO_LONG"}]`, in a second run a 400 with no `errors` list
- **WHEN** the student sends
- **THEN** the banner "The answer could not be sent. Try again." with `role="alert"` is shown between the `View` and the send row, focus stays on "Send", and no input is marked
- **AND** the typed answers stay and the button is idle again

#### Scenario: web-student-content/R4-S18 An entry's check stops the send and shows its unit errors, and an entry without one is unchanged
- **GIVEN** a lesson of a test registry with two answerable entries (a component test over stubbed requests): entry A has a `check(value, content)` that returns the errors `{1: ["REQUIRED"], 2: ["REQUIRED"]}` when units 1 and 2 of its value are blank and nothing when none is, and entry B, gap fill, has none; the frame of A with value `["x", "", ""]`
- **WHEN** the student presses "Send" in A, then fills the blank units and presses "Send" again, and then presses "Send" in B with its inputs empty
- **THEN** the first press sends no request: the units 1 and 2 of A's `View` get `errors` `{1: ["REQUIRED"], 2: ["REQUIRED"]}` as a 400 at those units would give them (R4-S10), focus goes to the first `[aria-invalid="true"]` control, which is scrolled into view and not hidden by the tab bar as R4-S10 says, no banner is shown, the live region is not written, "Send" keeps its label and is enabled, and the typed answers stay
- **AND** the second press calls `check` with the current value and the current content, finds nothing, clears the errors and sends `answerBody(value)` or `{answer: value}` as R4-S4 says
- **AND** a press whose `check` fails first clears a banner or unit errors left by an earlier send (a `check` result of `{}` or `undefined` counts as nothing: the send goes on), and errors that draw no control are the entry's duty: `check` returns only units its `View` marks, and the frame adds no behaviour for the case (its existing path of R4-S17 applies)
- **AND** the press in B sends `{"answer": ["", "", ""]}` at once: an entry with no `check` behaves exactly as R4-S4 says, with "Send" always enabled and blanks sent, and the gap-fill tests are unchanged

#### Scenario: web-student-content/R4-S19 The View stands apart from the banner and "Send"
- **GIVEN** a lesson with a gap-fill, a dropdown and a matching item, at 1280 CSS px and in a second run at 360 CSS px
- **WHEN** each form is shown idle, then with unit messages after a refused send (gap fill has no client `check`: a stubbed 400 `VALIDATION_FAILED` with `errors` `answer[0]` `TOO_LONG`), and then with a banner (a `PUT` answering 500)
- **THEN** without a banner the send row starts `--space-block` below the end of the `View`, the unit messages under a `View` being part of it, for every answer type
- **AND** with a banner the banner starts `--space-block` below the end of the `View` and the send row starts `--space-group` below the banner
- **AND** in a run where each item has a stored result, the result block starts `--space-block` below the send row
