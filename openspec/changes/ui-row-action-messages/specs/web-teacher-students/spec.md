# Spec Delta

## MODIFIED Requirements

### Requirement: R3 Password link

Rows SHALL have a quiet "Password reset link" action, named for the student, requesting a link once; with `hasPassword` `false`: "Send invite again" (R3-S9). A link SHALL show once, as text in a row after its student, with Copy, Close, a note; one link or notice (R6); Close SHALL focus its issuer or "Add student". A link error SHALL show in its row, else above. Its next link press, "Remove", "Change email", saved address, an add or resend's link clears it; above, any link press (R3-S17, R3-S18).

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
- **AND** where another scenario says "Password reset link" for a student without a password, it means "Send invite again", and Tab counts add "Change email"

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

#### Scenario: web-teacher-students/R3-S15 A refused link request's alert stands in the student's row
- **GIVEN** "Anna Smith" and "Boris Ivanov" listed, and her link request is answered, in separate runs, 403, 409 `TARGET_ACCOUNT_DEACTIVATED`, 409 `LINK_CONFLICT`, 422 `EMAIL_NOT_DELIVERABLE`, 429, 500 and a network failure, in `en` and `ru`
- **WHEN** the teacher presses Anna's row action
- **THEN** exactly one alert with the translated message is shown in the full-span row directly after her row
- **AND** no alert is shown above the list

#### Scenario: web-teacher-students/R3-S16 The pressed button does not move when its alert appears
- **GIVEN** the running app at 1280 CSS px and, in a further run, at 360 CSS px, with three students, the link request of the second failing with 500, first with no alert shown before and then while the first row already shows one
- **WHEN** the teacher presses the second row's link button and the failure arrives
- **THEN** the alert appears below the second row, and the pressed button is within 1 CSS px of where it was on screen before the press
- **AND** the first row's alert stays where it was
- **AND** the same holds for "Send invite again" of a student without a password

#### Scenario: web-teacher-students/R3-S17 Another row's alert stays
- **GIVEN** Anna's row shows the alert of a failed link request
- **WHEN** the teacher presses Boris's link button, in separate runs answered with a link, a notice and a failure
- **THEN** Anna's alert stays in her row, while the request runs and after it ends
- **AND** after a failure each of the two rows shows its own alert
- **AND** pressing Anna's link button then removes her alert and leaves Boris's
- **AND** "Remove", "Change email", a saved address in "Wrong address?" and adding one or several students remove the alerts of all rows, as before (R5-S12, R8-S16, R10-S11)
- **AND** "Close" of a link box or notice and the list's "Try again" keep every alert

#### Scenario: web-teacher-students/R3-S18 An alert without its row stands above the list
- **GIVEN** Anna's link request is answered, in separate runs, 404 `NOT_FOUND`, and 409 `TARGET_ACCOUNT_DEACTIVATED` with a reload that no longer lists her
- **WHEN** the answer and the reload arrive
- **THEN** the alert is shown above the list
- **AND** a 404 alert is above the list at once, also while her row is still shown and when the reload fails
- **AND** pressing another row's link button removes it
- **AND** in a further run where a reload drops two rows that show alerts, only the latest of the two is shown above the list; the older one stands in its row if that row is listed again, and a press that removes the latest does not bring the older one above the list

#### Scenario: web-teacher-students/R3-S19 The alert stands above the row's link box or notice
- **GIVEN** Anna's link box is shown after her row, and in a second run her notice (R6)
- **WHEN** her link button is pressed and fails with 500
- **THEN** the follow row after her row holds the alert first and the box or notice below it, both kept in that order for reading and Tab
- **AND** the box or notice is unchanged, and no second follow row is added

#### Scenario: web-teacher-students/R3-S20 Focus after a refused link request
- **GIVEN** a row action fails, in separate runs, with 403, 409, 422, 429, 500, a network failure and 404, and with 409 `TARGET_ACCOUNT_DEACTIVATED` and 500 whose reload no longer lists the student
- **WHEN** the answer arrives, with focus lost while the button was disabled
- **THEN** focus is on the pressed button while the row stays, and on "Add student" once a reload has dropped the row, after any of these failures, when focus was lost or still on the pressed button
- **AND** focus never ends on `<body>`, and in a 404 run where the reload fails and the row stays it is on the pressed button
- **AND** in a further run where the teacher moved focus to another control while the request ran, that control keeps it

#### Scenario: web-teacher-students/R3-S21 A row alert fits a phone
- **GIVEN** the 360 CSS px phone project, in `en` and in `ru`, a student with a long name and no password whose row shows the deactivated-account alert, and in a second run an alert above her link box
- **WHEN** the page is measured
- **THEN** there is no horizontal scroll, the alert wraps and no text is cut
- **AND** the alert touches no button or box

#### Scenario: web-teacher-students/R3-S22 Send again keeps the row's alert
- **GIVEN** Anna's row shows the alert of a failed link request above her mailed-link notice (R3-S19), with no message above the list
- **WHEN** the teacher presses the notice's "Send again", and in further runs its "Try again", answered 202, 429 and 500
- **THEN** the alert stays in her row, while the request runs and after it ends, so the pressed button does not move
- **AND** in a run answered 201 `{link}`, the link box replaces the notice and the alert is gone
- **AND** in a run with a 404 alert above the list, the press removes that alert

### Requirement: R5 Remove a student

Each student row SHALL also have a quiet "Remove" action, after "Password reset link", whose accessible name includes the student's name. It SHALL open a confirmation dialog that says what is deleted. Only a confirmed removal SHALL send `DELETE /api/teacher/students/{id}`, then drop the row and the student's link box, report the result and keep keyboard focus on the page. A 404 SHALL count as already removed; any other failure except a 401 (web-auth R6) SHALL stay in the dialog.

#### Scenario: web-teacher-students/R5-S1 The row action names the student
- **GIVEN** "Anna Smith" (with a password) and "Boris Ivanov" (without one) in the list
- **WHEN** `/teacher/students` is rendered in English and in Russian
- **THEN** each row has, after "Password reset link", a button with the `trash` icon (decorative) and the visible text "Remove" (Russian «Удалить из списка»), in the same quiet look as "Password reset link"
- **AND** the accessible names are "Remove: Anna Smith" and "Remove: Boris Ivanov" (Russian «Удалить из списка: Anna Smith»)

#### Scenario: web-teacher-students/R5-S2 The dialog says what is deleted and keeping is the safe choice
- **GIVEN** "Anna Smith" in the list, in English and, in a second run, in Russian
- **WHEN** the teacher presses her "Remove"
- **THEN** a modal dialog opens with the title "Remove Anna Smith?" (Russian «Удалить из списка: Anna Smith?») and no request is sent
- **AND** its text is "The student is removed from your list. Their course assignments, lesson access and answers, with their answer files, are deleted. If the student joins you again, none of the deleted data comes back. The student's account is not deleted."
- **AND** in Russian it is «Ученик будет удалён из вашего списка. Его прикрепления к курсам, доступ к урокам и ответы вместе с файлами ответов будут удалены. Если ученик снова присоединится к вам, ничего из удалённого не вернётся. Учётная запись ученика не удаляется.»
- **AND** the footer has "Keep student" («Оставить ученика») first, with the focus, and then the danger button "Remove student" («Удалить из списка»), the only danger button

#### Scenario: web-teacher-students/R5-S3 Cancelling sends nothing
- **GIVEN** the dialog for "Anna Smith" is open
- **WHEN** the teacher presses "Keep student", in a second run Escape, and in a third run the dialog's "Close"
- **THEN** the dialog closes, no `DELETE` is sent, her row stays and focus is on her "Remove"

#### Scenario: web-teacher-students/R5-S4 Confirming removes the student
- **GIVEN** "Anna Smith" and "Boris Ivanov" are listed, the dialog for "Anna Smith" is open, `DELETE` answers 204 and the next list request is held
- **WHEN** the teacher presses "Remove student"
- **THEN** exactly one `DELETE /api/teacher/students/{id}` with her id is sent, the dialog closes and, before the list answers, her row is gone and the count is 1
- **AND** a success message says "Anna Smith is removed from your students." (Russian «Ученик удалён из списка: Anna Smith.»)
- **AND** the list is requested again

#### Scenario: web-teacher-students/R5-S5 Focus after a removal
- **GIVEN** the students "Anna Smith", "Boris Ivanov" and "Carol White", in this order, and `DELETE` answers 204
- **WHEN** the teacher removes "Boris Ivanov", then "Carol White" (now the last row), then "Anna Smith" (the only student)
- **THEN** after the first removal focus is on the "Remove" of "Carol White" (the next row as displayed), after the second on the "Remove" of "Anna Smith" (the previous row, there being no next one)
- **AND** after the third the count is 0, the "no students yet" message is shown under the success message, there is no table and focus is on "Add student"
- **AND** in a second run "Zoe Young", just added and therefore shown first although the backend lists her last, is removed: focus is on the "Remove" of the row shown second, "Anna Smith"
- **AND** focus is never left on the page body

#### Scenario: web-teacher-students/R5-S6 The list fails to reload after a removal
- **GIVEN** `DELETE` answers 204 and the list request after it fails
- **WHEN** the teacher confirms the removal of "Anna Smith"
- **THEN** her row stays gone and the success message is shown together with the "The students could not be loaded." alert and "Try again"
- **AND** pressing "Try again" with a working list shows the list without the alert

#### Scenario: web-teacher-students/R5-S7 Only the removed student's link box closes
- **GIVEN** a password link for "Anna Smith" is shown; in a second run it is a link for a student just added, shown with the "Just added" badge; in a third run it is a link for "Boris Ivanov"
- **WHEN** the teacher removes "Anna Smith" (in the second run, the added student)
- **THEN** in the first two runs the link box is gone, also above the table, and in the third run the link of "Boris Ivanov" stays after his row

#### Scenario: web-teacher-students/R5-S8 The student was already removed
- **GIVEN** the dialog for "Anna Smith" is open with her link box shown behind it, and `DELETE` answers 404 `NOT_FOUND`
- **WHEN** the teacher presses "Remove student"
- **THEN** the dialog closes, her row and link box are gone, focus moves as in R5-S5 and the list is requested again
- **AND** an alert on the page says "This student is no longer in your list. The list has been updated." (Russian «Этого ученика больше нет в списке. Список обновлён.») and no success message is shown

#### Scenario: web-teacher-students/R5-S9 A failure stays in the dialog and can be retried
- **GIVEN** the dialog for "Anna Smith" is open and `DELETE` fails: without reaching the backend, in a second run with 500, in a third with 403 `CSRF_INVALID`
- **WHEN** the teacher presses "Remove student"
- **THEN** the dialog stays open with the translated message of the failure as an alert inside it, focus is on "Remove student", all its buttons are enabled and her row stays
- **AND** pressing "Remove student" again sends one more `DELETE`: a 204 ends as R5-S4, and a 404 (the first request had removed her) as R5-S8
- **AND** in a fourth run, where the first `DELETE` answers 401, instead the login page is shown with the translated "your session has ended" message and no error is shown in the dialog

#### Scenario: web-teacher-students/R5-S10 The request is sent once and the dialog stays while it runs
- **GIVEN** the dialog is open, in English and in Russian, and the answer to `DELETE` is held
- **WHEN** the teacher presses "Remove student", then presses it again and presses Escape twice
- **THEN** the button shows its busy label "Removing…" (Russian «Удаление…») with `aria-busy="true"` and is disabled, "Keep student" and "Close" are disabled, the dialog stays open and only one `DELETE` was sent

#### Scenario: web-teacher-students/R5-S11 Remove is disabled while a link request runs
- **GIVEN** the answer to a "Password reset link" request is held
- **WHEN** the teacher tries to press any row's "Remove"
- **THEN** every "Remove" is disabled, none shows a busy label and no dialog opens
- **AND** after the answer every "Remove" is enabled again

#### Scenario: web-teacher-students/R5-S12 Old messages are cleared
- **GIVEN** a removal message, or the alert of a link request refused with 404 `NOT_FOUND`, is shown above the list
- **WHEN** the teacher, in separate runs, presses a "Remove", presses a "Password reset link", or adds a student
- **THEN** the old message is gone

#### Scenario: web-teacher-students/R5-S13 Removal fits a phone screen
- **GIVEN** a student with a name of more than 100 characters including one unbroken word of 40, a 40-character email and the time zone "America/Argentina/ComodRivadavia"
- **WHEN** `/teacher/students` is shown 360 CSS px wide in English and Russian, and that student's "Remove" is pressed
- **THEN** neither the page nor the dialog has horizontal scroll, both row actions and the "Dictionary" link are visible with icon and word, and the dialog's title and both buttons can be reached, scrolling inside the dialog if needed

### Requirement: R6 Mailed-link notice

An answer with `mailedTo` and no usable link, to "Add student" or "Password reset link", SHALL show a notice in the place of the R3 link box: the link is on its way to the address and works once within 7 days, with "Send again", "Wrong address?" (R8) and "Close". Send again SHALL repeat the reset link and keep one notice, its failures inside it. Close SHALL restore focus as R3. A usable link SHALL win over `mailedTo`. 429 and 422 `EMAIL_NOT_DELIVERABLE` SHALL show their translated message.

#### Scenario: web-teacher-students/R6-S1 The notice says where the link went
- **GIVEN** a mail-mode answer `{mailedTo: "anna@example.com"}` to "Add student" and to a row's "Password reset link" (R6-S2, R6-S3), in `en` and in a second run in `ru`
- **WHEN** the notice is shown
- **THEN** it reads "A link is on its way to anna@example.com. It works once within 7 days and replaces any earlier link."; in `ru` «Ссылка отправляется на anna@example.com. Она действует один раз в течение 7 дней и заменяет любую предыдущую ссылку.», with a non-breaking space in «в течение 7 дней»
- **AND** it has the buttons "Send again" («Отправить ещё раз»), "Wrong address?" («Неверный адрес?», R8) and "Close" («Закрыть») in this order, all secondary and none primary, and no link text, no link field, no "Copy" and no note of R3-S3
- **AND** it is a box of the same look and width as the R3 link box, and its text comes from the translation resources

#### Scenario: web-teacher-students/R6-S2 The notice after Add student
- **GIVEN** `POST /api/teacher/students` is answered 201 `{id, mailedTo: "anna@example.com"}` and the list that follows holds the new student
- **WHEN** the teacher submits the "Add student" dialog
- **THEN** the dialog closes, the new student is the first row with the "Just added" badge and the notice is shown in a full-span row immediately after that row, with the "Just added" badge kept (R2-S10)
- **AND** focus is on the "Add student" button and the notice takes no focus
- **AND** Tab from "Add student" reaches the new student's "Password reset link", then its "Remove", then "Send again", then "Wrong address?", then "Close"
- **AND** while the list reload is still running the notice is shown above the list and moves into the row when the list answers (R6-S18)

#### Scenario: web-teacher-students/R6-S3 The notice after Password reset link
- **GIVEN** the list holds "Anna Smith", "Boris Ivanov" and "Carol White", and `POST /api/teacher/students/{id}/reset-link` is answered 202 `{mailedTo: "boris@example.com"}`
- **WHEN** the teacher presses the row action of "Boris Ivanov"
- **THEN** exactly one request is sent and the notice is shown in a full-span row immediately after his row, without a "Just added" badge
- **AND** while the request runs his button shows its busy label (`students.resetLink.busy`) with `aria-busy="true"` and every row action is disabled, as in R3-S2
- **AND** after the notice appears focus is still on his "Password reset link" button, and Tab reaches his "Remove", then "Send again", then "Wrong address?", then "Close"
- **AND** while any row action runs, the "Send again" and "Wrong address?" of a notice shown for another student (Anna) are natively disabled and become enabled when the request ends, and "Add student" and "Join link" stay enabled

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
- **THEN** the translated error of that code is shown as an alert inside the notice, below the buttons, with no "Try again" button, and "Send again" and "Wrong address?" are removed (R6-S25), so only "Close" remains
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
- **GIVEN** the notice for "Anna Smith" is shown after her row, in a second run it is the notice of a student just added, and in a third run the notice is for "Boris Ivanov"
- **WHEN** the teacher removes "Anna Smith" (in the second run, the added student) and confirms
- **THEN** in the first two runs the notice is gone and its announcement is cleared, and in the third run the notice of "Boris Ivanov" stays after his row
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
- **AND** with neither, the generic error is shown as before: in the dialog for "Add student" (R2-S8) and as the alert in the student's row for a row action (R3-S15), and no notice appears
- **AND** a usable link and a usable `mailedTo` are non-empty strings; in further runs the link or `mailedTo` is an empty string, a number, `null` or an object, and counts as absent, so with `mailedTo` usable and no usable link the notice is shown and with neither the generic error is shown

#### Scenario: web-teacher-students/R6-S23 Rate limit on the first action
- **GIVEN** `POST /api/teacher/students` is answered 429 `RATE_LIMITED`, and in a second run the reset-link request of a row action is
- **WHEN** the teacher submits the dialog, and presses the row action
- **THEN** the dialog stays open with the entered values and an alert banner "Too many requests. Try again in a few minutes." above its buttons, and in the second run the same message is shown as an alert in the student's row (R3-S15), the list is not hidden and no notice is shown
- **AND** the message is the translated `errors.RATE_LIMITED` in `en` and in `ru`

#### Scenario: web-teacher-students/R6-S24 An address that cannot receive mail
- **GIVEN** `POST /api/teacher/students`, the reset-link request of a row action and the resend request of a notice are answered, in separate runs, 422 `EMAIL_NOT_DELIVERABLE`
- **WHEN** the teacher submits the dialog, presses the row action, and presses "Send again"
- **THEN** the dialog stays open with the entered values and an alert banner above its buttons, the row action shows the alert in the student's row, and the resend shows the alert inside the notice with "Try again"
- **AND** the text in each is "A link cannot be sent to this email address. Check that the address is correct." and in `ru` «На этот адрес электронной почты нельзя отправить ссылку. Проверьте, что адрес указан верно.»
- **AND** the key `errors.EMAIL_NOT_DELIVERABLE` exists in `en.json` and `ru.json`

#### Scenario: web-teacher-students/R6-S25 The notice offers "Wrong address?"
- **GIVEN** the notice for "Anna Smith" is shown with her student id, after "Add student" and after a "Password reset link" press, in `en` and in a second run in `ru`
- **WHEN** the teacher presses Tab through the notice and presses "Wrong address?"
- **THEN** Tab reaches "Send again", then "Wrong address?", then "Close", and pressing it opens the dialog of R8-S1 for her and her current address, with no request sent
- **AND** the button is a native button and takes no key handler of its own
- **AND** it is removed with "Send again" in the final error of R6-S13, so there only "Close" remains, and it stays after a resend failure that is not final (R6-S11, R6-S12, R6-S15)

#### Scenario: web-teacher-students/R6-S26 The notice and the dialog do not run requests together
- **GIVEN** the notice for "Anna Smith" is shown, and in a second run its dialog (R8-S1) is open
- **WHEN** a request of the page runs (a resend or any row action, the guard is page-wide, R6-S9), and in the second run the dialog's save request runs
- **THEN** while the first runs "Wrong address?" is natively disabled with no loading state, and is enabled again when the request ends
- **AND** while the dialog's request runs "Send again" is natively disabled and keeps its label, and "Wrong address?" is not pressable because the dialog is modal
- **AND** no answer of the page can arrive while the dialog is open, so the opener is never removed by a late answer (R6-S16)
- **AND** after the first run ends focus is on the pressed control, unless the teacher moved focus to another control, which keeps it

#### Scenario: web-teacher-students/R6-S27 The notice with three buttons fits a phone
- **GIVEN** the 360 CSS px phone project, in `en` and in `ru`, the notice shown with an email of 200 characters, idle and with "Wrong address?" natively disabled while a resend runs
- **WHEN** the page is measured
- **THEN** there is no horizontal scroll, the three buttons wrap onto a second line when they do not fit, and no button touches another or the box edge
- **AND** no label is shortened or cut

#### Scenario: web-teacher-students/R6-S28 Try again waits for another request
- **GIVEN** Anna's notice shows a resend error with "Try again"
- **WHEN** the link request of Boris's row is held
- **THEN** "Try again" is natively disabled, has no busy state, and pressing it sends nothing
- **AND** when that request fails, "Try again" is enabled again
- **AND** during its own retry it stays `aria-disabled="true"`, not natively disabled, with focus on it (R6-S12)
