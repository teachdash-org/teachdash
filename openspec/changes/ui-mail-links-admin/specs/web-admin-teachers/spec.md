## MODIFIED Requirements

### Requirement: R2 Create a teacher

An "Add teacher" button at the top of the page SHALL open a modal dialog with name, email, time zone and required native language. A 2xx answer SHALL close it, show a received link (R3) or the mail notice (R8) and, if a lookup finds the new teacher, pin them first in the current view with a "Just added" badge until the next search or page change. A 2xx with neither SHALL raise an error alert naming the email. A failed create SHALL keep the dialog open with its values.

#### Scenario: web-admin-teachers/R2-S1 Admin creates a teacher
- **GIVEN** a logged-in admin on `/admin`
- **WHEN** the admin presses "Add teacher", enters a name, a new email, a time zone and a native language, and submits
- **THEN** the dialog closes and the new teacher is the first row of the list; the lookup request carried `q` equal to the new email, `page=0` and `size=100`
- **AND** the set-password link is shown in a separate adjacent table row immediately after the new teacher, in one cell spanning all table columns

#### Scenario: web-admin-teachers/R2-S2 The browser's time zone is preselected
- **GIVEN** the browser's time zone is "Europe/Moscow"
- **WHEN** the admin opens the "Add teacher" dialog
- **THEN** the time zone select shows "Europe/Moscow" and also offers "UTC"
- **AND** the select offers the browser's time zones plus `UTC`, and no other

#### Scenario: web-admin-teachers/R2-S3 Email already in use
- **GIVEN** the backend answers the create request with 409 `EMAIL_TAKEN`
- **WHEN** the admin submits the dialog
- **THEN** the dialog stays open with the translated `EMAIL_TAKEN` message
- **AND** the entered name, email, time zone and language stay in the form

#### Scenario: web-admin-teachers/R2-S4 Backend rejects the fields
- **GIVEN** the backend answers the create request with 400 `VALIDATION_FAILED`
- **WHEN** the admin submits the dialog
- **THEN** the dialog stays open with a translated message asking the admin to check the fields or try another time zone, and the entered values stay

#### Scenario: web-admin-teachers/R2-S5 The form is not sent twice
- **GIVEN** a create request is in progress
- **WHEN** the admin presses the same submit button again (found, while the request runs, by its busy label, `adminTeachers.create.submitting`, web-client R29)
- **THEN** no second request is sent
- **AND** that button and "Cancel" are disabled, and the submit button has `aria-busy="true"`
- **AND** the name, email, time zone and native language fields are disabled while the request runs

#### Scenario: web-admin-teachers/R2-S6 Network failure on create
- **GIVEN** the create request fails without reaching the backend
- **WHEN** the admin submits the dialog
- **THEN** the dialog stays open with the translated generic error, the entered values stay and the submit button works again
- **AND** focus is on the control that had it when the request started, else on "Create teacher" (web-client/R29-S9)

#### Scenario: web-admin-teachers/R2-S7 Cancelling the dialog
- **GIVEN** the admin opened the "Add teacher" dialog and typed a name
- **WHEN** the admin presses "Cancel", or presses Escape
- **THEN** the dialog closes, no request is sent and focus returns to the "Add teacher" button
- **AND** opening the dialog again shows an empty form

#### Scenario: web-admin-teachers/R2-S8 The new teacher stays first until a reload
- **GIVEN** the backend returns the list sorted by name, with the new teacher "Zoe Young" last
- **WHEN** the admin creates "Zoe Young"
- **THEN** "Zoe Young" is the first row and is marked with a translated "Just added" badge beside the name
- **AND** a row action or another reload of the same view keeps "Zoe Young" first with the label, and after a reload of the page, or the next search or page change, the list is in the backend's order without the label
- **AND** she appears once, although the response of the view holds her too
- **AND** while the pin lasts, each reload of the view, "Try again" included, repeats the lookup, so the pinned row shows current data and actions

#### Scenario: web-admin-teachers/R2-S9 The language select starts empty
- **GIVEN** the backend lists the languages "de", "en" and "ru"
- **WHEN** the admin opens the "Add teacher" dialog
- **THEN** the language select has no language selected and offers exactly "English", "German" and "Russian", in this order
- **AND** in a second run, with the UI language `ru`, it offers exactly «Английский», «Немецкий» and «Русский», in this order
- **AND** the options are the codes returned by `GET /api/languages`, shown with names from the translation resources

#### Scenario: web-admin-teachers/R2-S10 No language, no request
- **GIVEN** the "Add teacher" dialog with a name, an email and a time zone filled in and no language chosen
- **WHEN** the admin submits the dialog
- **THEN** no request is sent, and a translated message at the language select asks for a language

#### Scenario: web-admin-teachers/R2-S11 The request carries the language
- **GIVEN** the "Add teacher" dialog filled in with the language "German"
- **WHEN** the admin submits the dialog
- **THEN** the create request carried the native language "de"

#### Scenario: web-admin-teachers/R2-S12 A language the backend rejects
- **GIVEN** the backend answers the create request with 400 `VALIDATION_FAILED` and `errors` `[{field: "nativeLanguage", code: "INVALID_FORMAT"}]`
- **WHEN** the admin submits the dialog
- **THEN** the dialog stays open with the translated `INVALID_FORMAT` message at the language select, and the entered values stay

#### Scenario: web-admin-teachers/R2-S13 The language list does not load
- **GIVEN** loading the languages fails with a server error, and then succeeds
- **WHEN** the admin opens the "Add teacher" dialog, fills in the other fields and submits, and then presses "Try again"
- **THEN** a translated error with a "Try again" button is shown and no request is sent on submit, and after "Try again" the error is gone, the other values stay and the select offers the languages
- **AND** while the retry is pending the alert and the "Try again" button stay, and the button is marked `aria-disabled="true"` (not natively disabled), keeps focus and ignores presses
- **AND** a retry that fails too keeps the alert and the button, with focus still on "Try again", not on `<body>`
- **AND** after a successful retry focus is on the language select, unless the person moved focus to another control meanwhile, which then keeps it
- **AND** the language list of "Add student", the course dialogs, the profile form and the join page behaves alike while pending, on a repeated failure and on success; where two selects share one load, focus goes to the instruction language select

#### Scenario: web-admin-teachers/R2-S14 A language with no name shows its code
- **GIVEN** the backend lists the languages "de" and "sv", and the translation resources have no name for "sv"
- **WHEN** the admin opens the "Add teacher" dialog
- **THEN** the language select offers "German" and "sv"

#### Scenario: web-admin-teachers/R2-S15 Adding a teacher keeps the search and the page
- **GIVEN** `/admin?q=an&page=2` is shown and the backend has no "Zoe Young" among its results for that search, and the lookup for her email returns her
- **WHEN** the admin creates "Zoe Young" with the email "zoe@example.com"
- **THEN** the URL is still `?q=an&page=2`, the search field still holds "an", and the pager still reads "Page 2 of" the same total
- **AND** "Zoe Young" is the first row with the Just added badge, followed by the rows of the response for `q=an` page 2, and the heading's count is that response's `total`
- **AND** one lookup is sent, and the pin goes to the view (the `q` and page in the URL) that was current when it was sent, whatever they are, without changing them
- **AND** the view may then hold one row more than the page size

#### Scenario: web-admin-teachers/R2-S16 The pin ends on the next search or page change
- **GIVEN** "Zoe Young" is pinned first with the Just added badge and her link is shown after her row
- **WHEN** the admin changes the search or presses the pager's Next
- **THEN** the list shows the response's rows only and no row carries the Just added badge

#### Scenario: web-admin-teachers/R2-S17 A row action on the pinned row shows its new data
- **GIVEN** "Zoe Young" is pinned first and her row is not in the response for the current view, and her Deactivate is available
- **WHEN** the admin deactivates her and the list reloads, with the lookup repeated
- **THEN** her pinned row shows "Deactivated" with the Reactivate action, still first and without having doubled, and focus is on her Reactivate button, not on `<body>`

#### Scenario: web-admin-teachers/R2-S18 A lookup that fails or finds nothing leaves no pin and no error
- **GIVEN** the create succeeds and the list reload succeeds
- **WHEN** the lookup fails with a server error, answers 200 with a malformed answer (R1-S13), or answers 200 without an item whose `id` is the created id
- **THEN** no row carries the Just added badge, no error alert is shown, and the issued link is shown above the list with its note
- **AND** the list is the response of the view only, and "Try again" is not shown
- **AND** if the lookup answers 401 instead, the login page is shown with the "your session has ended" message, as for any request

#### Scenario: web-admin-teachers/R2-S19 A colliding email pins the created teacher only
- **GIVEN** the teachers "Joann Lee" with "joann+1@x.com" exists, and the admin creates "Ann Fox" with "ann+1@x.com"
- **WHEN** the lookup with `q=ann+1@x.com` (the `+` encoded as `%2B`) returns both teachers
- **THEN** "Ann Fox" is pinned first with the badge and the issued link after her row, and "Joann Lee" is not pinned and has no badge
- **AND** the lookup matches a substring of name or email, so it may return other teachers; only the item with the created id is pinned

#### Scenario: web-admin-teachers/R2-S20 A very long email is not looked up
- **GIVEN** the admin creates a teacher whose email is 250 characters long, and in a second run one of at most 200 code points but more than 200 UTF-16 units
- **WHEN** the create succeeds and the list reloads
- **THEN** no lookup request is sent, no error is shown, and the issued link is shown above the list
- **AND** in both runs no row carries the Just added badge: the limit is 200 characters, counted as the backend counts them, in UTF-16 units

#### Scenario: web-admin-teachers/R2-S21 A search before the lookup answers drops the pin
- **GIVEN** the create succeeded and the lookup response is held
- **WHEN** the admin types a new search text so that the URL changes, and then the lookup answers with the created teacher
- **THEN** the teacher is not pinned and has no badge, the view shows the rows of the new search only, and the issued link is shown above the list
- **AND** no error is shown for the lookup

#### Scenario: web-admin-teachers/R2-S22 A repeated lookup that fails ends the pin
- **GIVEN** "Zoe Young" is pinned first and her row is not in the response for the current view, her Deactivate is available and has focus
- **WHEN** the admin deactivates her, the list reload succeeds and the repeated lookup fails with a server error
- **THEN** her pinned row and the Just added badge are gone, no error alert is shown, the list is the response of the view only, and focus is on "Add teacher", not on `<body>`
- **AND** her issued link is no longer shown (R3-S15)
- **AND** in a second run the repeated lookup answers 200 without the created id, with the same result
- **AND** focus goes to "Add teacher" when it was on the pinned row or would otherwise be lost

#### Scenario: web-admin-teachers/R2-S23 A link without a usable id is still shown
- **GIVEN** the create request is answered 201 with a set-password link and no usable `id` (absent, an empty string, or neither a string nor a number), and the reloaded list holds the new teacher
- **WHEN** the admin submits the dialog
- **THEN** the dialog closes, the link is shown above the list with the teacher's name and its note, not after her row, and the list loads again
- **AND** no lookup request is sent, no row carries the Just added badge and no error alert is shown

#### Scenario: web-admin-teachers/R2-S24 A success answer without a link is reported
- **GIVEN** the create request is answered 2xx with no usable `setPasswordLink` (absent, an empty string or not a string) and no `mailedTo`, in one of: with a usable `id`; without one; with a body that is not JSON; with a usable `id` while the link box of another teacher is shown
- **WHEN** the admin submits the dialog with the email "zoe@example.com"
- **THEN** the dialog closes, the list loads again, no link box is shown for the new teacher, and focus is on "Add teacher"
- **AND** the link box of another teacher that was already shown stays
- **AND** a translated error alert above the list reads "No set-password link was received for zoe@example.com. Search for this address: if the teacher is listed, use “New invite link”."
- **AND** with a usable `id` the teacher is looked up and pinned first as after any create; without one no lookup is sent
- **AND** in every case the 2xx answer counts as success and is never treated as a failed create
- **AND** an answer with `mailedTo` and no link is not in this list: it shows the notice (R2-S26, R8-S1)

#### Scenario: web-admin-teachers/R2-S25 The lookup and the list load do not cancel each other
- **GIVEN** the create succeeded, and the reload of the list, which now holds a row the first load did not, is held while the lookup answers; in a second run the lookup is held while the reload answers
- **WHEN** the held answer arrives
- **THEN** in both runs the new teacher is first with the Just added badge, followed by the rows of the reloaded view

#### Scenario: web-admin-teachers/R2-S26 A create answered with mailedTo shows the notice
- **GIVEN** the create request is answered 201 `{id, mailedTo: "zoe@example.com"}` (mail mode), with no `setPasswordLink`, and the lookup returns the new teacher
- **WHEN** the admin submits the dialog
- **THEN** the dialog closes, "Zoe Young" is pinned first with the Just added badge and the notice of R8-S1 is shown in the full-span row immediately after her row
- **AND** no link box and no error alert is shown, in particular not the "No set-password link was received" alert of R2-S24, and focus is on "Add teacher"

### Requirement: R4 Deactivate and reactivate

Deactivating SHALL first open a modal dialog naming the teacher and warning of what is lost (R4-S1) and that reactivating restores none of it. Only confirming SHALL send it, once. Reactivating SHALL need no confirmation and shows a returned link (R3) or notice (R8). After either action, successful or not, the list SHALL load again. An old action error SHALL be cleared by a row action, a successful create, Close, Try again or a view change; a next-step message only by the first two (R4-S10).

#### Scenario: web-admin-teachers/R4-S1 Deactivate asks first
- **GIVEN** an active teacher "Anna Smith" in the list
- **WHEN** the admin presses "Deactivate" on her row
- **THEN** a modal dialog names "Anna Smith" and its text reads "Anna Smith will no longer be able to sign in. All of their students are removed from the teacher, so the students' course assignments, lesson access and answers, with their answer files, are deleted. Share links to Anna Smith's courses and lessons are deleted too. Reactivating the account later does not bring back any of the deleted data."
- **AND** the safe dismissal is labeled "Keep active", the confirmation is labeled "Deactivate", and no request has been sent

#### Scenario: web-admin-teachers/R4-S2 Confirming deactivates the teacher once
- **GIVEN** the deactivate dialog for an active teacher is open
- **WHEN** the admin presses the dialog's "Deactivate" twice quickly
- **THEN** exactly one deactivate request is sent for that teacher
- **AND** while it runs, the same button shows its busy label (`adminTeachers.deactivate.confirming`, web-client R29), is disabled and has `aria-busy="true"`, and "Keep active" is disabled
- **AND** the dialog closes and the teacher's status reads "Deactivated"

#### Scenario: web-admin-teachers/R4-S3 Cancelling changes nothing
- **GIVEN** the deactivate dialog is open
- **WHEN** the admin presses "Keep active", or presses Escape
- **THEN** the dialog closes, no request is sent and the teacher stays active

#### Scenario: web-admin-teachers/R4-S4 Reactivating a teacher who has a password
- **GIVEN** a deactivated teacher who has set a password
- **WHEN** the admin presses "Reactivate" and the backend answers 204
- **THEN** the teacher's status reads "Active" and no link is shown

#### Scenario: web-admin-teachers/R4-S5 Reactivating a teacher who never set a password
- **GIVEN** a deactivated teacher who never set a password
- **WHEN** the admin presses "Reactivate" and the backend answers 200 with a link
- **THEN** the returned link is shown for that teacher (R3) and their status reads "Waiting for password"

#### Scenario: web-admin-teachers/R4-S6 A failed deactivation is reported
- **GIVEN** the backend answers the deactivate request with 404 `NOT_FOUND`
- **WHEN** the admin confirms the dialog
- **THEN** the dialog closes, the translated `NOT_FOUND` message is shown and the list loads again

#### Scenario: web-admin-teachers/R4-S7 A failed reactivation is reported
- **GIVEN** the backend answers the reactivate request with 500 `INTERNAL_ERROR`
- **WHEN** the admin presses "Reactivate"
- **THEN** the translated `INTERNAL_ERROR` message is shown, the list loads again and the row's buttons work again

#### Scenario: web-admin-teachers/R4-S8 Focus moves into the dialog and back
- **GIVEN** an active teacher in the list
- **WHEN** the admin opens the deactivate dialog and then cancels it
- **THEN** focus is inside the dialog while it is open, and returns to that row's "Deactivate" button after it closes

#### Scenario: web-admin-teachers/R4-S9 The warning in Russian
- **GIVEN** the UI language is `ru` and an active teacher "Вера" in the list
- **WHEN** the admin presses «Деактивировать» on her row
- **THEN** the dialog's text reads «Вера больше не сможет войти в систему. Все ученики будут откреплены от учителя, поэтому их прикрепления к курсам, доступ к урокам и ответы вместе с файлами ответов будут удалены. Ссылки для общего доступа к курсам и урокам тоже будут удалены. Если позже активировать учётную запись снова, ничего из удалённого не вернётся.»
- **AND** the safe dismissal is labeled «Оставить активной», the confirmation is labeled «Деактивировать», and no request has been sent

#### Scenario: web-admin-teachers/R4-S10 An old action error is cleared
- **GIVEN** a row action failed, its translated error alert is shown and the list has loaded again; the alert stays after that load, also when the load answers past the end and the page replaces the URL (R6-S22)
- **WHEN** the admin, in separate runs, creates a teacher and receives a link, presses "Close" on a shown link box, presses "Try again" after a failed reload, searches, presses the pager's Next, goes Back, goes Forward, or starts another row action
- **THEN** the old error alert is gone
- **AND** in further runs where the alert is the "No set-password link was received for …" text (R2-S24) or the "could not be shown" text (R5-S8), searching, the pager, Back, Forward, "Try again" and "Close" leave it shown
- **AND** that alert goes when a row action starts or a create succeeds; a create that succeeds without a link shows its own text in its place

#### Scenario: web-admin-teachers/R4-S11 Reactivating a teacher who never set a password, in mail mode
- **GIVEN** a deactivated teacher who never set a password, and the backend answers the reactivate request 200 `{mailedTo: "anna@example.com"}` with no link and no `id`
- **WHEN** the admin presses "Reactivate"
- **THEN** the notice of R8-S1 for that teacher's address is shown in the full-span row after her row, her status reads "Waiting for password", no link box and no error alert is shown, and the list loads again
- **AND** pressing "Close" removes the notice and moves focus to "Add teacher" (R3-S7)

### Requirement: R5 New link for an active teacher

Each active teacher's row SHALL offer a new link: "New invite link" when the teacher has
no password yet, "Password reset link" otherwise. Pressing it SHALL request a reset link
and show it (R3) or the notice (R8). A deactivated teacher's row SHALL NOT offer a link. A 2xx link answer whose link cannot be shown SHALL be reported without the link (R5-S8). While any request
for a row is in progress, none of that row's buttons SHALL send another.

#### Scenario: web-admin-teachers/R5-S1 New invite link for a teacher without a password
- **GIVEN** an active teacher "Anna Smith" who has no password yet
- **WHEN** the admin presses "New invite link" on her row
- **THEN** a reset link is requested for her and the returned link is shown for "Anna Smith"

#### Scenario: web-admin-teachers/R5-S2 Password reset link for a teacher with a password
- **GIVEN** an active teacher who has a password
- **WHEN** the admin looks at the row
- **THEN** the row offers "Password reset link" and not "New invite link"

#### Scenario: web-admin-teachers/R5-S3 No link for a deactivated teacher
- **GIVEN** a deactivated teacher
- **WHEN** the admin looks at the row
- **THEN** the row offers "Reactivate" and no link button

#### Scenario: web-admin-teachers/R5-S4 A row's buttons wait for its request
- **GIVEN** a link request for a teacher is in progress
- **WHEN** the admin presses that row's link button again (the same button, now showing its busy label, `adminTeachers.busy.inviteLink` or `adminTeachers.busy.resetLink`, web-client R29), or its "Deactivate"
- **THEN** no second request is sent and no dialog opens
- **AND** the pressed button is disabled and has `aria-busy="true"`, and the row's other buttons are disabled and keep their own labels

#### Scenario: web-admin-teachers/R5-S5 A failed link request is reported
- **GIVEN** the backend answers the reset link request with 403 `CSRF_INVALID`
- **WHEN** the admin presses the row's link button
- **THEN** the translated `CSRF_INVALID` message is shown, no link is shown and the row's buttons work again

#### Scenario: web-admin-teachers/R5-S6 A link request after the session became a teacher's
- **GIVEN** an admin on `/admin`, and another tab has used a teacher's set-password link, so the session is now that teacher's
- **WHEN** the admin presses "New invite link" on a row
- **THEN** `/teacher` is shown with that teacher's name in the Profile menu head, no error message is shown, and focus is on the h1

#### Scenario: web-admin-teachers/R5-S7 A refused link request shows one message
- **GIVEN** the link request is answered with 403 `FORBIDDEN` and the current user is still an admin
- **WHEN** the admin presses the row's link button
- **THEN** exactly one alert with the translated `FORBIDDEN` message is shown, no link is shown, the row's buttons work again and focus is on the pressed button
- **AND** the rows stay and the list is not reloaded

#### Scenario: web-admin-teachers/R5-S8 A link that cannot be shown is reported
- **GIVEN** the active teacher "Anna Smith" with a password, an earlier link of hers shown, and the reset link request answered 200, in separate runs, with a body that is not JSON, that cannot be read to its end, that has no `link`, whose `link` is not a string, or whose `link` is empty
- **WHEN** the admin presses "Password reset link"
- **THEN** one alert reads "Anna Smith: a link was created, but it could not be shown. Earlier links no longer work. To create a new one, use “Password reset link”.", with no generic error, and her earlier link box is removed
- **AND** in Russian it reads «Anna Smith: ссылка создана, но показать её не удалось. Прежние ссылки больше не работают. Чтобы создать новую, нажмите «Ссылка для сброса пароля».»
- **AND** the list loads again, the alert stays after that load, the row's buttons work again and focus is on the pressed link button, unless the admin moved focus to another control while the request ran
- **AND** the same holds for "New invite link" of a teacher without a password; for "Reactivate" answered 200 with such a body for `setPasswordLink`, the alert, the removal of an older link box and the list reload are the same; both alerts name "New invite link"
- **AND** in a run where the shown link box is another teacher's, it stays
- **AND** in control runs a network failure and a non-2xx answer show the ordinary translated error instead, and her earlier link box stays
- **AND** in control runs a 202 `{mailedTo}` answer to a link button and a 200 `{mailedTo}` answer to "Reactivate" are not unshowable links: they show the notice (R5-S9, R4-S11), no alert, and replace a shown link box as a new link does
- **AND** when the body that is not JSON holds a recognisable token, the token appears in no text or field value on the page, in no console output and in neither `localStorage` nor `sessionStorage`, and the failure the request raises carries it neither in its message nor in a `cause`

#### Scenario: web-admin-teachers/R5-S9 A link button answered with mailedTo shows the notice
- **GIVEN** an active teacher "Anna Smith" with a password, an earlier link of hers shown, and the reset link request answered 202 `{mailedTo: "anna@example.com"}` (mail mode)
- **WHEN** the admin presses "Password reset link"
- **THEN** the notice of R8-S1 for "anna@example.com" is shown in the full-span row after her row in place of her earlier link box, with no alert and no generic error
- **AND** "New invite link" of a teacher without a password behaves alike
- **AND** pressing "Close" removes the notice and returns focus to the pressed link button (R3-S4)

## ADDED Requirements

### Requirement: R8 Mailed-link notice

An answer with `mailedTo` and no link, to a create, a reactivation without a password or a link button, SHALL show a notice in the place of the R3 link box (R8-S1): the link is on its way to the address, works once within 7 days and replaces any earlier link, with "Send again" and "Close". Send again SHALL repeat R5's request and keep one notice; its failures SHALL show inside it (R8-S6, R8-S7). Close SHALL restore focus as R3. Nothing of the link SHALL be kept after Close.

#### Scenario: web-admin-teachers/R8-S1 The notice says where the link went
- **GIVEN** a mail-mode answer `{mailedTo: "anna@example.com"}` to a create, to "Reactivate" or to a link button (R2-S26, R4-S11, R5-S9), in `en` and in a second run in `ru`
- **WHEN** the notice is shown
- **THEN** it reads "A link is on its way to anna@example.com. It works once within 7 days and replaces any earlier link."; in `ru` «Ссылка отправляется на anna@example.com. Она действует один раз в течение 7 дней и заменяет любую предыдущую ссылку.», with a non-breaking space in «в течение 7 дней»
- **AND** it has the buttons "Send again" («Отправить ещё раз») and "Close" («Закрыть»), both secondary and neither primary, and no link text, no link field, no "Copy" and no note of R3-S1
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
- **GIVEN** the admin pressed "Send again" for Anna and the request is held, then in separate runs pressed "Close" (still enabled), pressed a link button of "Bob Brown" so that his link or notice replaced hers, deactivated Anna from the dialog, or changed the view so that her row left it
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
- **THEN** the translated error is shown as an alert inside the notice, below the buttons, with no "Try again" button, and "Send again" is removed, so only "Close" remains, as R5 gives no link to a deactivated teacher
- **AND** the list loads again, shows her as deactivated, and focus is on "Close"
