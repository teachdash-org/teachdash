## MODIFIED Requirements

### Requirement: R8 Mailed-link notice

An answer with `mailedTo` and no link, to a create, a reactivation without a password or a link button, SHALL show a notice in the place of the R3 link box (R8-S1): the link is on its way to the address, works once within 7 days and replaces any earlier link, with "Send again", "Wrong address?" (R12) and "Close". Send again SHALL repeat R5's request and keep one notice, its failures inside it (R8-S6, R8-S7). Close SHALL restore focus as R3 and keep nothing of the link.

#### Scenario: web-admin-teachers/R8-S1 The notice says where the link went
- **GIVEN** a mail-mode answer `{mailedTo: "anna@example.com"}` to a create, to "Reactivate" or to a link button (R2-S26, R4-S11, R5-S9), in `en` and in a second run in `ru`
- **WHEN** the notice is shown
- **THEN** it reads "A link is on its way to anna@example.com. It works once within 7 days and replaces any earlier link."; in `ru` «Ссылка отправляется на anna@example.com. Она действует один раз в течение 7 дней и заменяет любую предыдущую ссылку.», with a non-breaking space in «в течение 7 дней»
- **AND** it has the buttons "Send again" («Отправить ещё раз»), "Wrong address?" («Неверный адрес?», R12) and "Close" («Закрыть») in this order, all secondary and none primary, and no link text, no link field, no "Copy" and no note of R3-S1; "Wrong address?" is there only when the answer has an account id (R8-S8, R8-S17)
- **AND** it is a box of the same look and width as the R3 link box, shown in the same place (R8-S2), and its text comes from the translation resources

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

## ADDED Requirements

### Requirement: R12 Correct the address of the mailed link

"Wrong address?" in the notice (R8) SHALL open a dialog "Change email address" with the current address, one email field holding it, "Cancel" and "Save". Save SHALL send `POST /api/admin/teachers/{id}/email` with the trimmed address and be disabled while the field is empty or unchanged or the request runs (R12-S2). Success SHALL show the notice or link for the new address (R12-S4, R12-S5); errors SHALL show in the dialog with the typed value kept (R12-S7 to S11); 404 SHALL close it (R12-S12).

#### Scenario: web-admin-teachers/R12-S1 The dialog opens with the current address
- **GIVEN** the notice for "Anna Smith" with the address "anna@exmple.com" is shown, in `en` and in a second run in `ru`
- **WHEN** the admin presses "Wrong address?" (R8-S17)
- **THEN** a modal dialog titled "Change email address" («Изменение адреса электронной почты») opens, with the line "Current address: anna@exmple.com" («Текущий адрес: anna@exmple.com») above one labelled field "New email address" («Новый адрес электронной почты») holding "anna@exmple.com"
- **AND** the field is an email field with spellcheck, autocapitalize and autocorrect off, no autocomplete token and no placeholder, and the form does not use browser validation
- **AND** focus is on the field and nothing is selected (typing "x" right after the dialog opens gives "anna@exmple.comx"), "Cancel" («Отмена») comes first and "Save" («Сохранить») is the primary button after it, and "Save" is disabled
- **AND** an address of 200 characters wraps in the line and scrolls inside the field, and no request has been sent

#### Scenario: web-admin-teachers/R12-S2 When Save is disabled
- **GIVEN** the dialog of R12-S1 is open
- **WHEN** the field is cleared, then holds only spaces, then holds the current address with spaces around it, then holds the current address in another case ("Anna@exmple.com"), then a new address
- **THEN** "Save" is natively disabled for the empty, the spaces-only and the trimmed-unchanged value, and enabled for the case-only change and for the new address (the comparison is trimmed and case-sensitive)
- **AND** pressing Enter in the field while "Save" is disabled sends no request

#### Scenario: web-admin-teachers/R12-S3 Save sends one request and is busy
- **GIVEN** the dialog is open with " anna@example.com " typed and the request held, in two runs
- **WHEN** in run (a) the admin presses "Save" twice, and in run (b) presses Enter in the field and then Enter again
- **THEN** in each run exactly one `POST /api/admin/teachers/{id}/email` with `{"email": "anna@example.com"}` is sent, for her id, and no other endpoint
- **AND** while it runs "Save" is natively disabled, has `aria-busy="true"` and reads "Saving…" («Сохранение…»), its width does not change, "Cancel" is disabled and Escape does not close the dialog
- **AND** in run (a) focus is not on `<body>`; in run (b) the field is read-only and still focused
- **AND** "Send again" of the notice behind it is natively disabled (R8-S18)

#### Scenario: web-admin-teachers/R12-S4 A mailed answer shows the notice for the new address
- **GIVEN** the dialog is open with "anna@example.com" typed and the request is answered 200 `{mailedTo: "anna@example.com"}`
- **WHEN** the admin presses "Save"
- **THEN** the dialog closes and the old notice is replaced by the notice of R8-S1 for "anna@example.com", placed as R8-S2 places it, with the old address nowhere on the page and in neither `localStorage` nor `sessionStorage`
- **AND** the page's status region says "A link is on its way to anna@example.com." once (R8-S10), and her row shows "anna@example.com" at once and after the list loads again
- **AND** focus is on "Wrong address?" of the new notice, set once when the notice appears, and never on `<body>`; this holds in a further run where the notice that opened the dialog is already gone when the answer arrives (a notice answer replacing a notice), checked by `document.activeElement`
- **AND** "Close" of the new notice restores focus to the control that issued the old notice (R8-S3)

#### Scenario: web-admin-teachers/R12-S5 A link answer shows the link box
- **GIVEN** the dialog is open and the request is answered 200 `{setPasswordLink: "https://example.com/set/abc"}`, and in a second run with `mailedTo` as well
- **WHEN** the admin presses "Save"
- **THEN** the dialog closes and the R3 link box for her is shown with that link, its one-time note and "Copy", in the place of the old notice, and her row shows the new address
- **AND** the link field takes focus once, when the box first appears, also in a further run where the opener is already gone when the answer arrives, checked by `document.activeElement`; in the second run a usable link wins over `mailedTo` (R8-S12)
- **AND** the page's status region of R8-S10 is cleared

#### Scenario: web-admin-teachers/R12-S6 A just-created teacher stays pinned after the correction
- **GIVEN** "Anna Smith" was just created (R2-S26) with the "Just added" badge on the pinned row and her notice shown, and in a second run a search for her old address is active
- **WHEN** the correction succeeds and the list loads again
- **THEN** her row is still pinned at the top with "Just added" and the new address, because the pin follows the new address
- **AND** in the second run her row leaves the view and the notice for the new address moves above the list, with its state kept (R8-S13)

#### Scenario: web-admin-teachers/R12-S7 An address that is taken is a field error
- **GIVEN** the dialog is open with "bob@example.com" typed and the request is answered 409 `EMAIL_TAKEN` with the error at `email`
- **WHEN** the admin presses "Save"
- **THEN** the dialog stays open, the field keeps "bob@example.com" and shows "An account with this email already exists." (in `ru` the text of `errors.EMAIL_TAKEN`) below it, marked invalid and described by the message, and no banner is shown
- **AND** focus is on the field once; the old notice stays behind the dialog, and "Save" is enabled when the value differs from the current address, and no list request is sent
- **AND** typing in the field clears the field error

#### Scenario: web-admin-teachers/R12-S8 A broken value or an undeliverable address is a field error
- **GIVEN** the request is answered, in separate runs, 400 with the code `REQUIRED`, `TOO_LONG`, `INVALID_FORMAT` and `INVALID_TYPE` at `email`, and 422 `EMAIL_NOT_DELIVERABLE`
- **WHEN** the admin presses "Save"
- **THEN** the message of that code ("Fill this in.", "This value is too long.", "This value is not valid. Check it.", and for 422 "A link cannot be sent to this email address. Check that the address is correct.") shows below the field, in `en` and in `ru` from the translation resources
- **AND** the dialog stays open with the typed value, focus is on the field once, no banner is shown and no list request is sent
- **AND** a 400 with no field error (`MALFORMED_REQUEST`, `VALIDATION_FAILED`) is the banner of R12-S11

#### Scenario: web-admin-teachers/R12-S9 An account that cannot change its address is a banner
- **GIVEN** the request is answered 409 `EMAIL_LOCKED`, and in a second run 409 `TARGET_ACCOUNT_DEACTIVATED`
- **WHEN** the admin presses "Save"
- **THEN** a danger banner (an alert) above the buttons reads "This account already has a password; the address cannot be changed here." («У этой учётной записи уже есть пароль; адрес здесь изменить нельзя.»), and in the second run "This account is deactivated, so its address cannot be changed." («Эта учётная запись деактивирована, поэтому изменить её адрес нельзя.»), and no field error is shown
- **AND** the dialog stays open with the typed value, "Save" and "Cancel" are enabled, and the list loads again (a final answer: something may have changed)
- **AND** focus is as in two runs: the request sent by Enter in the field, the field is focused; sent by pressing "Save", "Save" is focused, also where the browser gave the click no focus; in no run does focus end on `<body>`, and a control the admin moved focus to meanwhile keeps it
- **AND** after Cancel the notice is unchanged, and "Send again" answers as R8-S16 does

#### Scenario: web-admin-teachers/R12-S10 A rate-limited correction
- **GIVEN** the request is answered 429 `RATE_LIMITED`
- **WHEN** the admin presses "Save"
- **THEN** a danger banner above the buttons reads "Too many requests. Try again in a few minutes." (in `ru` the text of `errors.RATE_LIMITED`) with no retry button
- **AND** the dialog stays open with the typed value, "Save" is enabled, and no list request is sent (nothing changed)
- **AND** focus is as in R12-S9: the field after Enter, "Save" after pressing it, never `<body>`

#### Scenario: web-admin-teachers/R12-S11 Any other failure is a banner
- **GIVEN** the request fails, in separate runs, with 403 `FORBIDDEN`, 403 `CSRF_INVALID`, 500 `INTERNAL_ERROR`, a 400 with no field error, a network failure, and 200 with neither a usable `mailedTo` nor a usable `setPasswordLink` (empty, number, `null`, object or not JSON)
- **WHEN** the admin presses "Save"
- **THEN** a danger banner above the buttons shows the translated message of that code, and "Something went wrong. Please try again." for the network failure and the malformed 200
- **AND** the dialog stays open with the typed value, "Save" is enabled, and focus is as in R12-S9 (both runs, never `<body>`)
- **AND** the old notice is not replaced; the list loads again after the 500, the 400, the network failure and the malformed 200, and no list request is sent after a 403 (nothing changed)
- **AND** in the network and malformed-200 runs the row shows whatever the reload returns, the notice and the dialog still show the old address, and the pin ends if the reload no longer finds the old address

#### Scenario: web-admin-teachers/R12-S12 The account is gone
- **GIVEN** the request is answered 404 `NOT_FOUND`
- **WHEN** the admin presses "Save"
- **THEN** the dialog and the notice close, the list loads again, and the page shows the alert "We could not find what you asked for." (`errors.NOT_FOUND`) above the list as for any row action on a missing teacher
- **AND** focus goes to "Add teacher", never to `<body>`
- **AND** the typed address is on the page nowhere

#### Scenario: web-admin-teachers/R12-S13 Cancel and Escape close the dialog
- **GIVEN** the dialog is open and idle, with a value typed, in separate runs for "Cancel", for Escape and for a second Escape pressed right after the first (as Chrome reports it)
- **WHEN** the admin presses "Cancel" or Escape
- **THEN** the dialog closes, no request is sent, the notice behind it is unchanged, and the typed value is gone
- **AND** focus returns to "Wrong address?" of the notice; in a further run where that button is no longer on the page when the dialog closes, focus goes to "Add teacher"
- **AND** the second Escape does nothing further and focus is not lost

#### Scenario: web-admin-teachers/R12-S14 The dialog fits a phone
- **GIVEN** the 360 CSS px phone project, in `en` and in `ru`, the dialog open with an address of 200 characters, with the field error of R12-S7, with the 429 banner and with the locked banner
- **WHEN** the page is measured
- **THEN** there is no horizontal scroll, the dialog keeps a margin on both sides and fits the screen width, and the address wraps in the line and scrolls inside the field
- **AND** "Cancel" and "Save" are stacked at full width, the banner sits above them, and no button touches the field, the banner or another button
- **AND** no text is cut

#### Scenario: web-admin-teachers/R12-S15 The texts exist in both languages
- **GIVEN** the translation resources
- **WHEN** the dialog is shown in `en` and in `ru`
- **THEN** every string of R12-S1 to R12-S12 comes from keys that exist in `en.json` and `ru.json`, with the same set of keys in both
- **AND** the `ru` texts address the person formally, use no «пожалуйста», and keep a non-breaking space after one-letter words
