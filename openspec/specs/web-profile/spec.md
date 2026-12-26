# web-profile Specification

## Purpose
The profile page of the web client, where a logged-in user of any role changes their
own name, time zone and password, and a teacher also changes their native language.

## Requirements

### Requirement: R1 Profile page for every role

The web client SHALL show a profile page at `/profile` to a logged-in user of any role;
an anonymous visitor gets the login page. The page SHALL show the user's email as plain
text, a profile form and a password form. Below 64rem the title bar SHALL show a
localized parent line and a Back control that opens the signed-in role's landing page.
At 64rem and wider the rail provides that destination. At every width the Profile menu
shows the user's name (web-client R36). All text SHALL come from the translation resources.

#### Scenario: web-profile/R1-S1 Each role opens the profile
- **GIVEN** a logged-in admin, a logged-in teacher and a logged-in student, one at a time
- **WHEN** each opens `/profile` and then opens the Profile menu, in separate runs below 64rem and at 64rem and wider
- **THEN** each stays on the profile page and sees their own name in the menu head

#### Scenario: web-profile/R1-S2 Anonymous visitor gets the login page
- **GIVEN** nobody is logged in
- **WHEN** `/profile` is opened
- **THEN** the login page is shown

#### Scenario: web-profile/R1-S3 Page shows the current values
- **GIVEN** a logged-in teacher "Anna Smith" with email "anna@example.com" and time zone "Europe/Moscow"
- **WHEN** `/profile` is rendered
- **THEN** "anna@example.com" is shown as text and not in a field
- **AND** the name field holds "Anna Smith", the time zone select has "Europe/Moscow" selected, and the three password fields are empty

#### Scenario: web-profile/R1-S4 Back to cabinet opens the user's own cabinet
- **GIVEN** a logged-in admin, teacher and student in separate runs below 64rem in English and Russian
- **WHEN** each opens `/profile` directly, also entering `/Profile/` in a separate run
- **THEN** the title bar presents the localized role destination above its Profile heading and the Back button has a localized accessible name that includes that destination
- **AND** before activating Back, on a hover-capable input at narrow width, hovering it for the tooltip delay or bringing keyboard-visible focus to it shows "Back" or «Назад» where a safe placement fits. The tooltip stays within the viewport inset and clear of the trigger, its focus ring and the first Profile content row, and stays hidden when no safe placement fits
- **AND** Escape dismisses the visible tooltip without changing focus, and a primary touch input keeps it hidden while retaining the localized accessible name
- **WHEN** the user activates Back
- **THEN** the page opens `/admin`, `/teacher` or `/student` for the respective role and focus moves to its h1

#### Scenario: web-profile/R1-S5 Page fits a phone
- **GIVEN** a logged-in teacher with a 200-character name and a 360-pixel-wide screen
- **WHEN** `/profile` is opened, and then `/teacher`
- **THEN** neither page has a horizontal scroll

#### Scenario: web-profile/R1-S6 Profile waits for the startup check
- **GIVEN** the request for the current user is still running
- **WHEN** `/profile` is opened
- **THEN** the loading state is shown, and neither the login page nor the profile

#### Scenario: web-profile/R1-S7 Startup error on the profile page
- **GIVEN** the request for the current user fails with a network error
- **WHEN** `/profile` is opened
- **THEN** the translated startup error with a "Try again" button is shown, as on a cabinet page

#### Scenario: web-profile/R1-S8 The rail's first item replaces Back to cabinet at 64rem and wider
- **GIVEN** a logged-in student on `/profile` at 64rem and wider, and in a separate run a logged-in admin
- **WHEN** the person opens the page
- **THEN** the page has the desktop rail and no title bar Back control
- **WHEN** the person activates the rail's first item
- **THEN** the student's rail item opens `/student` and the admin's rail item "Teachers" opens `/admin`

### Requirement: R2 Change name and time zone

The profile form SHALL have required name and time zone fields with the current values and a "Save" button. A teacher's form SHALL also have a required native language select, holding the stored language, which it always includes, with options ordered by shown name. On success the form, header and current-user state SHALL show the returned values and a translated success message. A failed save SHALL show a translated message and keep the header.

#### Scenario: web-profile/R2-S1 Saved profile survives a reload
- **GIVEN** a logged-in teacher "Anna" on `/profile`
- **WHEN** the teacher sets name "Anna S." and time zone "Asia/Dubai", presses "Save" and reloads the page
- **THEN** the header shows "Anna S.", the name field holds "Anna S." and the select has "Asia/Dubai" selected

#### Scenario: web-profile/R2-S2 Form and header show what the backend returned
- **GIVEN** a logged-in teacher on `/profile`, and the backend answers a save with name "Anna S." and time zone "Asia/Dubai"
- **WHEN** the teacher types "  Anna S.  " as the name and presses "Save"
- **THEN** the name field and the header show "Anna S." without a reload, and a translated success message is shown
- **AND** the request carried the name, the time zone and the native language

#### Scenario: web-profile/R2-S3 Success message goes away on the next edit
- **GIVEN** the success message is shown after a save
- **WHEN** the teacher changes the name field, and in a second run the time zone select
- **THEN** in both runs the success message is no longer shown
- **AND** until that edit of the form the message stays

#### Scenario: web-profile/R2-S4 An empty name is not sent
- **WHEN** the name field is emptied and "Save" is pressed
- **THEN** no request is sent

#### Scenario: web-profile/R2-S5 Values the backend rejects
- **GIVEN** a logged-in teacher on `/profile`, and in a second run a logged-in student, and the backend answers a save with status 400 and code `VALIDATION_FAILED`
- **WHEN** the user presses "Save"
- **THEN** for the teacher a translated message asks to check the name, the time zone and the native language, and for the student it asks to check the name and the time zone
- **AND** the fields keep what the user typed, the header keeps the old name, and the form can be submitted again

#### Scenario: web-profile/R2-S6 Save that fails for another reason
- **GIVEN** a save fails with a network error, a 500, or a 403 with code `CSRF_INVALID`, or is answered 200 with a body that is not a user (web-auth/R2-S7), one at a time
- **WHEN** the teacher presses "Save"
- **THEN** each time a translated error is shown, the login page is not shown, the header keeps the old name, and the form can be submitted again
- **AND** after the 200 that is not a user the fields keep what the teacher typed and no success message is shown

#### Scenario: web-profile/R2-S7 Stored time zone the browser does not list
- **GIVEN** a logged-in teacher with stored time zone "Europe/Kiev", and a browser whose list of time zones (stubbed in the test) does not contain it
- **WHEN** `/profile` is rendered and the teacher changes only the name and presses "Save"
- **THEN** the select has "Europe/Kiev" selected, and the request carries time zone "Europe/Kiev"
- **AND** the time zone select always includes the stored time zone of the user

#### Scenario: web-profile/R2-S8 A second press while saving sends nothing
- **GIVEN** a save request is still running
- **WHEN** the same button, now labelled with its busy label (`profile.saving`, web-client R29), is pressed again
- **THEN** only one request is sent
- **AND** that button is disabled and has `aria-busy="true"`

#### Scenario: web-profile/R2-S9 A teacher changes the native language
- **GIVEN** a logged-in teacher with native language "ru" on `/profile`, and the backend lists the languages "de", "en" and "ru"
- **WHEN** the page is rendered, the teacher selects the language named "German" and presses "Save", and the page is reloaded
- **THEN** before the change the select has the language named "Russian" selected and offers exactly "English", "German" and "Russian", in this order
- **AND** the options are the codes returned by `GET /api/languages`, shown with names from the translation resources
- **AND** the request carried the native language "de", and after the reload the select has "German" selected

#### Scenario: web-profile/R2-S10 Students and admins have no language select
- **GIVEN** a logged-in student with native language "ru", and a logged-in admin, one at a time
- **WHEN** each opens `/profile`, changes the name and presses "Save"
- **THEN** neither page has a native language select, and each request carried the name and the time zone and no native language

#### Scenario: web-profile/R2-S11 A language the backend rejects
- **GIVEN** a logged-in teacher on `/profile`, and the backend answers a save with status 400, code `VALIDATION_FAILED` and `errors` `[{field: "nativeLanguage", code: "INVALID_FORMAT"}]`
- **WHEN** the teacher presses "Save"
- **THEN** the translated message for `INVALID_FORMAT` is shown at the language select (web-client R17), the select keeps the value the teacher chose, and the form can be submitted again

#### Scenario: web-profile/R2-S12 The language list does not load
- **GIVEN** a logged-in teacher with native language "ru" on `/profile`, and loading the languages fails
- **WHEN** the page is rendered, and the teacher changes the name and presses "Save"
- **THEN** a translated error with a "Try again" button is shown next to the select, the select offers only the stored language "ru", the rest of the form works, and the request carries the native language "ru"

#### Scenario: web-profile/R2-S13 Try again loads the list
- **GIVEN** a logged-in teacher with native language "ru" on `/profile`, loading the languages fails once and then lists "de", "en" and "ru"
- **WHEN** the page is rendered and the teacher presses "Try again"
- **THEN** the error is gone and the select offers exactly "English", "German" and "Russian", in this order, with "Russian" selected

#### Scenario: web-profile/R2-S14 A language with no name shows its code
- **GIVEN** a logged-in teacher with native language "sv" on `/profile`, the backend lists the languages "de" and "sv", and the translation resources have no name for "sv"
- **WHEN** the page is rendered
- **THEN** the select offers "German" and "sv", with "sv" selected
- **AND** a code with no name is shown as the code itself, and the stored language is offered whether or not the list holds it

#### Scenario: web-profile/R2-S15 The current-user state gets the new language
- **GIVEN** a logged-in teacher with native language "ru" on `/profile`, the backend lists "de", "en" and "ru" and answers a save with native language "de"
- **WHEN** the teacher selects "German", presses "Save", leaves `/profile` by a link inside the app and comes back, without a page reload
- **THEN** the select has "German" selected, and no new current-user request was made

#### Scenario: web-profile/R2-S16 Native language options follow the shown names
- **GIVEN** a logged-in teacher with native language "fr" on `/profile` in `en`, and the backend lists "de", "en", "es", "fr" and "ru" in this order
- **WHEN** the page is rendered
- **THEN** the options are "English", "French", "German", "Russian", "Spanish", in this order, with "French" selected
- **AND** after the teacher chooses "German" without saving and switches the UI language to `ru`, the options are «Английский», «Испанский», «Немецкий», «Русский», «Французский», in this order, and «Немецкий» is still selected

### Requirement: R3 Change password

The password form SHALL ask for the current password and for the new password twice,
with a "Change password" button. Before sending it SHALL check that the new passwords
match and have 8 characters or more and 72 bytes or fewer. On success the user SHALL
stay logged in, the fields SHALL be emptied, and a translated message SHALL say that
other devices were logged out. The forms keep their own values and messages; while one
is sending, the other's button SHALL be disabled.

#### Scenario: web-profile/R3-S1 Password change keeps the user logged in
- **GIVEN** a logged-in teacher with password "teacher-pass-1" on `/profile`
- **WHEN** the teacher enters "teacher-pass-1" as the current password and "teacher-pass-2" twice as the new one, and presses "Change password"
- **THEN** the profile page stays, and a profile save made right after it succeeds
- **AND** after logging out the teacher can log in with "teacher-pass-2" and not with "teacher-pass-1"

#### Scenario: web-profile/R3-S2 Success empties the fields
- **GIVEN** the backend answers a password change with status 204
- **WHEN** the form is submitted with a current password and a valid new password entered twice
- **THEN** the request carried the current and the new password, the three fields are empty, and a translated success message says that the password was changed and other devices were logged out
- **AND** the message goes away when a password field is edited

#### Scenario: web-profile/R3-S3 New passwords that differ are not sent
- **WHEN** the two new password fields differ and the form is submitted
- **THEN** a translated "passwords do not match" message is shown and no request is sent

#### Scenario: web-profile/R3-S4 A short new password is not sent
- **WHEN** a 7-character new password is entered twice and the form is submitted
- **THEN** a translated "at least 8 characters" message is shown and no request is sent

#### Scenario: web-profile/R3-S5 A new password over 72 bytes is not sent
- **WHEN** a new password of 40 Cyrillic letters (80 bytes) is entered twice and the form is submitted
- **THEN** a translated "password is too long" message is shown and no request is sent

#### Scenario: web-profile/R3-S6 Wrong current password
- **GIVEN** the backend answers with status 400, code `WRONG_PASSWORD` and no `errors` (web-client R17)
- **WHEN** the form is submitted
- **THEN** the translated message for `WRONG_PASSWORD` is shown, the fields keep their values, and the form can be submitted again

#### Scenario: web-profile/R3-S7 New password the backend rejects
- **GIVEN** the backend answers with status 400, code `VALIDATION_FAILED` and no `errors` (web-client R17)
- **WHEN** the form is submitted
- **THEN** a translated message asks to check the passwords, without saying which one, and the form can be submitted again

#### Scenario: web-profile/R3-S8 Password change that fails for another reason
- **GIVEN** a password change fails with a network error, a 500, or a 403 with code `CSRF_INVALID`, one at a time
- **WHEN** the form is submitted
- **THEN** each time a translated error is shown, the login page is not shown, the fields keep their values, and the form can be submitted again

#### Scenario: web-profile/R3-S9 A second press while changing sends nothing
- **GIVEN** a password change request is still running
- **WHEN** the same button, now labelled with its busy label (`profile.changingPassword`, web-client R29), is pressed again
- **THEN** only one request is sent
- **AND** that button is disabled and has `aria-busy="true"`

#### Scenario: web-profile/R3-S10 The two forms do not affect each other
- **GIVEN** the backend answered the password change with status 400, code `WRONG_PASSWORD` and `errors` `[{field: "currentPassword", code: "WRONG_PASSWORD"}]`, so the password form shows the `WRONG_PASSWORD` message under the current password field, and the form holds typed passwords
- **WHEN** the teacher changes the name and presses "Save"
- **THEN** the save request carries only the name, the time zone and the native language, the profile form shows its success message, and the password form keeps its message and its values
- **AND** editing the new password field afterwards keeps the `WRONG_PASSWORD` message, editing the current password field removes it, and both leave the profile form's success message

#### Scenario: web-profile/R3-S11 One form waits while the other is sending
- **GIVEN** a password change request is still running
- **WHEN** the teacher looks at the profile form, and in a second run a save is running and the teacher looks at the password form
- **THEN** in both runs the other form's button is disabled until the request ends, and enabled after it
- **AND** that other button is not marked busy (no `aria-busy="true"`) and keeps its idle label

### Requirement: R4 Session ended on the profile page

When a request from either form gets 401, the web client SHALL show the login page with
the translated "your session has ended" message (web-auth R6). After the user logs in
again without reloading, `/profile` SHALL be shown, whatever the user's role, except as web-auth R15 says.

#### Scenario: web-profile/R4-S1 A profile save with an ended session
- **GIVEN** a logged-in teacher on `/profile`, and the backend answers a save with 401 and code `UNAUTHENTICATED`
- **WHEN** the teacher presses "Save"
- **THEN** the login page is shown with the translated "your session has ended" message

#### Scenario: web-profile/R4-S2 A password change with an ended session
- **GIVEN** a logged-in teacher on `/profile`, and the backend answers a password change with 401 and code `UNAUTHENTICATED`
- **WHEN** the teacher presses "Change password"
- **THEN** the login page is shown with the translated "your session has ended" message

#### Scenario: web-profile/R4-S3 After logging in again the profile is shown
- **GIVEN** the session ended on `/profile` and the login page is shown
- **WHEN** a student logs in on that page
- **THEN** `/profile` is shown with the student's values

### Requirement: R5 Focus after a request ends

When a form request ends, focus SHALL return to the form control that had it at the start, or to the submit button when none had it (Safari, Firefox on macOS and touch do not focus a clicked button), never to `<body>`; after a password success, to "Change password". The restore SHALL run once the fields are enabled; web-client R17 focus on an errored field SHALL win; a form no longer connected, or focus the person moved to another control during the request, SHALL get none.

#### Scenario: web-profile/R5-S1 Save from the button keeps focus on it
- **GIVEN** a logged-in teacher on `/profile`, the "Save" button focused, and the save request is held
- **WHEN** the button is pressed with the keyboard, the request is answered successfully and the request ends
- **THEN** the focus is on "Save" and the success message is shown
- **AND** the fields were disabled while the request ran (web-client R13-S4 still holds)
- **AND** the same end state holds in `desktop-chromium`, `phone-chrome` and `phone-safari`

#### Scenario: web-profile/R5-S2 Enter in a field returns focus to that field
- **GIVEN** a logged-in teacher on `/profile` with the focus in the name field, and the save request is held
- **WHEN** the teacher presses Enter and the request ends, in one run with success and in another with a 500
- **THEN** in both runs the focus is on the name field
- **AND** in the second run a translated error is shown and the form can be submitted again
- **AND** the same end state holds in `desktop-chromium`, `phone-chrome` and `phone-safari`

#### Scenario: web-profile/R5-S3 A field error keeps the focus R17 gives it
- **GIVEN** a logged-in teacher on `/profile` with the focus on "Save", and the backend answers the save with status 400, code `VALIDATION_FAILED` and `errors` `[{field: "nativeLanguage", code: "INVALID_FORMAT"}]`
- **WHEN** "Save" is pressed and the request ends
- **THEN** the focus is on the native language select, not on "Save" (web-client R17-S3), in both orders of the restore effect and the R17 focus effect

#### Scenario: web-profile/R5-S4 A password change puts focus on its button
- **GIVEN** a logged-in teacher on `/profile` with the three password fields filled and the focus in the repeat password field, and the backend answers the password change with 204
- **WHEN** the teacher presses Enter and the request ends
- **THEN** the three fields are empty, the success message is shown and `document.activeElement` is the "Change password" button (Vitest asserts the element itself, not only that it is not `<body>`; the Playwright run checks it in all three projects)

#### Scenario: web-profile/R5-S5 A failed password change returns focus to the control that had it
- **GIVEN** a logged-in teacher on `/profile` with the focus on "Change password", and the backend answers the password change with status 400, code `WRONG_PASSWORD` and no `errors`
- **WHEN** the button is pressed and the request ends
- **THEN** the translated `WRONG_PASSWORD` message is shown, the fields keep their values and the focus is on "Change password"
- **AND** in a second run with `errors` `[{field: "currentPassword", code: "WRONG_PASSWORD"}]` the focus is on the current password field (web-client R17)
- **AND** the same end state holds in `desktop-chromium`, `phone-chrome` and `phone-safari`

#### Scenario: web-profile/R5-S6 A click that does not focus the button still ends on it
- **GIVEN** a logged-in teacher on `/profile` in any of the three Playwright projects, with the test making sure no control is focused at submit (it blurs the button or prevents the focus on `mousedown`, and asserts `document.activeElement` is `<body>` when the request starts), and the save request is held
- **WHEN** the "Save" button is clicked and the request ends
- **THEN** `document.activeElement` is "Save" and the success message is shown; the same run for "Change password" with a 400 `WRONG_PASSWORD` ends on "Change password"
- **AND** the same branch holds in a Vitest case: a submit via `fireEvent.submit` with `<body>` active ends on the submit button

#### Scenario: web-profile/R5-S7 A form that is gone gets no restore
- **GIVEN** `ProfilePage` rendered with a held save request
- **WHEN** the page is unmounted (a navigation or a 401 that leaves the page) and the request then ends
- **THEN** nothing throws, no focus is moved to a detached element and `document.activeElement` is not changed by the restore
- **AND** in a second case the form stays mounted but the remembered element is removed from the document while the request runs, and the restore moves no focus to it (the `isConnected` guard is reached)

#### Scenario: web-profile/R5-S8 Focus the person moved during the request stays
- **GIVEN** a logged-in teacher on `/profile` with the three password fields filled and the focus on "Change password", and the password change is held
- **WHEN** the button is pressed, the teacher moves focus to the name field while the request runs, and the request ends
- **THEN** the focus is on the name field, not on "Change password"

### Requirement: R6 Empty password fields show inline errors

The password form SHALL have `noValidate` and a `repeat` key in `useFieldErrors`. After a submit an empty field SHALL show `fieldErrors.REQUIRED` as its description (web-client R30), never together with the mismatch hint. No request SHALL be sent while a field is empty or has a hint, and the first field with any error (hook or hint) SHALL take focus. Editing a field clears its message. Login, set-password and join mark empty fields as web-auth R1, R5 and R7 say.

#### Scenario: web-profile/R6-S1 An empty submit marks all three fields
- **GIVEN** a logged-in teacher on `/profile` with the three password fields empty, in `en` and in `ru`
- **WHEN** "Change password" is pressed
- **THEN** each field is `aria-invalid="true"` and shows "Fill this in." (Russian «Заполните это поле.») under it as its description, no request is sent, the password form's `noValidate` is set so no browser bubble shows, and the focus is on the current password field

#### Scenario: web-profile/R6-S2 Only the empty fields are marked
- **GIVEN** the current password and the new password are filled (the new one valid) and the repeat field is empty
- **WHEN** "Change password" is pressed
- **THEN** only the repeat field shows the REQUIRED message and has focus, and no request is sent

#### Scenario: web-profile/R6-S3 A field's message goes away when it is edited
- **GIVEN** an empty submit has marked the three fields
- **WHEN** the teacher types a character into the current password field
- **THEN** that field's message and `aria-invalid` are gone, the other two fields keep theirs, and the focus stays on the current password field

#### Scenario: web-profile/R6-S4 Login and set-password show the shared required message
- **GIVEN** the login page and the set-password page with a valid link, each with empty fields
- **WHEN** each form is submitted
- **THEN** the browser's own validation message is not shown, the fields keep `required`, each empty field shows `fieldErrors.REQUIRED` under it and no request is sent

#### Scenario: web-profile/R6-S5 An empty repeat field and a bad new password in one submit
- **GIVEN** the current password is filled, the new password is too short (for example "abc") and the repeat field is empty
- **WHEN** "Change password" is pressed
- **THEN** no request is sent, the focus is on the new password field (the first field with an error, web-client R14-S12) and the repeat field shows `fieldErrors.REQUIRED` (not the mismatch hint)
- **AND** with the current password empty as well, the focus is on the current password field, which shows REQUIRED, and the other two keep their messages
