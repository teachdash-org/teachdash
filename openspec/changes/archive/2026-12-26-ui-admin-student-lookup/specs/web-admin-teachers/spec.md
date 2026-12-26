# Spec Delta

## ADDED Requirements

### Requirement: R9 Find a student by email

The admin page SHALL show a "Find a student" section between the page's title and the teacher list. A submitted email SHALL be looked up with `POST /api/admin/students/lookup`, and the section SHALL show the student's name, email, time zone, status and native language, or that no student has the address. The email and the result SHALL NOT go into the URL, history state or storage.

#### Scenario: web-admin-teachers/R9-S1 The section stands above the list, idle
- **GIVEN** an admin whose teacher list has teachers, in `en` and in a second run in `ru`
- **WHEN** `/admin` is opened
- **THEN** after the page's title and before the list's search field there is a heading of level 2 "Find a student" («Найти ученика»), a labelled field "Student's email" («Адрес электронной почты ученика») and a secondary button "Find" («Найти»)
- **AND** the field is an email field with spellcheck, autocapitalize and autocorrect off and no autocomplete token, and the form does not use browser validation
- **AND** there is still one level 1 heading, "Add teacher" stays the only primary button, and no lookup request is sent

#### Scenario: web-admin-teachers/R9-S2 A found student is shown
- **GIVEN** the lookup answers 200 with "Ivan Petrov", `ivan@example.com`, `Europe/Moscow`, `active: true` and `nativeLanguage: "ru"`, in `en` and in a second run in `ru`
- **WHEN** the admin types the address and presses "Find", and in a further run presses Enter in the field
- **THEN** exactly one `POST /api/admin/students/lookup` with `{"email": "ivan@example.com"}` is sent
- **AND** under a level 3 heading "Ivan Petrov" the labelled values are the email, the status "Active" with the success tone and the right icon, the time zone and the language "Russian" («Русский»), and a Teacher row (R10)
- **AND** the labels and the status come from the translation resources, and the section's status region says "Student found: Ivan Petrov" («Найден ученик: Ivan Petrov») once

#### Scenario: web-admin-teachers/R9-S3 A native language that is absent or has no name
- **GIVEN** the found student has no `nativeLanguage`, in a second run `null`, in a third the code "sv", which the translation resources do not name
- **WHEN** the result is shown
- **THEN** in the first and second runs there is no native language label and no empty value
- **AND** in the third run the native language reads "sv"

#### Scenario: web-admin-teachers/R9-S4 A deactivated student's status
- **GIVEN** the lookup answers with `active: false`
- **WHEN** the result is shown
- **THEN** the status reads "Deactivated" with the neutral tone and the ban icon, the icon hidden from assistive technology
- **AND** the other details and the Teacher row are shown as for an active student

#### Scenario: web-admin-teachers/R9-S5 A blank email sends nothing
- **GIVEN** the field is empty, and in a second run holds only spaces, with an earlier result shown in a third
- **WHEN** the admin presses "Find"
- **THEN** no request is sent and "Fill this in." («Заполните это поле.») shows below the field, which is marked invalid, described by the message and focused
- **AND** in the third run the earlier result is gone
- **AND** typing in the field clears the field error

#### Scenario: web-admin-teachers/R9-S6 A value the backend rejects is a field error
- **GIVEN** the lookup answers 400 `VALIDATION_FAILED` with the code `INVALID_FORMAT`, in a second run `TOO_LONG`, at `email`
- **WHEN** the admin submits
- **THEN** the message of that code shows below the field, from the translation resources, the field keeps the value and has focus, and no banner and no result are shown

#### Scenario: web-admin-teachers/R9-S7 No student with this email
- **GIVEN** the lookup answers 404 `NOT_FOUND`, in `en` and in a second run in `ru`
- **WHEN** the admin submits, and then submits the same value again
- **THEN** below the field row the text "No student with this email." («Ученика с таким адресом электронной почты нет.») is shown, not as a field error or an alert, the value stays and no result is shown
- **AND** the section's status region says the text once per submit, because it is cleared before each request

#### Scenario: web-admin-teachers/R9-S8 Any other lookup failure is a banner
- **GIVEN** the lookup fails, in separate runs, with 403 `CSRF_INVALID`, 500 `INTERNAL_ERROR`, a network failure, a 200 that is not JSON and a 200 that lacks a usable id, name, email or time zone, or a boolean `active`
- **WHEN** the admin presses "Find"
- **THEN** a translated danger banner (an alert) shows below the field row, "Something went wrong. Please try again." for the network failure and the malformed answers, with no result and no field error
- **AND** the value stays, and pressing "Find" again removes the banner and sends the request again

#### Scenario: web-admin-teachers/R9-S9 The session ended
- **GIVEN** the lookup answers 401 `UNAUTHENTICATED`
- **WHEN** the admin submits
- **THEN** the usual session-ended flow runs (R1-S5) and no result or lookup banner is shown

#### Scenario: web-admin-teachers/R9-S10 While a lookup runs
- **GIVEN** a result with its teacher and the student's link box is shown, and the next lookup is held
- **WHEN** the admin submits another address, and presses "Find" and Enter again
- **THEN** the earlier result, teacher, errors and box are gone at once, and exactly one request is sent for the new address
- **AND** "Find" is disabled with `aria-busy="true"`, reads "Finding…" («Поиск…») at an unchanged width with no spinner, and the field is read-only

#### Scenario: web-admin-teachers/R9-S11 Focus after a lookup
- **GIVEN** lookups that end found, not found and in a failure, each sent by Enter in the field and by pressing "Find"
- **WHEN** the answer arrives
- **THEN** focus is on the control that started the request, the field or "Find", never on `<body>`, and no focus moves to the result
- **AND** in a further run where the admin moved focus to another control while the request ran, that control keeps it

#### Scenario: web-admin-teachers/R9-S12 The address stays on the page only
- **GIVEN** a result is shown
- **WHEN** the admin follows the teacher's name and then goes Back
- **THEN** the URL, the history state, `localStorage` and `sessionStorage` never held the email or the student's details
- **AND** after Back the section is idle with an empty field, and no lookup request is sent

#### Scenario: web-admin-teachers/R9-S13 The lookup leaves the list alone
- **GIVEN** `/admin?q=an&page=2` with a row-action error shown above the list
- **WHEN** the admin looks a student up, found in one run and not found in another
- **THEN** no teacher-list request is sent, the URL, the search field, the pager and the rows are unchanged and the row-action error stays
- **AND** the section stands first, then a teacher's box shown above the list and the row-action alert, then the list's search and pager

#### Scenario: web-admin-teachers/R9-S14 The result fits a phone
- **GIVEN** the 360 CSS px phone project, in `en` and in `ru`, a result with an email of 200 characters, a long name and the zone `America/Argentina/ComodRivadavia`, then a field error and the not-found text
- **WHEN** the page is measured
- **THEN** there is no horizontal scroll, the email, name and zone wrap, no text is cut and no button touches a field or a box

### Requirement: R10 The found student's teacher

For a found student the page SHALL request `GET /api/admin/students/{id}/teachers` and show in the result's Teacher row the teacher's name, linked to the teacher's page (R7), or "No teacher". A failure SHALL be reported in that row with "Try again", which repeats only this request and keeps the details and the link button usable. An answer for an earlier lookup SHALL be ignored.

#### Scenario: web-admin-teachers/R10-S1 The teacher is named and linked
- **GIVEN** the lookup found an active student and the teachers request, held, then answers with one teacher "Anna Smith"
- **WHEN** the result is shown and the answer arrives
- **THEN** one request is sent for the student's id, the Teacher row reads "Loading…" («Загрузка…») while the other details and "Send password link" are already shown and usable
- **AND** then the row holds the link "Anna Smith" to `/admin/teachers/<encoded id>`
- **AND** pressing it opens the teacher page titled "Anna Smith" without a teachers lookup request (R7-S1), and its back target is the list's current search and page (R7-S11)

#### Scenario: web-admin-teachers/R10-S2 The student has no teacher
- **GIVEN** the teachers request answers 200 with an empty list, in `en` and in a second run in `ru`
- **WHEN** the result is shown
- **THEN** the Teacher row reads "No teacher" («Учителя нет») with no link and no error

#### Scenario: web-admin-teachers/R10-S3 The teacher request fails
- **GIVEN** the teachers request fails, in separate runs, with 500, 404 `NOT_FOUND`, a network failure and a 200 that is not a list of teachers
- **WHEN** the result is shown
- **THEN** the Teacher row shows an alert "The teacher could not be loaded." («Не удалось загрузить учителя.») with a secondary "Try again", and never "No teacher"
- **AND** the other details stay and "Send password link" works

#### Scenario: web-admin-teachers/R10-S4 Try again repeats only the teacher request
- **GIVEN** the teacher error is shown and the retry is held
- **WHEN** the admin presses "Try again" twice and it answers with a teacher, in a second run with an empty list
- **THEN** exactly one teachers request is sent and no lookup request, and while it runs the button keeps its label and focus and is `aria-disabled="true"`, not natively disabled
- **AND** on success the error goes, the row shows the teacher or "No teacher", and focus moves to "Send password link", or to the email field when that button is absent or disabled, unless the admin moved it elsewhere

#### Scenario: web-admin-teachers/R10-S5 A failed retry
- **GIVEN** the teacher error is shown
- **WHEN** the admin presses "Try again" and it fails again
- **THEN** the error and "Try again" stay and focus is on "Try again", unless the admin moved it elsewhere

#### Scenario: web-admin-teachers/R10-S6 A late teacher answer of an older lookup
- **GIVEN** the teachers request of the first student is held
- **WHEN** the admin looks up a second student, whose teacher request answers, and then the first one is answered, with a teacher in one run and a failure in another
- **THEN** the second student's Teacher row is unchanged and no error appears

### Requirement: R11 Password link for a found student

An active student found SHALL have "Send password link", which SHALL call `POST /api/admin/users/{id}/reset-link` and show the link (R3) or mailed-link notice (R8, without "Wrong address?") under the result, as the page's one box. A new lookup submit, leaving the page or a 409 deactivated answer to the button SHALL also remove that box. "Close" SHALL focus the button, or the email field if it is absent or disabled. A deactivated student SHALL have no button. Failures SHALL show in the section.

#### Scenario: web-admin-teachers/R11-S1 The button is for an active student
- **GIVEN** a found active student, in a second run a deactivated one, in `en` and in `ru`
- **WHEN** the result is shown
- **THEN** the active student has a secondary button "Send password link" («Отправить ссылку для сброса пароля»), with "Add teacher" still the only primary button outside a link box
- **AND** the deactivated student has no link button

#### Scenario: web-admin-teachers/R11-S2 A link answer shows the issued-link box
- **GIVEN** the reset-link request is answered 201 `{link}`
- **WHEN** the admin presses "Send password link", and later presses "Close"
- **THEN** one request is sent for the student's id and the R3 box, labelled for the student's name, with the note, "Copy" and "Close", stands in the section under the result, and no teacher row or place above the list holds a box
- **AND** focus is on "Send password link" after the answer, unless the admin moved it elsewhere, and after "Close" the box is gone and focus is on that button
- **AND** no teacher-list request is sent
- **AND** in a further run with a row-action error shown above the list, sending the link keeps it and "Close" of the student's box clears it, while the "No set-password link was received" alert (R2-S24) stays through both

#### Scenario: web-admin-teachers/R11-S3 A mailed answer shows the notice without "Wrong address?"
- **GIVEN** the reset-link request is answered 202 `{mailedTo: "ivan@example.com"}`, in `en` and in a second run in `ru`
- **WHEN** the admin presses "Send password link"
- **THEN** the notice of R8-S1 for that address stands under the result with "Send again" and "Close" only, and no "Wrong address?", link field or "Copy"
- **AND** focus is on "Send password link" after the answer, unless the admin moved it elsewhere
- **AND** the page's notice region announces it once (R8-S10), and "Close" removes it, clears that region and returns focus to "Send password link"

#### Scenario: web-admin-teachers/R11-S4 While the link request runs
- **GIVEN** the reset-link request is held
- **WHEN** the admin presses "Send password link" twice, then presses Enter in the email field
- **THEN** one reset-link request and no lookup is sent
- **AND** the button is disabled with `aria-busy="true"` and reads "Creating password link…" («Создание ссылки для сброса…») at an unchanged width with no spinner, and "Find" is disabled
- **AND** when the request ends both are enabled again
- **AND** in a further run with an earlier box of the student shown, pressing its "Close" while the request is held removes it and moves focus to the email field

#### Scenario: web-admin-teachers/R11-S5 One box for the whole page
- **GIVEN** a teacher's link box is shown, and in a second run a teacher's notice
- **WHEN** the admin looks a student up, sends the student's link, and then presses a teacher row's link button
- **THEN** the lookup keeps the teacher's box, the student's link or notice closes it, and the teacher's new link or notice then closes the student's: only one box is ever on the page
- **AND** the student's result stays shown

#### Scenario: web-admin-teachers/R11-S6 What removes the student's box
- **GIVEN** the student's box is shown
- **WHEN** in separate runs the admin submits a new address (found, not found, failing) or a blank field, leaves `/admin` and returns, changes the list's search or page, or deactivates a teacher
- **THEN** a submit removes the box at once and it does not come back, and after leaving and returning it is gone
- **AND** the list's search, pager and a teacher's deactivation keep it

#### Scenario: web-admin-teachers/R11-S7 Send again for a student
- **GIVEN** the student's notice is shown and the resend request is held
- **WHEN** the admin presses "Send again" twice and it answers 202, and in a second run 201 `{link}`
- **THEN** one reset-link request is sent for the student; meanwhile "Send again" is busy and reads "Sending…", and "Send password link" and "Find" are disabled
- **AND** on 202 one notice stays with "The link was sent again." and focus on "Send again"; on 201 the R3 box replaces it, with focus on its link field unless the admin moved it elsewhere
- **AND** while a request of "Send password link" runs with a notice shown, "Send again" is disabled
- **AND** in a further run, pressing "Close" while the resend is held removes the notice and moves focus to the email field

#### Scenario: web-admin-teachers/R11-S8 A deactivated account answers the button
- **GIVEN** the shown status is "Active" and the reset-link request is answered 409 `TARGET_ACCOUNT_DEACTIVATED`, in `en` and in a second run in `ru`, and in separate runs no box, the student's earlier link box, the student's earlier notice or a teacher's box is shown
- **WHEN** the admin presses "Send password link"
- **THEN** an alert where the button stood reads "This account is deactivated, so a password link cannot be sent." («Эта учётная запись деактивирована, поэтому ссылку отправить нельзя.»)
- **AND** the status reads "Deactivated", the button is gone and focus is on the email field, unless the admin moved it elsewhere
- **AND** the student's earlier box or notice is removed, and a teacher's box stays

#### Scenario: web-admin-teachers/R11-S9 A deactivated account answers Send again
- **GIVEN** the student's notice is shown and the resend request is answered 409 `TARGET_ACCOUNT_DEACTIVATED`
- **WHEN** the admin presses "Send again"
- **THEN** the alert of R11-S8 is shown inside the notice with no "Try again", "Send again" is removed and focus is on "Close"
- **AND** the status reads "Deactivated" and "Send password link" is gone
- **AND** pressing "Close" removes the notice and focus goes to the email field

#### Scenario: web-admin-teachers/R11-S10 Other failures of the button
- **GIVEN** an earlier box of the student is shown and the next reset-link request fails, in separate runs, with 409 `LINK_CONFLICT`, 429 `RATE_LIMITED`, 422 `EMAIL_NOT_DELIVERABLE`, 404 `NOT_FOUND`, 403 `CSRF_INVALID`, 500 and a network failure
- **WHEN** the admin presses "Send password link"
- **THEN** one alert below the button shows the translated message of that code, "Something went wrong. Please try again." for the network failure, and the result and the earlier box stay
- **AND** focus is on the button, unless the admin moved it elsewhere, and pressing it again removes the alert and sends a new request

#### Scenario: web-admin-teachers/R11-S11 Failures of Send again
- **GIVEN** the student's notice is shown and the resend fails, in separate runs, with 429, `LINK_CONFLICT`, 422, 404, 500 and a network failure
- **WHEN** the admin presses "Send again"
- **THEN** the translated message is shown inside the notice and the notice stays with "Send again" and "Close"
- **AND** for 429 there is no "Try again" (R8-S6); for the others "Try again" repeats the resend (R8-S7)

#### Scenario: web-admin-teachers/R11-S12 A link that cannot be shown
- **GIVEN** an earlier box of the student is shown and the reset-link request is answered 2xx with no usable link or `mailedTo`, or a body that is not JSON
- **WHEN** the admin presses "Send password link", in `en` and in a second run in `ru`
- **THEN** one alert below the button reads "Ivan Petrov: a link was created, but it could not be shown. Earlier links no longer work. To create a new one, use “Send password link”." («Ivan Petrov: ссылка создана, но показать её не удалось. Прежние ссылки больше не работают. Чтобы создать новую, нажмите «Отправить ссылку для сброса пароля».»)
- **AND** focus is on "Send password link", unless the admin moved it elsewhere
- **AND** the student's earlier box is removed, and no part of the body appears on the page, in the console or in storage
- **AND** in a run where the shown box is a teacher's, it stays

#### Scenario: web-admin-teachers/R11-S13 Send again answers with a link that cannot be shown
- **GIVEN** the student's notice is shown and the resend is answered 2xx with no usable link or `mailedTo`
- **WHEN** the admin presses "Send again"
- **THEN** the text of R11-S12 is shown inside the notice with "Try again", and "Send again" and "Close" stay (R8-S14)

#### Scenario: web-admin-teachers/R11-S14 A late answer of a resend
- **GIVEN** the student's resend is held, and the admin, in separate runs, presses "Close" or gets a teacher's link, which replaces the notice
- **WHEN** the held request answers 202, 409, a failure or 201 with a link
- **THEN** the student's notice does not come back, no message or alert is shown, what is shown now and the shown status stay and focus does not move

#### Scenario: web-admin-teachers/R11-S15 An admin sends a real student a link
- **GIVEN** the real stack in `response` mode with a student of a teacher
- **WHEN** the admin looks the student up by email and presses "Send password link"
- **THEN** the teacher's name is shown and the issued-link box holds a set-password link

#### Scenario: web-admin-teachers/R11-S16 The box, the notice and the errors fit a phone
- **GIVEN** the 360 CSS px phone project, in `en` and in `ru`, under a result with a 200-character email: the link box, the notice with that address, the button busy, and the alert of R11-S8 and of R11-S12
- **WHEN** the page is measured
- **THEN** there is no horizontal scroll, no text is cut and no button touches the box edge, a banner or another button

#### Scenario: web-admin-teachers/R11-S17 A teacher's notice while a student's link request runs
- **GIVEN** a teacher's mailed-link notice with "Wrong address?" is shown and a student is found
- **WHEN** the admin presses "Send password link" and the request is held, and then it fails
- **THEN** "Wrong address?" is natively disabled while the request runs and enabled again when it ends
- **AND** in a run where a teacher row's link button brings a teacher's link or notice while the student's request is held, the student's link or notice that answers later replaces it and is the only box; focus that was inside the replaced box goes to "Send password link", never to `<body>`
- **AND** in a run where the held request is the student's "Send again" and such a teacher's notice replaces the student's, the teacher's "Wrong address?" is disabled until that request ends

## MODIFIED Requirements

### Requirement: R3 Issued link

A link SHALL be shown once in a separate full-span table row immediately after its teacher, with "Copy", "Close" and the note of R3-S1. Only one link SHALL be shown: a new one closes the old one. Only
"Close", a new link (or as in R5-S8) or its teacher's
deactivation SHALL remove it. Without the teacher's row in the view, the link SHALL be above the list. Close SHALL restore focus to the available issuing action or Add teacher.
For a found student's link, R11 sets place, removal and focus.

#### Scenario: web-admin-teachers/R3-S1 Link is shown as text with a note
- **GIVEN** the backend returned a set-password link for "Anna Smith"
- **WHEN** the link is shown
- **THEN** the full link text is shown in a labelled, selectable read-only field for "Anna Smith", no element with role `link` holds it, and the note is shown
- **AND** the note says that the link is shown only now, works once within 7 days, replaces any earlier unused link and is not to be opened in this browser
- **AND** Copy is the primary action of the issued-link group and Close is secondary

#### Scenario: web-admin-teachers/R3-S2 Copy puts the link on the clipboard
- **GIVEN** a link is shown
- **WHEN** the admin presses "Copy"
- **THEN** the clipboard holds the full link and a translated "Copied" confirmation is shown below the actions as a success status message

#### Scenario: web-admin-teachers/R3-S3 Copy fails
- **GIVEN** a link is shown and the browser refuses clipboard access
- **WHEN** the admin presses "Copy"
- **THEN** a translated neutral status message below the actions asks the admin to copy the link by hand, and the field has focus with the whole link text selected

#### Scenario: web-admin-teachers/R3-S4 Closing the link box
- **GIVEN** a link was issued from a row action and that action is still available
- **WHEN** the admin presses "Close"
- **THEN** the link is no longer on the page and keyboard focus returns to the issuing action

#### Scenario: web-admin-teachers/R3-S5 Link stays when the list fails to reload
- **GIVEN** the create request succeeds with a link and the lookup returns the teacher
- **WHEN** loading the list again fails
- **THEN** the teacher's pinned row is shown first with the rows that were on the page before, the link is in the full-span row after the pinned row, and the list's error and "Try again" are shown
- **AND** pressing "Try again" reloads the view and repeats the lookup, so the pinned row shows current data
- **AND** if the reload then succeeds and the repeated lookup fails, the pin and the badge end with no error, and focus is on the search field (the Try again rule wins over "Add teacher"), not on `<body>`

#### Scenario: web-admin-teachers/R3-S6 A new link moves to its teacher's row
- **GIVEN** a link for "Anna Smith" is shown immediately after her teacher row
- **WHEN** the admin presses the link button in the row of "Bob Brown" and gets a link
- **THEN** the link for "Bob Brown" is shown in its full-span row immediately after his teacher row
- **AND** no link box or follow row is left after "Anna Smith"
- **AND** dismissing Bob's link removes it and returns keyboard focus to Bob's issuing action

#### Scenario: web-admin-teachers/R3-S7 Closing the link when its issuing action is unavailable
- **GIVEN** a teacher's link is shown and its issuing action is absent or disabled, for example a Reactivate button replaced by the teacher's active row actions
- **WHEN** the admin presses "Close"
- **THEN** the link is removed and keyboard focus goes to Add teacher

#### Scenario: web-admin-teachers/R3-S8 A standalone link keeps its state when its teacher arrives
- **GIVEN** a just-created teacher's by-email lookup request is held (the list reload has already answered without them), so their issued link is shown above the list, with its Copy feedback visible and focus within the box
- **AND** in a separate run the admin deliberately moves focus to the available Add teacher button during the held lookup
- **WHEN** the held lookup succeeds and returns that teacher
- **THEN** the same active link appears once, in the full-span row immediately after the pinned teacher
- **AND** the Copy feedback persists, with focus restored to the equivalent control in the moved box if focus was still inside it
- **AND** in the separate run Add teacher retains focus

#### Scenario: web-admin-teachers/R3-S9 The link stays when the pin ends
- **GIVEN** a link was issued by creating "Zoe Young", whose row is pinned first with the link after it
- **WHEN** the admin changes the search or the page and the response does not hold "Zoe Young"
- **THEN** the Just added badge is gone and the same link box, with its Copy feedback, is shown above the list until "Close", a new link or her deactivation (R3-S15)
- **AND** if the response does hold "Zoe Young", the link box is in the full-span row after her row
- **AND** a link is likewise shown above the list when there is no pin because the lookup failed, found nothing or was not sent (R2)

#### Scenario: web-admin-teachers/R3-S10 Both the lookup and the reload fail
- **GIVEN** the create request succeeds with a link
- **WHEN** the lookup fails and loading the list again fails
- **THEN** the link is shown above the list with the teacher's name, together with the list's error and "Try again", and no row carries the badge
- **AND** pressing "Try again" reloads the view only, sends no lookup because no pin lasts, and the link stays above the list

#### Scenario: web-admin-teachers/R3-S11 A pending copy does not mark another person's link
- **GIVEN** a link for "Anna Smith" is shown, "Copy" was pressed and the clipboard write is still pending
- **WHEN** a link for "Bob Brown" replaces it in a new box (both pages mount one per link), and the write then succeeds or fails, in separate runs after the replacement and in the same moment as it
- **THEN** Bob's box shows neither "Copied" nor the copy-by-hand message
- **AND** the settled write selects no text in Bob's field and moves no focus into it
- **AND** in further runs where one box element is given Bob's link, it shows neither message and no text in its field is selected

#### Scenario: web-admin-teachers/R3-S12 A failed copy selects the whole link and shows its start
- **GIVEN** a link longer than its field is shown and the browser refuses clipboard access, also in a browser whose select-all of a read-only field selects nothing (iOS Safari)
- **WHEN** the admin presses "Copy"
- **THEN** the field has focus with the link selected from its first to its last character
- **AND** the field is not scrolled sideways, so the start of the link is visible

#### Scenario: web-admin-teachers/R3-S13 A moved box keeps the field at the start of the link
- **GIVEN** the standalone link of R3-S8 with focus on its link field, in one run without a "Copy", in a second run after a failed "Copy" and in a third after a successful "Copy"
- **WHEN** the held lookup succeeds and the box moves to the teacher's row
- **THEN** in the first and third runs the field of the moved box has focus with a caret at position 0 and is not scrolled sideways
- **AND** in the third run "Copied" is still shown
- **AND** in the second run the copy-by-hand message is still shown, the field of the moved box has focus with the whole link selected from its first to its last character, and it is not scrolled sideways

#### Scenario: web-admin-teachers/R3-S14 A pending copy shows its result in the moved box
- **GIVEN** the standalone link of R3-S8, where "Copy" was pressed and is still pending (the clipboard write, or the short wait of a repeated press), in `en` and in `ru`
- **WHEN** the held lookup succeeds, the box moves to the teacher's row, and the write then succeeds, in a second run fails
- **THEN** the moved box shows "Copied", in the second run the copy-by-hand message, which makes no claim that anything is selected
- **AND** after a failed write with focus inside the moved box, the field has focus with the whole link selected and its start visible
- **AND** after a failed write with focus outside the box, focus stays where it is
- **AND** in a further run where the box moves a second time before the write settles (R3-S9), the box shown above the list shows the result
- **AND** when "Close" is pressed in the moved box before the write fails, the page is told of no copy result after the close, no message appears and focus stays where "Close" put it
- **AND** when a link for another teacher replaces the moved box before the write fails, the new box shows no message, none of its text is selected and the page is told of no result
- **AND** when "Copy" is pressed again in the moved box, and the first write then fails and the newer one succeeds, only "Copied" is shown and no text is selected

#### Scenario: web-admin-teachers/R3-S15 Deactivating the teacher removes the link
- **GIVEN** the link of "Anna Smith" is shown after her row with "Copied"; in a second run it is the link of a just-created, pinned teacher; in a third run the deactivate request is held and the admin goes Back to a view without her, so the link is above the list
- **WHEN** the admin presses her "Deactivate", confirms, and the request succeeds
- **THEN** the link box is gone, with no follow row left, and it does not come back after the list reloads
- **AND** focus goes where it goes without a link box (web-client R32-S4, R2-S22)
- **AND** in control runs a failed deactivation keeps her link box, and a successful deactivation of another teacher keeps it
- **AND** a link shown without a usable id (R2-S23) belongs to no teacher and stays through a deactivation

### Requirement: R8 Mailed-link notice

An answer with `mailedTo` and no link, to a create, a reactivation without a password or a link button, SHALL show a notice in the place of the R3 link box (R8-S1), with "Send again", "Wrong address?" (R12) and "Close". Send again SHALL repeat R5's request and keep one notice, its failures inside it (R8-S6, R8-S7). Close SHALL restore focus as R3 and keep nothing of the link.
A found student's notice has no "Wrong address?"; R11 sets its place, removal and focus.

#### Scenario: web-admin-teachers/R8-S1 The notice says where the link went
- **GIVEN** a mail-mode answer `{mailedTo: "anna@example.com"}` to a create, to "Reactivate" or to a link button (R2-S26, R4-S11, R5-S9), in `en` and in a second run in `ru`
- **WHEN** the notice is shown
- **THEN** it reads "A link is on its way to anna@example.com. It works once within 7 days and replaces any earlier link."; in `ru` «Ссылка отправляется на anna@example.com. Она действует один раз в течение 7 дней и заменяет любую предыдущую ссылку.», with a non-breaking space in «в течение 7 дней»
- **AND** it has the buttons "Send again" («Отправить ещё раз»), "Wrong address?" («Неверный адрес?», R12) and "Close" («Закрыть») in this order, all secondary and none primary, and no link text, no link field, no "Copy" and no note of R3-S1; "Wrong address?" is there only when the answer has an account id (R8-S8, R8-S17), and never in a found student's notice (R11-S3)
- **AND** it is a box of the same look and width as the R3 link box, shown in the same place (R8-S2; a found student's stands under the result, R11), and its text comes from the translation resources

#### Scenario: web-admin-teachers/R8-S2 The notice takes the place of the link box
- **GIVEN** the notice for "Anna Smith" is shown in the full-span row after her row, and in a further run her row is not in the view (a search that does not list her)
- **WHEN** the row is not in the view, and in another run a link or notice for "Bob Brown" arrives
- **THEN** the notice is shown above the list, at the same width as the R3 link box, and moves into the full-span row when her row appears in the view
- **AND** Bob's link or notice closes Anna's: only one box (link or notice) is shown, and no follow row is left after her
- **AND** deactivating Anna removes her notice with no follow row, and it does not come back after the list reloads

#### Scenario: web-admin-teachers/R8-S3 Closing the notice
- **GIVEN** the notice of a link button is shown, in a second run the notice of "Reactivate", in a third the notice of a create
- **WHEN** the admin presses "Close"
- **THEN** the notice is gone, and the address and the text of the notice are on the page nowhere else and in neither `localStorage` nor `sessionStorage`
- **AND** focus goes where R3 sends it: the pressed link button, and "Add teacher" for the reactivation and the create (R3-S4, R3-S7)
- **AND** the announcement text of R8-S10 is cleared from the page's status region

#### Scenario: web-admin-teachers/R8-S4 Send again repeats the reset-link request
- **GIVEN** the notice for "Anna Smith" is shown and the reset link request is held
- **WHEN** the admin presses "Send again", then presses it again
- **THEN** exactly one reset-link request for her is sent, the same call as her link button (R5), and no other endpoint
- **AND** while it runs "Send again" is natively disabled, has `aria-busy="true"` and reads "Sending…" («Отправка…»), its width does not change, it shows no spinner, "Close" stays enabled, and her row's buttons are disabled and keep their own labels
- **AND** "Send again" has no loading state of its own beyond this; the list's own `aria-busy` while it reloads is not affected

#### Scenario: web-admin-teachers/R8-S5 A successful resend keeps one notice and says so
- **GIVEN** the notice for "Anna Smith" is shown with focus on "Send again"
- **WHEN** the request is answered 202 `{mailedTo}`, and then, in a second press, again
- **THEN** one notice is shown, the same element, with the status "The link was sent again." («Ссылка отправлена ещё раз.») below the buttons, shown and announced again after the second press (the text is cleared and set again)
- **AND** "Send again" is enabled again and has focus, unless the admin moved focus to another control while the request ran, which then keeps it
- **AND** the list loads again, as after any link press

#### Scenario: web-admin-teachers/R8-S6 A rate-limited resend
- **GIVEN** the notice is shown and the backend answers the resend request 429 `RATE_LIMITED`
- **WHEN** the admin presses "Send again"
- **THEN** the translated rate-limit message ("Too many requests. Try again in a few minutes.") is shown as an alert inside the notice, below the buttons, with no "Try again" button
- **AND** "Send again" and "Close" are enabled and focus is on "Send again"
- **AND** the notice is still shown, and pressing "Send again" again sends a new request and clears the alert

#### Scenario: web-admin-teachers/R8-S7 Another resend error has Try again
- **GIVEN** the notice is shown and the resend request fails with 500 `INTERNAL_ERROR`, and in a second run with a network failure
- **WHEN** the admin presses "Send again"
- **THEN** a translated error banner (an alert) with a "Try again" button is shown inside the notice, below the buttons, and the notice stays
- **AND** pressing "Try again" repeats the resend; while it runs the button is `aria-disabled="true"`, not natively disabled, keeps focus and ignores presses
- **AND** after a successful retry the banner and "Try again" are gone, the success status of R8-S5 is shown and focus is on "Send again"

#### Scenario: web-admin-teachers/R8-S8 A create answer with no usable id offers Close only
- **GIVEN** the create request is answered 201 `{mailedTo: "zoe@example.com"}` with `id` absent, empty or neither a string nor a number
- **WHEN** the admin submits the dialog
- **THEN** the dialog closes, the notice is shown above the list with the text of R8-S1 and the button "Close" only, no lookup request is sent and no error alert is shown
- **AND** pressing "Close" removes it and focus goes to "Add teacher"

#### Scenario: web-admin-teachers/R8-S9 A resend answered after the notice is gone is ignored
- **GIVEN** the admin pressed "Send again" for Anna and the request is held, then in separate runs pressed "Close" (still enabled) or pressed a link button of "Bob Brown" so that his link or notice replaced hers
- **WHEN** the held request answers 202, in further runs 429, a failure, or 201 with a link
- **THEN** Anna's notice does not come back, no message and no alert is shown, nothing replaces what is shown now, and focus stays where it was
- **AND** the list still loads again

#### Scenario: web-admin-teachers/R8-S10 The notice is announced once
- **GIVEN** the page has loaded, and a status region for the notice exists at page level, rendered with the page and outside the notice, before any notice is shown
- **WHEN** a mail-mode answer shows the notice
- **THEN** that region gains "A link is on its way to anna@example.com." («Ссылка отправляется на anna@example.com.»), once, and the visible sentence of the notice is not a live region
- **AND** the page's own status region and a failed list load do not clear or repeat it
- **AND** pressing "Close" clears the region's text, and a second notice with the same text (the same link button pressed again) is announced again, because the text is cleared and set again

#### Scenario: web-admin-teachers/R8-S11 The notice fits a phone
- **GIVEN** the 360 CSS px phone project, in `en` and in `ru`, the notice shown with an email of 200 characters, then in the states of Send again busy, sent again, 429 and a generic error with "Try again"
- **WHEN** the page is measured
- **THEN** there is no horizontal scroll, the box fits the row's width, the email wraps and no text is cut
- **AND** the buttons and the banners do not touch the box edge or each other, and wrap onto a second line when the label is long

#### Scenario: web-admin-teachers/R8-S12 A link wins over mailedTo, and neither is still reported
- **GIVEN** an answer to a link action with both a usable link and `mailedTo`, and in a second run an answer with neither (R2-S24, R5-S8)
- **WHEN** the admin acts
- **THEN** with both, the link is shown as R3 and no notice appears
- **AND** with neither, the no-link alert of R2-S24 or the unshowable-link alert of R5-S8 is shown as before and no notice appears
- **AND** a usable `mailedTo` is a non-empty string; in further runs `mailedTo` is an empty string, a number, `null` or an object, and counts as absent, so with no usable link the same two alerts are shown and no notice appears

#### Scenario: web-admin-teachers/R8-S13 The notice keeps its state when it moves
- **GIVEN** the notice for "Anna Smith" is shown above the list because her row is not in the view, "Send again" is pressed and its request is held, and in further runs the notice shows the error with "Try again" or the "sent again" line, with focus on "Send again"
- **WHEN** her row comes into the view (the lookup answers) so the notice moves into the full-span row, and in another run the row leaves the view so it moves above the list
- **THEN** the busy state, the error, the "sent again" line and focus on "Send again" are kept, the notice is not remounted, and the answer of the held request lands in the notice
- **AND** when the pin ends (R3-S9) the notice moves as the link box does and keeps the same state

#### Scenario: web-admin-teachers/R8-S14 A resend answer of another shape
- **GIVEN** the notice for "Anna Smith" is shown and the resend request is answered 201 `{link}` with a usable link, in a second run 202 with neither a usable link nor a usable `mailedTo`, in a third with a body that is not JSON
- **WHEN** the admin presses "Send again"
- **THEN** with a usable link the notice is replaced by the R3 link box for her (the link wins, R8-S12), with no "sent again" line
- **AND** with neither, or a malformed body, the alert text of R5-S8 is shown inside the notice with "Try again", and "Send again" and "Close" stay
- **AND** a body with a usable `mailedTo` and no link is the success of R8-S5

#### Scenario: web-admin-teachers/R8-S15 The notice follows the placement rules of the link box
- **GIVEN** a create answered 201 `{id, mailedTo}` in mail mode, with the lookup of the new teacher failing, in a second run the list reload after the create failing, in a third an email of 250 characters
- **WHEN** the notice is shown
- **THEN** it is placed as the link box is in R2-S18, R2-S20, R2-S21, R3-S5 and R3-S10 for the same failure: above the list while her row is not in the view, with the same pin, error and focus rules
- **AND** with the 250-character email the email wraps inside the box and the box does not widen the page

#### Scenario: web-admin-teachers/R8-S16 A resend to a deactivated teacher offers no retry
- **GIVEN** the notice for "Anna Smith" is shown and the resend request is answered 409 `TARGET_ACCOUNT_DEACTIVATED`
- **WHEN** the admin presses "Send again"
- **THEN** the translated error is shown as an alert inside the notice, below the buttons, with no "Try again" button, and "Send again" is removed, so only "Close" remains ("Wrong address?" is removed too, R8-S17), as R5 gives no link to a deactivated teacher
- **AND** the list loads again, shows her as deactivated, and focus is on "Close"

#### Scenario: web-admin-teachers/R8-S17 The notice offers "Wrong address?"
- **GIVEN** the notice for "Anna Smith" is shown with her account id, after a create, a "Reactivate" and a link button, in `en` and in a second run in `ru`
- **WHEN** the admin presses Tab through the notice and presses "Wrong address?"
- **THEN** Tab reaches "Send again", then "Wrong address?", then "Close", and pressing it opens the dialog of R12-S1 for her account and her current address, with no request sent
- **AND** the button is a native button and takes no key handler of its own
- **AND** it is not shown in the notice of R8-S8 (no usable id), and it is removed with "Send again" in the final error of R8-S16, so there only "Close" remains
- **AND** it is shown after a resend failure that is not final (R8-S6, R8-S7, R8-S14)

#### Scenario: web-admin-teachers/R8-S18 The notice and the dialog do not run requests together
- **GIVEN** the notice for "Anna Smith" is shown, in a second run its dialog (R12-S1) is open, and in a third a request for Bob's row is running
- **WHEN** a request for her account runs (a resend or one of her row buttons), in the second run the dialog's save request runs, and in the third the admin looks at Anna's notice
- **THEN** while the first runs "Wrong address?" is natively disabled and has no loading state, "Send again" shows "Sending…" only when it is the request that runs, and the button is enabled again when the request ends
- **AND** in the third run "Wrong address?" is natively disabled (any row request of the page disables it) and is enabled again when Bob's request ends
- **AND** while the dialog's request runs "Send again" is natively disabled and keeps its label, and "Wrong address?" is not pressable because the dialog is modal
- **AND** no answer of the page can arrive while the dialog is open, so the opener is never removed by a late answer (R8-S9)
- **AND** after the first run ends focus is on the pressed control, unless the admin moved focus to another control, which keeps it

#### Scenario: web-admin-teachers/R8-S19 The notice with three buttons fits a phone
- **GIVEN** the 360 CSS px phone project, in `en` and in `ru`, the notice shown with an email of 200 characters, idle and with "Wrong address?" natively disabled while a resend runs
- **WHEN** the page is measured
- **THEN** there is no horizontal scroll, the three buttons wrap onto a second line when they do not fit, and no button touches another or the box edge
- **AND** no label is shortened or cut
