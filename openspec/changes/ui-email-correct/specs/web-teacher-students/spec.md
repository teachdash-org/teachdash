## ADDED Requirements

### Requirement: R8 Correct the address of the mailed link

"Wrong address?" in the notice (R6) SHALL open a dialog "Change email address" with the current address, one email field holding it, "Cancel" and "Save". Save SHALL send `POST /api/teacher/students/{id}/email` with the trimmed address and be disabled while the field is empty or unchanged or the request runs (R8-S2). Success SHALL show the notice or link for the new address (R8-S4, R8-S5); errors SHALL show in the dialog with the typed value kept (R8-S6 to S10); 404 SHALL close it (R8-S11).

#### Scenario: web-teacher-students/R8-S1 The dialog opens with the current address
- **GIVEN** the notice for "Anna Smith" with the address "anna@exmple.com" is shown, in `en` and in a second run in `ru`
- **WHEN** the teacher presses "Wrong address?" (R6-S25)
- **THEN** a modal dialog titled "Change email address" («Изменение адреса электронной почты») opens, with the line "Current address: anna@exmple.com" («Текущий адрес: anna@exmple.com») above one labelled field "New email address" («Новый адрес электронной почты») holding "anna@exmple.com"
- **AND** the field is an email field with spellcheck, autocapitalize and autocorrect off, no autocomplete token and no placeholder, and the form does not use browser validation
- **AND** focus is on the field and nothing is selected (typing "x" right after the dialog opens gives "anna@exmple.comx"), "Cancel" («Отмена») comes first and "Save" («Сохранить») is the primary button after it, and "Save" is disabled
- **AND** an address of 200 characters wraps in the line and scrolls inside the field, and no request has been sent

#### Scenario: web-teacher-students/R8-S2 When Save is disabled
- **GIVEN** the dialog of R8-S1 is open
- **WHEN** the field is cleared, then holds only spaces, then holds the current address with spaces around it, then holds the current address in another case ("Anna@exmple.com"), then a new address
- **THEN** "Save" is natively disabled for the empty, the spaces-only and the trimmed-unchanged value, and enabled for the case-only change and for the new address (the comparison is trimmed and case-sensitive)
- **AND** pressing Enter in the field while "Save" is disabled sends no request

#### Scenario: web-teacher-students/R8-S3 Save sends one request and is busy
- **GIVEN** the dialog is open with " anna@example.com " typed and the request held, in two runs
- **WHEN** in run (a) the teacher presses "Save" twice, and in run (b) presses Enter in the field and then Enter again
- **THEN** in each run exactly one `POST /api/teacher/students/{id}/email` with `{"email": "anna@example.com"}` is sent, for her id, and no other endpoint
- **AND** while it runs "Save" is natively disabled, has `aria-busy="true"` and reads "Saving…" («Сохранение…»), its width does not change, "Cancel" is disabled and Escape does not close the dialog
- **AND** in run (a) focus is not on `<body>`; in run (b) the field is read-only and still focused
- **AND** "Send again" of the notice behind it is natively disabled (R6-S26)

#### Scenario: web-teacher-students/R8-S4 A mailed answer shows the notice for the new address
- **GIVEN** the dialog is open with "anna@example.com" typed and the request is answered 200 `{mailedTo: "anna@example.com"}`
- **WHEN** the teacher presses "Save"
- **THEN** the dialog closes and the old notice is replaced by the notice of R6-S1 for "anna@example.com" in the full-span row after her row (above the list while her row is not listed, R6-S18), with the old address nowhere on the page and in neither `localStorage` nor `sessionStorage`
- **AND** the page's status region says "A link is on its way to anna@example.com." once (R6-S20), and her row shows "anna@example.com" at once and after the list loads again
- **AND** focus is on "Wrong address?" of the new notice, set once when the notice appears, and never on `<body>`; this holds in a further run where the notice that opened the dialog is already gone when the answer arrives (a notice answer replacing a notice), checked by `document.activeElement`
- **AND** "Close" of the new notice restores focus to the control that issued the old notice, or to "Add student" when it is absent or disabled (R6-S4, R6-S5)

#### Scenario: web-teacher-students/R8-S5 A link answer shows the link box
- **GIVEN** the dialog is open and the request is answered 200 `{setPasswordLink: "https://example.com/set/abc"}`, and in a second run with `mailedTo` as well
- **WHEN** the teacher presses "Save"
- **THEN** the dialog closes and the R3 link box for her is shown with that link, its one-time note and "Copy", in the place of the old notice, and her row shows the new address
- **AND** the link field takes focus once, when the box first appears, also in a further run where the opener is already gone when the answer arrives, checked by `document.activeElement`; in the second run a usable link wins over `mailedTo` (R6-S22)
- **AND** the page's status region of R6-S20 is cleared

#### Scenario: web-teacher-students/R8-S6 An address that is taken is a field error
- **GIVEN** the dialog is open with "bob@example.com" typed and the request is answered 409 `EMAIL_TAKEN` with the error at `email`
- **WHEN** the teacher presses "Save"
- **THEN** the dialog stays open, the field keeps "bob@example.com" and shows "An account with this email already exists." (in `ru` the text of `errors.EMAIL_TAKEN`) below it, marked invalid and described by the message, and no banner is shown
- **AND** focus is on the field once; the old notice stays behind the dialog, and "Save" is enabled when the value differs from the current address, and no list request is sent
- **AND** typing in the field clears the field error

#### Scenario: web-teacher-students/R8-S7 A broken value or an undeliverable address is a field error
- **GIVEN** the request is answered, in separate runs, 400 with the code `REQUIRED`, `TOO_LONG`, `INVALID_FORMAT` and `INVALID_TYPE` at `email`, and 422 `EMAIL_NOT_DELIVERABLE`
- **WHEN** the teacher presses "Save"
- **THEN** the message of that code ("Fill this in.", "This value is too long.", "This value is not valid. Check it.", and for 422 "A link cannot be sent to this email address. Check that the address is correct.") shows below the field, in `en` and in `ru` from the translation resources
- **AND** the dialog stays open with the typed value, focus is on the field once, no banner is shown and no list request is sent
- **AND** a 400 with no field error (`MALFORMED_REQUEST`, `VALIDATION_FAILED`) is the banner of R8-S10

#### Scenario: web-teacher-students/R8-S8 An account that cannot change its address is a banner
- **GIVEN** the request is answered 409 `EMAIL_LOCKED` (the student has set a password), and in a second run 409 `TARGET_ACCOUNT_DEACTIVATED`
- **WHEN** the teacher presses "Save"
- **THEN** a danger banner (an alert) above the buttons reads "This account already has a password; the address cannot be changed here." («У этой учётной записи уже есть пароль; адрес здесь изменить нельзя.»), and in the second run "This account is deactivated, so its address cannot be changed." («Эта учётная запись деактивирована, поэтому изменить её адрес нельзя.»), and no field error is shown
- **AND** the dialog stays open with the typed value, "Save" and "Cancel" are enabled, and the list loads again (a final answer: something may have changed)
- **AND** focus is as in two runs: the request sent by Enter in the field, the field is focused; sent by pressing "Save", "Save" is focused, also where the browser gave the click no focus; in no run does focus end on `<body>`, and a control the teacher moved focus to meanwhile keeps it
- **AND** after Cancel the notice is unchanged, and "Send again" answers as R6-S13 does for a deactivated or removed student

#### Scenario: web-teacher-students/R8-S9 A rate-limited correction
- **GIVEN** the request is answered 429 `RATE_LIMITED` (the address throttle, and in a second run the teacher's mail budget)
- **WHEN** the teacher presses "Save"
- **THEN** a danger banner above the buttons reads "Too many requests. Try again in a few minutes." (in `ru` the text of `errors.RATE_LIMITED`) with no retry button
- **AND** the dialog stays open with the typed value, "Save" is enabled, and no list request is sent (nothing changed)
- **AND** focus is as in R8-S8: the field after Enter, "Save" after pressing it, never `<body>`

#### Scenario: web-teacher-students/R8-S10 Any other failure is a banner
- **GIVEN** the request fails, in separate runs, with 403 `FORBIDDEN`, 403 `CSRF_INVALID`, 500 `INTERNAL_ERROR`, a 400 with no field error, a network failure, and 200 with neither a usable `mailedTo` nor a usable `setPasswordLink` (empty, number, `null`, object or not JSON)
- **WHEN** the teacher presses "Save"
- **THEN** a danger banner above the buttons shows the translated message of that code, and "Something went wrong. Please try again." for the network failure and the malformed 200
- **AND** the dialog stays open with the typed value, "Save" is enabled, and focus is as in R8-S8 (both runs, never `<body>`)
- **AND** the old notice is not replaced; the list loads again after the 500, the 400, the network failure and the malformed 200, and no list request is sent after a 403 (nothing changed)
- **AND** in the network and malformed-200 runs the row shows whatever the reload returns, and the notice and the dialog still show the old address

#### Scenario: web-teacher-students/R8-S11 The student is gone
- **GIVEN** the request is answered 404 `NOT_FOUND` (another session removed her, or she is no longer this teacher's student)
- **WHEN** the teacher presses "Save"
- **THEN** the dialog and the notice close, her row leaves the list, the alert "This student is no longer in your list. The list has been updated." is shown as for a removal of a student who is already gone (R5-S8), and the list loads again
- **AND** focus follows R5-S5 (the next row's "Remove", else the previous row's, else "Add student") and never rests on `<body>`
- **AND** the typed address is on the page nowhere

#### Scenario: web-teacher-students/R8-S12 Cancel and Escape close the dialog
- **GIVEN** the dialog is open and idle, with a value typed, in separate runs for "Cancel", for Escape and for a second Escape pressed right after the first (as Chrome reports it)
- **WHEN** the teacher presses "Cancel" or Escape
- **THEN** the dialog closes, no request is sent, the notice behind it is unchanged, and the typed value is gone
- **AND** focus returns to "Wrong address?" of the notice; in a further run where that button is no longer on the page when the dialog closes, focus goes to "Add student"
- **AND** the second Escape does nothing further and focus is not lost

#### Scenario: web-teacher-students/R8-S13 The dialog fits a phone
- **GIVEN** the 360 CSS px phone project, in `en` and in `ru`, the dialog open with an address of 200 characters, with the field error of R8-S6, with the 429 banner and with the locked banner
- **WHEN** the page is measured
- **THEN** there is no horizontal scroll, the dialog keeps a margin on both sides and fits the screen width, and the address wraps in the line and scrolls inside the field
- **AND** "Cancel" and "Save" are stacked at full width, the banner sits above them, and no button touches the field, the banner or another button
- **AND** no text is cut

#### Scenario: web-teacher-students/R8-S14 The texts exist in both languages
- **GIVEN** the translation resources
- **WHEN** the dialog is shown in `en` and in `ru`
- **THEN** every string of R8-S1 to R8-S11 comes from keys that exist in `en.json` and `ru.json`, with the same set of keys in both
- **AND** the `ru` texts address the person formally, use no «пожалуйста», and keep a non-breaking space after one-letter words

## MODIFIED Requirements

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
