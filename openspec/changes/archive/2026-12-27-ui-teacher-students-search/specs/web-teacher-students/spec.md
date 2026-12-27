# Spec Delta

## ADDED Requirements

### Requirement: R11 Search and pager on the Students page
`/teacher/students` SHALL have a labelled search field and, over 20 matches, a pager above and below the table, as web-admin-teachers R6, except the text "Nothing found." and h1 focus after a retry. The field and top pager precede the rows in Tab order. The count SHALL be the matching total. A just-added student off the shown page SHALL be first too. A search or page change ends every pin and badge and drops row alerts, late ones too, and the removal message. Focus stays on a named control.

#### Scenario: web-teacher-students/R11-S1 The search field is labelled
- **GIVEN** a teacher opens `/teacher/students`, in `en` and in `ru`
- **WHEN** the page is loaded
- **THEN** there is a landmark with role `search` holding a text field named "Search students by name or email" (in `ru` «Поиск учеников по имени или электронной почте»), with no placeholder and `maxLength` 200
- **AND** the label is visible above the field, the search icon is inside the field and decorative, and the list request carries `page=0`, `size=20` and no `q`

#### Scenario: web-teacher-students/R11-S2 Typing searches after a pause
- **GIVEN** the list is shown
- **WHEN** the teacher types "ann" faster than 300 ms apart and then pauses
- **THEN** exactly one request is sent to `GET /api/teacher/students`, with `q=ann`, `page=0` and `size=20`, once the pause passes 300 ms
- **AND** the URL is `?q=ann` and the browser history has no extra entry for it

#### Scenario: web-teacher-students/R11-S3 The search is kept in the URL
- **GIVEN** the teacher searched "ann", then reloaded `/teacher/students?q=ann`, and in another run returned to it with the browser's Back
- **WHEN** the page loads
- **THEN** the field holds "ann", the list request carries `q=ann` and the rows are those of that search

#### Scenario: web-teacher-students/R11-S4 The field stays in the loading, empty and error states
- **GIVEN** the list request is held, in a second run answered with no items and `total` 0, and in a third with a server error, in `en` and `ru`
- **WHEN** the teacher opens `/teacher/students`
- **THEN** the search field is shown in all three states
- **AND** the empty state has count 0, no table and "No students yet. Use “Add student” above to add the first one." (in `ru` «Учеников пока нет. Добавьте первого с помощью кнопки «Добавить ученика» выше.»), and "Nothing found." is not shown

#### Scenario: web-teacher-students/R11-S5 A search with no match
- **GIVEN** the list is shown with a homework total in the header, and `q=zzz` is answered with no items and `total` 0, in `en` and `ru`
- **WHEN** the teacher types "zzz"
- **THEN** the list area shows "Nothing found." («Ничего не найдено.») and a secondary "Clear search" button («Сбросить поиск»), with no table, no pager and no "no students yet" message
- **AND** the heading's count is 0 and no homework total or count failure line is shown

#### Scenario: web-teacher-students/R11-S6 Clear search
- **GIVEN** the no-match state for `/teacher/students?q=zzz`
- **WHEN** the teacher presses "Clear search"
- **THEN** the field is empty and has focus, the URL is the bare path, and page 1 without a search is loaded
- **AND** the button is gone and the status region reads "N students found" for the whole list when the response arrives

#### Scenario: web-teacher-students/R11-S7 A search is announced once
- **GIVEN** the page is loaded and the list's status region is empty
- **WHEN** the teacher searches and the answer has 3 students, then searches with no result
- **THEN** the region reads "3 students found" and then "Nothing found" (in `ru` «Ничего не найдено»)
- **AND** for 1, 3 and 5 students it reads "1 student found", "3 students found" and "5 students found", in `ru` «Найден 1 ученик», «Найдено 3 ученика» and «Найдено 5 учеников»
- **AND** it stayed empty after the first load, a row action and "Try again", two equal results in a row are announced twice, a failed search leaves it empty, and it is not an ancestor of the visible count or the no-match text

#### Scenario: web-teacher-students/R11-S8 Old rows stay while a new search or page loads
- **GIVEN** the list is shown and the answer to a new search, and in a second run to a pager press, is held
- **WHEN** the request runs
- **THEN** the previous rows and count stay, the list area has `aria-busy="true"` and there is no spinner, loading text or dimming
- **AND** when the answer arrives rows and count are replaced and `aria-busy` is gone, and after a no-match state its text and "Clear search" stay while the next answer is held

#### Scenario: web-teacher-students/R11-S9 A failed search removes the stale rows
- **GIVEN** the list is shown and the next search request fails with a server error
- **WHEN** the teacher searches
- **THEN** the old rows and count are gone, "The students could not be loaded." with a secondary "Try again" is shown, the field keeps the typed text and "Add student" stays
- **AND** pressing "Try again" loads that search, and on success focus is on the h1 (not on the search field), unless the teacher moved focus to another control meanwhile, never on `<body>`

#### Scenario: web-teacher-students/R11-S10 The pager shows the page and is hidden for one page
- **GIVEN** the teacher has 45 students
- **WHEN** the teacher opens `/teacher/students`, and then searches for a text with 3 results
- **THEN** with 45 two pagers, above and below the table, read "Page 1 of 3", Previous is disabled, Next is enabled and the heading's count is 45
- **AND** with 3 results the count is 3, no pager is shown and no space is kept for it

#### Scenario: web-teacher-students/R11-S11 Next shows the next page
- **GIVEN** 45 students and page 1 shown
- **WHEN** the teacher presses Next in the top pager, and later the browser's Back
- **THEN** a request with `page=1` and `size=20` is sent, the URL is `?page=2`, the pager reads "Page 2 of 3" at once and the old rows stay with `aria-busy` until the answer
- **AND** Back shows page 1 with a URL without `page`

#### Scenario: web-teacher-students/R11-S12 A page past the end goes to the last page
- **GIVEN** 45 students and `page=8` answered with no items and `total` 45
- **WHEN** the teacher opens `/teacher/students?page=9`
- **THEN** "Loading…" is shown and neither "No students yet…" nor "Nothing found." is ever shown
- **AND** the URL is replaced with `?page=3`, `page=2` is requested and the last page is shown with no message

#### Scenario: web-teacher-students/R11-S13 A reload of the shown view is not marked busy
- **GIVEN** rows of a view are shown and the next list answer is held
- **WHEN** the request is, in separate runs, the reload after a row's link press, after an add, after a removal, or a "Try again" after a failed refresh
- **THEN** the rows and count stay and neither the list area nor anything around it has `aria-busy`

#### Scenario: web-teacher-students/R11-S14 Search and pager fit a phone
- **GIVEN** 45 students, at 360 CSS px wide in `en` and `ru`
- **WHEN** the page is loaded, and then a 200-character search has no result
- **THEN** the label sits above a full-width field and each pager is a full-width row with Previous at the start, the page text centred and Next at the end, each button at least as tall as the control height
- **AND** the page has no horizontal scroll, also in the no-match state

#### Scenario: web-teacher-students/R11-S15 Tab order with the field and the pagers
- **GIVEN** 45 students on page 2, with focus on "Add student" and no join panel or box above the list
- **WHEN** the teacher presses Tab through the page
- **THEN** the stops are the search field, the top pager's Previous and Next, the rows' controls and then the bottom pager's Previous and Next
- **AND** a disabled pager button is not a stop, and with one page there are no pager stops

#### Scenario: web-teacher-students/R11-S16 The search text is cleaned and may be Cyrillic
- **GIVEN** the teacher opens `/teacher/students?q=%20%20`, then `?q=` with 250 Cyrillic letters, then `?q=` with 199 Cyrillic letters and an emoji, and then types "Семен"
- **WHEN** each search is sent
- **THEN** the blank one sends no `q` and the URL loses it, and the long one is cut to 200 UTF-16 units with the URL replaced and no error, and the emoji one is cut to the 199 letters, never half of the emoji
- **AND** "Семен" is sent as typed (the backend matches it to "Семён", list-paging R1) and its rows are shown (the cut as web-admin-teachers R6-S5)

#### Scenario: web-teacher-students/R11-S17 Typing, Enter and the URL
- **GIVEN** the list is shown, with the search field in use
- **WHEN** the cases of web-admin-teachers R6-S3, S12, S26, S27 and S28 are run on this page
- **THEN** Enter searches at once and keeps focus in the field; a pager press, Back or the rail link during the typing pause cancels the pending search; the field follows the URL, and its own commit does not rewrite the typed text
- **AND** a search equal to the URL sends nothing and keeps the page, and no search moves focus to the h1

#### Scenario: web-teacher-students/R11-S18 Pager focus
- **GIVEN** 45 students and the pager used by keyboard
- **WHEN** the cases of web-admin-teachers R6-S16, S17, S25 and S30 are run on this page
- **THEN** a pressed or Back-disabled pager button passes focus to the other chevron, a mouse press that had no focus moves nothing, and a bottom press scrolls to the list top without animation
- **AND** when the pager that had focus goes, focus goes to the search field, never `<body>`, and each Back is announced once after its answer

#### Scenario: web-teacher-students/R11-S19 Page changes and the URL
- **GIVEN** 100 students
- **WHEN** the cases of web-admin-teachers R6-S18, S19, S20 and S21 are run on this page
- **THEN** a page change does not focus the h1 and is announced as "Page 2 of 5" («Страница 2 из 5»), a new search drops `page`, and an invalid `page` reads as page 1 with the URL replaced and no error
- **AND** a navigation to another path still focuses that page's h1

#### Scenario: web-teacher-students/R11-S20 Failed, empty-past-the-end and broken pages
- **GIVEN** the answers of web-admin-teachers R6-S23, S29 and S31
- **WHEN** those cases are run on this page
- **THEN** a failed pager press removes rows and count, shows "The students could not be loaded." with focus on "Try again", and a successful retry focuses the h1, not the search field
- **AND** a page past the end with `total` 0 is replaced by page 1 with "Nothing found." or "No students yet…"
- **AND** a page the total says exists that answers no rows is that same load error, never an empty state

#### Scenario: web-teacher-students/R11-S21 A new student who is not on the page is shown first
- **GIVEN** 45 students, `/teacher/students?page=2`, and the teacher adds "Zoe Young", answered with a link, who is not among the rows of the reload; the lookup `GET /api/teacher/students/{id}` is held
- **WHEN** the list answers, and then the lookup answers
- **THEN** while the lookup is held the page's rows are shown and the link box is above the list; after it her row is first with "Just added" and the box follows it
- **AND** exactly one lookup was sent, the URL, the search and the page are unchanged, and the count is the answer's `total`, 46, not 47

#### Scenario: web-teacher-students/R11-S22 A bulk add looks up only the missing students
- **GIVEN** a shown page of 20 rows, and a bulk add that creates three students, of whom the reload lists only the second
- **WHEN** the list and the lookups answer
- **THEN** two lookups are sent, for the first and the third, and the three are the first rows in paste order, each with "Just added", followed by the other rows of the page
- **AND** the page holds more than 20 rows and the count is the answer's `total`

#### Scenario: web-teacher-students/R11-S23 The lookups are repeated while the pin lasts
- **GIVEN** a looked-up pinned row is shown
- **WHEN** the teacher presses its "Password reset link" and the list reloads without the student, with the new lookup held
- **THEN** the row stays first meanwhile, with focus on the pressed button, and the new lookup's answer replaces its data
- **AND** a reload that lists the student sends no lookup for them

#### Scenario: web-teacher-students/R11-S24 A failed lookup only leaves out its own student
- **GIVEN** in one run a single add, its link box or notice shown, whose lookup fails with a server error, a 404 or a malformed body; in a second run a bulk add of two students missing from the page, one of whose lookups fails
- **WHEN** the list and the lookups answer
- **THEN** the list is shown without delay and with no alert, the failed student has no row, their box or notice stands above the list, and in the second run the other student is pinned
- **AND** when a repeated lookup fails and the pinned row that goes held the focus, focus is on "Add student", not on `<body>`
- **AND** in a run where a lookup answers 401 the session-ended flow follows (web-auth R6)

#### Scenario: web-teacher-students/R11-S25 A search or a page change ends the pin
- **GIVEN** a pinned student, shown, in a second run with the lookup still held, and in a third run a pinned student whom the new view lists too
- **WHEN** the teacher, in separate runs, searches, presses a pager button, goes Back or Forward to another view, or follows the rail's Students link from a search or a later page, and the held lookup then answers
- **THEN** the student is not pinned and has no "Just added" badge in the new view, also after returning to the earlier one; a student that view lists stands in its order
- **AND** the late answer changes nothing

#### Scenario: web-teacher-students/R11-S26 Removing the only row of the last page
- **GIVEN** 21 students, `/teacher/students?page=2` with one row, `DELETE` answering 204 and the reload answering no items with `total` 20
- **WHEN** the teacher confirms the removal
- **THEN** "Loading…" is shown, never "No students yet…", the URL is replaced with the bare path and page 1 is loaded
- **AND** the success message stays through the replace and focus is on "Add student"
- **AND** in a run with an added student pinned over that page, the replace keeps the pin
- **AND** in a run where the reload fails instead, "The students could not be loaded." and "Try again" are shown, with no "Loading…" and no "No students yet…"

#### Scenario: web-teacher-students/R11-S27 The count after a removal
- **GIVEN** the next list answer held, and in separate runs a search whose only match is removed, and a pinned student who is not among the page's results who is removed
- **WHEN** `DELETE` answers 204, and in further runs 404
- **THEN** before the reload answers the count is the last `total` minus 1 in the first run and the unchanged last `total` in the second, and then in both the reload's `total`
- **AND** in the first run with 204 the success message and "Nothing found." are shown with focus on "Add student"
- **AND** in a further first run where the reload fails instead, the alert and "Try again" are shown, with no "Loading…", no "Nothing found." and no "No students yet…"

#### Scenario: web-teacher-students/R11-S28 A search or page change drops messages, not the box
- **GIVEN** in separate runs a row's link alert, a 404 link alert above the list and a removal message, each with the link box of a listed student or their notice where the page can show both
- **WHEN** the teacher searches so that the student is not listed, and in further runs presses Next
- **THEN** the alert or removal message is gone, and the box or notice stands above the list
- **AND** when the student is listed again the box or notice is back after their row, and no dropped message returns

#### Scenario: web-teacher-students/R11-S29 A pinned row over a search without a match
- **GIVEN** `/teacher/students?q=zzz` showing "Nothing found."
- **WHEN** the teacher adds a student and the lookup answers
- **THEN** their row is shown with "Just added", "Nothing found." and "Clear search" are not shown, and the count stays 0
- **AND** when the teacher then removes that student, with the next list answer held, the count stays 0, "Nothing found." and "Clear search" are back and focus is on "Add student"

#### Scenario: web-teacher-students/R11-S30 A corrected address and a pinned or searched row
- **GIVEN** an added student pinned outside the page with their notice, and in a second run a student found by a search for their old address, with "Change email"
- **WHEN** the teacher saves a new address, answered `{mailedTo}`, and the list reloads
- **THEN** in the first run the pinned row shows the new address at once
- **AND** in the second run the reload no longer lists the student and the notice for the new address stands above the list, with focus on its "Wrong address?"

#### Scenario: web-teacher-students/R11-S31 Homework counts under a search
- **GIVEN** a count answer with `total` 5
- **WHEN** the teacher searches with results, and in a second run with none
- **THEN** each list request comes with a count request, the header shows "Homework waiting: 5" over the results, and no total or failure line with no rows

#### Scenario: web-teacher-students/R11-S32 Only the newest lookup of a still-pinned student counts
- **GIVEN** a looked-up pinned row without a password, with a repeated lookup held
- **WHEN** that lookup answers late, in separate runs after the student is removed, after a new address is saved (before the next lookup is sent, and after it has answered), after a newer reload's lookup has answered, and after a newer add
- **THEN** the late answer changes nothing: a removed or no longer pinned row does not come back, and the old address or older data does not return

#### Scenario: web-teacher-students/R11-S33 A row action that fails after the view changed is silent
- **GIVEN** a row's link press is held, and the teacher searches so that the new results do not list the student, in a second run so that they do, in further runs presses Next, and in further runs goes browser Back from page 2, with focus on `<body>` or on another row's control
- **WHEN** the request fails with a server error, and in further runs 404
- **THEN** no alert is shown, in a row or above the list, and the list loads again as after the same failure without a view change
- **AND** a focused control keeps focus, and focus on `<body>`, also once the new rows remove the focused row control, goes to the search field
- **AND** a later view that lists the student shows no alert and takes no focus, also after a success that answered late, which still shows its link box or notice, above the list while the row is not shown
- **AND** a failed "Send again" stays in its notice (R6), a failure in an open add or "Change email" dialog stays in that dialog, and a 401 goes to the session-ended flow (web-auth R6)

## MODIFIED Requirements

### Requirement: R1 Student list

`/teacher/students`, opened from the Students item (web-client R36) by teachers only, SHALL show a Students heading with count, "Add student" and a named table of one page (R11) of the teacher's students in the backend's order: name (badge: R1-S11), email, native language, time zone, row actions (R3, R5), a "Dictionary" link (R7), no status column. It SHALL cover loading, empty and load-error states, fit a phone screen and send a 401 to the session-ended flow (web-auth R6).

#### Scenario: web-teacher-students/R1-S1 Each student is shown
- **GIVEN** the backend returns the students "Anna Smith" (language "en", zone "Europe/Berlin") and "Boris Ivanov" (language "ru", zone "Europe/Moscow")
- **WHEN** a teacher opens `/teacher/students` from the Students item in the rail
- **THEN** there is one main heading, "Students", with count 2, and a table named "Students" with Name, Native language, Time zone and Actions column headers and no Status column
- **AND** each student has a row with the name, the email, the language name ("English", "Russian") and the time zone, in the backend's order
- **AND** the Students item has the `people` icon and `aria-current="page"`, and the Courses item does not

#### Scenario: web-teacher-students/R1-S2 No students yet
- **GIVEN** the backend returns an empty list
- **WHEN** the teacher opens `/teacher/students`
- **THEN** the heading shows count 0 and the primary "Add student" button, and the list area shows a translated "no students yet" message without an empty table

#### Scenario: web-teacher-students/R1-S3 The list is loading
- **GIVEN** the first list response is held
- **WHEN** the teacher opens `/teacher/students`
- **THEN** the list area shows plain localized loading text, no count appears yet, "Add student" remains available, and the empty message appears only if the response is an empty list

#### Scenario: web-teacher-students/R1-S4 The list fails to load
- **GIVEN** loading the list fails with a server error
- **WHEN** the teacher opens `/teacher/students`
- **THEN** the heading has no count, "Add student" remains available, and the list area shows the translated "The students could not be loaded." alert with a separate secondary "Try again" button
- **AND** pressing it loads the list again and shows the students
- **AND** while that retry is pending the alert and the "Try again" button stay, and the button is marked `aria-disabled="true"` (not natively disabled), keeps focus and ignores presses
- **AND** a retry that fails too keeps the alert and the button, with focus still on "Try again"
- **AND** after a successful retry focus is on the h1, not on `<body>`, unless the teacher moved focus to another control meanwhile
- **AND** a first answer whose list holds a malformed student (a null entry, no usable id (a non-empty string or a number), or a name, email or time zone that is not a string) is the same load error: no student row and no count, never a partial list

#### Scenario: web-teacher-students/R1-S5 A failed refresh keeps the last list and count
- **GIVEN** the list and its count are shown and the teacher issues a link for a student, triggering a refresh
- **WHEN** the refresh fails
- **THEN** the last successful list and its count stay visible with an error alert and "Try again" in the list area, and the issued link row stays after its student and is not counted
- **AND** pressing that "Try again" keeps the alert, the button and focus on it while pending and after a repeated failure, and after success focus is on the h1, as in R1-S4
- **AND** when a student is added while that retry is pending, the old alert goes at once, and if the new load fails the alert returns with a "Try again" that is not marked `aria-disabled` and sends a request when pressed

#### Scenario: web-teacher-students/R1-S6 A student without a language
- **GIVEN** the backend returns a student without `nativeLanguage` and another with the code "sv", which the translation resources do not name
- **WHEN** the teacher opens `/teacher/students`
- **THEN** the first student's language cell is empty and the second shows "sv"

#### Scenario: web-teacher-students/R1-S7 The page fits a phone screen
- **GIVEN** a student with a 40-character email and the time zone "America/Argentina/ComodRivadavia", and a link just issued for them
- **WHEN** `/teacher/students` is shown 360 CSS px wide in English and Russian, and then the "Add student" dialog is opened
- **THEN** the page has no horizontal scroll and every row's action is visible with its icon and word
- **AND** the dialog's fields and buttons fit the screen without horizontal scroll

#### Scenario: web-teacher-students/R1-S8 Only a teacher reaches the page
- **GIVEN** a logged-in student, a logged-in admin and a signed-out visitor, one at a time
- **WHEN** each opens `/teacher/students`
- **THEN** each goes where the guard sends their role or the login page, as for `/teacher`, and no student request is sent

#### Scenario: web-teacher-students/R1-S9 Session ends during an action
- **GIVEN** a link is shown on `/teacher/students`
- **WHEN** the teacher presses "Password reset link" on a row and the request gets 401
- **THEN** the login page is shown with the translated "your session has ended" message, and after logging in again the page is shown without the old link

#### Scenario: web-teacher-students/R1-S10 A failed refresh of an empty list shows no empty text
- **GIVEN** the list answered empty and is shown, and the teacher adds a student, answered with a link
- **WHEN** the list request that follows fails
- **THEN** the link is shown above the list with the "The students could not be loaded." alert and "Try again", with no "no students yet" message and no table, and the count stays 0
- **AND** in a control run where "Try again" is then answered with an empty list, the alert is gone and the "no students yet" message is shown

#### Scenario: web-teacher-students/R1-S11 Only a student without a password has the badge
- **GIVEN** the list holds "Anna Smith" with `hasPassword` `false`, "Boris Ivanov" with `true`, "Carol White" without the field, and three further students with `"false"`, `0` and `null`
- **WHEN** `/teacher/students` is shown in `en` and in a second run in `ru`
- **THEN** only Anna's name cell has, after her name, a neutral badge "Invite not used" («Приглашение не использовано») with a decorative `clock` icon, the table has the same column headers as in R1-S1 and no Status column
- **AND** every other row has no such badge, "Password reset link" and no "Change email", a value of another type is not a load error, and in a run where no student has `false` no row has the badge

#### Scenario: web-teacher-students/R1-S12 A just-added student gets the badge when the list reload lands
- **GIVEN** the teacher adds "Zoe Young", answered with a link, and the list that follows is held, answering with her `hasPassword` `false`
- **WHEN** the list answers
- **THEN** while it is held she has no row and no badge, and after it her row is first and its name cell shows "Just added" and then "Invite not used", both after her name

#### Scenario: web-teacher-students/R1-S13 A failed reload keeps the badge
- **GIVEN** the list is shown with "Anna Smith" without a password, and the list request that follows a press of her "Send invite again" fails
- **WHEN** the failure arrives
- **THEN** her row keeps the badge, "Send invite again" and "Change email", next to the "The students could not be loaded." alert and "Try again"

#### Scenario: web-teacher-students/R1-S14 The invited row against the real backend fits every width
- **GIVEN** a teacher with one student who has set a password, on the real stack
- **WHEN** `/teacher/students` is shown 1280 CSS px wide in `ru` and 1024 px wide in `en`
- **THEN** the row actions sit beside the name in both
- **WHEN** a second student is added who has not set a password, the page is loaded again at 360, 1024, 1280 and 1440 px in `en` and `ru`, and "Send invite again" is pressed
- **THEN** only the second student has the badge, "Send invite again" and "Change email", each action with icon and word, and pressing shows the link box of R3
- **AND** the actions of both rows are on their own line under the name in `ru` at 1024, 1280 and 1440 and in `en` at 1024, and beside the name in `en` at 1280 and 1440
- **AND** the badge overlaps no other column, no button touches another and no width has horizontal scroll

### Requirement: R3 Password link

Rows SHALL have a quiet "Password reset link" action requesting a link once; with `hasPassword` `false`: "Send invite again" (R3-S9). A link SHALL show once, as text in a row after its student, with Copy, Close, a note; one link or notice (R6); Close SHALL focus its issuer or "Add student". A link error SHALL show in its row, else above. Its next link press, "Remove", "Change email", saved address, add, resend's link, search or page change clears it; above, any link press (R3-S17, R3-S18).

#### Scenario: web-teacher-students/R3-S1 The row action names the student
- **GIVEN** students "Anna Smith" (`hasPassword` `true`) and "Boris Ivanov" (no `hasPassword`) in the list
- **WHEN** `/teacher/students` is rendered in English and in Russian
- **THEN** each row has a button with the `link` icon and the visible text "Password reset link" (Russian «Ссылка для сброса пароля»), with the accessible names "Password reset link: Anna Smith" and "Password reset link: Boris Ivanov", and the same label for a student with a password and one for whom it is unknown, neither row having "Change email"

#### Scenario: web-teacher-students/R3-S2 Issuing a link for an existing student
- **GIVEN** the backend answers `POST /api/teacher/students/{id}/reset-link` with 201 and a link
- **WHEN** the teacher presses the row action of "Anna Smith", whose `hasPassword` is not `false`
- **THEN** exactly one request is sent and the link is shown in a full-span row immediately after her row, without a "Just added" badge
- **AND** after the link appears focus is still on that row's "Password reset link" button, and the next Tabs reach that row's "Remove" button, then the link box's field and then its Copy
- **AND** while the request runs the button shows its busy label (`students.resetLink.busy`, web-client R29) with `aria-busy="true"` and every row action is disabled

#### Scenario: web-teacher-students/R3-S3 The link is text with a role-neutral note
- **GIVEN** a link for "Anna Smith" is shown, on this page and for a teacher on the admin page
- **WHEN** the link box is rendered
- **THEN** the link text is in a labelled, selectable read-only field, no element with role `link` holds it, Copy is the primary action and Close is secondary
- **AND** the note says that the link is shown only now, works once within 7 days, replaces any earlier unused link and that opening it in this browser ends "your session", with no mention of an admin session on either page

#### Scenario: web-teacher-students/R3-S4 Copy puts the link on the clipboard
- **GIVEN** a link is shown
- **WHEN** the teacher presses "Copy"
- **THEN** the clipboard holds the full link and a translated "Copied." success status is shown below the actions
- **AND** if the browser refuses clipboard access, a neutral status asks the teacher to copy by hand and the field has focus with the whole text selected

#### Scenario: web-teacher-students/R3-S5 Closing the link box
- **GIVEN** a link was issued from a row action that is still available
- **WHEN** the teacher presses "Close"
- **THEN** the link is gone and focus returns to the issuing action
- **AND** for a link issued by adding a student, or when the issuing action is absent or disabled, focus goes to "Add student"

#### Scenario: web-teacher-students/R3-S6 A new link replaces the old one
- **GIVEN** a link for "Anna Smith" is shown after her row
- **WHEN** the teacher presses the row action of "Boris Ivanov" and gets a link
- **THEN** the link for "Boris Ivanov" is shown after his row and nothing is left after "Anna Smith"

#### Scenario: web-teacher-students/R3-S7 A refused link request is reported
- **GIVEN** the backend answers the request with 404 `NOT_FOUND`, in a separate run with 409 `TARGET_ACCOUNT_DEACTIVATED`
- **WHEN** the teacher presses the row action
- **THEN** the translated message of that code is shown as an alert, no link is shown, the list loads again and the row's actions work again

#### Scenario: web-teacher-students/R3-S8 A just-added link stays when the list fails to reload
- **GIVEN** the add request succeeds with a link
- **WHEN** loading the list again fails
- **THEN** the link is still shown with the student's name above the list, together with the list's error and "Try again", and after a successful retry it moves to the new student's row

#### Scenario: web-teacher-students/R3-S9 A student without a password has the invite actions
- **GIVEN** "Anna Smith" with `hasPassword` `false` and "Boris Ivanov" with `true`
- **WHEN** `/teacher/students` is shown in `en` and in `ru`
- **THEN** Anna's row has, between "Dictionary" and "Remove", a button with the `link` icon, the text "Send invite again" («Отправить приглашение снова») and the name "Send invite again: Anna Smith", then a button with the `pencil` icon, the text "Change email" («Изменить email») and the name "Change email: Anna Smith", both in the quiet look of the row actions, and no "Password reset link"
- **AND** Boris's row has "Password reset link" and no "Change email", and the new strings come from keys present in `en.json` and `ru.json`
- **AND** where another scenario says "Password reset link" for a student without a password, it means "Send invite again", and Tab counts add "Change email"

#### Scenario: web-teacher-students/R3-S10 Send invite again sends the same request and shows the link
- **GIVEN** "Anna Smith" without a password and the answer to `POST /api/teacher/students/{id}/reset-link` held, then 201 with a link
- **WHEN** the teacher presses "Send invite again" twice, and after the link is shown presses "Close"
- **THEN** exactly one request is sent, and while it runs the button has the busy label `students.resetLink.busy` ("Creating link…") and `aria-busy="true"` and every row button, "Change email" included, is disabled
- **AND** the link is shown in a full-span row after her row with focus still on "Send invite again", the list loads again, the row keeps its badge and both actions, and "Close" returns focus to "Send invite again"

#### Scenario: web-teacher-students/R3-S11 In mail mode Send invite again shows the notice
- **GIVEN** "Anna Smith" without a password and the reset-link request answered 202 `{mailedTo}`
- **WHEN** the teacher presses "Send invite again", and then "Close" of the notice
- **THEN** the notice of R6-S1 is shown after her row and no link box, focus stays on "Send invite again" until "Close", which returns focus to it

#### Scenario: web-teacher-students/R3-S12 Tab order of an invited row
- **GIVEN** "Anna Smith" without a password with her link box shown, and in a second run "Zoe Young", just added without a password, with focus on "Add student"
- **WHEN** the teacher presses Tab through her row
- **THEN** the stops are any homework count links, "Dictionary", "Send invite again", "Change email", "Remove", then the link box's field and its Copy
- **AND** in the second run, on a list of one page, Tab from "Add student" stops at the search field (R11) and then at Zoe's "Dictionary"

#### Scenario: web-teacher-students/R3-S13 Change email is disabled while a request runs
- **GIVEN** two students without a password, the notice of the first shown, and in separate runs a row's link request and the notice's "Send again" held
- **WHEN** the teacher tries to press any "Change email"
- **THEN** every "Change email" is natively disabled with its own label and no busy label, and no dialog opens
- **AND** after the answer every "Change email" is enabled again

#### Scenario: web-teacher-students/R3-S14 A reload that finds a password relabels the row
- **GIVEN** "Anna Smith" without a password, her reset-link request answered with a link, and the list that follows held, answering with her `hasPassword` `true`
- **WHEN** the teacher presses "Send invite again", in a second run then moves focus to her "Change email", and the list then answers
- **THEN** her badge and "Change email" are gone and the same link button reads "Password reset link"
- **AND** focus is on that link button in both runs, never on `<body>`

#### Scenario: web-teacher-students/R3-S15 A refused link request's alert stands in the student's row
- **GIVEN** "Anna Smith" and "Boris Ivanov" listed, and her link request is answered, in separate runs, 403, 409 `TARGET_ACCOUNT_DEACTIVATED`, 409 `LINK_CONFLICT`, 422 `EMAIL_NOT_DELIVERABLE`, 429, 500 and a network failure, in `en` and `ru`
- **WHEN** the teacher presses Anna's row action
- **THEN** exactly one alert with the translated message is shown in the full-span row directly after her row
- **AND** no alert is shown above the list

#### Scenario: web-teacher-students/R3-S16 The pressed button does not move when its alert appears
- **GIVEN** the running app at 1280 CSS px and, in a further run, at 360 CSS px, with three students, the link request of the second failing with 500, first with no alert shown before and then while the first row already shows one
- **WHEN** the teacher presses the second row's link button and the failure arrives
- **THEN** the alert appears below the second row, and the pressed button is within 1 CSS px of where it was on screen before the press
- **AND** the first row's alert stays where it was
- **AND** the same holds for "Send invite again" of a student without a password

#### Scenario: web-teacher-students/R3-S17 Another row's alert stays
- **GIVEN** Anna's row shows the alert of a failed link request
- **WHEN** the teacher presses Boris's link button, in separate runs answered with a link, a notice and a failure
- **THEN** Anna's alert stays in her row, while the request runs and after it ends
- **AND** after a failure each of the two rows shows its own alert
- **AND** pressing Anna's link button then removes her alert and leaves Boris's
- **AND** "Remove", "Change email", a saved address in "Wrong address?" and adding one or several students remove the alerts of all rows, as before (R5-S12, R8-S16, R10-S11)
- **AND** "Close" of a link box or notice and the list's "Try again" keep every alert

#### Scenario: web-teacher-students/R3-S18 An alert without its row stands above the list
- **GIVEN** Anna's link request is answered, in separate runs, 404 `NOT_FOUND`, and 409 `TARGET_ACCOUNT_DEACTIVATED` with a reload that no longer lists her
- **WHEN** the answer and the reload arrive
- **THEN** the alert is shown above the list
- **AND** a 404 alert is above the list at once, also while her row is still shown and when the reload fails
- **AND** pressing another row's link button removes it
- **AND** in a further run where a reload drops two rows that show alerts, only the latest of the two is shown above the list; the older one stands in its row if that row is listed again, and a press that removes the latest does not bring the older one above the list

#### Scenario: web-teacher-students/R3-S19 The alert stands above the row's link box or notice
- **GIVEN** Anna's link box is shown after her row, and in a second run her notice (R6)
- **WHEN** her link button is pressed and fails with 500
- **THEN** the follow row after her row holds the alert first and the box or notice below it, both kept in that order for reading and Tab
- **AND** the box or notice is unchanged, and no second follow row is added

#### Scenario: web-teacher-students/R3-S20 Focus after a refused link request
- **GIVEN** a row action fails, in separate runs, with 403, 409, 422, 429, 500, a network failure and 404, and with 409 `TARGET_ACCOUNT_DEACTIVATED` and 500 whose reload no longer lists the student
- **WHEN** the answer arrives, with focus lost while the button was disabled
- **THEN** focus is on the pressed button while the row stays, and on "Add student" once a reload has dropped the row, after any of these failures, when focus was lost or still on the pressed button
- **AND** focus never ends on `<body>`, and in a 404 run where the reload fails and the row stays it is on the pressed button
- **AND** in a further run where the teacher moved focus to another control while the request ran, that control keeps it

#### Scenario: web-teacher-students/R3-S21 A row alert fits a phone
- **GIVEN** the 360 CSS px phone project, in `en` and in `ru`, a student with a long name and no password whose row shows the deactivated-account alert, and in a second run an alert above her link box
- **WHEN** the page is measured
- **THEN** there is no horizontal scroll, the alert wraps and no text is cut
- **AND** the alert touches no button or box

#### Scenario: web-teacher-students/R3-S22 Send again keeps the row's alert
- **GIVEN** Anna's row shows the alert of a failed link request above her mailed-link notice (R3-S19), with no message above the list
- **WHEN** the teacher presses the notice's "Send again", and in further runs its "Try again", answered 202, 429 and 500
- **THEN** the alert stays in her row, while the request runs and after it ends, so the pressed button does not move
- **AND** in a run answered 201 `{link}`, the link box replaces the notice and the alert is gone
- **AND** in a run with a 404 alert above the list, the press removes that alert

### Requirement: R7 Dictionary link

Each student row SHALL have a "Dictionary" link to `/teacher/students/{studentId}/vocabulary`, first among its actions, with the `book` icon and a name that includes the student's name. It is navigation and SHALL stay enabled while the row's buttons are disabled. A scenario of this capability that counts a row's Tab stops SHALL include it before "Password reset link"; one that says "row actions" are disabled means the row's buttons.

#### Scenario: web-teacher-students/R7-S1 The link names the student
- **GIVEN** students "Anna Smith" and "Boris Ivanov"
- **WHEN** `/teacher/students` is shown in `en` and in `ru`
- **THEN** each row has, before "Password reset link", an element with role `link` with the decorative `book` icon and the visible text "Dictionary" (Russian «Словарь»), named "Dictionary: Anna Smith" and "Dictionary: Boris Ivanov" (Russian «Словарь: Anna Smith»), with the address `/teacher/students/{studentId}/vocabulary` of that student, in the look of the other row actions

#### Scenario: web-teacher-students/R7-S2 It opens the dictionary
- **GIVEN** the students page
- **WHEN** the teacher activates "Dictionary: Anna Smith", and in a second run clicks it with Ctrl or Meta
- **THEN** her dictionary opens without a reload, its h1 "Dictionary for Anna Smith" focused, and Back returns to the list
- **AND** in the second run the browser opens it in a new tab and the list stays

#### Scenario: web-teacher-students/R7-S3 Its place in the Tab order
- **GIVEN** the teacher has just added "Zoe Young", with focus on "Add student", and a student with homework on review
- **WHEN** the teacher presses Tab
- **THEN** on a list of one page the stops are the search field (R11), Zoe's "Dictionary", her "Password reset link", her "Remove", the link box's field and then its Copy
- **AND** in the other student's row the count links come first, then "Dictionary", "Password reset link" and "Remove"

#### Scenario: web-teacher-students/R7-S4 It stays enabled during a link request
- **GIVEN** the answer to "Anna Smith"'s "Password reset link" request is held
- **WHEN** the teacher looks at the rows
- **THEN** every "Password reset link" and "Remove" is disabled and every "Dictionary" link keeps its address, has no `aria-disabled` and can be reached by Tab

#### Scenario: web-teacher-students/R7-S5 The rows fit a phone screen
- **GIVEN** a student with a long name, homework count links and a 40-character email
- **WHEN** `/teacher/students` is shown 360 CSS px wide in `en` and `ru`
- **THEN** all three actions are visible with icon and word, wrapping when needed, and the page has no horizontal scroll
