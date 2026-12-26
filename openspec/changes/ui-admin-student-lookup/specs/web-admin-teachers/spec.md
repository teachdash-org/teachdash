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
- **GIVEN** the lookup fails, in separate runs, with 403 `CSRF_INVALID`, 500 `INTERNAL_ERROR`, a network failure, a 200 that is not JSON and a 200 that lacks a usable id, name, email or time zone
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
- **AND** on success the error goes, the row shows the teacher or "No teacher", and focus moves to "Send password link", or to the email field when there is no such button, unless the admin moved it elsewhere

#### Scenario: web-admin-teachers/R10-S5 A failed retry
- **GIVEN** the teacher error is shown
- **WHEN** the admin presses "Try again" and it fails again
- **THEN** the error and "Try again" stay and focus is on "Try again", unless the admin moved it elsewhere

#### Scenario: web-admin-teachers/R10-S6 A late teacher answer of an older lookup
- **GIVEN** the teachers request of the first student is held
- **WHEN** the admin looks up a second student, whose teacher request answers, and then the first one is answered, with a teacher in one run and a failure in another
- **THEN** the second student's Teacher row is unchanged and no error appears

### Requirement: R11 Password link for a found student

An active found student SHALL have "Send password link", which SHALL call `POST /api/admin/users/{id}/reset-link` and show the link (R3) or the mailed-link notice (R8, without "Wrong address?") under the result. It is the page's one box. The student's box SHALL also be removed by a new lookup submit and by leaving the page. A deactivated student SHALL have no button. Failures SHALL be shown in the section.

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

#### Scenario: web-admin-teachers/R11-S3 A mailed answer shows the notice without "Wrong address?"
- **GIVEN** the reset-link request is answered 202 `{mailedTo: "ivan@example.com"}`, in `en` and in a second run in `ru`
- **WHEN** the admin presses "Send password link"
- **THEN** the notice of R8-S1 for that address stands under the result with "Send again" and "Close" only, and no "Wrong address?", link field or "Copy"
- **AND** the page's notice region announces it once (R8-S10), and "Close" removes it, clears that region and returns focus to "Send password link"

#### Scenario: web-admin-teachers/R11-S4 While the link request runs
- **GIVEN** the reset-link request is held
- **WHEN** the admin presses "Send password link" twice, then presses Enter in the email field
- **THEN** one reset-link request and no lookup is sent
- **AND** the button is disabled with `aria-busy="true"` and reads "Creating link…" («Создание ссылки…») at an unchanged width with no spinner, and "Find" is disabled
- **AND** when the request ends both are enabled again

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
- **AND** on 202 one notice stays with "The link was sent again." and focus on "Send again"; on 201 the R3 box replaces it
- **AND** while a request of "Send password link" runs with a notice shown, "Send again" is disabled

#### Scenario: web-admin-teachers/R11-S8 A deactivated account answers the button
- **GIVEN** the shown status is "Active" and the reset-link request is answered 409 `TARGET_ACCOUNT_DEACTIVATED`, in `en` and in a second run in `ru`
- **WHEN** the admin presses "Send password link"
- **THEN** an alert where the button stood reads "This account is deactivated, so a password link cannot be sent. Find the student again to see the current status." («Эта учётная запись деактивирована, поэтому ссылку отправить нельзя. Найдите ученика снова, чтобы увидеть актуальный статус.»)
- **AND** the status reads "Deactivated", the button is gone and focus is on the email field, unless the admin moved it elsewhere

#### Scenario: web-admin-teachers/R11-S9 A deactivated account answers Send again
- **GIVEN** the student's notice is shown and the resend request is answered 409 `TARGET_ACCOUNT_DEACTIVATED`
- **WHEN** the admin presses "Send again"
- **THEN** the alert of R11-S8 is shown inside the notice with no "Try again", "Send again" is removed and focus is on "Close"
- **AND** the status reads "Deactivated" and "Send password link" is gone
- **AND** pressing "Close" removes the notice and focus goes to "Add teacher" (R3-S7)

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
- **AND** the student's earlier box is removed, and no part of the body appears on the page, in the console or in storage
- **AND** in a run where the shown box is a teacher's, it stays

#### Scenario: web-admin-teachers/R11-S13 Send again answers with a link that cannot be shown
- **GIVEN** the student's notice is shown and the resend is answered 2xx with no usable link or `mailedTo`
- **WHEN** the admin presses "Send again"
- **THEN** the text of R11-S12 is shown inside the notice with "Try again", and "Send again" and "Close" stay (R8-S14)

#### Scenario: web-admin-teachers/R11-S14 A late answer of a resend
- **GIVEN** the student's resend is held, and the admin, in separate runs, presses "Close" or gets a teacher's link, which replaces the notice
- **WHEN** the held request answers 202, 409, a failure or 201 with a link
- **THEN** the student's notice does not come back, no message or alert is shown, what is shown now stays and focus does not move

#### Scenario: web-admin-teachers/R11-S15 An admin sends a real student a link
- **GIVEN** the real stack in `response` mode with a student of a teacher
- **WHEN** the admin looks the student up by email and presses "Send password link"
- **THEN** the teacher's name is shown and the issued-link box holds a set-password link

#### Scenario: web-admin-teachers/R11-S16 The box, the notice and the errors fit a phone
- **GIVEN** the 360 CSS px phone project, in `en` and in `ru`, under a result with a 200-character email: the link box, the notice with that address, the button busy, and the alert of R11-S8 and of R11-S12
- **WHEN** the page is measured
- **THEN** there is no horizontal scroll, no text is cut and no button touches the box edge, a banner or another button
