## MODIFIED Requirements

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
