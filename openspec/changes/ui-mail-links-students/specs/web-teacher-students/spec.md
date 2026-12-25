## MODIFIED Requirements

### Requirement: R2 Add a student

"Add student" SHALL open a modal dialog with name, email, time zone (the browser's zone preselected) and a required native language select, empty at first, with a hint. Nothing SHALL be sent until a language is chosen. On success the dialog SHALL close, the new student SHALL be first with a "Just added" badge and the link (R3) or notice (R6) SHALL be shown. On failure it SHALL stay open with the values; 409 `EMAIL_TAKEN`, `ALREADY_ENROLLED` and `STUDENT_EXISTS` each show their own banner.

#### Scenario: web-teacher-students/R2-S1 The teacher adds a student
- **GIVEN** a logged-in teacher on `/teacher/students`
- **WHEN** the teacher presses "Add student", enters a name, a new email, a time zone and a native language, and submits
- **THEN** `POST /api/teacher/students` carries name, email, `timeZone` and `nativeLanguage` (for example "de" for "German"), the dialog closes and the new student is the first row with a "Just added" badge beside the name
- **AND** the set-password link is shown in a full-span row immediately after that student
- **AND** focus is on the "Add student" button, and Tab from there reaches the new student's "Password reset link" button, then its "Remove" button, then the link box's field and then its Copy

#### Scenario: web-teacher-students/R2-S2 The dialog's starting state
- **GIVEN** the browser's time zone is "Europe/Moscow" and the backend lists the languages "de", "en" and "ru"
- **WHEN** the teacher opens the "Add student" dialog
- **THEN** the fields are Name, Email, Time zone and Native language in that order, the time zone select shows "Europe/Moscow" and offers "UTC", and the language select has no language selected and offers exactly "German", "English" and "Russian"
- **AND** the hint is shown under the language select and is part of its accessible description
- **AND** the Name and Email inputs have no `autocomplete` attribute and keyboard focus is on Name

#### Scenario: web-teacher-students/R2-S3 No language, no request
- **GIVEN** the dialog with a name, an email and a time zone filled in and no language chosen
- **WHEN** the teacher submits
- **THEN** no request is sent, the translated `languages.required` message is shown at the language select, the hint stays in the select's `aria-describedby` next to the error, and focus is on the select

#### Scenario: web-teacher-students/R2-S4 The language list does not load
- **GIVEN** loading the languages fails with a server error, and then succeeds
- **WHEN** the teacher opens the dialog, fills in the other fields and submits, and then presses "Try again"
- **THEN** a translated error with a "Try again" button is shown and no request is sent on submit, and after "Try again" the error is gone, the other values stay and the select offers the languages

#### Scenario: web-teacher-students/R2-S5 The backend rejects fields
- **GIVEN** the backend answers the add request with 400 `VALIDATION_FAILED` and `errors` `[{field: "nativeLanguage", code: "INVALID_FORMAT"}, {field: "email", code: "INVALID_FORMAT"}]`
- **WHEN** the teacher submits
- **THEN** the dialog stays open with the translated message under each named field, the entered values stay and focus is on the topmost invalid field

#### Scenario: web-teacher-students/R2-S6 Enrolment conflicts
- **GIVEN** the backend answers the add request, in separate runs, with 409 `EMAIL_TAKEN`, 409 `ALREADY_ENROLLED` and 409 `STUDENT_EXISTS`
- **WHEN** the teacher submits
- **THEN** the dialog stays open with an alert banner holding the translated message of that code, the entered values stay and focus is on the Name field, the first field (the refocus after the disabled submit button lost focus, `useRefocusAfterError` given the Name input's ref)
- **AND** the `ALREADY_ENROLLED` message says the student is already in the teacher's list, the `STUDENT_EXISTS` message says the email already belongs to a student with a password or another teacher and that they cannot be added here, and neither mentions a join link

#### Scenario: web-teacher-students/R2-S7 The form is not sent twice
- **GIVEN** an add request is in progress
- **WHEN** the teacher presses the submit button again (found by its busy label, `students.create.submitting`, web-client R29)
- **THEN** no second request is sent, the submit button and "Cancel" are disabled, the submit button has `aria-busy="true"` and Escape does not close the dialog

#### Scenario: web-teacher-students/R2-S8 Network failure on add
- **GIVEN** the add request fails without reaching the backend
- **WHEN** the teacher submits
- **THEN** the dialog stays open with the translated generic error, the entered values stay and the submit button works again

#### Scenario: web-teacher-students/R2-S9 Cancelling the dialog
- **GIVEN** the teacher opened the dialog and typed a name
- **WHEN** the teacher presses "Cancel", or presses Escape
- **THEN** the dialog closes, no request is sent and focus returns to "Add student"
- **AND** opening the dialog again shows an empty form

#### Scenario: web-teacher-students/R2-S10 The new student stays first until a reload
- **GIVEN** the backend returns the list sorted by name, with the new student "Zoe Young" last
- **WHEN** the teacher adds "Zoe Young"
- **THEN** "Zoe Young" is the first row with a neutral "Just added" badge (decorative check icon, Russian «Только что добавлен») in the name cell
- **AND** after the page is reloaded the list is in the backend's order without the badge

#### Scenario: web-teacher-students/R2-S11 An existing student without a teacher is assigned
- **GIVEN** the backend answers the add request with 201 and a link for an existing account whose stored name differs from the entered one, and the refreshed list holds the stored name
- **WHEN** the teacher submits
- **THEN** the dialog closes, the row with the stored name is shown first with the "Just added" badge and the link row, and no other message is shown

### Requirement: R3 Password link

Each student row SHALL have a quiet "Password reset link" action, for students with or without a password, whose accessible name includes the student's name and which requests a link once. A link, from this action or from adding a student, SHALL be shown once as plain text in a full-span row after its student, with Copy, Close and a role-neutral note. Only one link or notice (R6) SHALL be shown; Close SHALL restore focus to the issuing action or "Add student".

#### Scenario: web-teacher-students/R3-S1 The row action names the student
- **GIVEN** students "Anna Smith" and "Boris Ivanov" in the list
- **WHEN** `/teacher/students` is rendered in English and in Russian
- **THEN** each row has a button with the `link` icon and the visible text "Password reset link" (Russian «Ссылка для сброса пароля»), with the accessible names "Password reset link: Anna Smith" and "Password reset link: Boris Ivanov", and the same label for students with and without a password

#### Scenario: web-teacher-students/R3-S2 Issuing a link for an existing student
- **GIVEN** the backend answers `POST /api/teacher/students/{id}/reset-link` with 201 and a link
- **WHEN** the teacher presses the row action of "Anna Smith"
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

## ADDED Requirements

### Requirement: R6 Mailed-link notice

An answer with `mailedTo` and no usable link, to "Add student" or "Password reset link", SHALL show a notice in the place of the R3 link box: the link is on its way to the address and works once within 7 days, with "Send again" and "Close". Send again SHALL repeat the reset-link request and keep one notice; its failures SHALL show inside it. Close SHALL restore focus as R3. A usable link SHALL win over `mailedTo`. 429 and 422 `EMAIL_NOT_DELIVERABLE` SHALL show their translated message.

#### Scenario: web-teacher-students/R6-S1 The notice says where the link went
- **GIVEN** a mail-mode answer `{mailedTo: "anna@example.com"}` to "Add student" and to a row's "Password reset link" (R6-S2, R6-S3), in `en` and in a second run in `ru`
- **WHEN** the notice is shown
- **THEN** it reads "A link is on its way to anna@example.com. It works once within 7 days and replaces any earlier link."; in `ru` «Ссылка отправляется на anna@example.com. Она действует один раз в течение 7 дней и заменяет любую предыдущую ссылку.», with a non-breaking space in «в течение 7 дней»
- **AND** it has the buttons "Send again" («Отправить ещё раз») and "Close" («Закрыть»), both secondary and neither primary, and no link text, no link field, no "Copy" and no note of R3-S3
- **AND** it is a box of the same look and width as the R3 link box, and its text comes from the translation resources

#### Scenario: web-teacher-students/R6-S2 The notice after Add student
- **GIVEN** `POST /api/teacher/students` is answered 201 `{id, mailedTo: "anna@example.com"}` and the list that follows holds the new student
- **WHEN** the teacher submits the "Add student" dialog
- **THEN** the dialog closes, the new student is the first row with the "Just added" badge and the notice is shown in a full-span row immediately after that row, with the "Just added" badge kept (R2-S10)
- **AND** focus is on the "Add student" button and the notice takes no focus
- **AND** Tab from "Add student" reaches the new student's "Password reset link", then its "Remove", then "Send again", then "Close"
- **AND** while the list reload is still running the notice is shown above the list and moves into the row when the list answers (R6-S18)

#### Scenario: web-teacher-students/R6-S3 The notice after Password reset link
- **GIVEN** the list holds "Anna Smith", "Boris Ivanov" and "Carol White", and `POST /api/teacher/students/{id}/reset-link` is answered 202 `{mailedTo: "boris@example.com"}`
- **WHEN** the teacher presses the row action of "Boris Ivanov"
- **THEN** exactly one request is sent and the notice is shown in a full-span row immediately after his row, without a "Just added" badge
- **AND** while the request runs his button shows its busy label (`students.resetLink.busy`) with `aria-busy="true"` and every row action is disabled, as in R3-S2
- **AND** after the notice appears focus is still on his "Password reset link" button, and Tab reaches his "Remove", then "Send again", then "Close"
- **AND** while any row action runs, the "Send again" of a notice shown for another student (Anna) is natively disabled and becomes enabled when the request ends, and "Add student" and "Join link" stay enabled

#### Scenario: web-teacher-students/R6-S4 Closing the notice of a row action
- **GIVEN** the notice of a "Password reset link" press is shown and its row action is still available
- **WHEN** the teacher presses "Close"
- **THEN** the notice is gone and focus returns to the issuing "Password reset link" button
- **AND** when the issuing action is absent or disabled, focus goes to "Add student"
- **AND** the address and the text of the notice are on the page nowhere else and in neither `localStorage` nor `sessionStorage`, and the announcement of R6-S20 is cleared

#### Scenario: web-teacher-students/R6-S5 Closing the notice of Add student
- **GIVEN** the notice of an added student is shown
- **WHEN** the teacher presses "Close"
- **THEN** the notice is gone, the new student's row stays with its "Just added" badge and focus goes to "Add student"
- **AND** the address and the text of the notice are on the page nowhere else and in neither `localStorage` nor `sessionStorage`

#### Scenario: web-teacher-students/R6-S6 A new notice or link replaces the old one
- **GIVEN** the notice for "Anna Smith" is shown after her row
- **WHEN** the teacher presses the row action of "Boris Ivanov" and gets a notice, and in a second run gets a link
- **THEN** the notice or link for "Boris Ivanov" is shown after his row and nothing is left after "Anna Smith"
- **AND** only one box (notice or link) is on the page at any time
- **AND** a notice for the same student answered by her own row action is shown once, in the same place

#### Scenario: web-teacher-students/R6-S7 A notice replaces a link box
- **GIVEN** the link box of "Anna Smith" is shown after her row, and the row action of "Boris Ivanov" is answered 202 `{mailedTo}`
- **WHEN** the teacher presses it
- **THEN** the link box is gone, the notice for "Boris Ivanov" is shown after his row, and focus stays on the pressed "Password reset link" button
- **AND** the copy status of the old link box is not carried over

#### Scenario: web-teacher-students/R6-S8 A link box replaces a notice
- **GIVEN** the notice for "Anna Smith" is shown after her row, and the row action of "Boris Ivanov" is answered with a link, and in a second run her own row action is answered with a link
- **WHEN** the teacher presses that row action
- **THEN** the notice is gone and the R3 link box is shown after the pressed student's row, with its note, Copy and Close
- **AND** focus stays on the pressed "Password reset link" button, and the announcement of R6-S20 is cleared

#### Scenario: web-teacher-students/R6-S9 Send again repeats the reset-link request
- **GIVEN** the notice for "Anna Smith" is shown and the reset-link request is held
- **WHEN** the teacher presses "Send again", then presses it again
- **THEN** exactly one reset-link request for her is sent, the same call as her row action (R3), and no other endpoint
- **AND** while it runs "Send again" is natively disabled, has `aria-busy="true"` and reads "Sending…" («Отправка…»), its width does not change, it shows no spinner, "Close" stays enabled, and every row action, her "Password reset link" and every "Remove" included, is disabled and keeps its own label
- **AND** her "Password reset link" does not show its busy label, and the list's own `aria-busy` while it reloads is not affected
- **AND** after the answer the list loads again, as after any link press

#### Scenario: web-teacher-students/R6-S10 A successful resend keeps one notice and says so
- **GIVEN** the notice for "Anna Smith" is shown with focus on "Send again"
- **WHEN** the request is answered 202 `{mailedTo}`, and then, in a second press, again
- **THEN** one notice is shown, the same element, with the status "The link was sent again." («Ссылка отправлена ещё раз.») below the buttons, shown and announced again after the second press (the text is cleared and set again)
- **AND** "Send again" is enabled again and has focus, unless the teacher moved focus to another control while the request ran, which then keeps it
- **AND** an error banner from an earlier failure is gone

#### Scenario: web-teacher-students/R6-S11 A rate-limited resend
- **GIVEN** the notice is shown and the backend answers the resend request 429 `RATE_LIMITED`
- **WHEN** the teacher presses "Send again"
- **THEN** the translated rate-limit message ("Too many requests. Try again in a few minutes.") is shown as an alert inside the notice, below the buttons, with no "Try again" button, and the page's alert place above the list stays empty
- **AND** "Send again" and "Close" are enabled and focus is on "Send again"
- **AND** the notice is still shown, and pressing "Send again" again sends a new request and clears the alert

#### Scenario: web-teacher-students/R6-S12 Another resend error has Try again
- **GIVEN** the notice is shown and the resend request fails with 500 `INTERNAL_ERROR`, and in a second run with a network failure
- **WHEN** the teacher presses "Send again"
- **THEN** a translated error banner (an alert) with a "Try again" button is shown inside the notice, below the buttons, the notice stays and the page's alert place above the list stays empty
- **AND** pressing "Try again" repeats the resend; while it runs the button is `aria-disabled="true"`, not natively disabled, keeps focus and ignores presses
- **AND** after a successful retry the banner and "Try again" are gone, the success status of R6-S10 is shown and focus is on "Send again"

#### Scenario: web-teacher-students/R6-S13 A resend to a removed or deactivated student offers no retry
- **GIVEN** the notice for "Anna Smith" is shown and the resend request is answered 404 `NOT_FOUND`, and in a second run 409 `TARGET_ACCOUNT_DEACTIVATED`
- **WHEN** the teacher presses "Send again"
- **THEN** the translated error of that code is shown as an alert inside the notice, below the buttons, with no "Try again" button, and "Send again" is removed, so only "Close" remains
- **AND** the list loads again, and focus is on "Close"
- **AND** when the reload no longer lists the student (and likewise when another session removed her and the reload of R6-S9 drops her row), the notice with its final error stays, above the list, with "Close" only, and focus stays on "Close"

#### Scenario: web-teacher-students/R6-S14 A resend answered with a link
- **GIVEN** the notice for "Anna Smith" is shown and the resend request is answered 201 `{link}` with a usable link
- **WHEN** the teacher presses "Send again"
- **THEN** the notice is replaced by the R3 link box for her (the link wins, R6-S22), with no "sent again" line
- **AND** the link field takes focus once, when the box first appears, if focus was in the notice or on `<body>` when the answer arrived, and when the teacher had moved focus to another control meanwhile, that control keeps it
- **AND** the announcement of R6-S20 is cleared

#### Scenario: web-teacher-students/R6-S15 A resend answer of another shape
- **GIVEN** the notice for "Anna Smith" is shown and the resend request is answered 202 with neither a usable link nor a usable `mailedTo`, and in a second run with a body that is not JSON
- **WHEN** the teacher presses "Send again"
- **THEN** the translated generic error is shown as an alert inside the notice with "Try again", and "Send again" and "Close" stay
- **AND** the page's alert place above the list stays empty

#### Scenario: web-teacher-students/R6-S16 A resend answered after the notice is gone is ignored
- **GIVEN** the teacher pressed "Send again" for Anna and the request is held, then in separate runs pressed "Close" (still enabled), or added a student whose answer brought a link or a notice of its own that replaced hers (the row actions are disabled meanwhile, R6-S9)
- **WHEN** the held request answers 202, in further runs 429, a failure, or 201 with a link
- **THEN** Anna's notice does not come back, no message and no alert is shown, nothing replaces what is shown now, and focus stays where it was
- **AND** after "Close" focus is on "Add student" (the issuer is disabled while the resend runs), and after the late answer it still is
- **AND** the list still loads again

#### Scenario: web-teacher-students/R6-S17 Removing the student closes the notice
- **GIVEN** the notice for "Anna Smith" is shown after her row, in a second run above the table, in a third run it is the notice of a student just added, and in a fourth run the notice is for "Boris Ivanov"
- **WHEN** the teacher removes "Anna Smith" (in the third run, the added student) and confirms
- **THEN** in the first three runs the notice is gone, also above the table, and its announcement is cleared, and in the fourth run the notice of "Boris Ivanov" stays after his row
- **AND** focus follows R5-S5 and never rests on `<body>`

#### Scenario: web-teacher-students/R6-S18 The notice stays when the list fails to reload
- **GIVEN** the add request succeeds with `{id, mailedTo}`, loading the list again fails, "Send again" is pressed and its request is held, and in further runs the notice shows an error with "Try again" or the "sent again" line, with focus on "Send again"
- **WHEN** loading the list again fails, and then the teacher presses the list's "Try again" and the list loads
- **THEN** the notice is shown above the list with the student's name still known, together with the list's error and its "Try again" (as R3-S8), and after the successful retry it moves into the new student's row
- **AND** the busy state, the error, the "sent again" line and focus on "Send again" are kept, the notice is not remounted, and the answer of the held request lands in the notice

#### Scenario: web-teacher-students/R6-S19 The join-link panel and the notice do not disturb each other
- **GIVEN** the join-link panel shows a link (R4) and the notice of a "Password reset link" press is shown
- **WHEN** the teacher uses either of them, then closes the panel, and in another run presses "Close" of the notice
- **THEN** each keeps its own content, "Close" of the notice returns focus to its issuing action (R6-S4) and not to "Join link", and the one-time note of R3-S3 is shown nowhere in the notice or the panel
- **AND** closing the panel does not close the notice

#### Scenario: web-teacher-students/R6-S20 The notice is announced once
- **GIVEN** the page has loaded, and a status region for the notice exists at page level, rendered with the page and outside the notice, before any notice is shown
- **WHEN** a mail-mode answer shows the notice
- **THEN** that region gains "A link is on its way to anna@example.com." («Ссылка отправляется на anna@example.com.»), once, and the visible sentence of the notice is not a live region
- **AND** the removal message of R5, a failed list load and the page's alert place do not clear or repeat it
- **AND** pressing "Close" clears the region's text, and a second notice with the same text (the same row action pressed again) is announced again, because the text is cleared and set again

#### Scenario: web-teacher-students/R6-S21 The notice fits a phone
- **GIVEN** the 360 CSS px phone project, in `en` and in `ru`, the notice shown with an email of 200 characters, then in the states of Send again busy, sent again, 429, a generic error with "Try again" and the final error of R6-S13
- **WHEN** the page is measured
- **THEN** there is no horizontal scroll, the box fits the row's width, the email wraps and no text is cut
- **AND** the buttons and the banners do not touch the box edge or each other, and wrap onto a second line when the label is long

#### Scenario: web-teacher-students/R6-S22 A link wins over mailedTo, and neither is still an error
- **GIVEN** an answer to "Add student" or a row action with both a usable link and `mailedTo`, and in a second run an answer with neither
- **WHEN** the teacher acts
- **THEN** with both, the link is shown as R3 and no notice appears
- **AND** with neither, the generic error is shown as before: in the dialog for "Add student" (R2-S8) and as the page alert for a row action (R3-S7), and no notice appears
- **AND** a usable link and a usable `mailedTo` are non-empty strings; in further runs the link or `mailedTo` is an empty string, a number, `null` or an object, and counts as absent, so with `mailedTo` usable and no usable link the notice is shown and with neither the generic error is shown

#### Scenario: web-teacher-students/R6-S23 Rate limit on the first action
- **GIVEN** `POST /api/teacher/students` is answered 429 `RATE_LIMITED`, and in a second run the reset-link request of a row action is
- **WHEN** the teacher submits the dialog, and presses the row action
- **THEN** the dialog stays open with the entered values and an alert banner "Too many requests. Try again in a few minutes." above its buttons, and in the second run the same message is shown as an alert above the list (R3-S7 place), the list is not hidden and no notice is shown
- **AND** the message is the translated `errors.RATE_LIMITED` in `en` and in `ru`

#### Scenario: web-teacher-students/R6-S24 An address that cannot receive mail
- **GIVEN** `POST /api/teacher/students`, the reset-link request of a row action and the resend request of a notice are answered, in separate runs, 422 `EMAIL_NOT_DELIVERABLE`
- **WHEN** the teacher submits the dialog, presses the row action, and presses "Send again"
- **THEN** the dialog stays open with the entered values and an alert banner above its buttons, the row action shows the alert above the list, and the resend shows the alert inside the notice with "Try again"
- **AND** the text in each is "A link cannot be sent to this email address. Check that the address is correct." and in `ru` «На этот адрес электронной почты нельзя отправить ссылку. Проверьте, что адрес указан верно.»
- **AND** the key `errors.EMAIL_NOT_DELIVERABLE` exists in `en.json` and `ru.json`
