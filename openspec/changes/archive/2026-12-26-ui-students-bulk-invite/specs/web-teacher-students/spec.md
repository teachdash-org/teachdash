# Spec Delta

## ADDED Requirements

### Requirement: R9 Add several students from a pasted list
`/teacher/students` SHALL have a quiet "Add several" button before "Add student", never disabled, opening a modal dialog "Add several students": a field for one student (name and email) per line, one time zone and required native language for all, "Cancel" and "Add students". Whitespace and `, ; < >` separate a line's parts. Nothing SHALL be sent before a language is chosen and there are 1 to 30 non-blank lines, each with one part with `@`, a name and an email not repeated.

#### Scenario: web-teacher-students/R9-S1 The header button
- **GIVEN** `/teacher/students` in `en` and in `ru`, in separate runs with the list loaded, loading, failed, with a row's link request held and with a request of the join-link panel held
- **WHEN** the teacher looks at the header
- **THEN** it has "Join link", then "Add several" («Добавить несколько») with a decorative `plus` icon and the quiet look, then "Add student", the only primary button
- **AND** "Add several" is enabled in every run, and pressing it opens the dialog without a request to the students endpoints

#### Scenario: web-teacher-students/R9-S2 The dialog's starting state
- **GIVEN** the browser's time zone is "Europe/Moscow" and the backend lists the languages "de", "en" and "ru"
- **WHEN** the teacher presses "Add several"
- **THEN** a modal dialog "Add several students" opens with, in order, the multi-line field "Students, one per line" with the hint "Name and email on each line, for example: Anna Smith, anna@example.com. You can paste from a spreadsheet." in its description, the time zone select showing "Europe/Moscow", the required native language select with nothing chosen and its hint, "Cancel" and the primary "Add students", which is enabled
- **AND** focus is on the field, Tab goes from it through the time zone search, the time zone select, the language select, "Cancel" and "Add students", and Enter in the field adds a new line and sends nothing

#### Scenario: web-teacher-students/R9-S3 Every separator form is read
- **GIVEN** the field holds the lines "Anna Smith, anna@example.com", "boris@example.com;Boris Ivanov", "Carol White <carol@example.com>", "Dina Roe", a tab and "dina@example.com" on one line, "eve@example.com Eve Black" and "Fred Fox<fred@example.com>", and a language is chosen
- **WHEN** the teacher presses "Add students"
- **THEN** the request's `students` are, in this order, "Anna Smith", "Boris Ivanov", "Carol White", "Dina Roe", "Eve Black" and "Fred Fox", each with its own email, and no name holds a separator or a bracket of its line's ends
- **AND** the same text with its lines ending in CR LF gives the same students

#### Scenario: web-teacher-students/R9-S4 The name is the rest of the line, cleaned
- **GIVEN** the field holds, as separate lines, a spreadsheet row "Anna", tab, "Smith", tab, "anna@example.com"; "Boris", a no-break space, two spaces, "Ivanov boris@example.com"; "Smith, Carol, carol@example.com"; "<dina@example.com>; Dina Roe;"; "Eve, eve@example.com, Berlin"; and `"Fox, Gina" <gina@example.com>`
- **WHEN** the teacher submits with a language chosen
- **THEN** the names sent are "Anna Smith", "Boris Ivanov", "Smith, Carol", "Dina Roe", "Eve, , Berlin" and "Fox, Gina"
- **AND** one surrounding pair of double quotes is not part of a name

#### Scenario: web-teacher-students/R9-S5 Blank lines are ignored and still numbered
- **GIVEN** the field holds an empty line, "Anna Smith, anna@example.com", a line of spaces and a tab, and "Boris Ivanov"
- **WHEN** the teacher submits, and then in a second run submits with the last line "Boris Ivanov, boris@example.com"
- **THEN** in the first run no request is sent and the one message names line 4
- **AND** in the second run the request has two students and none for the blank lines

#### Scenario: web-teacher-students/R9-S6 Address and name rules are left to the backend
- **GIVEN** the field holds "Anna anna@nowhere", "Boris @" and a line with a name of 300 characters and a valid email
- **WHEN** the teacher submits with a language chosen
- **THEN** no message is shown under the field and the request is sent with all three

#### Scenario: web-teacher-students/R9-S7 A line without an email, without a name or with two emails
- **GIVEN** the field holds "Anna Smith", "boris@example.com" and "Carol carol@example.com carl@example.com", in `en` and in `ru`
- **WHEN** the teacher presses "Add students" with a language chosen
- **THEN** under the field are, in order, "Line 1: no email address. “Anna Smith”", "Line 2: no name. “boris@example.com”" and "Line 3: more than one email address. “Carol carol@example.com carl@example.com”" (in `ru` «Строка 1: нет адреса электронной почты. «Anna Smith»», «Строка 2: нет имени. «boris@example.com»» and «Строка 3: больше одного адреса электронной почты. «…»» with the line)
- **AND** the field is marked invalid, has focus and has the messages in its description, no message has the role `alert`, no banner is shown and no request is sent

#### Scenario: web-teacher-students/R9-S8 The same email twice
- **GIVEN** the field holds "Anna anna@example.com", "Boris boris@example.com" and "Ann ANNA@Example.com"
- **WHEN** the teacher submits
- **THEN** the only message is "Line 3: the same email address as line 1. “Ann ANNA@Example.com”" («Строка 3: тот же адрес, что и в строке 1. «Ann ANNA@Example.com»»), with focus on the field and no request

#### Scenario: web-teacher-students/R9-S9 One message for one line
- **GIVEN** the field holds "," on line 1, "a@example.com b@example.com" on line 2, "Anna anna@example.com" on line 3 and "anna@example.com" on line 4
- **WHEN** the teacher submits
- **THEN** there is one message per failing line: line 1 "no email address", line 2 "more than one email address" and line 4 "no name"

#### Scenario: web-teacher-students/R9-S10 Thirty lines pass, thirty-one do not
- **GIVEN** a field with 30 valid lines and blank lines between them, and in a second run 31 valid lines
- **WHEN** the teacher submits with a language chosen
- **THEN** the first run sends one request with 30 students
- **AND** the second run sends none, shows "Add up to 30 students at once." («За один раз можно добавить не более 30 учеников.») under the field and focuses the field

#### Scenario: web-teacher-students/R9-S11 Only ten line messages are shown
- **GIVEN** 35 lines without an email address
- **WHEN** the teacher submits
- **THEN** under the field are "Add up to 30 students at once." first, then the messages of lines 1 to 10, then "More lines to fix: 25." («Ещё строк с ошибками: 25.»)
- **AND** with exactly 10 failing lines there is no "More lines to fix" text

#### Scenario: web-teacher-students/R9-S12 An empty field
- **GIVEN** the field is empty, in a second run holds only spaces and line breaks, and in a third run is empty with no language chosen
- **WHEN** the teacher presses "Add students"
- **THEN** "Fill this in." is shown under the field, the field has focus and no request is sent
- **AND** in the third run the `languages.required` message is also shown at the language select, and focus is on the field

#### Scenario: web-teacher-students/R9-S13 A missing language
- **GIVEN** valid lines and no language chosen, and in a second run one line without an email
- **WHEN** the teacher submits
- **THEN** the translated `languages.required` message is shown at the language select and no request is sent
- **AND** focus is on the select in the first run, and on the field, with both errors shown, in the second
- **AND** in a third run, while the language list is loading or after it failed, the select offers no language, so "Add students" shows `languages.required` and sends nothing to the students endpoints
- **AND** after the failure the message `languages.loadFailed` with "Try again" is in the dialog, and a successful retry offers the languages, with focus on the select and the typed lines kept

#### Scenario: web-teacher-students/R9-S14 Editing takes the messages away
- **GIVEN** the messages of R9-S7 and the language error are shown
- **WHEN** the teacher changes the text of the field, and then chooses a language
- **THEN** the field's messages and its invalid mark are gone after the first change and the language error after the second, with no request

#### Scenario: web-teacher-students/R9-S15 Cancel and Escape send nothing
- **GIVEN** the dialog with typed lines, in separate runs
- **WHEN** the teacher presses "Cancel", Escape, or the dialog's close button
- **THEN** the dialog closes, no request is sent and focus is on "Add several"
- **AND** opening it again shows an empty field, the browser's zone and no language

#### Scenario: web-teacher-students/R9-S16 The header and the form fit a phone screen
- **GIVEN** `/teacher/students` 360 CSS px wide, in `en` and in `ru`
- **WHEN** the dialog is opened from the header, a language is chosen and 12 lines without an email address, the first of 320 characters without a space, are submitted
- **THEN** the three header buttons wrap without touching or overlapping, and ten line messages and "More lines to fix: 2." are under the field
- **AND** neither the page nor the dialog has horizontal scroll, the messages wrap inside the dialog, and the field and both buttons can be reached by scrolling the dialog

#### Scenario: web-teacher-students/R9-S17 The texts exist in both languages
- **GIVEN** the translation resources
- **WHEN** the dialog, its messages and its result are shown in `en` and in `ru`
- **THEN** every string of R9 and R10 comes from keys that exist in `en.json` and `ru.json`, with the same set of keys in both, and the `ru` texts keep a non-breaking space after one-letter words

### Requirement: R10 Send the list and show what was added
A submit that passes R9 SHALL send one `POST /api/teacher/students/bulk`. A 200 answer SHALL replace the form with a result: both counts, how the added get their link, the lines not added with a reason, and retry or close. Failures SHALL keep the form and its values. The list SHALL load again after an answer that may have added students, the added first in paste order, badged "Just added". No link SHALL be kept or shown.

#### Scenario: web-teacher-students/R10-S1 One request with one zone and language
- **GIVEN** two valid lines, the time zone "Europe/Belgrade" and the native language "de" chosen
- **WHEN** the teacher presses "Add students"
- **THEN** exactly one `POST /api/teacher/students/bulk` carries `timeZone` "Europe/Belgrade", `nativeLanguage` "de" and `students` with the `name` and `email` of each line in order, and no other add request is sent

#### Scenario: web-teacher-students/R10-S2 Busy and not sent twice
- **GIVEN** the answer to the bulk request is held
- **WHEN** the teacher presses "Add students", then presses it again and presses Escape twice
- **THEN** the button reads "Adding…" (`students.create.submitting`) with `aria-busy="true"` and is disabled, the field, the time zone controls, the language select, "Cancel" and the close button are disabled, the dialog stays open and only one request was sent

#### Scenario: web-teacher-students/R10-S3 All added in mail mode
- **GIVEN** three lines, answered with three created entries that carry `mailedTo`
- **WHEN** the answer arrives
- **THEN** the form is replaced in the same dialog, whose title and accessible name is "3 added, 0 not added" (`ru` «Добавлено: 3, не добавлено: 0»), with focus on that heading
- **AND** the sentence "A link is on its way to each address that was added." («Ссылка отправляется на каждый добавленный адрес.») describes the heading, there is no table, and "Close" is the only button besides the head close button, and primary

#### Scenario: web-teacher-students/R10-S4 Response mode shows and keeps no link
- **GIVEN** two lines, answered with two created entries that each carry `setPasswordLink`
- **WHEN** the answer arrives
- **THEN** the sentence reads "Use “Send invite again” on a row to get the link." («Чтобы получить ссылку, нажмите «Отправить приглашение снова» в строке ученика.»)
- **AND** neither link is anywhere in the document, in `localStorage`, `sessionStorage` or the console, no link box and no link row is shown, also after "Close"

#### Scenario: web-teacher-students/R10-S5 Some lines were not added
- **GIVEN** the lines "Anna anna@example.com", an empty line, "Boris boris@example.com" and "Carol carol@example.com", sent and answered with the second student `failed` with `EMAIL_TAKEN` and the others created
- **WHEN** the answer arrives
- **THEN** the title is "2 added, 1 not added" and a table captioned "Not added" with the column headers "Line" and "Student" has one row: line 3, with "Boris", "boris@example.com" and "An account with this email already exists."
- **AND** the buttons are "Close" (secondary) and then "Add the failed lines again" (primary)

#### Scenario: web-teacher-students/R10-S6 Nothing was added
- **GIVEN** two lines, both answered `failed`
- **WHEN** the answer arrives
- **THEN** the title is "0 added, 2 not added", there is no mode sentence, both lines are in the table, and "Close" and "Add the failed lines again" are shown
- **AND** the list is loaded again, while the "Just added" students and an earlier removal message stay as they were
- **AND** in a second run, two entries are created with neither `setPasswordLink` nor `mailedTo`: the title is "2 added, 0 not added", with no mode sentence and no table

#### Scenario: web-teacher-students/R10-S7 Each code has its reason
- **GIVEN** failed entries with, in turn, `EMAIL_TAKEN`, `ALREADY_ENROLLED`, `STUDENT_EXISTS`, `EMAIL_NOT_DELIVERABLE`, `VALIDATION_FAILED` at `name`, at `email`, at both and with no usable `errors`, `RATE_LIMITED`, `STUDENT_LIMIT_REACHED`, `INTERNAL_ERROR` and an unknown code, in `en` and in `ru`
- **WHEN** the result is shown
- **THEN** the first four have the translated `errors.<code>` texts; the field cases read "The name is not valid." («Имя недопустимо.»), "The email address is not valid." («Адрес электронной почты недопустим.»), both sentences, and "Could not be added." («Не удалось добавить.»)
- **AND** `RATE_LIMITED` reads "The mail limit is reached. Try again in an hour." («Достигнут лимит писем. Попробуйте через час.») and the last three read "Could not be added."

#### Scenario: web-teacher-students/R10-S8 Add the failed lines again
- **GIVEN** a result with the lines 2 and 4 not added, sent with a chosen time zone and language
- **WHEN** the teacher presses "Add the failed lines again", and later "Add students"
- **THEN** the dialog is the form again, titled "Add several students", its field holding only the two failed lines in their order and original text, the time zone and language kept, with focus on the field and no request sent by the first press
- **AND** the second press sends only those two students, and a line that fails again is numbered by its line in the text now sent

#### Scenario: web-teacher-students/R10-S9 The added students are first in paste order
- **GIVEN** a list sorted by name, and the lines "Zoe zoe@example.com", "Mia mia@example.com" and "Bob bob@example.com", with Mia answered `failed`
- **WHEN** the answer arrives and the list loads again
- **THEN** the list is requested as soon as the answer arrives, and its first rows are Zoe's and then Bob's, each with the "Just added" badge, followed by the others in the backend's order without it
- **AND** the header count is the new one, no link row is shown, and after a page reload the list is in the backend's order without badges

#### Scenario: web-teacher-students/R10-S10 The latest add keeps the badge
- **GIVEN** a student added with "Add student" and badged
- **WHEN** a bulk add creates two others, then a bulk answer has 0 created, then "Add student" adds one more
- **THEN** after the first only the two are first and badged, after the second the same two still are, and after the third only the last one is
- **AND** in a second run, removing one of two bulk-added students leaves the other first and badged

#### Scenario: web-teacher-students/R10-S11 Earlier boxes stay and messages go
- **GIVEN** the link box of "Anna Smith" is shown, in a second run her notice, and a removal message or a refused-link alert is shown
- **WHEN** a bulk answer with at least one created entry arrives
- **THEN** the link box or notice is still after her row, and the removal message and the alert are gone

#### Scenario: web-teacher-students/R10-S12 The list fails to load after the answer
- **GIVEN** the bulk request is answered 200 and the list request after it fails
- **WHEN** the teacher presses "Close" and then the list's "Try again", which succeeds
- **THEN** the result was shown anyway, the earlier list stayed with the load-error alert, and after the retry the added students are first and badged

#### Scenario: web-teacher-students/R10-S13 A rejected time zone or language
- **GIVEN** the request is answered 400 `VALIDATION_FAILED` with `errors` at `timeZone`, in a second run at `nativeLanguage`, in a third at both
- **WHEN** the answer arrives
- **THEN** the dialog stays on the form with the translated message under each named field, the values stay, focus is on the topmost invalid field, no banner is shown and no list request is sent

#### Scenario: web-teacher-students/R10-S14 The backend says there are too many lines
- **GIVEN** the request is answered 400 `VALIDATION_FAILED` with `errors` `[{field: "students", code: "TOO_LONG"}]`
- **WHEN** the answer arrives
- **THEN** "Add up to 30 students at once." is under the field, the field has focus, its text stays and no list request is sent

#### Scenario: web-teacher-students/R10-S15 Another refusal is a banner
- **GIVEN** the request is answered, in separate runs, 400 `VALIDATION_FAILED` with `errors` at `students[1].name`, and 403 `CSRF_INVALID`
- **WHEN** the answer arrives
- **THEN** an alert banner in the form has the translated message of the code, the values stay, focus returns to "Add students" and no list request is sent

#### Scenario: web-teacher-students/R10-S16 A lost or broken answer reloads the list
- **GIVEN** the request fails, in separate runs, without reaching the backend, with 500 `INTERNAL_ERROR`, and with a 200 that is not JSON, has no `results`, has fewer entries than lines sent, or has an entry without a usable `index`, `status` or, when created, `id`, or with a repeated or out-of-range `index`
- **WHEN** the failure arrives
- **THEN** an alert banner in the form has the translated message of the failure (the generic error for the network failure and the broken 200), the values stay, focus returns to "Add students" and no result is shown
- **AND** the list is loaded again behind the dialog, with no new "Just added" badge

#### Scenario: web-teacher-students/R10-S17 The session has ended
- **GIVEN** the request is answered 401
- **WHEN** the answer arrives
- **THEN** the login page is shown with the translated "your session has ended" message, and after logging in again no dialog or result is shown

#### Scenario: web-teacher-students/R10-S18 Closing the result
- **GIVEN** a result is shown, in separate runs
- **WHEN** the teacher presses "Close", Escape or the head close button
- **THEN** the dialog closes, no request is sent by the press, focus is on "Add several" and never on `<body>`, and opening the dialog again shows an empty form

#### Scenario: web-teacher-students/R10-S19 A paste adds three students on the real stack
- **GIVEN** a teacher on the real stack in `response` mode
- **WHEN** the teacher pastes three lines in three separator forms with new emails, chooses a language and presses "Add students", then presses "Close"
- **THEN** the result says "3 added, 0 not added" with the "Send invite again" sentence
- **AND** the three students are the first rows in paste order, each with "Just added" and "Invite not used", and no link is shown

#### Scenario: web-teacher-students/R10-S20 The result fits a phone screen
- **GIVEN** a result with created and failed lines, a failed one with a long name and an email of more than 40 characters, 360 CSS px wide in `en` and `ru`
- **WHEN** the dialog is measured
- **THEN** there is no horizontal scroll, the name, email and reason wrap without being cut, and the buttons are stacked without touching each other or the table

## MODIFIED Requirements

### Requirement: R3 Password link

Each row SHALL have a quiet "Password reset link" action, named for the student, requesting a link once. With `hasPassword` `false` it reads "Send invite again", then "Change email" (R8); a scenario's "Password reset link" then means it, and Tab counts add "Change email". A link from it or "Add student" SHALL show once as plain text in a full-span row after its student, with Copy, Close, a role-neutral note. Only one link or notice (R6) SHALL show; Close SHALL focus its issuer or "Add student".

#### Scenario: web-teacher-students/R3-S1 The row action names the student
- **GIVEN** students "Anna Smith" (`hasPassword` `true`) and "Boris Ivanov" (no `hasPassword`) in the list
- **WHEN** `/teacher/students` is rendered in English and in Russian
- **THEN** each row has a button with the `link` icon and the visible text "Password reset link" (Russian «Ссылка для сброса пароля»), with the accessible names "Password reset link: Anna Smith" and "Password reset link: Boris Ivanov", and the same label for a student with a password and one for whom it is unknown, neither row having "Change email"

#### Scenario: web-teacher-students/R3-S2 Issuing a link for an existing student
- **GIVEN** the backend answers `POST /api/teacher/students/{id}/reset-link` with 201 and a link
- **WHEN** the teacher presses the row action of "Anna Smith", whose `hasPassword` is not `false`
- **THEN** exactly one request is sent and the link is shown in a full-span row immediately after her row, without a "Just added" badge
- **AND** after the link appears focus is still on that row's "Password reset link" button, and the next Tabs reach that row's "Remove" button, then the link box's field and then its Copy
- **AND** while the request runs the button shows its busy label (`students.resetLink.busy`, web-client R29) with `aria-busy="true"` and every row action is disabled

#### Scenario: web-teacher-students/R3-S3 The link is text with a role-neutral note
- **GIVEN** a link for "Anna Smith" is shown, on this page and for a teacher on the admin page
- **WHEN** the link box is rendered
- **THEN** the link text is in a labelled, selectable read-only field, no element with role `link` holds it, Copy is the primary action and Close is secondary
- **AND** the note says that the link is shown only now, works once within 7 days, replaces any earlier unused link and that opening it in this browser ends "your session", with no mention of an admin session on either page

#### Scenario: web-teacher-students/R3-S4 Copy puts the link on the clipboard
- **GIVEN** a link is shown
- **WHEN** the teacher presses "Copy"
- **THEN** the clipboard holds the full link and a translated "Copied." success status is shown below the actions
- **AND** if the browser refuses clipboard access, a neutral status asks the teacher to copy by hand and the field has focus with the whole text selected

#### Scenario: web-teacher-students/R3-S5 Closing the link box
- **GIVEN** a link was issued from a row action that is still available
- **WHEN** the teacher presses "Close"
- **THEN** the link is gone and focus returns to the issuing action
- **AND** for a link issued by adding a student, or when the issuing action is absent or disabled, focus goes to "Add student"

#### Scenario: web-teacher-students/R3-S6 A new link replaces the old one
- **GIVEN** a link for "Anna Smith" is shown after her row
- **WHEN** the teacher presses the row action of "Boris Ivanov" and gets a link
- **THEN** the link for "Boris Ivanov" is shown after his row and nothing is left after "Anna Smith"

#### Scenario: web-teacher-students/R3-S7 A refused link request is reported
- **GIVEN** the backend answers the request with 404 `NOT_FOUND`, in a separate run with 409 `TARGET_ACCOUNT_DEACTIVATED`
- **WHEN** the teacher presses the row action
- **THEN** the translated message of that code is shown as an alert, no link is shown, the list loads again and the row's actions work again

#### Scenario: web-teacher-students/R3-S8 A just-added link stays when the list fails to reload
- **GIVEN** the add request succeeds with a link
- **WHEN** loading the list again fails
- **THEN** the link is still shown with the student's name above the list, together with the list's error and "Try again", and after a successful retry it moves to the new student's row

#### Scenario: web-teacher-students/R3-S9 A student without a password has the invite actions
- **GIVEN** "Anna Smith" with `hasPassword` `false` and "Boris Ivanov" with `true`
- **WHEN** `/teacher/students` is shown in `en` and in `ru`
- **THEN** Anna's row has, between "Dictionary" and "Remove", a button with the `link` icon, the text "Send invite again" («Отправить приглашение снова») and the name "Send invite again: Anna Smith", then a button with the `pencil` icon, the text "Change email" («Изменить email») and the name "Change email: Anna Smith", both in the quiet look of the row actions, and no "Password reset link"
- **AND** Boris's row has "Password reset link" and no "Change email", and the new strings come from keys present in `en.json` and `ru.json`

#### Scenario: web-teacher-students/R3-S10 Send invite again sends the same request and shows the link
- **GIVEN** "Anna Smith" without a password and the answer to `POST /api/teacher/students/{id}/reset-link` held, then 201 with a link
- **WHEN** the teacher presses "Send invite again" twice, and after the link is shown presses "Close"
- **THEN** exactly one request is sent, and while it runs the button has the busy label `students.resetLink.busy` ("Creating link…") and `aria-busy="true"` and every row button, "Change email" included, is disabled
- **AND** the link is shown in a full-span row after her row with focus still on "Send invite again", the list loads again, the row keeps its badge and both actions, and "Close" returns focus to "Send invite again"

#### Scenario: web-teacher-students/R3-S11 In mail mode Send invite again shows the notice
- **GIVEN** "Anna Smith" without a password and the reset-link request answered 202 `{mailedTo}`
- **WHEN** the teacher presses "Send invite again", and then "Close" of the notice
- **THEN** the notice of R6-S1 is shown after her row and no link box, focus stays on "Send invite again" until "Close", which returns focus to it

#### Scenario: web-teacher-students/R3-S12 Tab order of an invited row
- **GIVEN** "Anna Smith" without a password with her link box shown, and in a second run "Zoe Young", just added without a password, with focus on "Add student"
- **WHEN** the teacher presses Tab through her row
- **THEN** the stops are any homework count links, "Dictionary", "Send invite again", "Change email", "Remove", then the link box's field and its Copy
- **AND** in the second run the first stop from "Add student" is Zoe's "Dictionary"

#### Scenario: web-teacher-students/R3-S13 Change email is disabled while a request runs
- **GIVEN** two students without a password, the notice of the first shown, and in separate runs a row's link request and the notice's "Send again" held
- **WHEN** the teacher tries to press any "Change email"
- **THEN** every "Change email" is natively disabled with its own label and no busy label, and no dialog opens
- **AND** after the answer every "Change email" is enabled again

#### Scenario: web-teacher-students/R3-S14 A reload that finds a password relabels the row
- **GIVEN** "Anna Smith" without a password, her reset-link request answered with a link, and the list that follows held, answering with her `hasPassword` `true`
- **WHEN** the teacher presses "Send invite again", in a second run then moves focus to her "Change email", and the list then answers
- **THEN** her badge and "Change email" are gone and the same link button reads "Password reset link"
- **AND** focus is on that link button in both runs, never on `<body>`

### Requirement: R4 Join link

`/teacher/students` SHALL have a quiet "Join link" button in the page header that opens and closes an inline panel, closed on arrival, which loads the teacher's link (student-enrolment R8) at each opening. The panel SHALL show the link with its expiry, "Copy", "Replace link" and "Turn off", or "Create link" when there is no link (an expired link counts as none). "Replace link" SHALL need no confirmation, "Turn off" SHALL be confirmed in a dialog.

#### Scenario: web-teacher-students/R4-S1 The header button opens and closes the panel
- **GIVEN** a teacher opens `/teacher/students`, in `en` and in `ru`
- **WHEN** the page is rendered, then "Join link" is pressed twice
- **THEN** the header shows "Join link" (quiet, `link` icon), then "Add several" (quiet, R9) and then "Add student" (the only primary button), in this Tab order, and the panel is absent with `aria-expanded="false"` on "Join link"
- **AND** after the first press the panel is shown, `aria-expanded="true"` and `aria-controls` names the panel, and after the second press the panel is gone and focus is on "Join link"
- **AND** no request for the link was sent before the first press, and each opening sends one request
- **AND** while a request of the panel runs (load, create, replace or turn off) "Join link" is disabled (R4-S13)

#### Scenario: web-teacher-students/R4-S2 Loading, then no link
- **GIVEN** `GET /api/teacher/join-link` answers 200 with no link, and the answer is held
- **WHEN** the teacher presses "Join link"
- **THEN** the panel shows the text "Loading…" until the answer arrives, and then shows a muted text that there is no active link and what to do, with "Create link" as its only button, which is primary

#### Scenario: web-teacher-students/R4-S3 Creating the first link
- **GIVEN** the panel is open with no link, and `POST /api/teacher/join-link` answers 200 with a link and an expiry
- **WHEN** the teacher presses "Create link"
- **THEN** exactly one request is sent and, while it runs, the button shows its busy label ("Creating…", Russian «Создание…») with `aria-busy="true"`
- **AND** then the link is shown in the panel as in R4-S4, focus is on the link field (its label and value are read) and a success status "The join link is created." (Russian «Ссылка для присоединения создана.») is shown below the buttons

#### Scenario: web-teacher-students/R4-S4 An active link is shown as text with its expiry
- **GIVEN** the backend answers 200 with the link `https://teachdash.test/join#token=abc` and an expiry of 2026-12-17T14:05:00Z, and the browser zone is `Europe/Berlin`
- **WHEN** the teacher opens the panel in `en` and in `ru`
- **THEN** the link is in a labelled, selectable, read-only field and no element with role `link` holds it
- **AND** a note says that the link works until the expiry written with `Intl.DateTimeFormat` with `dateStyle: 'long'` and `timeStyle: 'short'` for the interface language in the browser's time zone, with no time zone option (for example "December 17, 2026 at 3:05 PM" in English and «17 декабря 2026 г. в 15:05» in Russian; a test compares the note with the formatter's own output, not with a typed string), that anyone with the link can sign up as the teacher's student and that a replacement stops this link
- **AND** the panel shows "Copy" as the primary button, then "Replace link" and "Turn off" as secondary buttons, no "Close" button and no text that the link is shown only once

#### Scenario: web-teacher-students/R4-S5 An expired or disabled link is shown as no link
- **GIVEN** the backend answers 200 with no link and no expiry (the link expired or was turned off elsewhere)
- **WHEN** the teacher opens the panel
- **THEN** the no-link state of R4-S2 is shown and no expiry or empty field is shown

#### Scenario: web-teacher-students/R4-S6 Copy puts the link on the clipboard
- **GIVEN** the panel shows a link
- **WHEN** the teacher presses "Copy"
- **THEN** the clipboard holds the full link and a translated "Copied." success status is shown below the buttons
- **AND** if the browser refuses clipboard access, a neutral status asks the teacher to copy by hand and the field has focus with the whole text selected

#### Scenario: web-teacher-students/R4-S7 Replacing the link needs no confirmation
- **GIVEN** the panel shows a link L1, and `POST /api/teacher/join-link` answers 200 with a link L2
- **WHEN** the teacher presses "Replace link"
- **THEN** no dialog opens, exactly one request is sent, and while it runs the button shows its busy label ("Replacing…", Russian «Замена…») with `aria-busy="true"` and every button in the panel is disabled
- **AND** then the field holds L2, a success status says that the link was replaced and the previous link no longer works, and focus stays on "Replace link"
- **AND** the note that a replacement stops the old link was visible next to the buttons before the press

#### Scenario: web-teacher-students/R4-S8 Turning off asks first and keeping is the safe choice
- **GIVEN** the panel shows a link
- **WHEN** the teacher presses "Turn off"
- **THEN** a dialog opens that says nobody can join with the link any more, students already in the list stay and a new link can be created, with "Keep link" first and a danger "Turn off link" second, and focus on "Keep link"
- **AND** pressing "Keep link" or Escape closes the dialog without a request, leaves the link as it was and returns focus to "Turn off"

#### Scenario: web-teacher-students/R4-S9 Turning off disables the link
- **GIVEN** the dialog of R4-S8 is open and `DELETE /api/teacher/join-link` answers 204
- **WHEN** the teacher presses "Turn off link"
- **THEN** exactly one request is sent and, while it runs, the button shows its busy label ("Turning off…", Russian «Отключение…») with `aria-busy="true"`, "Keep link" is disabled and Escape is ignored
- **AND** then the dialog closes, the panel shows the no-link state with a neutral status that the join link is turned off, and focus is on "Create link"

#### Scenario: web-teacher-students/R4-S10 Failures are reported where they happen
- **GIVEN** the panel is open
- **WHEN** loading the link fails, in a second run "Create link" or "Replace link" fails, and in a third run "Turn off link" fails
- **THEN** a failed load shows an alert with `students.joinLink.loadFailed` and a secondary "Try again" in the panel, and the retry loads again
- **AND** until the retry is answered the alert and the same "Try again" stay and "Loading…" is not shown; the button keeps focus, has `aria-disabled="true"` and no native `disabled`, and further presses send no request
- **AND** a failed create or replace shows the translated message of the error code as an alert in the panel, the buttons are enabled again, focus stays on the pressed button and the old link, if any, is still shown
- **AND** a failed turn off shows the translated message as an alert in the open dialog, the dialog stays open and "Turn off link" and "Keep link" are enabled again
- **AND** a 401 in any of these goes to the session-ended flow (web-auth R6)
- **AND** after "Try again" focus stays on the same "Try again" when the load fails again, unless the teacher moved focus to another control meanwhile, which then keeps it; when the teacher has not moved focus meanwhile, it moves to the link field when a link loads and to "Create link" when there is no link

#### Scenario: web-teacher-students/R4-S11 The panel and the password-link box do not disturb each other
- **GIVEN** the panel shows a link and a student's "Password reset link" action has issued a link row
- **WHEN** the teacher uses either of them, then closes the panel
- **THEN** each keeps its own content, "Close" on the password-link row (R3-S5) still returns focus to its issuing action, and the one-time note of R3-S3 is still shown there and never in the join-link panel

#### Scenario: web-teacher-students/R4-S12 The panel fits a phone and a long Russian text
- **GIVEN** `/teacher/students` at 360 CSS pixels, in `en` and in `ru`, with the panel open and a link shown
- **WHEN** the page is measured
- **THEN** the header buttons wrap under the title without overlap, the panel is as wide as the page minus `--space-group` on each side, the link field scrolls inside itself, the buttons wrap onto more lines and keep their full labels, and the document has no horizontal scrolling

#### Scenario: web-teacher-students/R4-S13 The header button is disabled while a request runs
- **GIVEN** the panel is open and a request of the panel is held, in separate runs for the load, "Create link", "Replace link" and "Turn off link"
- **WHEN** the request runs and the teacher tries to press "Join link"
- **THEN** "Join link" is disabled, the panel stays open with its busy button, and no second request (no GET while a POST runs) is sent
- **AND** when the answer arrives it is shown in the panel and "Join link" is enabled again

#### Scenario: web-teacher-students/R4-S14 The focused link field shows the start of the link
- **GIVEN** a link longer than its field, on desktop and phone widths, in one run with the panel open and no link, and in a second run after a failed load
- **WHEN** the teacher presses "Create link", or "Try again" and the link loads with focus not moved meanwhile
- **THEN** the link field has focus with a caret, and no selected text, at position 0
- **AND** the field is not scrolled sideways, so the link is read from its first character

#### Scenario: web-teacher-students/R4-S15 One status element holds the panel's messages
- **GIVEN** the panel is opened and the load is held
- **WHEN** the link loads as none, then the teacher presses "Create link", then "Replace link", then turns the link off
- **THEN** one empty status element is in the panel's box while it loads
- **AND** the same element, in the same box, then holds the "created", the "replaced" and the "off" message in turn, through the changes from no link to a link and back
- **AND** focus is as in R4-S3, R4-S7 and R4-S9

#### Scenario: web-teacher-students/R4-S16 A message after an error alert uses the same status element
- **GIVEN** the panel shows the error alert of a failed "Create link" in one run, and of a failed "Replace link" in a second run
- **WHEN** the teacher presses "Create link" again and it succeeds, or in the second run turns the link off
- **THEN** the alert is gone and the "created" or "off" message is in the status element that was in the panel's box before the press
- **AND** while the alert was shown, that status element was empty

#### Scenario: web-teacher-students/R4-S17 After a failed copy the link is selected and read from its start
- **GIVEN** the panel shows a link longer than its field and the browser refuses clipboard access
- **WHEN** the teacher presses "Copy"
- **THEN** the field has focus with the whole link selected, from its first to its last character
- **AND** the field is not scrolled sideways, so the start of the link is visible

#### Scenario: web-teacher-students/R4-S18 The panel keeps one height from loading to no link
- **GIVEN** `/teacher/students` with a student in the list, at 1280 and at 360 CSS pixels, in `en` and in `ru`, and the answer to the load of the link held
- **WHEN** the teacher presses "Join link", the load fails, the teacher presses "Try again" with the answer held, and the retry then answers with no link
- **THEN** the panel has the same height while loading, on the load error, during the retry and with no link
- **AND** this holds at every opening until a create, replace or turn off
- **AND** the students table below the panel is at the same place in all four states
- **AND** on the load error "Try again" can be pressed

#### Scenario: web-teacher-students/R4-S19 A retried load leaves focus where the teacher moved it
- **GIVEN** the load of the link failed and the answer to the retried load is held, answering with a link in one run and with no link in a second
- **WHEN** the teacher presses "Try again", moves focus to "Add student" in the page header while the request runs, and the answer then arrives
- **THEN** focus stays on "Add student"
- **AND** the panel shows the link in the first run and "Create link" in the second
