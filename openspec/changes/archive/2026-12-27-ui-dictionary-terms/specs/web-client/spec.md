## MODIFIED Requirements

### Requirement: R36 Desktop rail and Profile menu

A signed-in page SHALL show a sticky rail at 64rem and wider, else a fixed bottom tab bar
and in-flow title bar, with the role's links (R47) and a Profile menu. A user view change
SHALL focus the new h1; Log out follows R36-S10, S11 and S30-S33. A student's Dictionary
link SHALL show only with a course or a saved entry: not until known, yes
if a read fails; once shown it stays until a sign-in or reload. Unless they say otherwise,
all specs assume it shown and ignore its reads.

#### Scenario: web-client/R36-S1 The rail shows the wordmark, the role's item and the Profile button
- **GIVEN** a logged-in admin, teacher and student, one at a time, at 64rem and wider
- **WHEN** their first page is rendered
- **THEN** the page has no header and no "Back to cabinet" button
- **AND** the rail holds the plain-text wordmark "teachdash" with `translate="no"` that is not a link, then a `<nav>` named "Main" (Russian «Главное меню»)
- **AND** the nav has one link for the admin, two for the teacher and four for the student: "Teachers" to `/admin` for the admin, "Courses" (Russian «Курсы») to `/teacher` then "Students" (Russian «Ученики») to `/teacher/students` for the teacher, and "Home" (Russian «Главная», the `home` icon) to `/student`, then "Homework" (Russian «Задания», the `todo` icon) to `/student/homework`, then "Teachers" (Russian «Учителя», the `people` icon) to `/student/teachers`, then "Dictionary" (Russian «Словарь», the `book` icon) to `/student/vocabulary` for the student, each with its icon and visible word
- **AND** a "Profile" menu button directly below the last nav item is the only other rail control, with a muted small chevron to the right of its icon, in the icon row, that marks it as a menu and leaves its word centred under the icon, and the page has one `<main>`
- **AND** a non-current rail item and the closed Profile button show the pressed fill (`--color-neutral-background`) while pressed

#### Scenario: web-client/R36-S2 Below 64rem the header stays and the rail is absent
- **GIVEN** a logged-in admin, teacher and student in separate runs below 64rem, including at 360 CSS px in English and Russian
- **WHEN** the corresponding landing page or `/profile` is rendered
- **THEN** the fixed bottom bar exposes a named Main navigation with the localized role links of desktop and an adjacent native Profile menu button, both with visible icon and text
- **AND** the bar has at most four columns: role links that would make more are under "More" (R47, R48), and of these roles only the student's bar shows "More"
- **AND** the rail, wordmark, old header controls and signed-in interface language select are absent
- **AND** there is exactly one role link for the admin, exactly two for the teacher (Courses, Students, then Profile), exactly two in the bar for the student (Home, Homework, then "More", then Profile), with Teachers and Dictionary only under "More", and one Profile menu button, and the page has one `<main>`
- **AND** the teacher's three items (three columns) and the student's four items (four columns) each share the bar's width equally and are on one row at 360 and at 320 CSS px in English and Russian
- **AND** the full labels (including «Ученики», «Главная», «Задания» and «Ещё» in Russian in the bar, and «Учителя» and «Словарь» in the open "More" menu) are visible, nothing is clipped, and the page has no horizontal scroll

#### Scenario: web-client/R36-S3 The current item is marked, also Profile on its own page
- **GIVEN** a logged-in teacher in a run below 64rem and a run at 64rem and wider
- **WHEN** `/teacher` is shown, then `/teacher/students`, then `/teacher/courses/<id>`, then `/profile`, and in a separate run the person opens `/Profile/` directly
- **THEN** on `/teacher` the role item ("Courses") has `aria-current="page"` and "Students" and the Profile button have none
- **AND** on `/teacher/students` "Students" has `aria-current="page"` and "Courses" and the Profile button have none, and on `/teacher/courses/<id>` "Courses" is current and "Students" is not
- **AND** on both Profile URLs the Profile button has `aria-current="page"` and the role items have none
- **AND** the current item has its 3px accent bar at the top on phones and along the start edge on the desktop rail
- **AND** with the menu open on `/profile` the Profile button keeps that bar and shows the sunken "menu open" fill
- **AND** the current item's icon is in the accent colour and the Profile button's chevron stays muted

#### Scenario: web-client/R36-S4 The open menu has its head, items and a labelled language group
- **GIVEN** a logged-in teacher named "Anna Smith", in separate runs at each layout width and for `en` and `ru`
- **WHEN** the Profile button is activated
- **THEN** the button has `aria-haspopup="menu"`, `aria-expanded="true"` and `aria-controls` naming the menu
- **AND** the menu is labelled by its non-clickable head with the name and the role label ("Teacher", in `ru` «учитель» in lowercase), then in this order a divider, the "Profile" link, a divider, the language group, a divider and "Log out" last
- **AND** the language group is named by its visible label "Interface language" (`ru` «Язык интерфейса») through `aria-labelledby`, and holds two `menuitemradio` items "English" and "Русский", each with its own `lang`
- **AND** on desktop the menu opens to the right, top aligned when it fits
- **AND** below 64rem the menu opens above the tab bar and aligns to the button's right edge within the viewport inset
- **AND** in both layouts the menu stays inside the viewport and focus is on "Profile"

#### Scenario: web-client/R36-S5 Arrow keys and Escape work across the radios
- **GIVEN** a signed-in teacher on `/profile` at each layout width, with the menu open and focus on its "Profile" item
- **WHEN** the person presses ArrowDown repeatedly, then Home, End and ArrowUp, or presses Escape, Tab or Shift+Tab with the menu open in separate runs
- **THEN** focus visits "Profile", "English", "Русский" and "Log out" in that order, wraps at the ends, and never lands on the head, a divider or the group label
- **AND** Escape closes the menu, the button reports `aria-expanded="false"` and focus is on the button
- **AND** Tab and Shift+Tab close the menu and set `aria-expanded="false"`. On desktop Tab moves to the next page control, the Profile name field, and Shift+Tab moves to the preceding role link
- **AND** below 64rem Shift+Tab moves to the preceding role link, and Tab from the last in-page control continues the browser's normal forward traversal at the document boundary without trapping focus or forcing a wrap to a page control

#### Scenario: web-client/R36-S6 Choosing a language closes the menu and keeps the person on the page
- **GIVEN** the UI language is `en` and the Profile menu is open, in separate runs choosing with a click, with Enter and with Space
- **WHEN** the person chooses "Русский"
- **THEN** the menu closes, the page re-renders in Russian at once, focus is on the Profile button, `teachdash.lang` holds `ru` and `document.documentElement.lang` is `ru`
- **AND** the opened menu shows `aria-checked="true"` with a `check` icon and weight 600 on "Русский" only, the check is muted like every menu item icon, and the texts of the two radios align
- **AND** choosing "English" in a Russian page does the reverse

#### Scenario: web-client/R36-S7 The interface language cannot be mistaken for the native language
- **GIVEN** a logged-in teacher on `/profile` in separate runs on phone and desktop, with the native language "English"
- **WHEN** the page is rendered and the Profile menu is opened
- **THEN** the page has no select named "Language" and one select named "Native language"
- **AND** the interface language is offered only in the menu, under the visible label "Interface language"

#### Scenario: web-client/R36-S8 The Profile item is a link that keeps the app running
- **GIVEN** a logged-in teacher on `/teacher` in separate runs on phone and desktop with the Profile menu open
- **WHEN** the person chooses "Profile" with a plain click or with Enter
- **THEN** `/profile` is shown with no page reload and without restarting the startup check (no second `/api/me` request), the menu is closed and focus is on the Profile page's h1
- **AND** the item is a link with `href="/profile"`, and a click with Cmd, Ctrl or the middle button is not intercepted, so the browser opens the link itself and the current page stays unchanged

#### Scenario: web-client/R36-S9 A view change moves focus to the new page's h1
- **GIVEN** a logged-in student on `/profile` in separate runs on phone and desktop
- **WHEN** the student activates the role link "Home", then presses the browser's Back button, then Forward
- **THEN** after each step the new page's h1 is focused (`/student`, then `/profile`, then `/student`)
- **AND** a first load of any logged-in page does not move focus to the h1
- **AND** a change of the query string alone made by a page's own control (a pager press, a search, "Clear search"), and Back or Forward between such states, does not move focus (web-admin-teachers R6)
- **AND** the h1 has `tabindex="-1"` and is not in the tab order
- **AND** the focused h1 hugs its text, so its focus ring wraps the heading only, not the content column

#### Scenario: web-client/R36-S10 Log out from the menu ends the session
- **GIVEN** a logged-in student in separate runs on phone and desktop with the Profile menu open and the logout request held
- **WHEN** the student chooses "Log out"
- **THEN** the menu closes and focus is on the Profile button while the request runs, not on `<body>`
- **AND** when the request succeeds, and also when it returns 401 `UNAUTHENTICATED`, the login page is shown with focus on its h1, and the signed-in navigation and menu are gone
- **AND** a login page shown by a session end, such as a session that ended elsewhere, or by a redirect does not move focus to the h1 (web-auth R17), apart from a successful startup retry (web-auth R2-S7), and except that after a Log out that ended while the person was on a public page, the first login page shown focuses its h1, also when a redirect shows it
- **AND** a later return to `/login` in the same session follows web-auth R17, and the Log out focus itself is not repeated on a later login page shown by a redirect or a session end

#### Scenario: web-client/R36-S11 A failed Log out shows an error and keeps the person in place
- **GIVEN** a logged-in teacher in separate runs on phone and desktop whose logout request fails with a network error or a 500
- **WHEN** the teacher chooses "Log out" in the Profile menu
- **THEN** the menu is closed, the page stays, and a danger banner with `role="alert"` and the translated text "Could not log out. Please try again." (Russian from `header.logoutError`) is shown inside the page's `<main>`, under the h1
- **AND** focus is on the Profile button
- **AND** the banner is the same on the cabinet, Teachers and Profile pages, on the student's `/student/teachers` and `/student/vocabulary`, on the admin's `/admin/teachers/<id>`, and on the teacher's lesson preview and student results pages, and a second attempt hides it first and, if it succeeds, shows the login page

#### Scenario: web-client/R36-S12 Rail labels wrap and the rail stays in view
- **GIVEN** a logged-in student with the UI language `ru`, and a logged-in teacher with the UI language `ru`, each on a tall page, at 1024 CSS px, 1280 and 1920 wide
- **WHEN** the page is rendered and scrolled to the bottom
- **THEN** the student's Home rail item reads «Главная» in full, the student's Homework item reads «Задания» in full, the student's Teachers item reads «Учителя» in full, the student's Dictionary item reads «Словарь» in full, and the teacher's reads «Курсы» in full on one line, with nothing truncated or clipped and no horizontal page scroll
- **AND** the rail is `--rail-width` wide, keeps its full viewport height and stays at the top of the viewport while the page scrolls
- **AND** no tooltip is shown on a rail item on hover or focus

#### Scenario: web-client/R36-S13 The main area is a size container named main
- **GIVEN** a logged-in user at 1280 CSS px and, in a separate run, at 360 CSS px
- **WHEN** a framed page is rendered
- **THEN** the app main area has `container-name: main` and `container-type: inline-size`
- **AND** the page content keeps its width and left alignment, and the Menu and the tooltips still appear at their viewport coordinates

#### Scenario: web-client/R36-S14 The rail replaces the header exactly at 64rem
- **GIVEN** a logged-in teacher on `/teacher`
- **WHEN** the viewport is 1023 CSS px wide, and then 1024 CSS px wide
- **THEN** at 1023 px the tab bar and the title bar are shown and there is no rail
- **AND** at 1024 px the rail and ordinary page title are shown and neither phone bar is present

#### Scenario: web-client/R36-S15 Space opens the Profile link
- **GIVEN** a logged-in teacher on `/teacher` in separate runs on phone and desktop with the Profile menu open and focus on "Profile"
- **WHEN** the person presses Space
- **THEN** `/profile` is shown with no reload, the menu is closed and focus is on the Profile page's h1

#### Scenario: web-client/R36-S16 A failed Log out banner does not outlive its view
- **GIVEN** a logged-in teacher in separate runs on phone and desktop on `/teacher` after a failed Log out, so the banner is shown
- **WHEN** the teacher opens Profile from the menu, and in a separate run the viewport is resized across 64rem
- **THEN** `/profile` shows no logout banner
- **AND** after the resize the banner is gone as well

#### Scenario: web-client/R36-S17 Redirects and first load do not move focus
- **GIVEN** a logged-in student in separate runs on phone and desktop
- **WHEN** the student opens `/admin` and is redirected to `/student`, opens `/teacher` and is redirected, or loads any framed page for the first time
- **THEN** the page is shown and focus is not moved by the app
- **AND** the page is mounted once and sends each of its requests once, even though signed-in navigation appears after the startup check

#### Scenario: web-client/R36-S20 Signing in moves focus to the new page's h1
- **GIVEN** a person, anonymous unless a run says otherwise, at 64rem and wider and in separate runs below 64rem; each of these starts in its own run: on the login page opened by its URL; on the login page after a session end on a page of the role's cabinet (web-auth R6); on the login page after a student's session ended on a signed-in not-found page under `/student/`; on `/set-password` with a valid link; on `/set-password` with a valid link while signed in (web-auth R5); on the login page after a session end on `/profile` (web-auth R6); on the login page reached from a student's "Sign in" link of `/join` (web-auth R15)
- **WHEN** the person logs in, or submits the new password, and the next page opens
- **THEN** in every run but the `/join` one, focus is on the h1 of the page that opened (the cabinet, the page that sent the 401, or the link account's cabinet), also while its data loads, after it has loaded and after it has failed to load
- **AND** a later reload of that page moves no focus
- **AND** in the `/join` run, when the student, back on `/join`, then opens `/admin` and is redirected to `/student`, focus is not on its h1

#### Scenario: web-client/R36-S21 The header's readings are checked below 64rem
- **GIVEN** the UI language is `ru` and a logged-in teacher named "Анна"
- **WHEN** the Profile menu is opened below 64rem and in a separate run at 64rem and wider
- **THEN** its head shows «Анна» and «учитель» in lowercase on separate lines
- **AND** a signed-in page scenario that refers to the former app header reads the account name from this menu head (web-auth R5-S10, web-profile R2, web-client R17-S7) and the Russian name and role from these lines (R15-S4)
- **AND** the localized Back control of web-profile R1-S4 supplies the Back copy for R15-S3, and signed-in logout feedback follows R36-S11 (R31-S2)

#### Scenario: web-client/R36-S18 Focus never falls to the body when the layout switches
- **GIVEN** a logged-in teacher with focus on a role link, a Profile button or an item in the open Profile menu in either layout, or on the narrow Back control on `/profile`
- **AND** a logged-in admin on `/admin` in separate runs starting in each layout, with focus on the Add teacher button or on a control in its open dialog
- **WHEN** the viewport crosses 64rem in the corresponding direction
- **THEN** the Profile menu closes if open and focus from its items, a replaced navigation control or the disappearing Back control lands on the resulting layout's Profile button
- **AND** a focused Add teacher button retains focus in either direction
- **AND** an open Add teacher dialog stays open with focus on its focused control in either direction, and closing it with Cancel or Escape returns focus to the same button that opened it
- **AND** focus does not fall to `<body>` in any run

#### Scenario: web-client/R36-S19 The Add teacher action stays in the admin page
- **GIVEN** a logged-in admin on `/admin`
- **WHEN** the page is rendered at 64rem and wider, and in a separate run below 64rem
- **THEN** at both widths a single "Add teacher" button appears in the Teachers page header inside the page's `<main>` and above the list, with no separate toolbar
- **AND** below 64rem one Teachers heading is in the title bar, with the muted count and the existing Add teacher button immediately below it, when the count is available
- **AND** it opens the same named Add teacher dialog in both layouts

#### Scenario: web-client/R36-S22 The phone title wraps and scrolls with the page
- **GIVEN** a signed-in page with enough content to scroll at 360 CSS px and a localized title long enough to wrap
- **WHEN** the page is rendered and then scrolled
- **THEN** one focusable-by-script h1 in the title bar shows the full title over as many lines as needed
- **AND** the title bar moves with the page and the bottom bar remains at the viewport edge
- **AND** the page has no horizontal scroll

#### Scenario: web-client/R36-S23 A short phone viewport keeps all Profile actions reachable
- **GIVEN** a signed-in teacher with a 200-character name and a short viewport below 64rem
- **WHEN** the Profile menu opens, and the user navigates to its last item with the keyboard or scrolls inside it by touch
- **THEN** the menu's bounds stay inside the viewport inset and above the fixed bar
- **AND** the name, role, language options and Log out remain reachable in the scrollable menu
- **AND** Escape restores focus to the Profile button

#### Scenario: web-client/R36-S24 Fixed navigation leaves the last page control accessible
- **GIVEN** a long Teachers list or Profile form below 64rem whose last control starts below or behind the fixed bar
- **WHEN** the user reaches that control with Tab and, in a separate run, by scrolling to the end
- **THEN** the scroll container reserves at least the occupied bar height through scroll padding, including any exposed bottom safe-area inset
- **AND** the entire control is visible above the bar and can be activated
- **AND** continuing with Tab from the last page control reaches the role links shown in the bar in their order, then "More" where the bar has one, and then Profile, which is the last control in the page's sequential focus order

#### Scenario: web-client/R36-S25 Keyboard focus and the current marker remain distinct
- **GIVEN** the current role link or the current Profile trigger, in separate runs for phone and desktop, and the student's current Homework link, in separate runs at 1280 and 320 CSS px
- **WHEN** the user reaches it with the keyboard
- **THEN** there is a visible gap between the focus outline and current marker
- **AND** the current marker remains fully visible
- **AND** the visible focus ring, drawn around the item's icon, does not touch or cross the item's label

#### Scenario: web-client/R36-S26 Phone press gives visible feedback without sticky hover
- **GIVEN** the role links (for the teacher Courses and Students, for the student Home and Homework, with Teachers and Dictionary under "More") and Profile menu button in the narrow layout with a touch primary input, and the desktop role links and closed Profile button in separate runs
- **WHEN** the user holds a press on one control and then releases, with a run that requests reduced motion
- **THEN** the narrow pressed control's computed fill resolves to `--color-tabbar-pressed` (`#c5d7e0`) while held, with no layout shift, and only the pressed role link takes it: pressing Courses does not fill Students (nor the student's Home link the Homework link or "More"), and every other role link keeps its resting or current look
- **AND** the held desktop role link and closed Profile button retain the existing `--color-neutral-background` fill
- **AND** the current marker remains visible where present and the control uses its appropriate resting, current, open or pointer hover appearance on release, with no retained hover fill after touch
- **AND** with reduced motion the feedback is immediate

#### Scenario: web-client/R36-S27 Signed-in navigation appears only on signed-in pages
- **GIVEN** a viewport below 64rem, and for `/join` and `/verify-email` also one at 64rem and wider
- **WHEN** the login page, set-password page, the not-found page for an anonymous user, startup loading or startup error is shown, or `/join` or `/verify-email` is opened by an anonymous visitor or a signed-in student, teacher or admin
- **THEN** the phone title and tab bars are absent
- **AND** the public login and set-password pages still have their own titles and interface language selects, in the band (R43)
- **AND** the not-found page for a signed-in user is not in this list: it is a signed-in page with the title and tab bars (R44-S1)
- **AND** the public pages `/join` and `/verify-email` show no rail, title bar, tab bar or Profile menu, below 64rem and also at 64rem and wider, for an anonymous visitor and for a signed-in student, teacher and admin, and their band keeps the interface language select (R20)

#### Scenario: web-client/R36-S28 A link to the same path with a different query focuses the h1
- **GIVEN** a logged-in admin on `/admin?page=3` reached by the pager, with focus on the pager's Next button
- **WHEN** the admin activates the rail link "Teachers", which opens `/admin`
- **THEN** the page's h1 is focused, as for any other view change, and the page shows page 1
- **AND** a pager press from that page, which changes only the query string, leaves focus on the pager button

#### Scenario: web-client/R36-S29 The student's four role links are current on their own routes
- **GIVEN** a logged-in student, in a run below 64rem and a run at 64rem and wider, and in separate runs in English and Russian at 1024 CSS px
- **WHEN** `/student` is shown, then `/student/courses/<id>`, then `/student/homework`, then `/student/homework/<id>`, then `/student/teachers`, then `/profile`
- **THEN** on `/student` the Home link has `aria-current="page"` and the Homework, Teachers and Dictionary links and the Profile button have none
- **AND** on `/student/courses/<id>` the Home link is the one current link and has `aria-current="page"`, and the Homework, Teachers and Dictionary links and the Profile button have none
- **AND** on `/student/homework` and on `/student/homework/<id>` the Homework link is the one current link, with `aria-current="page"`
- **AND** on `/student/teachers` the Teachers link has `aria-current="page"` and the Home, Homework and Dictionary links and the Profile button have none, so never two role links are current at once
- **AND** below 64rem, where Teachers is under "More", "More" has `aria-current="page"` on `/student/teachers` and the link in its menu is marked current (R48-S7)
- **AND** on `/profile` the Profile button is current and the four role links are not
- **AND** the current link has its 3px accent bar at the top on phones (on "More" for a link under it) and along the start edge on the rail, and in Russian at 1024 px the labels «Главная», «Задания», «Учителя» and «Словарь» are complete, with no clipping and no horizontal page scroll
- **AND** activating the Teachers link from `/student` (below 64rem in the "More" menu) focuses the new page's h1 (the view-change rule above)

#### Scenario: web-client/R36-S30 A Log out in progress is shown busy and is not sent twice
- **GIVEN** a signed-in user with the logout request held, in separate runs below 64rem and at 64rem and wider, in `en` and in `ru`
- **WHEN** the user chooses "Log out", opens the Profile menu again and presses the item again, also after the viewport crossed 64rem
- **THEN** the item reads "Logging out…" (Russian «Выход…»), is dimmed, has `aria-disabled="true"` and `aria-busy="true"`, is not natively disabled and can still be focused with the arrow keys
- **AND** the press sends no second logout request, keeps the menu open and asks no "Discard changes?" question; two presses in quick succession also send one request
- **AND** Escape, Tab or a press outside close the menu without cancelling the request, and the other menu items work
- **AND** when the request then fails with the menu open, the item reads "Log out" again, the menu and focus stay, and the failure banner is shown
- **AND** when the user goes to `/join` or `/set-password` during the request and comes back without a reload, the item is still busy; if the request failed while that page was open, the item reads "Log out" and no failure banner is shown

#### Scenario: web-client/R36-S31 A failure after the view changed is shown where the user is
- **GIVEN** a teacher's logout request is held, in separate runs below 64rem and at 64rem and wider
- **WHEN** the teacher moves to another signed-in page (including lesson preview and student results), or the viewport crosses 64rem, and then the request fails
- **THEN** the failure banner is shown under the h1 of the page now open, and focus is not moved

#### Scenario: web-client/R36-S32 A change that keeps the path keeps the failure banner
- **GIVEN** the failed Log out banner is shown, and in a second run the logout request is held and fails afterwards
- **WHEN** the page replaces its own history entry (selecting an item or renaming a lesson), changes only its query string (a pager press), or Back or Forward moves between such states
- **THEN** the banner is shown, under the same h1

#### Scenario: web-client/R36-S33 The banner uses the language active when the request failed
- **GIVEN** the logout request is held and the UI language is `en`
- **WHEN** the user chooses "Русский" in the Profile menu and then the request fails
- **THEN** the banner shows the Russian text of `header.logoutError`
- **AND** a language chosen after the banner is shown does not change its text (R20-S7)

#### Scenario: web-client/R36-S34 Dictionary is current on the student's dictionary page
- **GIVEN** (Playwright against the real backend) a logged-in student with a course that has a target language, at 64rem and wider, and in a second run at 360 CSS px
- **WHEN** the student activates "Dictionary" from `/student`, on the rail in the first run and in the "More" menu in the second
- **THEN** `/student/vocabulary` is shown without a page reload and its h1 is focused
- **AND** "Dictionary" follows "Teachers" in the list, has the `book` icon and has `aria-current="page"`, and Home, Homework, Teachers and the Profile button have none
- **AND** at 360 CSS px "More" has `aria-current="page"` too and the open menu holds "Teachers" then "Dictionary"

#### Scenario: web-client/R36-S35 The entry is hidden without a language course and without words
- **GIVEN** a signed-in student on `/profile` with no course whose dictionary read answers `total` 0
- **AND** in R36-S35 to R36-S43 the navigation's courses read is `GET /api/student/courses`, its dictionary read is `GET /api/student/vocabulary?kind=ALL&page=0&size=1`, these scenarios count them, and the pages named send neither themselves, except that in R36-S36 the page reads the courses itself
- **WHEN** both reads have been answered, at 64rem and wider, and below 64rem at 360 CSS px in `en` and `ru`
- **THEN** the rail holds the Home, Homework and Teachers links with Profile directly below Teachers, with no gap or placeholder
- **AND** the tab bar holds Home, Homework, Teachers and Profile in four columns, with no "More"

#### Scenario: web-client/R36-S36 The dictionary page opens by its address without the entry
- **GIVEN** a signed-in student with no course and no saved entry
- **WHEN** the student opens `/student/vocabulary` by its address, at 64rem and wider and at 360 CSS px, and both of the navigation's reads are answered
- **THEN** the dictionary page is shown
- **AND** no link of the navigation and not the Profile button has `aria-current`, and the Dictionary entry stays hidden

#### Scenario: web-client/R36-S37 A course with a target language shows the entry and it stays
- **GIVEN** a signed-in student on `/profile` with a course that has a target language
- **WHEN** the courses read is answered
- **THEN** the Dictionary link is shown after Teachers, and no dictionary read is sent
- **AND** it stays shown through page changes among `/profile`, `/student/homework` and `/student/teachers`, a crossing of 64rem in both directions, and a visit to `/join` and back, also when the reads are held or would answer no course and no word after that
- **AND** the navigation sends no further read

#### Scenario: web-client/R36-S38 A saved word shows the entry
- **GIVEN** a signed-in student on `/profile` whose dictionary read answers `total` 1, with no course (also a student whose course was unassigned)
- **WHEN** the courses read is answered
- **THEN** exactly one `GET /api/student/vocabulary?kind=ALL&page=0&size=1` is sent
- **AND** the Dictionary link is shown

#### Scenario: web-client/R36-S39 A failed read shows the entry
- **GIVEN** a signed-in student on `/profile`, in separate runs: the courses read fails with a network error or a 500; or the courses read answers no course and the dictionary read fails with a network error or a 500
- **WHEN** the failure arrives
- **THEN** the Dictionary link is shown
- **AND** after a failed courses read no dictionary read is sent

#### Scenario: web-client/R36-S40 A 401 at the entry's reads ends the session
- **GIVEN** a signed-in student on `/profile`, in separate runs where the courses read or the dictionary read answers 401
- **WHEN** the answer arrives
- **THEN** the session ends as web-auth R6 says for any other read

#### Scenario: web-client/R36-S41 The entry arrives without losing focus
- **GIVEN** a signed-in student on `/profile` with a course that has a target language, whose courses read is held, below 64rem and in a second run at 64rem and wider
- **WHEN** the courses read is answered
- **THEN** before the answer there was no Dictionary entry and no placeholder for it
- **AND** below 64rem, focus that was on the "Teachers" link of the tab bar, which moves under "More", is on "More" and never on `<body>`
- **AND** below 64rem, focus on any other control stays on that control
- **AND** at 64rem and wider, focus on "Teachers" stays on it

#### Scenario: web-client/R36-S42 A new sign-in starts anew
- **GIVEN** a student who uses Log out while the Dictionary entry is shown; in the late-answer runs, instead, while the student's courses read is held and no entry is shown
- **WHEN** in the same tab, a second student signs in, or, after a shown entry only, the first student signs in again, in separate runs
- **THEN** after a shown entry, the Dictionary entry is not shown while the new sign-in's reads are held
- **AND** after a shown entry, when they answer no course and no saved entry, it stays hidden
- **AND** in the late-answer runs, when the first student's read is answered after the second one has signed in, with a course, the second student's entry stays hidden, both while that student's reads are held and, in another run, after they have answered no course and no saved entry
- **AND** in a late-answer run where the second student's entry is shown before that answer arrives, it stays shown and the navigation sends no further read

#### Scenario: web-client/R36-S43 Teachers, admins and public pages send no read
- **GIVEN** in separate runs: a signed-in teacher and a signed-in admin, each on their cabinet and on `/profile`; a signed-in student whose first page is `/join` or `/verify-email`; an anonymous visitor on `/login`
- **WHEN** the page is rendered
- **THEN** no courses read and no dictionary read of the student is sent

#### Scenario: web-client/R36-S44 A course of any kind shows the entry
- **GIVEN** a signed-in student on `/profile` with no saved entry and one course, in separate runs with `targetLanguage` null and with the student's native language
- **WHEN** the courses read is answered
- **THEN** the Dictionary link is shown
- **AND** no dictionary read is sent
