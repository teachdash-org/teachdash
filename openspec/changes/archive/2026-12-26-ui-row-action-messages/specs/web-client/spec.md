# Spec Delta

## MODIFIED Requirements

### Requirement: R2 Translated UI strings

Every string the web client shows to a user SHALL come from the translation resources,
except time zone names, from `Intl` in the UI language. The UI languages are English (`en`)
and Russian (`ru`). The `en` and `ru` resources SHALL each hold every string (R15), and a key
missing in the active language SHALL still show its `en` text. The
`TARGET_ACCOUNT_DEACTIVATED` problem code SHALL have its own translated message in both
languages. Zones SHALL show and match name, offset and IANA id.

#### Scenario: web-client/R2-S1 Page text comes from the translation resources
- **GIVEN** the translation resources are replaced with test values
- **WHEN** the login page and the not-found page are rendered
- **THEN** each page shows the test values
- **AND** no English text from the real resources is shown

#### Scenario: web-client/R2-S2 A Russian string is shown when the UI language is Russian
- **GIVEN** the UI language is `ru` and the `ru` resources hold a value for a key
- **WHEN** a page that shows that key is rendered
- **THEN** the page shows the `ru` value, not the `en` one

#### Scenario: web-client/R2-S3 A key missing in Russian shows the English text
- **GIVEN** the UI language is `ru` and a test `ru` bundle lacks a key that `en` has
- **WHEN** a page that shows that key is rendered
- **THEN** the page shows the `en` text for it

#### Scenario: web-client/R2-S4 Deactivated target account has its own message
- **GIVEN** the backend answers with a problem response with code `TARGET_ACCOUNT_DEACTIVATED`
- **WHEN** the API client handles the response
- **THEN** the caller gets the message "This account is deactivated, so a new link cannot be created."
- **AND** it is not the generic error message

#### Scenario: web-client/R2-S5 Deactivated target account has its Russian message
- **GIVEN** the UI language is `ru` and the backend answers with a problem response with code `TARGET_ACCOUNT_DEACTIVATED`
- **WHEN** the API client handles the response
- **THEN** the caller gets the message from `ru.json` key `errors.TARGET_ACCOUNT_DEACTIVATED`, which is not the `en` text and not the generic message
- **AND** that message reads «Эта учётная запись деактивирована, поэтому новую ссылку создать нельзя.»

#### Scenario: web-client/R2-S6 The time zone select shows name, offset and id
- **GIVEN** the browser's zone and the user's stored zone are "Europe/Moscow", in separate runs with the UI language `en` and `ru`
- **WHEN** each of the five forms with a time zone is shown: the admin's "Add teacher" dialog, the teacher's "Add student" and "Add several students" dialogs, `/join` and `/profile`
- **THEN** the time zone field is a group named by its visible legend "Time zone" (ru «Часовой пояс»), which comes first and names both controls
- **AND** under the legend are, in order, a search input with the visible label "Search zones" (ru «Поиск часового пояса»), the select, whose own label "Time zone" is visually hidden, and the hint; the search input is part of the time zone field, not a form field of its own, and it is marked as controlling the select (`aria-controls`)
- **AND** the chosen option reads "Moscow Standard Time (UTC+03:00), Europe/Moscow" (ru «Москва, стандартное время (UTC+03:00), Europe/Moscow»)
- **AND** the hint under the select, which is part of the select's description, reads "UTC+03:00, Europe/Moscow"
- **AND** every other option of a zone for which `Intl` gives a name has the same form, with that zone's own `longGeneric` name in the UI language and its current offset; the others read as in R2-S13 and R2-S14
- **AND** in a run with the clock fixed in July, the option of "America/New_York" shows the offset "(UTC-04:00)", the one in force then

#### Scenario: web-client/R2-S7 Table rows show the name and the id
- **GIVEN** people with the zones "Europe/Moscow" and "America/Argentina/ComodRivadavia", in separate runs with the UI language `en` and `ru`
- **WHEN** the admin's teacher list, the teacher's Students page and the admin's view of a teacher's students are shown
- **THEN** the Moscow time zone cell has on its first line "Moscow Standard Time (UTC+03:00)" (ru «Москва, стандартное время (UTC+03:00)») and on a second line the visible text "Europe/Moscow", muted and small
- **AND** at 360 CSS pixels both lines of every zone cell wrap and are never cut, and the page has no horizontal scroll

#### Scenario: web-client/R2-S8 Zones are ordered by offset, then by name in the UI language
- **GIVEN** a browser whose zone list (stubbed) holds "Asia/Tokyo", "Africa/Nairobi", "Asia/Riyadh", "Europe/Moscow", "Europe/Minsk", "Etc/GMT+3" and "Etc/GMT+10", and whose own zone is "Europe/Moscow"
- **WHEN** the time zone select is shown with the UI language `en`, and in another run `ru`
- **THEN** in `en` the options are in the order "Etc/GMT+10", "Etc/GMT+3", "UTC", "Asia/Riyadh", "Africa/Nairobi", "Europe/Minsk", "Europe/Moscow", "Asia/Tokyo"
- **AND** in `ru` the order is "Etc/GMT+10", "Etc/GMT+3", "UTC", "Africa/Nairobi", "Europe/Minsk", "Europe/Moscow", "Asia/Riyadh", "Asia/Tokyo"
- **AND** "Europe/Minsk" and "Europe/Moscow", which have the same name and offset, are ordered by id
- **AND** "Europe/Moscow" is preselected and no zone is pinned to the top

#### Scenario: web-client/R2-S9 The search filters by name, id and offset
- **GIVEN** a time zone form in January, the browser's zone "Europe/Moscow" and a zone list (stubbed) that holds "Europe/Moscow", "Asia/Tokyo", "America/New_York", "Asia/Kolkata" and "Etc/GMT-13" (UTC+13:00)
- **WHEN** the user types in the search input, one run for each text: with "Europe/Moscow" chosen, "JAPAN" (UI language `en`), «япония» (`ru`), "tokyo" and "new york"; with "Asia/Tokyo" chosen, "+3", "+03", "utc+3" and "GMT+3"
- **THEN** the options are the zones whose name, id (with `_` read as a space) or offset holds the text, compared case-insensitively, in the order of R2-S8, and the chosen zone, which stays an option and stays chosen
- **AND** "japan", «япония» and "tokyo" leave "Asia/Tokyo" and "Europe/Moscow", "new york" leaves "America/New_York" and "Europe/Moscow", and each of the four offset texts leaves "Europe/Moscow" and "Asia/Tokyo", so "+3" does not match "UTC+13:00"
- **AND** an offset is matched as written "UTC+03:00", "UTC+3", "GMT+03:00" and "GMT+3", with "-" for a negative one and the minutes kept when not zero: "+5:30", "+05:30" and "gmt+5:30" each find "Asia/Kolkata", and "-5" finds "America/New_York"
- **AND** the time zone field adds no status region until its search input first gets focus; from then on the region stays in the page, and it is there, empty, before its text first changes
- **AND** the region announces the number of matching zones, a chosen zone that does not match not counted: in each run above "1 time zone" (ru «1 часовой пояс»); other counts read "{{count}} time zones" (Russian plural forms, R16)
- **AND** clearing the input brings back every zone and empties the announcement, and an input of spaces only counts as empty
- **AND** in each run above the same count shows as muted text between the search input and the select and describes the input, and that text is gone when the input is cleared or holds only spaces

#### Scenario: web-client/R2-S10 A search with no match
- **GIVEN** a time zone form with "Europe/Moscow" chosen, in separate runs with the UI language `en` and `ru`
- **WHEN** the user types "zzzz" in the search input
- **THEN** the muted text "No time zones match" (ru «Подходящих часовых поясов нет») shows between the search input and the select, and describes the input
- **AND** the select offers only the chosen zone, still chosen
- **AND** the status region of R2-S9 announces the same text

#### Scenario: web-client/R2-S11 Enter in the search does not submit
- **GIVEN** each of the five time zone forms with every required field filled and "tokyo" typed in the search input
- **WHEN** the user presses Enter in the search input
- **THEN** no request is sent, the form stays open with its values, and the chosen zone does not change

#### Scenario: web-client/R2-S12 The IANA id is what is sent and stored
- **GIVEN** each of the five time zone forms
- **WHEN** the user finds "Asia/Tokyo" with the search, picks it and submits
- **THEN** the request's `timeZone` is "Asia/Tokyo", with no name or offset
- **AND** `/profile`, opened again against the backend after a save, has "Asia/Tokyo" chosen

#### Scenario: web-client/R2-S13 A zone without a name shows its offset once
- **GIVEN** a teacher whose stored zone is "Etc/GMT+3", for which `Intl` gives only an offset as the name, in separate runs with the UI language `en` and `ru`
- **WHEN** `/profile` is opened, and a table row with that zone is shown
- **THEN** the chosen option and the hint read "UTC-03:00, Etc/GMT+3", and the option of "UTC" reads "UTC+00:00, UTC"
- **AND** the row shows "UTC-03:00" on its first line and "Etc/GMT+3" on the second

#### Scenario: web-client/R2-S14 A zone the browser does not know shows its id
- **GIVEN** a teacher whose stored zone is "Mars/Olympus", which `Intl` rejects
- **WHEN** `/profile` is opened, and a table row with that zone is shown
- **THEN** the chosen option, the hint and the row show "Mars/Olympus" alone, the row on one line, and the page does not fail
- **AND** the option comes after every zone that has an offset
- **AND** saving the profile without touching the field sends `timeZone` "Mars/Olympus"

#### Scenario: web-client/R2-S15 A UI language switch keeps the choice and the query
- **GIVEN** `/profile`, and in another run `/join`, with the UI language `en`, "Asia/Tokyo" chosen and "tokyo" typed in the search input
- **WHEN** the user switches the UI language to `ru`
- **THEN** "Asia/Tokyo" stays chosen and the input still holds "tokyo"
- **AND** the options and the hint are written in Russian, in the order for `ru`

#### Scenario: web-client/R2-S16 The search is disabled while the profile saves
- **GIVEN** a logged-in teacher on `/profile`
- **WHEN** a profile save is still running
- **THEN** the search input and the time zone select are both disabled

### Requirement: R31 Shared page and form feedback
Each page or form banner SHALL show localized text and a decorative tone icon. Error banners SHALL use `role="alert"`; neutral and success ones `role="status"`. An offered retry SHALL be a separate action. Field descriptions SHALL follow R17 and R30. Guarded startup SHALL show plain localized loading text in the page body while the session is being checked. After an action, neutral and success messages SHALL use a status region already there, except R31-S10, S11. A repeated Copy is announced.

#### Scenario: web-client/R31-S1 Banner semantics follow the tone
- **GIVEN** a banner with a success, neutral or error tone
- **WHEN** the banner is rendered
- **THEN** the localized text remains available, with the shared check, info or alert icon respectively hidden from assistive technology
- **AND** only the error banner has `role="alert"`, and the other two have `role="status"`

#### Scenario: web-client/R31-S2 A page error is announced in its page
- **GIVEN** separate runs with login reachability failure, an incomplete set-password link, an admin row action failure, and logout failure on Profile or a role cabinet
- **WHEN** the page detects the failure
- **THEN** the existing localized message is an alert below the page heading or, for an admin row action, in the row of its teacher (above the list when web-admin-teachers R4-S22 puts it there)
- **AND** a login notice that the session ended is a neutral status when shown

#### Scenario: web-client/R31-S3 Form-level errors belong to the affected form
- **GIVEN** separate runs with a request failure requiring a form-level message in login, set-password, Add teacher, the profile details form or the profile password form
- **WHEN** that form is submitted and the request fails
- **THEN** the affected form shows its existing localized error as an alert and the other form on Profile does not receive that alert
- **AND** when a request yields only accepted field errors, the affected form shows no form-level alert or status message for that submission, and the focus and descriptions follow web-client R17 and R30

#### Scenario: web-client/R31-S4 Retry is outside the alert
- **GIVEN** separate runs where guarded startup, the admin list, or native-language choices in Add teacher or Profile fail to load
- **WHEN** the failure is shown
- **THEN** the localized error is an alert in the affected area and the Try again button is available outside the alert
- **AND** activating Try again repeats the failed operation and removes the error after a successful response

#### Scenario: web-client/R31-S5 Startup loading is plain text
- **GIVEN** a held current-user request on a role cabinet route (for example `/teacher`), `/profile`, `/login` and the root redirect `/`, in separate runs in English and Russian
- **WHEN** the route starts
- **THEN** the main page body shows `ui.loading` as “Loading…” or «Загрузка…» in plain text without a banner, spinner or skeleton

#### Scenario: web-client/R31-S6 Successful changes announce their own message
- **GIVEN** a logged-in user on Profile
- **WHEN** the details form is saved or the password form succeeds, one run per form
- **THEN** that form shows its existing localized success message as a status

#### Scenario: web-client/R31-S7 The status region is there before its message
- **GIVEN** separate runs on the profile details form, the profile password form, Courses, a Course's lesson list and its students list, Lesson parts, a student's Lesson access page, the assign student dialog while it loads, the issued-link box, and the join-link panel with a link
- **WHEN** the user's action ends with a success or neutral message: a save, a change, a create, rename, move or delete, an assign or unassign, an open or close, a dialog list that offers no student, a Copy, or a replaced join link
- **THEN** in every run a status element with no content is in the page or dialog before the action's first message
- **AND** that same element then holds the message; a progress status ("opening", "closing") is written over any earlier text and replaced by its result in that element
- **AND** on Courses, after a rename, pressing "Rename" again leaves that element empty while the dialog is open, and a rename with the same title puts the same text into it again

#### Scenario: web-client/R31-S8 A repeated Copy is announced again
- **GIVEN** an issued-link box showing its copy status, in separate runs "Copied" and the copy-by-hand text
- **WHEN** the user presses "Copy" again
- **THEN** in both runs the copy status region is empty at once and holds the same text again about 100 ms later
- **AND** on the first press the text shows without that wait, and in the copy-by-hand run the link field is focused and selected without it
- **AND** when within the 100 ms the box is closed, the link changes or the owner starts a request, no copy status appears; another press within it gives one text only, about 100 ms after that last press

#### Scenario: web-client/R31-S9 An empty region takes no space
- **GIVEN** Courses with a course, a Course with lessons and students, Lesson parts, a student's Lesson access page, Profile and an issued-link box, each with its empty status region and no status message
- **WHEN** the screen is shown
- **THEN** every one of these screens has at least one status element with no content, and removing its empty status regions from the page would move or resize no visible element
- **AND** those regions are hidden neither with `display: none` nor with `visibility: hidden`

#### Scenario: web-client/R31-S10 One of alert and status message at a time
- **GIVEN** the profile details form, and in a second run the profile password form, showing the error alert of a failed request
- **WHEN** the next submit succeeds, its response held for a moment
- **THEN** while it is held the form has no alert and has an empty status element, and that element then holds the success message
- **AND** when a later submit fails, the form shows the alert and no status message
- **AND** on Lesson access, a press after an error replaces the alert with the "opening" or "closing" status at once, and the success that follows is in that same element

#### Scenario: web-client/R31-S11 A join-link message arrives with its box
- **GIVEN** the join-link panel without a link, and in a second run with a link
- **WHEN** the teacher creates a link, or turns it off
- **THEN** in both runs the translated "created" or "off" message is a status in the box that is already there
- **AND** focus is on the link field or on "Create link"
- **AND** a message that arrives with its page, dialog body or block, or that replaces an alert, needs no status region there before it

#### Scenario: web-client/R31-S12 A retry banner fills its column
- **GIVEN** at 1280 and at 360 CSS px, in separate runs: `/teacher`, `/teacher/courses/c1` and `/student/courses/c1` with a failed load; the join-link panel whose link fails to load; two stacked banners: a success banner over a failed list reload on `/teacher`; and a failed row action together with a failed list reload on `/teacher/students`
- **WHEN** the failures are shown
- **THEN** each error banner with a "Try again" is as wide as its column, and two stacked banners have the same width and left edge
- **AND** in the join-link panel the banner is as wide as the panel's content
- **AND** on `/teacher/students` the row action's alert is in the full-span row after its student, below the reload banner, which stays above the list
- **AND** "Try again" is below its banner, at the banner's left edge and at its own width, not stretched
- **AND** the page has no horizontal scroll

### Requirement: R32 Admin modal dialog dismissal and focus

Admin dialogs SHALL be native modals named by their titles and set initial focus as described below. Localized header Close, the footer dismissal action and Escape SHALL dismiss an idle dialog and restore opener focus. Escape SHALL first dismiss a visible tooltip without moving focus. The dialog SHALL stay open during the action request. Focus after the request SHALL follow the scenarios.

#### Scenario: web-client/R32-S1 The first field or safe action receives focus
- **GIVEN** a logged-in admin and an available teacher to deactivate
- **WHEN** the admin opens Add teacher and the deactivate confirmation in separate runs
- **THEN** each is a modal named by its visible title
- **AND** Name has focus in Add teacher and Keep active has focus in the confirmation, with Keep active before Deactivate in the footer order

#### Scenario: web-client/R32-S2 Idle dismissals return focus to the opener
- **GIVEN** an idle Add teacher or deactivate dialog opened by its page action, with a run for each dismissal method and UI language, and with the tooltip hidden for the Escape run
- **WHEN** the admin activates the header button named “Close dialog” or «Закрыть диалог», presses footer Cancel in Add teacher or Keep active in the confirmation, or presses Escape
- **THEN** the dialog closes without sending its action request, and focus returns to the element that opened it

#### Scenario: web-client/R32-S3 A running request keeps the dialog open
- **GIVEN** a held create or deactivate request after the corresponding dialog is submitted
- **WHEN** the admin tries to use either dismissal button, presses Escape three times in a row, also with focus on `<body>`, and the native modal is then closed by a script, as a browser may still do
- **THEN** header Close and the footer dismissal action (Cancel in Add teacher or Keep active in the confirmation) are disabled, the action keeps its existing busy treatment, and the dialog stays open or recovers from the native close while the request is running
- **AND** the Escape presses give no native `cancel` and no native `close` event on the dialog, which stays the open modal throughout them
- **AND** the header Close tooltip stays hidden
- **AND** after a failed request, in a dialog that stays open (Add teacher), one Escape closes it again as when idle (R32-S2)

#### Scenario: web-client/R32-S4 The replacement action receives focus after deactivation
- **GIVEN** a logged-in admin who opened a teacher's deactivate dialog
- **WHEN** confirmation succeeds and the refreshed row replaces Deactivate with Reactivate
- **THEN** focus goes to Reactivate if it was lost or was still on Deactivate when it disappeared
- **AND** if the admin moved focus to another available control before the replacement, that control keeps focus

#### Scenario: web-client/R32-S5 A create error keeps the keyboard flow in the dialog
- **GIVEN** the admin entered valid values in Add teacher and the request will fail with a form-level error
- **WHEN** the admin submits the form and the error arrives
- **THEN** the dialog stays open with its entered values and its localized error alert
- **AND** keyboard focus is on the control that had it when the request started, else on "Create teacher" (R29-S9), and the normal tab order of the dialog is available again

#### Scenario: web-client/R32-S6 A deactivation error returns focus to the opener
- **GIVEN** the admin opened the deactivate dialog and the request will fail while the original Deactivate action remains available
- **WHEN** the admin confirms and the error arrives
- **THEN** the dialog closes, the localized error appears as an alert in the teacher's row, and focus returns to the original Deactivate action

#### Scenario: web-client/R32-S7 Escape dismisses the tooltip before dismissing the modal
- **GIVEN** an idle Add teacher or deactivate dialog in the running app, in a browser with hover support, with the localized tooltip revealed by keyboard focus on Close or pointer hover while another control in the dialog keeps focus, in separate runs per dialog and reveal method
- **WHEN** the admin presses Escape
- **THEN** the tooltip hides, the dialog stays open and focus remains on the control that held it
- **AND** pressing Escape again closes the dialog without sending its action request and returns focus to its opener
- **AND** displaying and positioning the tooltip does not violate the app's style Content Security Policy
