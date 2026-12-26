# web-admin-teachers Specification

## Purpose
The admin's page in the web client for managing teacher accounts: the teacher list,
creating teachers, deactivating and reactivating them, and handing out set-password
links.

## Requirements

### Requirement: R1 Teacher list

The admin page SHALL show one localized Teachers heading, the count of the last successful list response (its `total`), the search field and pager (R6) and a named table of the current page's teachers with name, email, time zone and status. It SHALL load one page per request from `GET /api/admin/teachers?page=&size=20&q=`. A failed or malformed answer SHALL show the load-error state, never an empty list. Each name SHALL link to the teacher's page (R7). The page SHALL fit a phone.

#### Scenario: web-admin-teachers/R1-S1 Each teacher is shown with their status
- **GIVEN** the backend returns an active teacher with a password, an active teacher without a password and a deactivated teacher
- **WHEN** the admin opens `/admin`
- **THEN** there is one main heading, "Teachers", with count 3, and a table named "Teachers" with Name, Status, Time zone and Actions column headers
- **AND** each teacher has a table row with their name, email and time zone
- **AND** their statuses read "Active", "Waiting for password" and "Deactivated"
- **AND** Active has the success tone and right icon, Waiting for password has the neutral tone and clock icon, and Deactivated has the neutral tone and ban icon, each icon decorative (hidden from assistive technology) beside its text
- **AND** each teacher's name is a link to `/admin/teachers/<id>` in accent text, whose accessible name is the teacher's name
- **AND** the name link comes before the row's badges and actions in the tab order, the rest of the row is unchanged, and the UI text comes from the translation resources

#### Scenario: web-admin-teachers/R1-S2 No teachers yet
- **GIVEN** the backend returns a page with no items and `total` 0
- **WHEN** the admin opens `/admin`
- **THEN** the localized heading shows count 0 and the primary "Add teacher" button, and the list area shows a translated "no teachers yet" message without an empty table, and the search field is shown and no pager

#### Scenario: web-admin-teachers/R1-S3 List fails to load
- **GIVEN** loading the list fails with a server error
- **WHEN** the admin opens `/admin`
- **THEN** the heading has no count yet, "Add teacher" remains available, and the list area shows a translated error alert with a separate secondary "Try again" button, and the search field is shown
- **AND** pressing it loads the list again and shows the teachers, and focus is on the search field, not on `<body>`, unless the admin moved focus to another control meanwhile
- **AND** while that retry is pending the alert and that same button stay, the button is marked `aria-disabled="true"` (not natively disabled), keeps focus and ignores presses
- **AND** a retry that fails too keeps the alert and the button, with focus still on "Try again"

#### Scenario: web-admin-teachers/R1-S4 The page fits a phone screen
- **GIVEN** a teacher with a long email exists and a link has just been issued for them
- **WHEN** `/admin` is shown 360 pixels wide, and then the "Add teacher" dialog is opened
- **THEN** the page has no horizontal scroll and every row's buttons are visible, with each badge's icon and label together even when the badges wrap
- **AND** the dialog's fields and buttons fit the screen without horizontal scroll

#### Scenario: web-admin-teachers/R1-S5 Session ends during an action
- **GIVEN** a link is shown on `/admin`
- **WHEN** the admin presses "Deactivate" on a row, confirms, and the request gets 401
- **THEN** the login page is shown with the translated "your session has ended" message
- **AND** after logging in again `/admin` is shown without the old link
- **AND** a 401 on any other request of the page goes through the same session-ended flow (web-auth R6)

#### Scenario: web-admin-teachers/R1-S6 Loading the teacher list
- **GIVEN** the first teacher list response is held
- **WHEN** the admin opens `/admin`
- **THEN** the list area shows plain localized loading text, no count appears yet, and the Add teacher action remains available
- **AND** the search field is shown and no pager
- **AND** the empty message appears only if the response has no items

#### Scenario: web-admin-teachers/R1-S7 The new teacher's badge is neutral
- **GIVEN** the admin has just created a teacher and their row is pinned first (R2)
- **WHEN** the teacher's row is shown
- **THEN** the translated Just added badge uses the neutral tone and decorative check icon in the name cell with the teacher's name

#### Scenario: web-admin-teachers/R1-S8 A failed refresh keeps the last list and count
- **GIVEN** the teacher list and its count are shown, and the admin successfully issues a new link for a teacher already in that list, triggering a refresh
- **WHEN** the refresh fails
- **THEN** the last successful list and its teacher count stay visible while an error alert and secondary Try again action appear in the list area
- **AND** the issued link is visible in a separate follow row after its teacher, and that additional row is excluded from the count

#### Scenario: web-admin-teachers/R1-S9 Long Russian badges fit the narrow table
- **GIVEN** the Russian admin page is 360 CSS px wide in desktop Chromium on Linux, with a long name, email and time zone on a newly created Waiting for password teacher and with ordinary Active and Deactivated rows
- **WHEN** the newly created teacher's pinned row is shown
- **THEN** its full «Только что добавлена» and «Ожидает пароля» badges are visible with their respective icons, and the overlong Just added label wraps onto multiple lines at word boundaries
- **AND** each badge fits inside its assigned track, and the full label and icon fit inside their badge without clipping or overlap
- **AND** the status badges start at the same horizontal position on every row, the time zones align with their emails, and row actions remain visible below
- **AND** neither the table nor the document scrolls horizontally

#### Scenario: web-admin-teachers/R1-S10 The list is one page and the count is the total
- **GIVEN** the backend has 25 teachers and answers `page=0&size=20` with 20 items and `total` 25
- **WHEN** the admin opens `/admin`
- **THEN** exactly one list request is sent, with `page=0`, `size=20` and no `q`
- **AND** the table has 20 rows and the heading's count is 25
- **AND** the page never loads the whole list at once

#### Scenario: web-admin-teachers/R1-S11 A reload keeps the current search and page
- **GIVEN** `/admin?q=an&page=2` is shown, so the last list request had `q=an` and `page=1`
- **WHEN** the admin issues a new link for a teacher in the list, or presses Deactivate and confirms, or the request fails and the admin presses Try again
- **THEN** every list request that follows carries `q=an`, `page=1` and `size=20`, and the URL does not change

#### Scenario: web-admin-teachers/R1-S12 A reload after a view change carries the new view
- **GIVEN** `/admin?page=1` shows teachers and the admin presses "New link" (or "Reactivate") on a row, and the request is held
- **WHEN** the admin presses Next, so the URL is `?page=2`, and then the held request ends
- **THEN** the list request that follows the action carries `page=1` (the second page), `size=20` and no `q`, the URL stays `?page=2`, and page 2's rows are not replaced by page 1's
- **AND** the same holds for the reload after create, for Try again, and for a search typed while the action runs (the reload carries the new `q`)

#### Scenario: web-admin-teachers/R1-S13 A malformed answer is a load error
- **GIVEN** the list request is answered 200 with one of: `{items: [teacher]}` without `total`; `total` as the string `"5"`; a `null` item; an item that lacks `id`, `name`, `email`, `timeZone`, `active` or `hasPassword`, or has one with another type (`id` is a number or a non-empty string, `name`, `email` and `timeZone` are strings, `active` and `hasPassword` are booleans)
- **WHEN** the admin opens `/admin`
- **THEN** the list area shows a translated generic error alert with "Try again", with no table row and no "No teachers yet" message
- **AND** pressing "Try again", answered with a well-formed page, shows the list
- **AND** a list whose item has no `role` is shown with its row
- **AND** no run shows a row with a missing value

#### Scenario: web-admin-teachers/R1-S14 A failed refresh of an empty list says so
- **GIVEN** the last successful list response had `total` 0, the admin creates a teacher, the create succeeds with a link, and the lookup of R2 finds nothing
- **WHEN** the list reload that follows fails
- **THEN** the link is shown above the list, the list area shows the alert "The list of teachers could not be refreshed." (Russian «Не удалось обновить список учителей.») with "Try again", and the generic error text is not shown
- **AND** neither "No teachers yet" nor a table is shown, and the heading's count stays 0, the last successful `total`
- **AND** in a second run where the lookup finds the teacher, the pinned row with its link row is shown with the same alert and the count still 0
- **AND** in a third run where the shown view is a search with no result, neither "No teachers match" nor "Clear search" is shown
- **AND** while a "Try again" press is pending the same alert stays and no empty text appears, and a successful answer removes the alert
- **AND** in control runs a failed first load, and a failed refresh after an answer with a `total` above 0 (R1-S8), show the generic error text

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

### Requirement: R4 Deactivate and reactivate

Deactivating SHALL first open a dialog naming the teacher and the loss (R4-S1); only confirming sends it, once. Reactivating SHALL need no confirmation and shows a link (R3) or notice (R8). Both, even failed, SHALL reload the list. A row action error SHALL show in its row, else above the list. A create, Close, Try again or view change SHALL clear it; a next-step one outlasts the last three. In a row, its next action, saved address or resend's link box clears it; above, any row action (R4-S10).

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
- **GIVEN** a row action failed, in separate runs with 500 `INTERNAL_ERROR` (its translated error alert is shown in its teacher's row) and with 404 `NOT_FOUND` (above the list, R4-S22), and the list has loaded again; the alert stays after that load, also when the load answers past the end and the page replaces the URL (R6-S22)
- **WHEN** the admin, in separate runs, creates a teacher and receives a link, presses "Close" on a shown link box, presses "Try again" after a failed reload, searches, presses the pager's Next, goes Back, goes Forward, or starts another row action of the same teacher's row
- **THEN** the old error alert is gone
- **AND** in further runs where the alert is the "No set-password link was received for …" text (R2-S24) or the "could not be shown" text (R5-S8), searching, the pager, Back, Forward, "Try again" and "Close" leave it shown
- **AND** that alert goes when a row action of the same row starts or a create succeeds; a create that succeeds without a link shows its own text in its place
- **AND** in further runs where either alert stands above the list, the start of a row action of any row removes it

#### Scenario: web-admin-teachers/R4-S11 Reactivating a teacher who never set a password, in mail mode
- **GIVEN** a deactivated teacher who never set a password, and the backend answers the reactivate request 200 `{mailedTo: "anna@example.com"}` with no link and no `id`
- **WHEN** the admin presses "Reactivate"
- **THEN** the notice of R8-S1 for that teacher's address is shown in the full-span row after her row, her status reads "Waiting for password", no link box and no error alert is shown, and the list loads again
- **AND** pressing "Close" removes the notice and moves focus to "Add teacher" (R3-S7)

#### Scenario: web-admin-teachers/R4-S12 Focus after a reactivation answered 204
- **GIVEN** a deactivated teacher who has set a password, and the reactivate request was started with the press of "Reactivate" (the row's buttons are disabled while it runs)
- **WHEN** the backend answers 204 and the reloaded row replaces "Reactivate" with "Password reset link"
- **THEN** focus is on that row's "Password reset link" when it was lost: in separate runs it was on `<body>`, on `<main>`, or still on the pressed "Reactivate" when that button disappeared
- **AND** in a further run the admin moved focus to another available control before the reload, such as the search field, and that control keeps focus
- **AND** focus never ends on `<body>` in the runs where it was lost

#### Scenario: web-admin-teachers/R4-S13 Focus after a reactivation answered with a link
- **GIVEN** a deactivated teacher who never set a password, and the backend answers the reactivate request 200 with a link
- **WHEN** the link box is shown (R3, R4-S5) and the reloaded row replaces "Reactivate" with "New invite link"
- **THEN** focus is on that row's "New invite link" when it was lost, as in R4-S12, and the link box takes no focus
- **AND** pressing the box's "Close" still moves focus to "Add teacher" (R3-S7)
- **AND** in a further run the admin moved focus to another available control before the reload, and that control keeps focus

#### Scenario: web-admin-teachers/R4-S14 Focus after a reactivation answered in mail mode
- **GIVEN** a deactivated teacher who never set a password, and the backend answers the reactivate request 200 `{mailedTo: "anna@example.com"}` (R4-S11)
- **WHEN** the notice of R8-S1 is shown and the reloaded row replaces "Reactivate" with "New invite link"
- **THEN** focus is on that row's "New invite link" when it was lost, as in R4-S12, and the notice takes no focus
- **AND** pressing the notice's "Close" still moves focus to "Add teacher" (R3-S7)
- **AND** in a further run the admin moved focus to another available control before the reload, and that control keeps focus

#### Scenario: web-admin-teachers/R4-S15 Focus after a reactivation whose link cannot be shown
- **GIVEN** a deactivated teacher who never set a password, and the backend answers the reactivate request 200 with a link that cannot be shown (R5-S8)
- **WHEN** the "could not be shown" alert appears and the reloaded row shows "New invite link"
- **THEN** focus is on that row's "New invite link" when it was lost, as in R4-S12, and the alert takes no focus
- **AND** in a further run the admin moved focus to another available control before the reload, and that control keeps focus

#### Scenario: web-admin-teachers/R4-S16 The reactivated row is no longer in the view
- **GIVEN** the reactivate request of a teacher is held, and while it runs the admin changes the view so that the reloaded list does not hold her row: in separate runs a search commit, the pager's Next, and the browser's Back
- **WHEN** the request is answered successfully, in separate runs with 204 and with 200 and a link, and the list loads again
- **THEN** focus goes to "Add teacher" when it was lost, as in R4-S12; in a run where the admin's own search or pager press holds focus, that control keeps it (R6-S12, R6-S16); a link box shown above the list takes no focus
- **AND** the intention to focus her row is dropped: when her row later enters the view (the pager, a search, Back) and focus is on `<body>`, focus stays there and does not move to her link button

#### Scenario: web-admin-teachers/R4-S17 Back from a held deactivation focuses Add teacher
- **GIVEN** the admin confirmed the deactivate dialog and the request is held, then went Back to a view without that teacher's row (R3-S15, third run); in separate runs no link box is shown, and a link box is shown above the list
- **WHEN** the request succeeds and the dialog closes
- **THEN** focus goes to "Add teacher", not to `<body>`, and no row's "Reactivate" takes focus
- **AND** the dialog's own focus rule is unchanged: with her row in the view, focus goes to her "Reactivate" (web-client R32-S4)
- **AND** the intention to focus her row is dropped: when her row later enters the view (Forward, the pager, a search) and focus is on `<body>`, focus stays there and does not move to her "Reactivate"

#### Scenario: web-admin-teachers/R4-S18 Back from a held deactivation that fails
- **GIVEN** the admin confirmed the deactivate dialog and the request is held, then went Back to a view without that teacher's row; in separate runs no link box is shown, and a link box is shown above the list
- **WHEN** the request fails and the dialog closes (R4-S6)
- **THEN** focus goes to "Add teacher", not to `<body>`
- **AND** when her row is still in the view, focus returns to her "Deactivate" (R4-S8, web-client R32-S6)

#### Scenario: web-admin-teachers/R4-S19 A row action error stands in its teacher's row
- **GIVEN** the teachers "Anna Smith" and "Bob Brown" in the view, and in separate runs a "Reactivate" answered 500, a link button answered 403, 409 `LINK_CONFLICT`, 422 `EMAIL_NOT_DELIVERABLE`, 429, 500 and a network failure, a "Reactivate" answered 422 `EMAIL_NOT_DELIVERABLE`, a confirmed "Deactivate" answered 500, and a link answer that cannot be shown (R5-S8)
- **WHEN** the answer arrives for Anna
- **THEN** exactly one alert with that case's translated message is shown in the full-span row directly after Anna's row
- **AND** no alert is shown above the list, and no follow row is added to another teacher

#### Scenario: web-admin-teachers/R4-S20 The pressed button does not move when its message appears
- **GIVEN** the running app at 1280 CSS px and, in a further run, at 360 CSS px, with three teachers, and in separate runs a failing link button, "Reactivate" and confirmed "Deactivate" of the second row, each with no message shown before, and again while the first row already shows a message
- **WHEN** the admin presses the button and the failure arrives
- **THEN** the message appears below the second row, and the pressed button is within 1 CSS px of where it was on screen before the press (for "Deactivate", before the dialog opened)
- **AND** the first row's message stays where it was

#### Scenario: web-admin-teachers/R4-S21 Another row's message stays
- **GIVEN** the row of "Anna Smith" shows a failure message, and in a second run the "could not be shown" text (R5-S8)
- **WHEN** the admin presses a link button or "Reactivate" of another row, or confirms that row's "Deactivate", in separate runs answered with success and with a failure
- **THEN** Anna's message stays in her row, while the request runs and after it ends
- **AND** after a failure each of the two rows shows its own message
- **AND** pressing Anna's own button then removes her message and leaves the other row's

#### Scenario: web-admin-teachers/R4-S22 A message without its row stands above the list
- **GIVEN** a row's link request is held, in separate runs: the admin searches so that the view no longer holds the teacher, and the request then fails with 500; the request is answered 404 `NOT_FOUND` while her row is still shown
- **WHEN** the answer arrives
- **THEN** the translated alert is shown above the list and no follow row holds it
- **AND** the same holds for a 404 to "Reactivate" and to a confirmed "Deactivate", also when the reload fails and her row stays
- **AND** in a further run the "could not be shown" text (R5-S8) stands in her row, moves above the list when a search drops her row, and back into her row when a search shows her again
- **AND** the next row action of any row removes a message that stands above the list
- **AND** in a further run where two rows with messages have both left the view, only the latest of the two is shown above the list; the older one stands in its row when that row is shown again, and a press that removes the latest does not bring the older one above the list

#### Scenario: web-admin-teachers/R4-S23 The message stands above the row's link box or notice
- **GIVEN** Anna's link box is shown after her row, and in a second run her notice (R8)
- **WHEN** her link button is pressed and fails with 500
- **THEN** the follow row after her row holds the alert first and the box or notice below it, both kept in that order for reading and Tab
- **AND** the box or notice is unchanged, and no second follow row is added

#### Scenario: web-admin-teachers/R4-S24 Focus after a failed Reactivate or link press
- **GIVEN** a teacher's "Reactivate" fails, in separate runs, with 403, 409 `LINK_CONFLICT`, 422 `EMAIL_NOT_DELIVERABLE`, 429, 500 and a network failure, and her link button fails with 409 `LINK_CONFLICT`, 422 `EMAIL_NOT_DELIVERABLE`, 429, 500 and a network failure (403: R5-S7)
- **WHEN** the message is shown and the button is enabled again, with focus lost to `<body>` or `<main>` while it was disabled
- **THEN** focus is on the pressed button
- **AND** in a further run where the admin moved focus to another control while the request ran, that control keeps it, also after the list reloads
- **AND** in a further run where the reload after a 500 no longer holds her row, focus, when it was lost or still on the pressed button, is on "Add teacher"
- **AND** in a further run the admin presses the button of one row and, while its request is held, of a second row: when the first fails, while the second runs or after the second took focus, it moves no focus; a later failure of the second puts focus on the second row's button

#### Scenario: web-admin-teachers/R4-S25 Focus after a link press on a deactivated account
- **GIVEN** the link button of a teacher is answered 409 `TARGET_ACCOUNT_DEACTIVATED` and the reload shows her as deactivated
- **WHEN** the reloaded row replaces the link button with "Reactivate"
- **THEN** the alert is shown in her row and focus, when it was lost, is on her "Reactivate"
- **AND** in a further run where the admin moved focus to another control, that control keeps it
- **AND** in a run where the reload fails and the link button stays, focus is on that button
- **AND** in a run where the reload no longer holds her row, focus, when it was lost or still on the pressed button, is on "Add teacher"

#### Scenario: web-admin-teachers/R4-S26 Focus after an action on a teacher who is gone
- **GIVEN** a link button, in a second run "Reactivate", and in a third a confirmed "Deactivate", is answered 404 `NOT_FOUND`
- **WHEN** the reload no longer holds the row
- **THEN** the alert is above the list and focus, when it was lost, is on "Add teacher", not on `<body>`
- **AND** in a further run where the admin moved focus to another control, that control keeps it
- **AND** in a run where the reload fails and the row stays, focus is on the pressed button (for "Deactivate", her "Deactivate")

#### Scenario: web-admin-teachers/R4-S27 Focus after a reactivation whose reload fails
- **GIVEN** a "Reactivate" answered 204 whose list reload then fails
- **WHEN** the list error and "Try again" are shown and the row still offers "Reactivate"
- **THEN** focus, when it was lost, is on that "Reactivate", and the row shows no message
- **AND** in a further run where the admin moved focus to another control, that control keeps it

#### Scenario: web-admin-teachers/R4-S28 Back and Forward from a held deactivation that fails
- **GIVEN** the deactivate request is held, and the admin went Back to a view without the teacher's row and then Forward to the view with it
- **WHEN** the request fails with 500 and the dialog closes
- **THEN** the translated message is shown in her row and focus is on her "Deactivate", not on `<body>`
- **AND** in a further run where the admin moved focus to another control, that control keeps it

#### Scenario: web-admin-teachers/R4-S29 A row message fits a phone
- **GIVEN** the 360 CSS px phone project, in `en` and in `ru`, rows showing the deactivated-account message, the "could not be shown" text for a teacher with a long name, and a message above her link box
- **WHEN** the page is measured
- **THEN** there is no horizontal scroll, the messages wrap and no text is cut
- **AND** no message touches a button or a box

#### Scenario: web-admin-teachers/R4-S30 Send again keeps the row's message
- **GIVEN** Anna's row shows the alert of a failed link press above her mailed-link notice (R4-S23), with no message above the list
- **WHEN** the admin presses the notice's "Send again", and in further runs its "Try again", answered 202, 429 and 500
- **THEN** the alert stays in her row, while the request runs and after it ends, so the pressed button does not move
- **AND** in a run answered 201 `{link}`, the link box replaces the notice and the alert is gone
- **AND** in a run with a message of another row above the list, the press removes that message
- **AND** in a run where the admin saves a new address in "Wrong address?" (R12), her row's alert is gone

#### Scenario: web-admin-teachers/R4-S31 Focus after a failure whose row left the view
- **GIVEN** a teacher's "Reactivate", and in a second run her link button, is pressed and held, and the admin goes Back to a view without her row
- **WHEN** the request is answered, in separate runs, 500 and 403
- **THEN** focus, when it was lost or still on the pressed button, is on "Add teacher", not on `<body>`
- **AND** in a further run where the admin moved focus to the search field, it stays there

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

### Requirement: R6 Search and pager

The page SHALL show a labelled search field with `q` in the URL (a search replaces the entry and drops `page`) and, above and below the table when over 20 teachers, a pager with `page` in the URL (pushed). Old rows stay, `aria-busy` while a new search or page loads; a failed change removes them and shows "Try again". The field follows the URL; a pager press cancels a pending search. Focus stays on a named control; each change, Back and Forward included, is announced once (web-client R36).

#### Scenario: web-admin-teachers/R6-S1 The search field is labelled and has an icon
- **GIVEN** the admin opens `/admin`
- **WHEN** the page is loaded
- **THEN** there is a landmark with role `search` holding a text field whose accessible name is "Search teachers by name or email" (in `ru` «Поиск учителей по имени или электронной почте»), with no placeholder and `maxLength` 200
- **AND** the label is visible above the field, the search icon is inside the field and decorative, and the typed text does not run under the icon

#### Scenario: web-admin-teachers/R6-S2 Typing searches after a pause
- **GIVEN** the list is shown and a request for the typed text is not yet sent
- **WHEN** the admin types "ann" one character at a time faster than 300 ms apart, then pauses
- **THEN** exactly one list request is sent, with `q=ann` and `page=0`, once the pause passes 300 ms
- **AND** the URL is `?q=ann` and the browser history has no extra entry for it

#### Scenario: web-admin-teachers/R6-S3 Enter searches at once
- **GIVEN** the admin has typed "ann" in the field and the timer has not fired
- **WHEN** the admin presses Enter
- **THEN** a list request with `q=ann` is sent at once, no second request follows when the timer would have fired, and the page did not reload
- **AND** focus is still in the field

#### Scenario: web-admin-teachers/R6-S4 The search is kept in the URL
- **GIVEN** the admin searched "ann", and then opened `/admin?q=ann` again by reloading, and by going Back to it
- **WHEN** the page loads
- **THEN** the field holds "ann", the list request carries `q=ann`, and the rows are those of that search

#### Scenario: web-admin-teachers/R6-S5 The search text is cleaned
- **GIVEN** the admin opens `/admin?q=%20%20`, then `/admin?q=` followed by 250 letters, and then `/admin?q=` followed by 199 letters and an emoji
- **WHEN** the page loads
- **THEN** for the blank value no `q` is sent, the field is empty and the URL has no `q`
- **AND** for the long value the request carries the first 200 characters (UTF-16 units, as the backend counts them), the field holds them and the URL is rewritten with replace, with no error text
- **AND** for the emoji value the cut would fall inside the emoji's surrogate pair, so the request carries the 199 letters only, never half of the emoji and never more than 200 units

#### Scenario: web-admin-teachers/R6-S6 The field stays when there are no teachers or the load fails
- **GIVEN** the backend answers with no items and `total` 0, and in a separate run with a server error
- **WHEN** the admin opens `/admin`
- **THEN** the search field is shown in the "No teachers yet" state and in the error state
- **AND** with no teachers no "No teachers match" text is shown

#### Scenario: web-admin-teachers/R6-S7 A search with no result
- **GIVEN** the list is shown and the backend answers `q=zzz` with no items and `total` 0
- **WHEN** the admin types "zzz"
- **THEN** the list area shows "No teachers match “zzz”." and a secondary "Clear search" button, with no table and no pager, and the heading's count is 0
- **AND** "No teachers yet" is not shown

#### Scenario: web-admin-teachers/R6-S8 Clear search
- **GIVEN** the no-match state for `/admin?q=zzz&page=2`
- **WHEN** the admin presses "Clear search"
- **THEN** the field is empty and has focus, the URL has no `q` and no `page`, and the list of page 1 without a search is loaded
- **AND** the "Clear search" button is gone, and the status region reads "N teachers found" for the whole list when the response arrives

#### Scenario: web-admin-teachers/R6-S9 A search is announced once
- **GIVEN** the page is loaded and the status region is empty
- **WHEN** the admin searches and the response has 3 teachers, and then searches again with no result
- **THEN** the status region reads "3 teachers found", and then "No teachers match the search"
- **AND** it stayed empty after the first load, after a row action and after Try again, and it is not an ancestor of the visible count or the no-match text
- **AND** in Russian the region reads «Найдено 3 учителя» for 3, «Найден 1 учитель» for 1 and «Найдено 5 учителей» for 5
- **AND** two searches in a row with the same result text announce it twice (the region is cleared between them), and a search that fails leaves the region empty

#### Scenario: web-admin-teachers/R6-S10 Old content stays while a new search loads
- **GIVEN** the list is shown and the response to a new search is held
- **WHEN** the admin types a new search text
- **THEN** the previous rows and count stay, the list area has `aria-busy="true"`, and no spinner, loading text or dimming appears
- **AND** when the response arrives the rows and count are replaced and `aria-busy` is removed
- **AND** when the previous state was the no-match text, it stays with its old query and "Clear search" while the response is held, with `aria-busy` on the same area

#### Scenario: web-admin-teachers/R6-S11 A failed search removes the stale rows
- **GIVEN** the list is shown and the next search request fails with a server error
- **WHEN** the admin searches
- **THEN** the old rows and the count are gone, a translated error alert with a secondary "Try again" button is shown, and the field keeps the typed text
- **AND** pressing "Try again" loads the list for that search, and when it succeeds focus is on the search field, not on `<body>`, unless the admin moved focus to another control meanwhile

#### Scenario: web-admin-teachers/R6-S12 Searching does not move focus to the heading
- **GIVEN** the admin has focus in the search field with a list shown
- **WHEN** the admin types a search text and presses Enter
- **THEN** focus stays in the field and the page heading does not take focus

#### Scenario: web-admin-teachers/R6-S13 The search fits a phone screen in both languages
- **GIVEN** `/admin` is shown 360 pixels wide in English and in Russian
- **WHEN** the page is loaded
- **THEN** the label (which may wrap in Russian) sits above a full-width field, and the page has no horizontal scroll
- **AND** with a 200-character search with no result the "No teachers match" text wraps and the page still does not scroll horizontally

#### Scenario: web-admin-teachers/R6-S14 The pager shows the page and is hidden for one page
- **GIVEN** the backend has 45 teachers
- **WHEN** the admin opens `/admin`, and then searches for text with 3 results
- **THEN** with 45 teachers two pagers (above and below the table) read "Page 1 of 3", Previous is disabled and Next is enabled
- **AND** with 3 results no pager is shown and no space is kept for it

#### Scenario: web-admin-teachers/R6-S15 Next shows the next page and the URL follows
- **GIVEN** the backend has 45 teachers and the admin is on page 1
- **WHEN** the admin presses Next in the top pager
- **THEN** a list request with `page=1` and `size=20` is sent, the URL is `?page=2`, the pager text reads "Page 2 of 3" at once, and the old rows stay with `aria-busy="true"` until the response replaces them
- **AND** pressing the browser's Back button shows page 1 again, with the URL without `page`

#### Scenario: web-admin-teachers/R6-S16 The buttons are disabled at the ends and keep focus
- **GIVEN** the admin is on page 2 of 3 and presses Next with the keyboard
- **WHEN** the new page is requested
- **THEN** at once Next is disabled with the pager text "Page 3 of 3", and focus is on Previous of the same pager, not on the page body
- **AND** pressing Previous with the keyboard from page 3 to page 2 leaves focus on Previous, which is still enabled; from page 2 to page 1 Previous is disabled and focus is on Next
- **AND** when the pressed button had no focus (a mouse click in a browser that does not focus a clicked button) nothing moves focus

#### Scenario: web-admin-teachers/R6-S17 A bottom pager press scrolls to the list top
- **GIVEN** the list of 20 rows is scrolled so that the bottom pager is in view and the top is not
- **WHEN** the admin presses Next in the bottom pager
- **THEN** the top of the list is scrolled into view with no animation
- **AND** when the press was made with the keyboard, focus stays on the pressed button

#### Scenario: web-admin-teachers/R6-S18 A page change does not move focus to the heading
- **GIVEN** the admin is on page 1 with focus on Next
- **WHEN** the admin presses Next, and then goes Back
- **THEN** the page heading does not take focus in either step (web-client R36)
- **AND** a navigation to another page path, such as `/profile`, still focuses that page's heading (web-client R36)

#### Scenario: web-admin-teachers/R6-S19 A page change is announced
- **GIVEN** the admin is on page 1 of 5 and the status region is empty
- **WHEN** the admin presses Next and the response arrives
- **THEN** the status region reads "Page 2 of 5", and in Russian «Страница 2 из 5»
- **AND** a row action afterwards leaves the region unchanged

#### Scenario: web-admin-teachers/R6-S20 A new search goes back to page 1
- **GIVEN** the admin is on `/admin?page=3`
- **WHEN** the admin types a search text
- **THEN** the URL is `?q=<text>` with no `page` and the request carries `page=0`

#### Scenario: web-admin-teachers/R6-S21 An invalid page reads as page 1
- **GIVEN** the admin opens `/admin?page=abc`, then `?page=0`, `?page=-1`, `?page=1.5`, `?page=%2B2`, `?page=02`, `?page=%202`, `?page=1e2` and `?page=1234567`
- **WHEN** each page loads
- **THEN** each request carries `page=0`, the URL is rewritten without `page` (replace, so Back does not return to the bad value) and no error text is shown
- **AND** `?page=2` and `?page=999999` are valid and are sent as `page=1` and `page=999998`

#### Scenario: web-admin-teachers/R6-S22 A page past the end goes to the last page
- **GIVEN** the backend has 45 teachers and answers `page=8` with empty items and `total` 45
- **WHEN** the admin opens `/admin?page=9`
- **THEN** "Loading…" is shown and "No teachers" and "No teachers match" are never shown
- **AND** the URL is replaced with `?page=3`, the request for `page=2` is sent and the last page is shown with no message

#### Scenario: web-admin-teachers/R6-S23 A failed page load removes the stale rows
- **GIVEN** the admin is on page 1 and the request for page 2 fails with a server error
- **WHEN** the admin presses Next with the keyboard
- **THEN** the rows and the count are gone, the translated error alert with a secondary "Try again" button is shown, the search field is unchanged, and focus is on "Try again"
- **AND** pressing "Try again" loads page 2, and when it succeeds focus is on the search field, not on `<body>`, unless the admin moved focus to another control meanwhile
- **AND** while that retry is pending the alert and that same button stay, marked `aria-disabled="true"` (not natively disabled), with focus kept and presses ignored
- **AND** a retry that fails too leaves focus on that same button
- **AND** a search, a page change or any other reload started while the alert is shown removes it at once: only a "Try again" press keeps it

#### Scenario: web-admin-teachers/R6-S24 The pager fits a phone screen
- **GIVEN** the backend has 45 teachers and `/admin` is shown 360 pixels wide, in English and in Russian
- **WHEN** the page is loaded
- **THEN** each pager is a full-width row with Previous at the start, the text "Page 1 of 3" centred and Next at the end, each button at least as tall as the control height, and no horizontal scroll

#### Scenario: web-admin-teachers/R6-S25 Back and Forward keep focus in the pager
- **GIVEN** the admin pressed Next to page 2 of 3 and then Next to page 3 with the keyboard, so focus is on Previous of that pager
- **WHEN** the admin goes Back to page 2 with the browser's Back, and then Back to page 1
- **THEN** after the second Back Previous is disabled and focus is on Next of the same pager, not on `<body>`
- **AND** after the first Back focus is still on Previous, which is enabled
- **AND** each Back is announced once after its response: the status region reads "Page 2 of 3" after the first and "Page 1 of 3" after the second (a Back or Forward between searches reads "N teachers found", like a search)

#### Scenario: web-admin-teachers/R6-S26 A pager press or Back during the typing pause wins
- **GIVEN** the backend has 45 teachers, the admin is on page 1, types "ann" in the field and the 300 ms pause has not passed
- **WHEN** the admin presses Next, and in a separate run goes Back (or follows the rail link) instead
- **THEN** after Next the pending search is cancelled, the URL is `?page=2`, the field returns to the URL's `q` (empty) and no request with `q=ann` is sent
- **AND** after Back or the rail link the pending search is cancelled too and the URL is the one navigated to

#### Scenario: web-admin-teachers/R6-S27 The field follows the URL and its own commit leaves it alone
- **GIVEN** the admin searched "ann" and then opened the rail link "Teachers" to `/admin`, and in a separate run typed "ann " and, after the commit, went on typing "smith"
- **WHEN** the location changes
- **THEN** after the rail link or Back to a URL without `q` the field is empty, and after Forward it holds "ann" again
- **AND** the commit of "ann " as `q=ann` does not trim or replace the text in the field, so "ann smith" is kept as typed

#### Scenario: web-admin-teachers/R6-S28 A search equal to the URL does nothing
- **GIVEN** `/admin?q=ann&page=3` is shown
- **WHEN** the admin presses Enter with "ann" in the field, or types a character and deletes it again within the pause
- **THEN** no list request is sent and the URL and the page stay as they are

#### Scenario: web-admin-teachers/R6-S29 A page past the end with no total shows the empty state
- **GIVEN** the backend answers `/admin?page=3&q=zzz` and `/admin?page=3` with empty items and `total` 0
- **WHEN** each page loads
- **THEN** the URL is replaced without `page`, page 1 is requested, and the page shows "No teachers match “zzz”." with "Clear search" for the first and "No teachers yet" for the second

#### Scenario: web-admin-teachers/R6-S30 The pager disappears with a named focus
- **GIVEN** the admin presses Next on page 1 of 2 with the keyboard and the answer for page 2 has empty `items` and a `total` of 20, which fits one page
- **WHEN** the response arrives
- **THEN** "Loading…" replaces the list and both pagers go, and focus is moved to the search field at that moment, not on `<body>`
- **AND** after the replace to page 1 and its response, focus does not move again
- **AND** when the same Next was a mouse or touch press that left focus on `<body>`, focus is not moved to the search field

#### Scenario: web-admin-teachers/R6-S31 A page the total says exists answers with no rows
- **GIVEN** the list request for `/admin?page=2` is answered with empty `items` and `total` 45
- **WHEN** the page loads
- **THEN** the list area shows the translated generic error alert with "Try again", with no "Loading…", no empty text, no table and no count
- **AND** the URL stays `?page=2` and no further list request is sent until the admin presses; "Try again" answered with the page's rows shows them
- **AND** when rows of that view are shown and the reload after a row action answers this way, the rows and the count stay with the alert
- **AND** when a press of Next gets such an answer, the previous page's rows and count are removed, as in R6-S23
- **AND** page 1 (`/admin`) answered with empty `items` and `total` 3 shows the same error state, never "No teachers yet"
- **AND** in control runs for `/admin?page=3`, a `total` of 40 is a page past the end and goes to `?page=2` (R6-S22), and a `total` of 41 is this error

#### Scenario: web-admin-teachers/R6-S32 A reload of the shown view is not marked busy
- **GIVEN** rows of the view are shown and the next list response is held
- **WHEN** the held request is, in separate runs, the reload after a row action, the reload after a create, or a "Try again" press after a failed refresh
- **THEN** the rows and the count stay and neither the list area nor anything around it has `aria-busy="true"`
- **AND** in a control run a new search whose response is held does set `aria-busy="true"` on the list area (R6-S10)

### Requirement: R7 Teacher page with the teacher's students

`/admin/teachers/<id>`, opened from a teacher's name link (R1), SHALL show the teacher's name as the heading, the student count as a plural phrase (number and word joined by U+00A0), a read-only table "Students" from `GET /api/admin/teachers/<id>/students` and the logout-error banner (web-client R36-S11). The link's state carries only the title and the back target `from`, never the active flag; a lookup fills a missing title and, for an empty list, the flag. Only a 404 is not-found.

#### Scenario: web-admin-teachers/R7-S1 The teacher's name opens the teacher page
- **GIVEN** `/admin` lists the teacher "Anna Smith" whose id needs URL encoding in a test id, and the backend returns two students for them
- **WHEN** the admin presses the name link "Anna Smith", and in a separate run opens the same link in a new tab
- **THEN** `/admin/teachers/<encoded id>` is shown with one main heading "Anna Smith", the title available at once from the row's link, one `GET /api/admin/teachers/<encoded id>/students` request sent and no teachers lookup request sent (the state is present and the list is not empty)
- **AND** in the new tab, which has no state, the lookup request is sent and the title reads "Teacher" first and then "Anna Smith" (R7-S10)
- **AND** on `/admin` the Tab order of the row is the name link, then the row's actions, and the "Just added" badge, the status badge and the actions are unchanged
- **AND** the page's h1 is focused after the press, and not after a first load of the URL

#### Scenario: web-admin-teachers/R7-S2 The students are shown read-only
- **GIVEN** the backend returns the students "Anna Smith" (email, language "en", zone "Europe/Berlin") and "Boris Ivanov" (language "ru", zone "Europe/Moscow") and a third student whose `nativeLanguage` is absent (in a second run null) and a fourth with the code "sv", which the translation resources do not name
- **WHEN** the admin opens the teacher page
- **THEN** a table named "Students" has Name, Native language and Time zone column headers and no Actions or Status column
- **AND** each student has a row with the name, the email under it, the language name ("English", "Russian"), the time zone, in the backend's order; the third's language cell is empty and the fourth's shows "sv"
- **AND** the page has no search field, no pager, no follow row, and no row action or button in the page body (below 64rem the title bar's back button, R7-S11, is the only button)

#### Scenario: web-admin-teachers/R7-S3 The count is a phrase with the right plural
- **GIVEN** the backend returns 1, 2, 5, 21 and 0 students, in separate runs, in English and in Russian
- **WHEN** the admin opens the teacher page
- **THEN** next to the heading on wide screens, and under the title on phones, the count reads "1 student", "2 students", "5 students", "21 students", "0 students" in English
- **AND** in Russian it reads «1 ученик», «2 ученика», «5 учеников», «21 ученик», «0 учеников»
- **AND** the number and the word are joined by U+00A0 (the test compares the exact text, «21 ученик» included)
- **AND** the count is the number of students returned, appears only after a successful load and, for an empty list, after the lookup settles (R7-S6), and is absent while loading and on a load error

#### Scenario: web-admin-teachers/R7-S4 A response that is not a list is a load error
- **GIVEN** the students request answers 200 with a body that is not a list
- **WHEN** the admin opens the teacher page
- **THEN** the page shows the load-error state of R7-S8, with no count, empty text or table
- **AND** in a second run the body is a list with one valid and one malformed student (no usable id, or a name, email or time zone that is not a string), and the page shows the same load-error state, with no row, count or empty text
- **AND** the students table has no status column or badge for any student, whatever `active` the backend sends

#### Scenario: web-admin-teachers/R7-S5 The students are loading
- **GIVEN** the students response is held
- **WHEN** the admin opens the teacher page from a row
- **THEN** the page shows the teacher's name as the heading, plain localized loading text in the list area, no count, and neither the empty text nor the table
- **AND** the empty text appears only if the response is an empty list
- **AND** below 64rem an empty line is kept for the count under the heading, so when the students arrive the count appears without moving what is below the header (web-client R42-S5)

#### Scenario: web-admin-teachers/R7-S6 An active teacher has no students
- **GIVEN** the backend returns an empty list for a teacher whom the lookup reports active, or the lookup finds no such teacher or fails (the flag is unknown)
- **WHEN** the admin opens the teacher page, with the lookup response held and then released
- **THEN** while the lookup is pending the page shows the loading text, no count and no sentence, and the status region announces nothing
- **AND** when the lookup settles the count reads "0 students" and the list area shows "This teacher has no students yet." (Russian «У учителя пока нет учеников.») without an empty table, and the status region announces that text once

#### Scenario: web-admin-teachers/R7-S7 A deactivated teacher has no students
- **GIVEN** the lookup reports the teacher deactivated and the backend returns an empty list
- **WHEN** the admin opens the teacher page, from the row's link or by a reload, with the lookup response held and then released
- **THEN** while the lookup is pending the page shows the loading text and announces nothing, never the "no students yet" text
- **AND** when the lookup settles the list area shows "This teacher is deactivated and has no students." (Russian «Учитель деактивирован, учеников у него нет.») instead of the "no students yet" text, with the count "0 students", and the status region announces that text once
- **AND** the name link on `/admin` still opens the page
- **AND** after the admin presses the browser's Back from the page, presses "Deactivate" on `/admin` for that teacher and goes Forward, the page shows the deactivated sentence, because the restored state carries no active flag and the lookup runs again

#### Scenario: web-admin-teachers/R7-S8 The students fail to load and Try again works
- **GIVEN** the students request fails with a server error and the heading shows the teacher's name
- **WHEN** the admin opens the teacher page
- **THEN** the heading has no count and the list area shows the alert "The students could not be loaded." with a separate secondary "Try again" button
- **AND** while the retry is pending the alert and "Try again" stay, the button keeps its label, is marked `aria-disabled="true"` (not natively disabled), a press sends no second request, and focus stays on that same button
- **AND** a successful retry shows the table and the count, or the empty text when the list is empty, and, when the admin has not moved focus meanwhile, moves focus to the h1, not to `<body>`
- **AND** a failed retry keeps the alert and "Try again", and, when the admin has not moved focus meanwhile, focus is on "Try again", not on `<body>`
- **AND** a retry that answers 404 shows the not-found state of R7-S9 and, when the admin has not moved focus meanwhile, moves focus to the h1
- **AND** after a failed lookup together with a failed students request, a retry sends the students request and the lookup again, so the title and the flag can be filled
- **AND** below 64rem the count's empty line stays under the heading on the load error and while the retry is pending, so a successful retry's count moves nothing below the header (web-client R42-S5)

#### Scenario: web-admin-teachers/R7-S9 The teacher is not found
- **GIVEN** the students request answers 404 `NOT_FOUND` for an unknown id, a malformed id and the id of a student, in separate runs
- **WHEN** the admin opens `/admin/teachers/<id>` by a direct open
- **THEN** the title reads "Teacher", a danger message with `role="alert"` says "This teacher could not be found." (Russian «Учитель не найден.») and no count or table is shown
- **AND** a link "Back to Teachers" (Russian «К списку учителей») to `/admin` is shown and opens the Teachers page
- **AND** after a retry that answered 404 the h1 has focus, when the admin has not moved focus meanwhile
- **AND** the page is not the application's not-found page and keeps its title bar and rail

#### Scenario: web-admin-teachers/R7-S10 A reload or a direct open finds the title by lookup
- **GIVEN** the admin opens `/admin/teachers/<id>` by reload or by typing the URL, so no row state exists, and the teachers list contains that teacher as "Anna Smith", inactive in one run and active in another
- **WHEN** the page loads, with the lookup response held after the students response, and then released
- **THEN** the students request and the lookup request are both sent at once and, when the students list is not empty, the students are shown without waiting for the lookup, under the title "Teacher" (Russian «Учитель»)
- **AND** when the students list is empty, the page shows the loading text and announces nothing until the lookup settles, then shows the empty text or, for an inactive teacher, the deactivated text (R7-S7), and announces it once
- **AND** when the lookup arrives the title becomes "Anna Smith"
- **AND** when the lookup finds no such teacher, or fails, the students from a 200 response are still shown, the title stays "Teacher", an empty list says "no students yet", and there is no error banner for the lookup
- **AND** a 404 from the students request shows the not-found state (R7-S9) even if the lookup found a teacher with that id

#### Scenario: web-admin-teachers/R7-S11 Back on a phone keeps the search and page of the list
- **GIVEN** the admin is on `/admin?q=an&page=2` below 64rem and opens a teacher's name link
- **WHEN** the teacher page is shown and the admin presses the back button in the title bar
- **THEN** the title bar shows the muted parent line "Teachers", the back button and the teacher's name, and the back button opens `/admin?q=an&page=2` with the search "an" in the field and page 2 shown, and the h1 of the Teachers page is focused
- **AND** after a direct open of the teacher page, or when `from` in the state does not start with `?`, the back button opens `/admin`
- **AND** at 64rem and wider the page has no back button, and the browser's Back returns to the list with the same search and page

#### Scenario: web-admin-teachers/R7-S12 The result is announced once per load
- **GIVEN** the teacher page with a polite status region present from the first render
- **WHEN** the students load, in separate runs with three students, with none and with a failed first load followed by a successful Try again
- **THEN** the region announces "3 students" (the count text), or the empty text of R7-S6 or R7-S7, once per successful load or retry, and announces nothing while loading (a pending lookup with an empty list included) or on a load error
- **AND** the announcement is the same text as the one shown, not a second visible element

#### Scenario: web-admin-teachers/R7-S13 The page fits a phone screen
- **GIVEN** a student with a 40-character email, the time zone "America/Argentina/ComodRivadavia" and a name that wraps, a teacher with a 200-character name, in English and Russian
- **WHEN** the teacher page is shown 360 CSS px wide
- **THEN** each row is a block with the name and the language on the first line and the email and the time zone on the second, with no actions line
- **AND** the title wraps over as many lines as needed without an ellipsis, the count is under it, and the page has no horizontal scroll
- **AND** in Russian at 1024 and 1232 CSS px the table follows web-client R38-S6

#### Scenario: web-admin-teachers/R7-S14 Only an admin reaches the page
- **GIVEN** a logged-in teacher, a logged-in student and a signed-out visitor, one at a time
- **WHEN** each opens `/admin/teachers/<id>`
- **THEN** each goes where the guard sends their role or the login page, as for `/admin`, and no students request is sent

#### Scenario: web-admin-teachers/R7-S15 Session ends on the teacher page
- **GIVEN** the teacher page is shown
- **WHEN** the admin presses "Try again" after an error, or reloads, and a request gets 401
- **THEN** the login page is shown with the translated "your session has ended" message, and after logging in again the admin's page is shown

#### Scenario: web-admin-teachers/R7-S16 A retry leaves focus where the admin moved it
- **GIVEN** the students request failed and the retried one is held, answering 200 with students in one run, 500 in a second and 404 `NOT_FOUND` in a third
- **WHEN** the admin presses "Try again", moves focus to the "Teachers" link of the rail while the request runs, and the answer then arrives
- **THEN** focus stays on "Teachers"
- **AND** the first run shows the table, the second the load-error alert with "Try again", and the third the not-found state of R7-S9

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

#### Scenario: web-admin-teachers/R8-S20 Try again waits for another request
- **GIVEN** a teacher's notice shows a resend error with "Try again", and in a second run a found student's notice (R11) does
- **WHEN** a request of the row's link button is held, and in the second run a request of "Send password link"
- **THEN** "Try again" is natively disabled, has no busy state, and pressing it sends nothing
- **AND** when that request fails, "Try again" is enabled again
- **AND** during its own retry it stays `aria-disabled="true"`, not natively disabled, with focus on it (R8-S7)

#### Scenario: web-admin-teachers/R8-S21 A link answering Send again takes the focus Safari left on the page area
- **GIVEN** "Send again" of a teacher's notice, and in a second run of a found student's notice, is held, with focus on `<main>`
- **WHEN** it is answered 201 `{link}`
- **THEN** the link box replaces the notice and its link field has focus
- **AND** in a further run where the admin moved focus to another control, that control keeps it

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
- **GIVEN** `/admin?q=an&page=2` with a row-action error shown in a teacher's row
- **WHEN** the admin looks a student up, found in one run and not found in another
- **THEN** no teacher-list request is sent, the URL, the search field, the pager and the rows are unchanged and the row-action error stays
- **AND** the section stands first, then a teacher's box shown above the list, then the list's search and pager, and the row-action alert stays after its teacher's row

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
- **AND** in a further run with a row-action error shown in a teacher's row, sending the link keeps it and "Close" of the student's box clears it, while the "No set-password link was received" alert (R2-S24) stays through both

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
