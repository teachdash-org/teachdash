## MODIFIED Requirements

### Requirement: R6 Search and pager

The page SHALL show a labelled search field with `q` in the URL (a search replaces the entry and drops `page`) and, above and below the table when over 20 teachers, a pager with `page` in the URL (pushed). Old rows stay, `aria-busy` while a new search or page loads; a failed change removes them and shows "Try again". The field follows the URL; a pager press cancels a pending search. Focus stays on a named control; each change, Back and Forward included, is announced once (web-client R36).

#### Scenario: web-admin-teachers/R6-S1 The search field is labelled and has an icon
- **GIVEN** the admin opens `/admin`
- **WHEN** the page is loaded
- **THEN** there is a landmark with role `search` holding a text field whose accessible name is "Search by name or email", with no placeholder and `maxLength` 200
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
