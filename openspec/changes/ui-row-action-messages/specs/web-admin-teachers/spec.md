# Spec Delta

## MODIFIED Requirements

### Requirement: R4 Deactivate and reactivate

Deactivating SHALL first open a dialog naming the teacher and the loss (R4-S1); only confirming sends it, once. Reactivating SHALL need no confirmation and shows a link (R3) or notice (R8). Both, even failed, SHALL reload the list. A row action error SHALL show in its row, else above the list, where any row action clears it. In a row, its next action or saved address, a resend's link box, a create, Close, Try again or view change SHALL clear it; a next-step one outlasts the last three (R4-S10).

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
