# web-client Specification

## Purpose

The browser application shell and how it talks to the backend: routing, translated UI
strings, the API client and same-origin serving. Product screens build on it.

## Requirements

### Requirement: R2 Translated UI strings

Every string the web client shows to a user SHALL come from the translation resources,
except time zone names, from `Intl` in the UI language. The UI languages are English (`en`)
and Russian (`ru`). The `en` and `ru` resources SHALL each hold every string (R15), and a key
missing in the active language SHALL still show its `en` text. Zones SHALL show and match name,
offset and IANA id. Zone search SHALL also find listed abbreviations. Enter there SHALL act on
the matches and never submit.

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
- **THEN** the options are the zones whose name, id (with `_` read as a space) or offset holds the text, compared case-insensitively, or that the text names as an abbreviation (R2-S17), in the order of R2-S8, and the chosen zone, which stays an option and stays chosen
- **AND** "japan", «япония» and "tokyo" leave "Asia/Tokyo" and "Europe/Moscow", "new york" leaves "America/New_York" and "Europe/Moscow", and each of the four offset texts leaves "Europe/Moscow" and "Asia/Tokyo", so "+3" does not match "UTC+13:00"
- **AND** an offset is matched as written "UTC+03:00", "UTC+3", "GMT+03:00" and "GMT+3", with "-" for a negative one and the minutes kept when not zero: "+5:30", "+05:30" and "gmt+5:30" each find "Asia/Kolkata", and "-5" finds "America/New_York"
- **AND** the time zone field adds no status region until its search input first gets focus; from then on the region stays in the page, and it is there, empty, before its text first changes
- **AND** the region announces the number of matching zones, a chosen zone that does not match not counted: in each run above "1 time zone" (ru «1 часовой пояс»); other counts read "{{count}} time zones" (Russian plural forms, R16); after Enter has picked a zone, it reads the text of R2-S18 instead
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
- **THEN** no request is sent and the form stays open with its other values
- **AND** "Asia/Tokyo", the only match, is now the chosen zone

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

#### Scenario: web-client/R2-S17 The search finds zones by abbreviation
- **GIVEN** a time zone form with "Europe/Moscow" chosen and a zone list (stubbed) that holds "Europe/Paris", "Africa/Tunis", "Europe/Kiev", "Europe/Kyiv", "Atlantic/Canary", "Europe/London", "Europe/Jersey", "Europe/Moscow", "Asia/Omsk", "America/New_York", "America/Panama", "America/Chicago", "America/Havana", "America/Denver", "America/Phoenix", "America/Los_Angeles", "Asia/Manila", "Asia/Shanghai", "Asia/Dhaka" and "Asia/Tokyo", to which the form adds "UTC"
- **WHEN** the user types an abbreviation as the whole search text, in separate runs with the UI language `en` and `ru` and with the clock in January and in July
- **THEN** the matching zones are those of the abbreviation's list, whatever the season, together with every zone that the text already finds by name, id or offset (R2-S9)
- **AND** "CET" and "CEST" find "Europe/Paris" and "Africa/Tunis"; "EET" and "EEST" find "Europe/Kiev" and "Europe/Kyiv"; "WET" and "WEST" find "Atlantic/Canary"; "BST" finds "Europe/London" and neither "Europe/Jersey" nor "Asia/Dhaka"
- **AND** "MSK" finds "Europe/Moscow" and also "Asia/Omsk", which holds the text in its id; «МСК» finds "Europe/Moscow" in both languages, and in `ru` also "Asia/Omsk", which holds it in its Russian name
- **AND** "EST" and "EDT" find "America/New_York" and "America/Panama"; "CST" and "CDT" find "America/Chicago" and "America/Havana" and not "Asia/Shanghai"; "MST" and "MDT" find "America/Denver" and "America/Phoenix"; "PST" and "PDT" find "America/Los_Angeles" and "Asia/Manila"; in `en`, "EST" and "WEST" also find "Atlantic/Canary" by its name
- **AND** "GMT" finds every zone of the list, since each has an offset written "GMT+0", "GMT+3" and so on (R2-S9)
- **AND** the case of the letters and spaces around the text make no difference: " cEt " and «мск» find what "CET" and «МСК» find
- **AND** an abbreviation counts only as the whole search text: in `ru`, "cet x" and "ce" find no zone of the list
- **AND** the number of matches (R2-S9) counts the zones found by abbreviation: in the admin's "Add teacher" dialog, "CET" offers "Europe/Paris", "Africa/Tunis" and the chosen "Europe/Moscow" and reads "2 time zones" (ru «2 часовых пояса»)
- **AND** a list holds every `Area/City` id of the areas Africa, America, Asia, Atlantic, Arctic and Europe, old names included, to which IANA tzdata 2026f gives one of its family's abbreviations (CET and CEST, EET and EEST, WET and WEST, MSK and «МСК», EST and EDT, CST and CDT, MST and MDT, PST and PDT) at some time in 2025 or 2027; the list of "CST" holds no zone outside North America, and "BST" and "GMT" share a list of the United Kingdom only, "Europe/London" and its old name "Europe/Belfast"

#### Scenario: web-client/R2-S18 Enter picks the only match
- **GIVEN** a time zone form with "Europe/Moscow" chosen and "tokyo" typed in the search input, so that "Asia/Tokyo" is the only match, in separate runs with the UI language `en` and `ru`, among them one with a time zone error on screen (the backend refused `timeZone`) and one on `/profile` with "Saved." shown after a save made with "tokyo" already typed
- **WHEN** the user presses and releases Enter in the search input
- **THEN** "Asia/Tokyo" is chosen as if picked in the select: what such a choice clears (the time zone's error, on `/profile` also the "Saved." message) is cleared
- **AND** the chosen zone that did not match, "Europe/Moscow", is not counted as a match: it does not stop the pick
- **AND** the focus stays in the search input and the search text is unchanged; the visible count still reads "1 time zone"
- **AND** the status region of R2-S9 reads "Selected: Japan Standard Time (UTC+09:00), Asia/Tokyo" (ru «Выбран часовой пояс: Япония, стандартное время (UTC+09:00), Asia/Tokyo»), with the chosen option's text
- **AND** the next change of the search text or of the chosen zone replaces that with the count of the search, or empties the region when the search is empty
- **AND** when the only match is already the chosen zone (runs with "Asia/Tokyo" chosen, among them one with the time zone's error and one with "Saved." on screen in the same way), nothing changes, the error and "Saved." stay, and the region reads the same "Selected: ..." text

#### Scenario: web-client/R2-S19 Enter with several matches moves the focus to the select
- **GIVEN** each of the five time zone forms with every required field filled, a zone list (stubbed) that holds "Europe/Paris", "Africa/Tunis", "Europe/Moscow" and "Asia/Tokyo", "Europe/Moscow" chosen and "CET" typed in the search input, so that "Europe/Paris" and "Africa/Tunis" are the two matches
- **WHEN** the user presses and releases Enter in the search input
- **THEN** the focus moves to the time zone select, and the chosen zone and the search text are unchanged
- **AND** the client does not open the select's list, and nothing is sent
- **AND** an Enter pressed afterwards in the select does not submit the form

#### Scenario: web-client/R2-S20 Enter that does nothing, and a held Enter
- **GIVEN** each of the five time zone forms with every required field filled, "Europe/Moscow" chosen and the zone list of R2-S19
- **WHEN** the user presses Enter in the search input, one run each: with a text that no zone matches, with an empty input, with spaces only, with the Enter that ends an input method composition while the text has one match, with "tokyo" typed and the key released after the focus has left the search input, and held down until the key repeats, once with one match ("tokyo") and once with several ("CET")
- **THEN** in the first four runs the chosen zone and the focus do not change and nothing is announced anew, and no run submits the form or sends a request
- **AND** a held Enter does nothing until it is released, then acts once, as in R2-S18 with one match and as in R2-S19 with several, and its repeats do not submit the form, also when the focus moves to the select
- **AND** the Enter whose key is released after the focus has left the search input does nothing: the chosen zone does not change and nothing is announced anew

### Requirement: R4 CSRF header

The API client SHALL send requests to the same-origin `/api` path. On a state-changing
request it SHALL send the value of the `XSRF-TOKEN` cookie in the `X-XSRF-TOKEN` header.

#### Scenario: web-client/R4-S1 State-changing request carries the CSRF token
- **GIVEN** the browser has an `XSRF-TOKEN` cookie with value `abc`
- **WHEN** the API client sends a POST to `auth/login`
- **THEN** the request goes to the same-origin path `/api/auth/login`
- **AND** the request has the header `X-XSRF-TOKEN: abc`

### Requirement: R5 Translated API errors

When a request fails, the API client SHALL give the caller a translated message for the problem `code` (a code without a translation, or a non-problem response, gives a generic one), the `{field, code}` entries of `errors` in order, and `limitBytes`, an optional number read from the problem body. One exported parser, taking the status, the Content-Type and the body text, SHALL serve `apiRequest` and the upload function alike.

#### Scenario: web-client/R5-S1 Known problem code gives its translated message
- **GIVEN** the backend answers with a problem response with code `WRONG_PASSWORD`
- **WHEN** the API client handles the response
- **THEN** the caller gets the translated message for `WRONG_PASSWORD`

#### Scenario: web-client/R5-S2 Unknown code or non-problem response gives the generic message
- **GIVEN** the response has a code without a translation, or is not a problem response
- **WHEN** the API client handles the response
- **THEN** the caller gets the generic translated error message

#### Scenario: web-client/R5-S3 Real backend error is recognised as a problem response
- **GIVEN** the local stack is running
- **WHEN** a client sends a login with an empty body and the headers the API client uses
- **THEN** the response has content type `application/problem+json` and code `VALIDATION_FAILED`

#### Scenario: web-client/R5-S4 Failed login message does not repeat the link hint
- **GIVEN** the backend answers with a problem response with code `INVALID_CREDENTIALS`
- **WHEN** the API client handles the response
- **THEN** the caller gets a message saying the email and password do not match
- **AND** the message says nothing about a link or setting a password

#### Scenario: web-client/R5-S5 Field errors reach the caller
- **GIVEN** the backend answers with status 400, code `VALIDATION_FAILED` and `errors` `[{field: "email", code: "INVALID_FORMAT"}, {field: "name", code: "TOO_LONG"}]`
- **WHEN** the API client handles the response
- **THEN** the caller gets the translated message for `VALIDATION_FAILED` and the field errors `email` `INVALID_FORMAT` and `name` `TOO_LONG`, in that order

#### Scenario: web-client/R5-S6 Broken field errors are left out
- **GIVEN** the backend answers with code `VALIDATION_FAILED` and, one response at a time, no `errors`, `errors` that is the string "x", `errors` `[]`, and `errors` `[{field: 1, code: "REQUIRED"}, {field: "name"}, {field: "email", code: "REQUIRED"}]`
- **WHEN** the API client handles each response
- **THEN** the caller gets the translated message for `VALIDATION_FAILED` each time, no field errors for the first three, and only `email` `REQUIRED` for the last

#### Scenario: web-client/R5-S7 limitBytes reaches the caller
- **GIVEN** the backend answers with a problem response with status 413, code `FILE_TOO_LARGE` and `limitBytes` 10485760, and one response at a time `limitBytes` that is the string "x", `-5`, `1.5`, and absent; and a 413 that is not a problem response
- **WHEN** the API client handles each response
- **THEN** the caller gets the translated message for `FILE_TOO_LARGE` and `limitBytes` 10485760 for the first
- **AND** no `limitBytes` for the string, the negative number, the fraction and the absent one, and for the response that is not a problem response

#### Scenario: web-client/R5-S8 The request and the upload build the same ApiError
- **GIVEN** the exported problem parser, `apiRequest` and the upload function `uploadMedia` (a Vitest test with a fake `fetch` and a fake `XMLHttpRequest`)
- **WHEN** each handles the same answers: a problem response with code, `errors` and `limitBytes`, a problem response that is not valid JSON, and a response that is not a problem response
- **THEN** the parser called with the status, the Content-Type and the body text, and the `ApiError` of `apiRequest` and of `uploadMedia`, hold the same status, code, translated message, field errors, `limitBytes` and `isProblem`
- **AND** for a 401 and for a 403 with code `FORBIDDEN` the upload calls the unauthorized and the forbidden handler under the same rules as `apiRequest` (web-media/R2-S4)

### Requirement: R6 Same-origin serving

The web container SHALL proxy `/api/*` to the backend on the same origin as the web
application, with no CORS, and SHALL NOT expose other backend paths.

#### Scenario: web-client/R6-S1 API request reaches the backend on the same origin
- **GIVEN** the local stack is running
- **WHEN** a client sends `GET /api/me` with an `Origin` header to the web container, anonymously
- **THEN** the response is the backend's 401 problem with code `UNAUTHENTICATED`
- **AND** the response has no `Access-Control-Allow-Origin` header

#### Scenario: web-client/R6-S2 Actuator is not exposed through the web container
- **GIVEN** the local stack is running
- **WHEN** a client sends `GET /actuator/health` to the web container
- **THEN** the response does not contain the backend's health data

### Requirement: R7 Mobile browsers

Pages SHALL fit the screen in mobile browsers, down to a width of 360 CSS pixels, without
horizontal scrolling and without the browser shrinking the page to fit.

#### Scenario: web-client/R7-S1 Pages fit a phone screen
- **GIVEN** the local stack is running and the browser has a phone-sized screen
- **WHEN** a user opens the login page, the set-password page, a cabinet page and the not-found page
- **THEN** each page has no horizontal scrolling
- **AND** the page is laid out at the phone's own width, not zoomed out

### Requirement: R8 Security headers

Web application responses SHALL carry a Content Security Policy, `X-Content-Type-Options`
and `Referrer-Policy` headers, and SHALL NOT allow other sites to frame the application.
The application SHALL work under that policy.

#### Scenario: web-client/R8-S1 Page is served with security headers and works under them
- **GIVEN** the local stack is running
- **WHEN** a user opens `/`
- **THEN** the response has a Content Security Policy with `default-src 'self'` and `frame-ancestors 'none'`
- **AND** the response has `X-Content-Type-Options: nosniff` and a `Referrer-Policy` header
- **AND** the login page it redirects to renders with no Content Security Policy violations, except that in WebKit, when the page has a native `<select>`, the two console messages WebKit logs for its own internal inline style ("Refused to apply a stylesheet because its hash, its nonce, or 'unsafe-inline' appears in neither the style-src directive nor the default-src directive of the Content Security Policy." and "CSP violation: style-src-attr inline") are ignored; any other console error or violation still fails the scenario

#### Scenario: web-client/R8-S2 Rendered content with formulas works under the unchanged policy
- **GIVEN** a page that shows content through the shared content renderer, with inline and display formulas (for example `$\frac{a}{b}$` and `$$E = mc^2$$`), served with the Content Security Policy header of the running stack, in Chromium and WebKit (the engines the end-to-end projects run; Firefox is checked by hand, not by this scenario)
- **WHEN** the page loads and the formulas are drawn
- **THEN** the browser reports no Content Security Policy violation and logs no console error
- **AND** the formulas are laid out: the fraction line of `\frac{a}{b}` is drawn with a height greater than zero and the numerator sits above the denominator
- **AND** the policy has no `'unsafe-inline'` in any directive, and it has no `style-src`, `style-src-attr` or `font-src` directive that the policy of R8-S1 did not have

### Requirement: R9 Caching and compression

Hashed assets SHALL be cached for a long time and served compressed. The HTML page SHALL be
revalidated on every load, so a new deploy reaches users.

#### Scenario: web-client/R9-S1 Hashed asset is long-lived and compressed
- **GIVEN** the local stack is running
- **WHEN** a client that accepts compression requests a script file under `/assets/`
- **THEN** the response has `Cache-Control` with `immutable` and a one-year `max-age`
- **AND** the response is compressed

#### Scenario: web-client/R9-S2 HTML page is revalidated
- **GIVEN** the local stack is running
- **WHEN** a client requests `/`
- **THEN** the response has `Cache-Control: no-cache`

### Requirement: R10 Container health endpoint

The web container SHALL answer `/healthz` with a 200 without depending on the backend, so
orchestration can check the container itself.

#### Scenario: web-client/R10-S1 Health endpoint answers without the application
- **GIVEN** the local stack is running
- **WHEN** a client requests `/healthz`
- **THEN** the response status is 200
- **AND** the response is not the web application's HTML

### Requirement: R11 Application pages

The web client SHALL redirect the root path by login state and role (see `web-auth`
R2) and SHALL show a not-found page for any path it does not know, including when that
path is opened directly. A missing file under `/assets/` SHALL be a real 404, so a stale
page fails visibly instead of loading HTML as a script. `/robots.txt` and `/favicon.ico`
SHALL also be real 404s.

#### Scenario: web-client/R11-S1 Root path opens the login page for an anonymous user
- **GIVEN** the local stack is running and the user is not logged in
- **WHEN** a user opens `/`
- **THEN** the login page is shown with the application name

#### Scenario: web-client/R11-S2 Unknown path opened directly shows the not-found page
- **GIVEN** the local stack is running
- **WHEN** a user opens `/no-such-page` directly
- **THEN** the response is the web application, not a server error page
- **AND** the not-found page is shown

#### Scenario: web-client/R11-S3 Missing asset is a real 404
- **GIVEN** the local stack is running
- **WHEN** a client requests `/assets/no-such-file.js`, `/robots.txt` or `/favicon.ico`
- **THEN** the response status is 404
- **AND** the response is not the web application's HTML

### Requirement: R12 Backend reachability warning

The login page SHALL warn when the backend cannot be reached and SHALL show no warning
when it can. A JSON success or a complete problem response means reachable; a network
failure, a dropped or hung response or any other response means unreachable. On load it
SHALL send no check of its own (web-auth R2 is that check). It SHALL check again when
the tab becomes visible or the browser comes back online, and SHALL NOT poll. The checks
SHALL NOT send the session cookie, so they extend no session.

#### Scenario: web-client/R12-S1 Reachable backend shows no warning
- **GIVEN** the local stack is running and the user is not logged in
- **WHEN** a user opens `/login`, then the tab becomes visible again and the status request answers
- **THEN** the page shows no "unreachable" warning

#### Scenario: web-client/R12-S2 Backend cannot be reached
- **GIVEN** the status request fails with a network error, or returns a 502 that is not a problem response, or returns a 200 with HTML, or returns a 200 with JSON whose body drops or hangs
- **WHEN** the login page is shown and then the tab becomes visible again, or the browser comes back online
- **THEN** the page shows the translated "unreachable" warning

#### Scenario: web-client/R12-S3 Status check does not send the session cookie
- **GIVEN** the local stack is running and the browser holds a `SESSION` cookie
- **WHEN** the tab becomes visible again and the login page sends a status request
- **THEN** the request has no `Cookie` header with that session

#### Scenario: web-client/R12-S4 Page checks again when the tab is shown, and not on a timer
- **GIVEN** the login page shows the "unreachable" warning and the tab is hidden
- **WHEN** a long time passes, and then the tab becomes visible and the backend now answers
- **THEN** no status request is sent before the tab is visible
- **AND** the warning disappears without a reload

#### Scenario: web-client/R12-S5 Opening the login page asks for the current user once
- **GIVEN** an anonymous user and a backend that answers, and in a second run a backend that cannot be reached
- **WHEN** `/login` is opened
- **THEN** in the first run exactly one current-user request is sent in total and no "unreachable" warning is shown
- **AND** in the second run the startup error with "Try again" is shown (web-auth R2-S7), not the login form with a warning

### Requirement: R13 Select arrow

Every select field of the web client SHALL show the app's own dropdown arrow in place of
the browser's. The gap between the arrow and the inner edge of the field's right border
SHALL equal the gap between the text and the inner edge of the left border, and the
selected text SHALL be cut off before the arrow when it does not fit. A select that
leads with an icon (the UI language select, with the globe) SHALL instead put the arrow
and the icon at the same gap, `--space-group`, from the inner edges of the right and
left borders, and its text SHALL start after the icon, so the selected language name
fits with room to spare. A click or tap on
the arrow SHALL reach the field, as a click on its text does.

#### Scenario: web-client/R13-S1 Arrow is inset like the text
- **GIVEN** a logged-in admin, on `/profile` and then in the "Add teacher" dialog
- **WHEN** the time zone select is shown
- **THEN** each time the browser's own arrow is switched off and the app's arrow is visible inside the field
- **AND** the distance from the arrow's right edge to the inner edge of the right border equals the select's left padding, within 1 pixel

#### Scenario: web-client/R13-S2 Long option does not run under the arrow
- **GIVEN** a logged-in teacher with time zone "America/Argentina/ComodRivadavia" and a 360-pixel-wide screen
- **WHEN** `/profile` is opened
- **THEN** the select is as wide as the name field, its text area ends before the arrow's left edge, and text that does not fit is cut off with an ellipsis
- **AND** the page has no horizontal scroll

#### Scenario: web-client/R13-S3 Click on the arrow reaches the select
- **GIVEN** a logged-in teacher on `/profile`
- **WHEN** the teacher clicks in the middle of the arrow
- **THEN** the click lands on the time zone select, not on the arrow, and the select has the focus

#### Scenario: web-client/R13-S4 Disabled select keeps the arrow
- **GIVEN** a logged-in teacher on `/profile`, and the arrow's position is noted
- **WHEN** a profile save is still running, so the time zone select is disabled
- **THEN** the arrow is visible at the same position

#### Scenario: web-client/R13-S5 The icon-led select has equal gaps for the icon and the arrow
- **GIVEN** the UI language select on the login page (in the page's top band, outside `<main>`, R43) on the desktop and the 360-pixel phone projects, in `en` and in `ru`
- **WHEN** the select is shown
- **THEN** it has a globe icon that is `aria-hidden="true"`, is not inside the `[data-select-arrow]` element, and is muted like the arrow; the `[data-select-arrow]` element still holds only the chevron
- **AND** the distance from the icon's left edge to the inner edge of the left border equals the distance from the arrow's right edge to the inner edge of the right border, within 1 pixel, and both are `--space-group`
- **AND** the select's left padding equals `--space-group` plus `--icon-size` plus `--space-inline`, and the selected language name is not cut off (its text width, measured with `canvas.measureText` using the select's computed font, is at most the width of the text area)
- **AND** with the select disabled, and in a run where it has an error (the test passes one), the icon is dimmed with the select, and the icon and the text start do not move by more than 1 pixel

#### Scenario: web-client/R13-S6 Only a select with an icon gets the icon rules
- **GIVEN** `Select.tsx` and `Field.module.css`, read as text, and rendered selects with and without the `icon` prop
- **WHEN** the select, icon and arrow rules are read, and the markup is read
- **THEN** a select given an icon renders the icon with its own data attribute, `aria-hidden="true"`, outside `[data-select-arrow]`, at `left: calc(var(--border-width) + var(--space-group))`, and a select class with `padding-inline-start: calc(var(--space-group) + var(--icon-size) + var(--space-inline))`
- **AND** the arrow stays the element right after the select (`.select:disabled + .arrow` still matches) and a disabled icon-led select dims the icon too, and an invalid one has a rule that keeps the icon-led start padding minus one `--border-width`
- **AND** a select without the prop renders no icon and gets none of those rules, and the arrow and select rules of web-client R28-S2 are unchanged

### Requirement: R14 New-password hints while typing
Profile, set-password and join forms SHALL show translated hints as users type: length under the new password, mismatch under the repeat. The minimum SHALL count code points. A hint SHALL go once its rule is met; an empty field shows none. The button SHALL stay enabled; a refused submit sends nothing and focuses the first field with a hint or required message. A standing hint SHALL be announced once, 1 second after the last edit, unless the language changed or a submit moved focus to a hint.

#### Scenario: web-client/R14-S1 Short new password
- **GIVEN** the profile password form, and in a second run the set-password page, with empty fields
- **WHEN** the user types "abc" in the new password field
- **THEN** in both runs the translated "at least 8 characters" hint is shown under that field, without the button being pressed
- **AND** after the user types on to "abcdefgh" the hint is gone

#### Scenario: web-client/R14-S2 New password over 72 bytes
- **GIVEN** the profile password form, and in a second run the set-password page
- **WHEN** the user enters 40 Cyrillic letters (80 bytes) in the new password field
- **THEN** in both runs the translated "password is too long" hint is shown under that field
- **AND** after the user shortens it to 36 Cyrillic letters (72 bytes) the hint is gone

#### Scenario: web-client/R14-S3 Repeat that differs
- **GIVEN** the profile password form, and in a second run the set-password page, with "teacher-pass-2" in the new password field
- **WHEN** the user types "teacher" in the repeat field
- **THEN** in both runs the translated "passwords do not match" hint is shown under the repeat field
- **AND** after the user types on to "teacher-pass-2" the hint is gone

#### Scenario: web-client/R14-S4 New password edited after the repeat matched
- **GIVEN** the profile password form, and in a second run the set-password page, with "teacher-pass-2" in both the new password and the repeat field, and no hint shown
- **WHEN** the user adds "3" to the new password field
- **THEN** in both runs the "passwords do not match" hint is shown under the repeat field

#### Scenario: web-client/R14-S5 Empty fields show no hint
- **GIVEN** the profile password form, and in a second run the set-password page, just opened
- **WHEN** the user types "teacher-pass-2" in the new password field and leaves the repeat field empty, and then clears the new password field
- **THEN** in both runs no hint is shown at any moment

#### Scenario: web-client/R14-S6 Two hints at once
- **GIVEN** the profile password form, and in a second run the set-password page
- **WHEN** the user types "abc" in the new password field and "abd" in the repeat field
- **THEN** in both runs "at least 8 characters" is shown under the new password and "passwords do not match" under the repeat

#### Scenario: web-client/R14-S7 Submitting with a hint sends nothing
- **GIVEN** the profile password form with a current password entered, and in a second run the set-password page, each with "teacher-pass-2" as the new password, "teacher-pass-3" as the repeat and the "passwords do not match" hint shown
- **WHEN** the user looks at the submit button and then presses it
- **THEN** in both runs the button is enabled, no request is sent and the hint stays

#### Scenario: web-client/R14-S8 Hint belongs to its field
- **GIVEN** the profile password form, and in a second run the set-password page, with the "at least 8 characters" hint shown
- **WHEN** assistive technology reads the new password field
- **THEN** in both runs the field is marked invalid and the hint is its description, and the repeat field is not marked invalid

#### Scenario: web-client/R14-S9 Current password is not checked while typing
- **GIVEN** the profile password form
- **WHEN** the user types "x" in the current password field
- **THEN** no hint is shown under any field and the backend has received no request

#### Scenario: web-client/R14-S10 No hints after a successful change
- **GIVEN** the profile password form with a current password and a valid new password entered twice, and the backend answers the password change with status 204
- **WHEN** the form is submitted
- **THEN** the three fields are empty and no hint is shown

#### Scenario: web-client/R14-S11 A hint replaces an old backend error
- **GIVEN** the set-password page shows the translated message for `LINK_CONFLICT` after a submit
- **WHEN** the user changes the repeat field so that it differs and presses the button
- **THEN** the "passwords do not match" hint is shown, the `LINK_CONFLICT` message is gone and no second request is sent

#### Scenario: web-client/R14-S12 Submitting with a hint moves the focus to it
- **GIVEN** the profile password form with a current password entered, and in a second run the set-password page, each with "abc" as the new password and "abd" as the repeat, and the focus on the submit button
- **WHEN** the user presses the button
- **THEN** in both runs no request is sent and the focus is on the new password field, the first field that shows a hint, so assistive technology reads its hint
- **AND** after the user fixes the new password to "teacher-pass-2" and presses the button again, the focus is on the repeat field, the only field that still shows a hint

#### Scenario: web-client/R14-S13 A hint is announced once after a pause
- **GIVEN** the profile password form, and in separate runs the set-password page and the join form, each with an empty hint region (a visually hidden status region in the form)
- **WHEN** the user types "abc" in the new password field, less than 1 second between keys
- **THEN** in every run the hint region stays empty until 1 second after the last key
- **AND** it then holds exactly the translated "at least 8 characters" hint, its text changes no further while nothing is edited, and the hint stays under the field as before

#### Scenario: web-client/R14-S14 A gone or unchanged hint is not announced
- **GIVEN** the set-password page whose hint region holds "at least 8 characters" for the new password "abc"
- **WHEN** the user types "d" and waits 2 seconds
- **THEN** the text of the hint region has not changed
- **AND** after the user types on to "abcdefgh" the region is empty and stays empty
- **AND** after the user then deletes one letter and waits 1 second, the region holds "at least 8 characters" again

#### Scenario: web-client/R14-S15 Two hints at once
- **GIVEN** the profile password form, and in a second run the set-password page
- **WHEN** the user types "abc" in the new password field and "abd" in the repeat field, less than 1 second between keys, and waits 1 second
- **THEN** in both runs the hint region holds the "at least 8 characters" text, one space and the "passwords do not match" text
- **AND** when instead the "at least 8 characters" hint was announced before the repeat was typed, the region then holds only "passwords do not match"

#### Scenario: web-client/R14-S16 A submit does not announce a hint a second time
- **GIVEN** the set-password page and, in separate runs, the profile password form with a current password and the join form with its other fields filled, each with "abc" as the new password and "abd" as the repeat, typed less than 1 second ago
- **WHEN** the user presses the submit button, so that focus moves to the new password field
- **THEN** in every run the hint region is still empty 2 seconds later
- **AND** in a run with "teacher-pass-2" as the new password, "teacher-pass-3" as the repeat and Enter pressed in the repeat field at once, focus does not move and the region holds "passwords do not match" 1 second after the last edit
- **AND** a submit after that announcement leaves the text of the region unchanged
- **AND** in the first runs the repeat's hint counts as heard by that submit too, because the next submit reads it: after the new password is fixed to "teacher-pass-2", the region still holds no text 1 second later

#### Scenario: web-client/R14-S17 Only a new hint is put in the region
- **GIVEN** separate runs: a UI language switch after a hint was announced, and then a switch back; a UI language switch less than 1 second after a hint appeared; a successful password change; leaving the page less than 1 second after a hint appeared, then coming back; a submit of empty fields; and a backend error under the new password field
- **WHEN** 2 seconds pass after that event
- **THEN** in every run the hint region holds no text

#### Scenario: web-client/R14-S18 The minimum length is counted in code points
- **GIVEN** the profile password form with a current password entered, and in separate runs the set-password page and the join form with its other fields filled, each with empty password fields that show no hint
- **WHEN** the user enters 4 emoji (8 UTF-16 units, 4 code points) in both the new password and the repeat field
- **THEN** in every run the translated "at least 8 characters" hint is shown under the new password field, without the button being pressed
- **AND** when the user then presses the button, no request is sent and the hint stays
- **AND** the same holds for 3 Latin letters followed by 4 emoji (11 UTF-16 units, 7 code points)
- **AND** when the user clears both fields, no hint is shown
- **AND** when the user then enters 7 Latin letters followed by 1 emoji (9 UTF-16 units, 8 code points) in both fields, no hint is shown
- **AND** when the user then enters 8 emoji (32 bytes) in both fields, no hint is shown, and pressing the button sends the request

### Requirement: R17 Backend errors under their fields

The login, set-password, "Add teacher", profile, password, "Add course" and "Rename course" forms SHALL show a failed
request's field errors (R5) under their fields when every entry names a shown field and
a code with a field message: the first entry per field counts, each field is marked
invalid with its message as the description, the focus moves to the topmost such field,
and no form-level message is shown. Otherwise the form SHALL show its form-level
message as before; other specs' form-level messages describe this case.

#### Scenario: web-client/R17-S1 Errors are shown under their fields
- **GIVEN** the backend answers the "Add teacher" request with status 400, code `VALIDATION_FAILED` and `errors` `[{field: "email", code: "INVALID_FORMAT"}, {field: "name", code: "TOO_LONG"}, {field: "name", code: "INVALID_FORMAT"}]`
- **WHEN** the admin submits the dialog with a name, an email and a time zone
- **THEN** the translated "too long" message, and not the "check the format" one, is shown under the name, and the translated "check the format" message under the email; both fields are marked invalid with their message as the description, and the time zone is not marked invalid
- **AND** no form-level message is shown, the dialog stays open and the entered values stay

#### Scenario: web-client/R17-S2 Every form places its own fields
- **GIVEN** one run per form, the backend answering the request with status 400, code `VALIDATION_FAILED` and the `errors` given: the login page with `email` `TOO_LONG`, and in another run `password` `REQUIRED`; the set-password page with `password` `TOO_SHORT`; the profile form with `timeZone` `INVALID_FORMAT`; the password form with `currentPassword` `REQUIRED`, and in another run `newPassword` `TOO_LONG`
- **WHEN** the form is submitted with values that pass its own checks
- **THEN** in every run the translated message for the code is shown under the named field (the email, the password, the new password, the time zone select, the current password, the new password), that field is marked invalid, and no form-level message is shown
- **AND** in the login password run the password field is empty, as after every failed login

#### Scenario: web-client/R17-S3 Focus moves to the first field with an error
- **GIVEN** the backend answers the "Add teacher" request with `errors` `[{field: "email", code: "INVALID_FORMAT"}, {field: "name", code: "REQUIRED"}]`, and the focus is on the submit button
- **WHEN** the admin presses it
- **THEN** the focus is on the name field, the topmost field of the dialog with an error, although the backend lists the email first

#### Scenario: web-client/R17-S4 Errors the form cannot place keep the form-level message
- **GIVEN** one run per case: the set-password page and the backend answering with `errors` `[{field: "password", code: "TOO_SHORT"}, {field: "token", code: "TOO_LONG"}]`; the profile form and the backend answering with `errors` `[{field: "name", code: "SOMETHING_NEW"}]`; the "Add teacher" dialog and the backend answering with code `VALIDATION_FAILED` and no `errors`
- **WHEN** the form is submitted
- **THEN** in every run the form shows the form-level message it shows today for that response, and no field shows a backend error

#### Scenario: web-client/R17-S5 Taken email against the real backend
- **GIVEN** the local stack is running, a logged-in admin, and a teacher with the email "taken@example.com"
- **WHEN** the admin adds a teacher named "Анна" with the email "taken@example.com"
- **THEN** the translated `EMAIL_TAKEN` message is shown under the email field, the focus is on it, no form-level message is shown and the dialog stays open

#### Scenario: web-client/R17-S6 Wrong current password against the real backend
- **GIVEN** the local stack is running and a logged-in teacher with the password "teacher-pass-1" on `/profile`
- **WHEN** the teacher enters "wrong-pass-1" as the current password and "teacher-pass-2" twice as the new one, and presses "Change password"
- **THEN** the password form's `WRONG_PASSWORD` message is shown under the current password field, the focus is on it, no form-level message is shown, and the new password fields keep their values

#### Scenario: web-client/R17-S7 Too-long name against the real backend
- **GIVEN** the local stack is running and a logged-in teacher on `/profile`
- **WHEN** the teacher enters a name of 201 Cyrillic letters ("Я") and presses "Save"
- **THEN** the translated "too long" message is shown under the name field, no form-level message is shown, the field keeps the typed name and the header keeps the old name

#### Scenario: web-client/R17-S8 Focus in the password form
- **GIVEN** the backend answers the password change with status 400, code `VALIDATION_FAILED` and `errors` `[{field: "newPassword", code: "TOO_LONG"}, {field: "currentPassword", code: "REQUIRED"}]`
- **WHEN** the form is submitted with a current password and a valid new password entered twice
- **THEN** both messages are shown under their fields and the focus is on the current password field, the topmost one

### Requirement: R18 Backend field errors go away on edit

In the forms of R17, editing a field SHALL remove that field's backend error and keep
the others, and a new submit SHALL remove them all before the request is sent. On the
set-password page, editing a field SHALL also remove the form-level message.

#### Scenario: web-client/R18-S1 Editing a field removes only its error
- **GIVEN** the "Add teacher" dialog shows backend errors under the name and the email, and the backend holds its answer to the next request
- **WHEN** the admin changes the value of the email field
- **THEN** the email's error is gone and the email is no longer marked invalid, while the name still shows its error
- **AND** when the admin submits again, the name's error is gone while the request is still waiting for its answer

#### Scenario: web-client/R18-S2 Editing on the set-password page removes the form-level message
- **GIVEN** the set-password page shows the translated message for `LINK_CONFLICT` after a submit
- **WHEN** the user changes the value of the new password field, and in a second run of the repeat field
- **THEN** in both runs the `LINK_CONFLICT` message is gone and the fields keep the typed values

### Requirement: R19 UI language detection and stored choice

The web client SHALL choose the UI language before the first render: the stored choice
(`teachdash.lang`) if supported, else the first supported browser language by primary
subtag, else `en`. An unsupported stored value SHALL be ignored, not overwritten. The app
SHALL start even when localStorage fails. `<html lang>` SHALL equal the UI language at
start and after every change.

#### Scenario: web-client/R19-S1 The stored choice wins over the browser languages
- **GIVEN** `teachdash.lang` holds `ru` and the browser languages are `en-US`
- **WHEN** `detectLanguage` runs with these values
- **THEN** the UI language is `ru`

#### Scenario: web-client/R19-S2 The first supported browser language is used, without its region
- **GIVEN** nothing is stored and the browser languages are `de-DE`, `RU-ru`, `en-US`
- **WHEN** `detectLanguage` runs with these values
- **THEN** the UI language is `ru`

#### Scenario: web-client/R19-S3 Unsupported browser languages give English
- **GIVEN** nothing is stored and the browser languages are `de-DE` and `fr`
- **WHEN** `detectLanguage` runs with these values
- **THEN** the UI language is `en`

#### Scenario: web-client/R19-S4 An unsupported stored value is ignored and kept
- **GIVEN** a fake storage passed to `initI18n` holds `xx` under `teachdash.lang` and the browser languages are `ru-RU`
- **WHEN** `initI18n` starts a fresh i18next instance
- **THEN** the UI language is `ru`
- **AND** the fake storage still holds `xx` and `setItem` was not called

#### Scenario: web-client/R19-S5 Unavailable storage does not stop the app
- **GIVEN** the storage passed to `initI18n` throws on the `localStorage` property access, in a second run on `getItem` and `setItem`
- **WHEN** `initI18n` starts a fresh instance and `setUiLanguage('ru')` is then called
- **THEN** `initI18n` returns without throwing and the instance has the detected language
- **AND** the instance language is `ru` after the call, for the rest of the session

#### Scenario: web-client/R19-S6 The page language equals the UI language at start
- **GIVEN** a fake document element is passed to `initI18n`, and the detected language is `en` in one run and `ru` in another
- **WHEN** `initI18n` has finished
- **THEN** the fake element's `lang` equals the UI language in each run

#### Scenario: web-client/R19-S7 Missing browser languages and a stored value in another case
- **GIVEN** `navigator.languages` is empty or undefined and `navigator.language` is `ru-RU`, in one run; and in another run `teachdash.lang` holds `RU`
- **WHEN** `detectLanguage` runs with these values
- **THEN** the UI language is `ru` in the first run, and in the second the stored `RU` counts as `ru`
- **AND** with neither `navigator.languages` nor `navigator.language`, and nothing stored, it is `en`

### Requirement: R20 UI language switch

The login, set-password, join, verify-email and forgot-password pages SHALL show a native UI-language select (hidden label) in the public band (R43). `/join` and `/verify-email` SHALL show it to a signed-in person too, as they have no Profile menu; other logged-in pages SHALL offer the language only in the Profile menu (R36). The not-found page, guard states and `HomeRedirect` SHALL NOT show it. A choice SHALL apply at once with no reload or toast, be stored and set `<html lang>`.

#### Scenario: web-client/R20-S1 The switch is on the pages that should have it
- **GIVEN** an anonymous user, a logged-in teacher, student and admin
- **WHEN** the routes `/login`, `/forgot-password` (anonymous only), `/set-password`, `/join#token=abc`, `/verify-email#token=abc` (its verification request held), `/admin`, `/teacher`, `/student` and `/profile` are rendered for the users that may open them (`/join` and `/verify-email` for the anonymous user and for each logged-in role)
- **THEN** `/login`, `/forgot-password` and `/set-password` show the language select in the band at every width
- **AND** `/join` and `/verify-email` show the language select in the band at every width for the anonymous user and for the signed-in student, teacher and admin
- **AND** each signed-in page other than `/join` and `/verify-email` offers the language choices in the Profile menu and has no interface language select at either width

#### Scenario: web-client/R20-S2 The switch is absent where it should not be
- **GIVEN** the app is rendered
- **WHEN** the not-found route (`*`) for an anonymous and for a signed-in user, the loading and error states of the signed-in guards and the `HomeRedirect` state are shown
- **THEN** none of them shows the language select

#### Scenario: web-client/R20-S3 The switch sits at its place on the page
- **GIVEN** an anonymous user on `/login`, on `/forgot-password` and on `/set-password`, and an anonymous user and a signed-in student on `/join#token=abc` and on `/verify-email`
- **WHEN** the pages are rendered
- **THEN** the select is inside the banner landmark (the band), which comes before `<main>` in the DOM; the select is outside `<main>` and outside the form
- **AND** the select is the first tab stop, before the page title's controls and the form

#### Scenario: web-client/R20-S4 The select shows endonyms with their own language
- **GIVEN** the UI language is `en`
- **WHEN** the login page is rendered
- **THEN** the select has the accessible name "Language" and the options "English" and "Русский"
- **AND** the option "English" has `lang` `en` and the option "Русский" has `lang` `ru`
- **AND** the option texts are the same when the UI language is `ru`, where the accessible name is "Язык"

#### Scenario: web-client/R20-S5 Choosing Russian changes the page at once
- **GIVEN** the UI language is `en`, the login page is shown, and the `ru` resources are a test bundle that holds `uiLanguage.*` and lacks `login.title`
- **WHEN** the user picks "Русский" in the select
- **THEN** the select's accessible name is "Язык" and the focus stays on the select
- **AND** the page title still reads the `en` value of `login.title`, because the test bundle has no such key (per-key fallback)
- **AND** `teachdash.lang` holds `ru` and `document.documentElement.lang` is `ru`

#### Scenario: web-client/R20-S6 Choosing English changes the page back
- **GIVEN** the UI language is `ru`
- **WHEN** the user picks "English" in the select
- **THEN** the select's accessible name is "Language"
- **AND** `teachdash.lang` holds `en` and `document.documentElement.lang` is `en`

#### Scenario: web-client/R20-S7 A message on screen keeps its language until the next action
- **GIVEN** the login page shows the error for a failed login in `en`
- **WHEN** the user picks "Русский" in the select
- **THEN** the error text is unchanged
- **AND** the next failed login shows the error in the language then active
- **AND** on a page that reloads its data when the language changes (the admin teacher list), an error on screen may instead be cleared by that reload; it is never shown in the new language without a new action

#### Scenario: web-client/R20-S8 The stored choice is used after a reload
- **GIVEN** the local stack is running and `teachdash.lang` holds `ru`
- **WHEN** a user opens the login page
- **THEN** the select shows "Русский"
- **AND** `document.documentElement.lang` is `ru`

#### Scenario: web-client/R20-S9 The switch fits a phone screen
- **GIVEN** the local stack is running, the browser has a 360-pixel-wide screen and the UI language is `ru`
- **WHEN** an anonymous user opens the login page, and in another run a logged-in user opens the Profile menu
- **THEN** the public language select and the signed-in language options are reachable and inside the viewport in their respective runs, and neither page has horizontal scrolling

#### Scenario: web-client/R20-S10 The select shows while the login page waits or fails to start
- **GIVEN** a held current-user request, and in another run a failed one, on `/login`, in `en` and in `ru`
- **WHEN** the route starts and the loading text or the startup error is shown
- **THEN** the band with the language select is shown above `<main>` and the choice works as in R20-S5
- **AND** the band does not move when the loading text is replaced by the form

#### Scenario: web-client/R20-S11 Choosing a language in the Profile menu returns focus to the Profile button
- **GIVEN** the UI language is `en`, and in separate runs a logged-in teacher, student and admin with the Profile menu open
- **WHEN** the user chooses "Русский" in the menu
- **THEN** the page re-renders in `ru` at once, and the focus is on the Profile button, not on `<body>`
- **AND** `teachdash.lang` holds `ru` and `document.documentElement.lang` is `ru`

### Requirement: R15 Russian strings

The `ru` resources SHALL hold a Russian value, with the same `{{variables}}`, for every
leaf of `en`, and no key `en` lacks except the plural suffixes of R16. With the UI language
Russian, every page, dialog and message state SHALL show Russian text that follows
`design-code.md` "Copy and languages" (R15-S5), wraps and is never truncated, and fits 360
pixels.

#### Scenario: web-client/R15-S1 Every English string has a Russian one
- **GIVEN** the bundled `en` and `ru` resources
- **WHEN** the key-parity check runs
- **THEN** every `en` leaf has a non-empty `ru` leaf and `ru` has no leaf that `en` lacks, except plural suffixes (R16)
- **AND** every leaf has the same set of `{{variables}}` in `en` and `ru`
- **AND** the check reports no problem

#### Scenario: web-client/R15-S2 The parity check names the keys that break it
- **GIVEN** synthetic `en` and `ru` bundles where one `ru` key is missing, one is an empty string, one has no `en` counterpart, one plain key drops a `{{variable}}` that `en` has, and one plain key renames it (`{{name}}` against `{{title}}`)
- **WHEN** the key-parity check runs
- **THEN** it fails
- **AND** the failure lists each of the five key names with its problem

#### Scenario: web-client/R15-S3 Russian pages show Russian text
- **GIVEN** the UI language is `ru`
- **WHEN** the login page, the set-password page (with a token, and with an incomplete link), the not-found page, the teacher's Courses page with its create and rename dialogs, the student cabinet («Кабинет ученика»), the Profile page and the admin teacher list with the create dialog, the deactivate dialog and the issued-link box open are rendered
- **AND** the message states are rendered: the login banners `login.unreachable` and `login.sessionEnded`; `startup.error`; `header.logoutError`; the admin list load error (an `errors.*` message with `ui.tryAgain`); the status badges `ACTIVE`, `WAITING`, `DEACTIVATED` and «Только что добавлена»; one message of every `errors.*` and `fieldErrors.*` key; the Profile error banners `profile.validationFailed`, `profile.validationFailedTeacher`, `profile.wrongPassword` and `profile.passwordValidationFailed`, and the success states `profile.saved` and `profile.passwordChanged`; `issuedLink.copyByHand` and `issuedLink.copied`; `setPassword.incompleteLink`; `languages.loadFailed`, `languages.required` and the `languages.*` options; `adminTeachers.empty` and `adminTeachers.create.validationFailed`; every `courses.*` message and `errors.COURSE_LIMIT_REACHED`; `password.mismatch`, `password.tooShort` and `password.tooLong`; `ui.tryAgain`, `ui.loading`, `ui.show`, `ui.hide`, `ui.showPassword` and `ui.hidePassword`; `header.backToCabinet`
- **THEN** no text on them equals an `en` leaf value, except the values of an allow-list of three: `teachdash`, `English` and `Русский` (`app.name`, `uiLanguage.name.en`, and `languages.ru` together with `uiLanguage.name.ru`, which have the same text in `ru` and `en`); the text compared is the text content of every element and the `aria-label`, `title`, `placeholder` and `alt` attributes, trimmed, against every `en` leaf value minus that set
- **AND** the page titles are «Вход», «Задайте пароль», «Страница не найдена», «Курсы», «Ваш профиль» and «Кабинет администратора»

#### Scenario: web-client/R15-S4 Names and roles keep their case
- **GIVEN** the UI language is `ru`, a logged-in teacher named "Анна", and an admin teacher list with an active teacher with a password and one without
- **WHEN** the app header, the deactivate dialog and the issued-link box are shown for a teacher named "Анна"
- **THEN** the header reads «Анна (учитель)»
- **AND** the deactivate dialog title is «Деактивировать: Анна?» and the issued-link label is «Ссылка для входа: Анна»
- **AND** the row button for the teacher without a password is «Новое приглашение» and for the teacher with a password is «Ссылка для сброса пароля»

#### Scenario: web-client/R15-S5 The Russian copy follows the typographic rules
- **GIVEN** the bundled `ru` and `en` resources
- **WHEN** the copy-rules check runs
- **THEN** no `ru` value contains «пожалуйста», «преподавател», «учетн» or three dots in a row, or the whole word «еще», compared case-insensitively, and no `en` value contains three dots in a row
- **AND** every `ru` value contains a Cyrillic letter, except `app.name` and `uiLanguage.name.en`, which are on an explicit allow-list
- **AND** every `ru` value with a number followed by a unit («символов», «байт», «дней») has a non-breaking space (U+00A0, asserted by character code) between them, so «8 символов», «72 байт» and «7 дней» use it
- **AND** `app.name` has the same value in `en` and `ru`, and `uiLanguage.name.en` and `uiLanguage.name.ru` are the same in both
- **AND** every `adminTeachers.actions.*` `ru` value is at most 24 characters
- **AND** no `ru` value has a one-letter word (a single Cyrillic letter with no letter, digit, `_` or `-` before it) followed by a normal space (U+0020); such a word is followed by a non-breaking space (U+00A0)
- **AND** the only text left out of that check is the typed example «ст о л», quoted in `items.reorder.mode.hint.letters`; the rest of that value is checked

#### Scenario: web-client/R15-S6 Russian pages fit a phone screen
- **GIVEN** the local stack is running with an admin, a teacher without a password and a teacher with a password, the browser has a 360-pixel-wide screen and the UI language is `ru`
- **WHEN** a user opens the login page, the set-password page, the not-found page, and a logged-in teacher opens the Courses page, with a course whose title is a 200-letter Cyrillic word and a course with a target language, and then the create dialog (with a field error and the limit banner) and the rename dialog (with the `TITLE_TAKEN` error), and a logged-in teacher and admin open the cabinet, Profile and admin pages
- **AND** on the admin page the create dialog, the deactivate dialog and the issued-link box are opened in turn, the two longest admin rows are shown (the just-added teacher: name, «Ожидает пароля», «Только что добавлена», «Новое приглашение», «Деактивировать»; and a teacher with a password: «Ссылка для сброса пароля», «Деактивировать»), and the banners are shown (login `login.unreachable` and `login.sessionEnded`, the Profile error banners, the admin load error)
- **THEN** on every page and dialog `document.documentElement.scrollWidth <= clientWidth` and no element is wider than the viewport
- **AND** the buttons of the create dialog and of the issued-link box may sit on two lines
- **AND** with the browser 768 pixels wide, the admin list with its two longest rows meets the same two checks (the current CSS has no `72rem` container condition, so the existing wrapping rule applies between 360 and 72rem)

### Requirement: R16 Russian plural forms

The UI SHALL support the plural forms of each language through i18next JSON v4 suffixes
(`_one`, `_few`, `_many`, `_other`). Each plural base key SHALL have exactly the categories
of `Intl.PluralRules(lang).resolvedOptions().pluralCategories` for its language, and the
variables of the `en` `_other` text in every language and category, except that `count` MAY
be absent in `_one`, `_few` and `_many`. Russian plurals are proved on synthetic bundles.

#### Scenario: web-client/R16-S1 The parity check accepts the Russian categories
- **GIVEN** synthetic bundles where `en` has `item_one` and `item_other`, and `ru` has `item_one`, `item_few`, `item_many` and `item_other`
- **WHEN** the key-parity check runs
- **THEN** it reports no problem

#### Scenario: web-client/R16-S2 The parity check names a missing or extra category
- **GIVEN** synthetic bundles where `ru` lacks `item_few`, and another base where `en` has an extra `thing_few`
- **WHEN** the key-parity check runs
- **THEN** it fails and the failure lists `item_few` and `thing_few` with the language and the expected categories

#### Scenario: web-client/R16-S3 The variables of a plural base match
- **GIVEN** synthetic bundles where `ru` `item_one` has no `{{count}}`, and where `ru` `item_other` uses `{{total}}` while `en` uses `{{count}}`, and where `ru` `item_few` has an extra `{{x}}`
- **WHEN** the key-parity check runs
- **THEN** the missing `count` in `item_one` is accepted
- **AND** the `{{total}}` against `{{count}}` mismatch fails and names the key
- **AND** the extra `{{x}}` in `ru` `item_few` fails and names the key

#### Scenario: web-client/R16-S4 A count picks the right Russian form
- **GIVEN** the UI language is `ru` on a synthetic bundle with all four categories for one key
- **WHEN** the key is translated with the counts 0, 1, 1.5, 2, 5, 11, 21 and 22, and the four texts are distinct
- **THEN** 1 and 21 give the `_one` text, 2 and 22 give the `_few` text, and 0, 5 and 11 give the `_many` text
- **AND** 1.5 gives the `_other` text

### Requirement: R21 Shared icon set

The web client SHALL have one shared set of inline SVG icons: one component for each icon
of the design-code icon table and none beyond it. Each icon SHALL carry the shared
attributes on its root `svg`, SHALL have the table's shapes (scenarios), SHALL be hidden
from assistive technology, and has no title and no accessible name of its own. A change to
the design-code icon table needs a spec change.

#### Scenario: web-client/R21-S1 Every icon of the table exists and none is extra
- **GIVEN** the icon table of the design code
- **WHEN** the icon components are listed
- **THEN** there is one component for each icon of the table, named in PascalCase from the table name with the suffix `Icon`
- **AND** there is no other icon component

#### Scenario: web-client/R21-S2 Every icon has the shared attributes on its root svg
- **GIVEN** each icon is rendered
- **WHEN** its root element is read
- **THEN** it is an `svg` with `viewBox` `0 0 20 20`, `fill="none"`, `stroke="currentColor"`, `stroke-width` 1.75, round line caps and joins, `aria-hidden="true"` and `focusable="false"`
- **AND** it has no `title` element and no `aria-label`
- **AND** these shared attributes are not repeated on its shapes

#### Scenario: web-client/R21-S3 Every icon's shapes equal the table
- **GIVEN** each icon is rendered and the test holds one literal list per icon, copied by hand from the design-code table in the table's element order, each element as a tag and its attributes (`d` for paths; `cx`, `cy`, `r` for circles; `x`, `y`, `width`, `height`, `rx` for rects)
- **WHEN** the icon's elements are read
- **THEN** they equal its list in number, order, tags and attributes, with `d` compared as an exact string
- **AND** the elements carry no attributes beyond those listed, except the `fill` and `stroke` overrides of `play` and `more` (`fill="currentColor"`, `stroke="none"`) and the `stroke-dasharray="2.5 2.5"` of the `todo` circle

### Requirement: R22 Icon size tokens

The web client SHALL define the icon sizes as the tokens `--icon-size` (1.25rem),
`--icon-size-small` (1rem) and `--icon-size-rail` (1.5rem) in `tokens.css`. An icon
component SHALL take a size of `default`, `small` or `rail`, `default` when none is given,
and its width and height SHALL come only from the token of that size, never from the
font size.

#### Scenario: web-client/R22-S1 The three tokens have the specified values
- **GIVEN** `frontend/src/styles/tokens.css`, read as text
- **WHEN** the icon size tokens are read
- **THEN** `--icon-size` is `1.25rem`, `--icon-size-small` is `1rem` and `--icon-size-rail` is `1.5rem`

#### Scenario: web-client/R22-S2 The size prop selects the size class
- **GIVEN** an icon is rendered with no size, with `default`, with `small` and with `rail`, and the icon CSS module is read as text
- **WHEN** its root element's class is read
- **THEN** no size and `default` give the same class, and `small` and `rail` each give a different one
- **AND** each size class (`default`, `small`, `rail`) sets its width and height from its own token (`--icon-size`, `--icon-size-small`, `--icon-size-rail`) and contains no `em`

#### Scenario: web-client/R22-S3 The plus on Add teacher is 20 pixels
- **GIVEN** a logged-in admin on `/admin`, on the desktop and phone projects
- **WHEN** the plus on "Add teacher" is measured by its computed style
- **THEN** its width and its height are 20 pixels
- **AND** on the phone project at 360 pixels `/admin` has no horizontal scroll

### Requirement: R23 Icons on buttons

The plus of "Add teacher" SHALL use the set's plus (`M10 4v12M4 10h12`), SHALL be the first
child of the button before the label, and SHALL be `aria-hidden="true"` and
`focusable="false"`. Icons SHALL NOT appear on primary, form or dialog buttons, except a
create action's plus and the dialog header Close icon. "Create teacher" (the dialog's submit) SHALL have no icon.

#### Scenario: web-client/R23-S1 The plus of Add teacher uses the set's plus
- **GIVEN** a logged-in admin on `/admin`
- **WHEN** the "Add teacher" button is read by role and name
- **THEN** its first child is an `svg` that is `aria-hidden="true"` and `focusable="false"`, followed by the label
- **AND** its path is `M10 4v12M4 10h12`

#### Scenario: web-client/R23-S2 Create teacher and the other dialog buttons have no icon
- **GIVEN** a logged-in admin with the "Add teacher" or deactivation dialog open, one per run
- **WHEN** its buttons are read by role and name
- **THEN** the header's "Close dialog" button contains the shared close icon, with `aria-hidden="true"` and `focusable="false"`
- **AND** Create teacher, Cancel and Confirm, where present, have no icon

### Requirement: R24 Design tokens

`frontend/src/styles/tokens.css` SHALL declare exactly the design-code token tables, with
their names and values, plus `--live-bar-height`, and no
other custom property. Titles and headings SHALL use the
type tokens and `--weight-strong`, not raw sizes or weights, and the Page padding SHALL
follow the space roles (scenarios).

#### Scenario: web-client/R24-S1 tokens.css declares exactly the token names
- **GIVEN** `frontend/src/styles/tokens.css`, read as text, and a literal list of 98 token names, 97 copied by hand from the design-code "Tokens" tables and `--live-bar-height` (including `--color-tabbar-pressed`, `--tabbar-occupied-height` and `--button-icon-inset` in "Controls and icons" and `--search-width`, `--thumbnail-width` and `--hint-width` in "Layout", and `--font-code` and `--text-code` in "Type"; a row such as `--color-neutral-background` / `-text`, `--color-danger-action` / `-hover`, `--weight-regular` / `--weight-strong`, `--border-width` / `--border-width-strong` or `--side-panel-min` / `--side-panel-max` gives two names)
- **WHEN** its custom property definitions are listed
- **THEN** every name of the list is defined
- **AND** no other name is defined

#### Scenario: web-client/R24-S2 tokens.css has the design-code values
- **GIVEN** `frontend/src/styles/tokens.css`, read as text, and a literal list of the design-code values and `0px` for `--live-bar-height` copied by hand, including `--control-height` and `--row-action-size` under `@media (pointer: fine)` and `--type-label-width` under `:root:lang(ru)`
- **WHEN** each token's value is read
- **THEN** it equals the list's value, with `--radius` `0.25rem`, `--text-large` `1.25rem`, `--text-title` `1.5rem`, `--line-height` `1.45`, `--line-height-tight` `1.2`, `--control-height` `2.75rem` (`2.5rem` under `@media (pointer: fine)`), `--button-icon-inset` `0.1875rem`, `--search-width` `22rem`, `--hint-width` `56ch`, `--lang-select-width` `10.5rem`, `--text-code` `0.9em` and `--font-code` `ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace`

#### Scenario: web-client/R24-S3 Headings use the type tokens
- **GIVEN** the CSS of Title, Section and Dialog, read as text
- **WHEN** the heading rules are read
- **THEN** the Title `font-size` is `--text-title` with no `@media (min-width: 40rem)` size step, its line height is `--line-height-tight` and its weight is `--weight-strong`
- **AND** the Section heading and the Dialog title use `--text-large`, `--line-height-large` and `--weight-strong`
- **AND** no CSS file under `src/` contains a raw `font-weight` number

#### Scenario: web-client/R24-S4 Page padding follows the space roles
- **GIVEN** the CSS of Page, read as text
- **WHEN** its padding rules are read
- **THEN** the padding is `var(--space-block) var(--space-group)`
- **AND** from `@media (min-width: 40rem)` it is `var(--space-page)`

### Requirement: R25 No removed or undefined token

No file under `frontend/src` SHALL name a removed token: `--color-border`,
`--color-action-success-*`, `--shadow-card`, `--space-1` to `--space-4` or `--arrow-width`.
Every `var(--name)` in `src/**/*.css` and in the TSX files SHALL name a token that
`tokens.css` defines. `npm run lint` SHALL fail on a `var(--name)` that `tokens.css` does
not define.

#### Scenario: web-client/R25-S1 No removed token name is left
- **GIVEN** every `.css`, `.ts` and `.tsx` file under `frontend/src` except the test files (`*.test.ts` and `*.test.tsx`), read as text
- **WHEN** they are searched for the removed names
- **THEN** none of `--color-border`, `--color-action-success`, `--shadow-card`, `--space-1`, `--space-2`, `--space-3`, `--space-4` or `--arrow-width` occurs

#### Scenario: web-client/R25-S2 Every referenced token is defined
- **GIVEN** every `var(--name)` in `frontend/src/**/*.css` and the non-test TSX files (test files are excluded), and the names defined in `tokens.css`
- **WHEN** each referenced name is looked up
- **THEN** it is defined in `tokens.css`

#### Scenario: web-client/R25-S3 Lint fails on an undefined token
- **GIVEN** a temporary folder that the test writes at run time, laid out like `src` (`styles/tokens.css` and a CSS file that reads an undefined token, the name built in the test so no source file under `src` contains the literal `var(--...)`)
- **WHEN** `frontend/scripts/check-design-tokens.mjs` runs with that folder as its argument
- **THEN** it exits with a non-zero code and its stderr names the file (relative to the folder), the line and the token
- **AND** with the name defined in the folder's `tokens.css` it exits with code 0

### Requirement: R26 Control borders have 3:1 contrast

`--color-control-border` SHALL have a contrast of at least 3:1 against every background it
can sit on, and the text pairs of the design code SHALL meet their ratios. Edges a person
operates SHALL use the control border; decorative edges SHALL use `--color-divider`, below
3:1 by design (scenarios).

#### Scenario: web-client/R26-S1 The control border passes 3:1 on every background
- **GIVEN** the colour values of `tokens.css`, read as text
- **WHEN** the contrast ratio of `--color-control-border` against each of `--color-surface`, `--color-background`, `--color-surface-sunken`, `--color-rail`, `--color-accent-subtle`, `--color-neutral-background`, `--color-success-background` and `--color-danger-background` is computed
- **THEN** every ratio is at least 3

#### Scenario: web-client/R26-S2 Control edges and decorative edges use their own tokens
- **GIVEN** the CSS of Field, Button, IssuedLink, List, Dialog, TitleBar and Rail, read as text
- **WHEN** their border rules are read
- **THEN** the text input, the select, the password toggle, the secondary button and the issued-link input use `--color-control-border`
- **AND** the List item and the IssuedLink box use `--color-divider`, the Dialog has no border, and the phone title bar has a block-end divider and the phone tab bar has a block-start divider, each `--border-width` solid `--color-divider`
- **AND** the field error border uses `--border-width-strong` and `--color-danger-text` (web-client R30)

#### Scenario: web-client/R26-S3 Text pairs meet their ratios
- **GIVEN** the colour values of `tokens.css`, read as text, and the contrast helper of R26-S1
- **WHEN** the ratios of the pairs listed in the design-code "Colour" section are computed
- **THEN** `--color-text` and `--color-text-muted` on `--color-surface`, `--color-background`, `--color-surface-sunken`, `--color-rail` and `--color-accent-subtle` are at least 4.5
- **AND** `--color-accent` (link text) on `--color-surface` and on `--color-rail`, `--color-on-accent` on `--color-accent` and on `--color-danger-action`, and the neutral, success and danger text on their own backgrounds are at least 4.5

### Requirement: R27 Button roles and states

`Button` SHALL have the variants `primary`, `secondary`, `quiet`, `dangerText`, `muted`
and `danger`, no green one, of design tokens only, with hover, disabled, focus and
(danger fill aside) active states. "Add teacher" (with its plus icon) and
"Create teacher" SHALL be primary, the row "Deactivate" `dangerText`, its dialog's
"Deactivate" `danger`. The `icon` prop SHALL accept any shared icon. The full-width
variant SHALL be used only by a submit of the public pages (R43) and "Join {teacher}".

#### Scenario: web-client/R27-S1 Add teacher and Create teacher are the accent primary
- **GIVEN** a logged-in admin on `/admin`
- **WHEN** the "Add teacher" button and, in the open dialog, the "Create teacher" button are read by role and name
- **THEN** each has the primary class of `Button`, and not any other variant class
- **AND** the primary rule fills with `--color-accent` and sets `--color-on-accent` text

#### Scenario: web-client/R27-S2 There is no success variant
- **GIVEN** `Button.tsx` and `Button.module.css`, read as text
- **WHEN** the variants are read
- **THEN** the variant type is `'primary' | 'secondary' | 'quiet' | 'dangerText' | 'muted' | 'danger'`
- **AND** the CSS has no `.success` rule and no token starting `--color-action-success`

#### Scenario: web-client/R27-S3 The danger rule fills with the danger action colour
- **GIVEN** `Button.module.css`, read as text
- **WHEN** the `.danger` rule is read
- **THEN** it fills and edges with `--color-danger-action` and sets `--color-on-accent` text

#### Scenario: web-client/R27-S4 The row Deactivate button stays a danger button
- **GIVEN** an admin page with an active teacher
- **WHEN** the row "Deactivate" button is read by role and name, and the confirmation dialog is opened to read its "Deactivate" button
- **THEN** the row button has the `dangerText` class of `Button` and the dialog button has the `danger` class

#### Scenario: web-client/R27-S5 The new variants have their own look
- **GIVEN** `Button.tsx` and `Button.module.css`, read as text, and a `Button` rendered with each of `quiet`, `dangerText` and `muted` in a unit test
- **WHEN** each button's classes and the CSS rules are read
- **THEN** each carries its own variant class and no other, and the label is shown
- **AND** `quiet` is transparent with `--color-text` text and the `--color-surface-sunken` hover fill, `dangerText` has `--color-danger-text` text and a `--color-danger-background` hover fill, and `muted` has `--color-text-muted` text that goes to `--color-text` on hover; both have an active fill of `--color-neutral-background`

#### Scenario: web-client/R27-S6 The secondary button has text colour
- **GIVEN** `Button.module.css`, read as text
- **WHEN** the `.secondary` rule is read
- **THEN** its text colour is `--color-text`, its fill `--color-surface` and its border `--color-control-border`
- **AND** no rule of a variant other than `primary` uses `--color-accent` as a text colour

#### Scenario: web-client/R27-S7 Every button state is a token
- **GIVEN** `Button.module.css`, read as text
- **WHEN** the base, hover, active and disabled rules are read
- **THEN** the base has `min-height: var(--control-height)`, `padding: 0 var(--space-group)`, `font-weight: var(--weight-strong)` and `line-height: var(--line-height-tight)`
- **AND** hover (on an enabled button only) is `--color-accent-hover` for primary, `--color-surface-sunken` for secondary and quiet, and `--color-danger-action-hover` for danger; active is `--color-accent-active` for primary and `--color-neutral-background` for secondary, quiet, `dangerText` and `muted`, and the danger fill has no active step; primary and danger change fill and border together on hover and active, and every hover rule is inside `@media (hover: hover)`
- **AND** disabled is `opacity: var(--opacity-disabled)` with `cursor: not-allowed`, and the transitions use `--duration-fast` on `background-color`, `border-color`, `color` and `opacity` only

#### Scenario: web-client/R27-S8 The icon prop takes any icon and insets an icon-led button
- **GIVEN** `Button` rendered with `icon` set to the plus and to other icons of the shared set (a unit test), and `Button.module.css` read as text
- **WHEN** the markup and the rules are read
- **THEN** each icon is first in the button's content, which is the button itself or, for a quiet row button that keeps width for its busy label (R29-S10), its inner face; it is `aria-hidden="true"` and `focusable="false"`, with its own path from the icon table, and the button has the icon-led class; a button without an icon has no such class
- **AND** the icon-led rule has `padding-inline-start: calc(var(--space-group) - var(--button-icon-inset))`, written with logical properties and without `:has`, and the gap stays `--space-inline`; where there is a face, the face has this icon-led start inset and that gap
- **AND** "Add teacher" has the icon-led class and "Create teacher" does not

#### Scenario: web-client/R27-S9 The full-width variant is for the lone submit on phones
- **GIVEN** `Button.module.css` and the TSX files under `frontend/src`, read as text
- **WHEN** the full-width rule and its uses are read
- **THEN** the rule is inside `@media (max-width: 63.999rem)` and makes the button fill its row, and above that width the button keeps its natural width
- **AND** only the submit buttons of `LoginPage`, `SetPasswordPage`, `JoinPage` and `ForgotPasswordPage` and the "Join {teacher}" button of `JoinPage` use it, so the files that use it are exactly `LoginPage.tsx`, `SetPasswordPage.tsx`, `JoinPage.tsx` and `ForgotPasswordPage.tsx`, and the `ButtonRow` rules do not set a width

### Requirement: R28 No card shadows, shared select chevron

Only overlays SHALL use a shadow, and only `--shadow-overlay`; no CSS file under `src`
SHALL define a `box-shadow` for the List item, StatusMessage, phone title bar, phone tab bar or IssuedLink. The
chevron of every `Select` SHALL be the shared `ChevDownIcon` at `--icon-size`, in
`--color-text-muted`, inside the existing `data-select-arrow` box, which stays inert to the
pointer.

#### Scenario: web-client/R28-S1 No card has a shadow
- **GIVEN** the CSS files under `frontend/src/ui`, read as text
- **WHEN** their `box-shadow` declarations are read
- **THEN** none exists, or each one is `var(--shadow-overlay)`
- **AND** the List item, the StatusMessage, the phone title bar, the phone tab bar and the IssuedLink rules have no `box-shadow`

#### Scenario: web-client/R28-S2 The select chevron rules
- **GIVEN** `Field.module.css`, read as text
- **WHEN** the arrow and select rules are read
- **THEN** the arrow rule has `pointer-events: none`, colour `--color-text-muted` and `right: calc(var(--border-width) + var(--space-group))`
- **AND** the select rule has `appearance: none` and `padding-right: calc(var(--space-group) + var(--icon-size) + var(--space-inline))`
- **AND** the file has no `.arrowIcon` rule

#### Scenario: web-client/R28-S3 The select chevron is the shared icon
- **GIVEN** a rendered `Select` (the create-teacher dialog's time zone select, the profile time zone, the language select)
- **WHEN** the `[data-select-arrow]` element is read
- **THEN** it is `aria-hidden="true"` and contains the `svg` of `ChevDownIcon` (path `M5 8l5 5 5-5` as in the icon table) with the default size class, and no other `svg`

#### Scenario: web-client/R28-S4 The chevron renders at the icon size
- **GIVEN** a logged-in admin with the "Add teacher" dialog open, on the desktop and phone projects
- **WHEN** the chevron in the time zone select is measured by its computed style
- **THEN** its width and its height are 20 pixels

### Requirement: R29 Busy button

A button whose request runs SHALL be natively disabled and `aria-busy="true"`, with its busy label, no spinner and unchanged width. This covers only form submits, the deactivate dialog's "Deactivate", pressed row buttons, a mailed-link notice's "Send again" and a found student's "Send password link" (not Log out: R36-S30). A busy label ends with "…" (Russian: a noun). Outside forced colours, a quiet row button keeping width for its busy label SHALL ring and fill only its shown icon and label.

#### Scenario: web-client/R29-S1 A busy button is disabled, marked busy and named by its busy label
- **GIVEN** a `Button` with an idle label and a busy label, rendered idle and then busy (a unit test)
- **WHEN** it is read by role and name
- **THEN** idle, it is found by the idle label, is enabled and has no `aria-busy="true"`, and its `textContent` and accessible name are only the idle label; the busy label is reserved as hidden generated text (`aria-hidden`, `visibility: hidden`), so it is in neither
- **AND** busy, it is found by the busy label, is `disabled` and has `aria-busy="true"`, the idle label is not part of its accessible name (it is `aria-hidden`), no `svg` was added, and pressing it calls no handler

#### Scenario: web-client/R29-S2 The busy button never gets narrower
- **GIVEN** `Button.module.css`, read as text, and in `en` and in `ru` the login page on the desktop project and, on the 360-pixel phone project, a button that is not full width (profile Save, "Create teacher" or a row button), each with its request held
- **WHEN** the button is pressed
- **THEN** the button's width while the request runs equals its width before (within 0.5 CSS px), also where the busy label is longer than the idle one, and its height is the same
- **AND** the CSS puts the two labels in one grid cell both idle and busy (idle, the busy label as generated text with `visibility: hidden`; busy, the idle label with `visibility: hidden`), and the button has no `style` attribute

#### Scenario: web-client/R29-S3 Each form's submit button shows its own busy label
- **GIVEN** the login page, the set-password page, the profile form, the profile password form and the "Add teacher" dialog, each with its request held
- **WHEN** each form is submitted
- **THEN** the submit button is found by the text of its own key, `login.submitting`, `setPassword.submitting`, `profile.saving`, `profile.changingPassword` and `adminTeachers.create.submitting` in turn, and is `disabled` with `aria-busy="true"`
- **AND** when the request fails, the button is found by its idle label again and has no `aria-busy="true"`; when it succeeds the button is gone (the route changed or the dialog closed) or, for Save and Change password, idle again

#### Scenario: web-client/R29-S4 The pressed row button and the dialog's Deactivate show their busy labels
- **GIVEN** an admin page with an active teacher without a password, one with a password and a deactivated one, and the deactivate dialog open, each request held
- **WHEN** "New invite link", "Password reset link" or "Reactivate" is pressed on its row, and in the dialog "Deactivate" is pressed
- **THEN** the pressed row button shows its own busy label (`adminTeachers.busy.inviteLink`, `adminTeachers.busy.resetLink` or `adminTeachers.busy.reactivate`) with `aria-busy="true"`, and the other buttons of that row keep their idle labels, are disabled and are not marked busy
- **AND** the dialog's "Deactivate" shows `adminTeachers.deactivate.confirming` with `aria-busy="true"`, and "Keep active" keeps its label and is disabled

#### Scenario: web-client/R29-S5 Busy labels exist in both languages and follow the copy rule
- **GIVEN** `en.json` and `ru.json`, read by a bundle test, and the keys `login.submitting`, `setPassword.submitting`, `profile.saving`, `profile.changingPassword`, `adminTeachers.create.submitting`, `adminTeachers.deactivate.confirming`, `adminTeachers.busy.inviteLink`, `adminTeachers.busy.resetLink` and `adminTeachers.busy.reactivate`
- **WHEN** the keys are read in both bundles
- **THEN** each exists in both with a non-empty text that ends with the single character "…", never three dots, and the Russian text differs from the English one
- **AND** the existing parity and copy-rule tests pass with the new keys

#### Scenario: web-client/R29-S6 Russian busy labels fit a phone screen
- **GIVEN** the browser has a 360-pixel-wide screen, the UI language is `ru`, and each request of R29-S3 and R29-S4 is held
- **WHEN** each button is pressed and shows its busy label
- **THEN** on every such page and dialog `document.documentElement.scrollWidth <= clientWidth` and no element is wider than the viewport

#### Scenario: web-client/R29-S7 Starting a request announces nothing and moves no focus
- **GIVEN** the login page, with the request held, and in a second run a form whose request then fails with field errors (R17-S1)
- **WHEN** the submit button is pressed
- **THEN** no element with `role="status"` or `role="alert"` and no live region appears while the request runs
- **AND** the login fields are disabled while it runs, so focus may leave a field that submitted the form by Enter; nothing moves it to another control meanwhile
- **AND** when the request fails with field errors, the focus goes to the topmost invalid field as web-client R17 says, and when it fails without them the button is enabled again with its idle label and focus is where R29-S9 says

#### Scenario: web-client/R29-S8 The shown label and its icon stay centred in the button at every width
- **GIVEN** `Button.module.css`, read as text, and the admin page at 360 pixels in `ru`: a teacher row's "Password reset link" button, idle and then busy, and the "Add teacher" dialog's submit, busy, whose busy label is shorter than its idle one, each request held
- **WHEN** each button is set to each of a range of widths and its visible label, its box and its icon are measured
- **THEN** at every tested width the centre of the visible label, idle or busy, is within 2 CSS px of the button's vertical centre, also when the hidden label takes more lines
- **AND** the row button's icon is within 2 CSS px of the centre of the visible label
- **AND** the row button's tested widths include, idle, one where the label wraps and one where the visible label has fewer lines than the hidden one
- **AND** the submit's tested widths include one where the visible busy label has fewer lines than the hidden idle label
- **AND** the shared label grid rule centres its labels (`align-items: center`)

#### Scenario: web-client/R29-S9 A failed request without field errors keeps focus in the form
- **GIVEN** the login page, the set-password page, the "Add teacher", "Create course" and "Rename course" dialogs and the create and rename lesson and part dialogs, each with its request held, submitted in one run by a click and in another by Enter in a field, on `desktop-chromium`, `phone-chrome` and `phone-safari`
- **WHEN** the request fails and no field error is placed
- **THEN** focus is on the control that had it when the request started (such as the field that submitted by Enter), else on the submit button, also after a click in a browser that does not focus a clicked button
- **AND** focus is never on `<body>` or on the dialog itself
- **AND** a control the person moved focus to while the request ran keeps it (on the login page, the interface language select)
- **AND** a click on blank space of a dialog while the request runs, which focuses the dialog itself, is not such a move: focus still returns as above
- **AND** while the request runs, the fields of the login, set-password and "Add teacher" forms are disabled, with the "Show" buttons of the password fields
- **AND** where another scenario names a target for a failure, that target wins (web-auth/R2-S12)

#### Scenario: web-client/R29-S10 A quiet row button's focus ring and fills hug its shown icon and label
- **GIVEN** `Button.module.css`, read as text, a `quiet` `Button` with `rowAction`, an icon and a `busyLabel` longer than its idle label (a unit test), and `/admin` in `en` and in `ru` with a "New invite link" row button whose request is held, forced colours off
- **WHEN** the button gets keyboard focus, is hovered (where hover exists) and is pressed, then is pressed in the width kept for its busy label and is read while busy
- **THEN** one ring of the common look (2px solid, at an offset of 2px, `--color-focus-ring`) is visible, drawn around one box that holds the icon and the shown label, and the width kept for the busy label is outside it
- **AND** the space before the icon's drawing equals the space after the label within 1 CSS px: the first is measured from that box's left edge to the icon box's left edge, plus the icon box's empty inset (`--button-icon-inset`, 3px); the second from the right edge of the shown label's text to that box's right edge
- **AND** the hover fill (`--color-surface` in a hovered data row, `--color-surface-sunken` elsewhere) and the pressed fill (`--color-neutral-background`) cover that same box, and the rest of the button paints no ring, fill or border
- **AND** the button's box, its icon's left edge and its label's left edge are the same idle, focused and busy (within 0.5 CSS px), and a press in the kept width activates the button
- **AND** a row action without a busy label, a row action of a variant other than `quiet`, a form submit and a button with `reserveLabel` keep the ring on the button itself
- **AND** a busy (disabled) button shows no fill

### Requirement: R30 Field focus, error and states

Every interactive element SHALL show one global `:focus-visible` ring and never `outline: none`. A field with an error SHALL be `aria-invalid` and described by a message under it that has an alert icon and no `role="alert"`, with a `--border-width-strong` danger border that moves nothing; the live hints of web-client R14 take the same path. Fields SHALL have hover, disabled and read-only looks, and the password toggle SHALL be a `Button` (scenarios).

#### Scenario: web-client/R30-S1 One global focus rule, never removed
- **GIVEN** `base.css` and every `.css` file under `frontend/src`, and an unauthenticated visitor on the login page and on the not-found page
- **WHEN** the CSS rules are read and the visitor tabs through the language select, email input, password input, password visibility toggle and sign-in button on the login page, and to the link to the start page on the not-found page
- **THEN** `base.css` has one `:focus-visible` rule with `outline: var(--border-width-strong) solid var(--color-focus-ring)` and `outline-offset: var(--focus-offset)`, and no CSS file contains `outline: none` or `outline: 0`
- **AND** each named element receives keyboard focus and has a computed outline of 2 pixels, solid, at an offset of 2 pixels while focused

#### Scenario: web-client/R30-S2 A focused invalid field shows the red border and the ring
- **GIVEN** the set-password page with "abc" typed in the new password field, which is focused and shows its "at least 8 characters" hint
- **WHEN** the computed style of the field is read
- **THEN** its border is 2 pixels wide in `--color-danger-text` and its outline is 2 pixels wide in `--color-focus-ring`, so both are visible
- **AND** the same holds for the profile form's wrong current password after a failed change

#### Scenario: web-client/R30-S3 An erroring field is described by its message
- **GIVEN** `TextInput`, `PasswordInput` and `Select` rendered with an `error` text and without one (a unit test)
- **WHEN** each control is read by its label
- **THEN** with an error it has `aria-invalid="true"` and an `aria-describedby` that names the message element, its accessible description equals the message text exactly, and the message has no `role="alert"`
- **AND** the message's first child is an `svg` of the alert icon at the small icon size, `aria-hidden="true"` and `focusable="false"`; without an error none of this exists

#### Scenario: web-client/R30-S4 The error rules keep the field still
- **GIVEN** `Field.module.css`, read as text
- **WHEN** the invalid and message rules are read
- **THEN** the invalid rule has a border of `--border-width-strong` in `--color-danger-text` and `padding-inline-start: calc(var(--space-group) - var(--border-width))`, and no `outline: none`
- **AND** the message rule is a flex row with `gap: var(--space-inline)`, `--text-small`, `--line-height-small` and `--color-danger-text`, has no `text-overflow`, `white-space: nowrap` or `overflow: hidden`, and the icon sits on the first line of the text; a Playwright check shows the icon's vertical centre within the first text line's box

#### Scenario: web-client/R30-S5 A long error message wraps under its text
- **GIVEN** a text input and the time zone select with a long error text (the longest Russian field error), at 360 pixels, and the same controls without an error
- **WHEN** the layout is measured
- **THEN** the message wraps onto more lines inside the field's width, every line's text starts at the same left edge to the right of the icon, and no text is cut
- **AND** the control's height, the text's start and the select arrow's position are the same with and without the error, within 1 pixel

#### Scenario: web-client/R30-S6 The live password hints look like errors
- **GIVEN** the set-password page and the profile password form
- **WHEN** a 3-character new password is typed, and then a repeat that differs
- **THEN** each hint field is `aria-invalid="true"`, has the 2-pixel danger border and the alert icon, and its hint is the field's accessible description, as in R30-S3
- **AND** the wording and timing of the hints stay as web-client R14 says

#### Scenario: web-client/R30-S7 Fields hover, disabled and read-only
- **GIVEN** `Field.module.css`, read as text
- **WHEN** the input and select rules are read
- **THEN** an enabled, writable, valid input or select has a hover border of `--color-text-muted`, in a rule inside `@media (hover: hover)` that does not use `:read-only` (a computed hover check on a select shows the border); an invalid, a disabled or a read-only (`[readonly]`) one has no hover rule; a field keeps `min-height: var(--control-height)`
- **AND** a disabled input or select (and its arrow) has `opacity: var(--opacity-disabled)` and `cursor: not-allowed`, and the read-only issued-link input keeps its `--color-surface-sunken` fill

#### Scenario: web-client/R30-S8 The password toggle is a Button
- **GIVEN** `PasswordInput` rendered, hidden and shown, enabled and disabled (a unit test), and `Field.module.css` read as text
- **WHEN** the toggle is read by role
- **THEN** it is a `Button` of the secondary variant with `aria-pressed` that follows the state, and its accessible name is the text of `ui.showPassword` or `ui.hidePassword` with the field's label
- **AND** it is natively `disabled` when the field is, and the CSS has no `.toggle` rule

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

### Requirement: R33 Shared localized icon-only control

An icon-only button SHALL use native button behavior and expose its current localized name. The visible tooltip and the start of the accessible name SHALL come from the same live translation key. A caller MAY add context to the accessible name. A disabled icon-only button SHALL remain inactive and keep its tooltip hidden.

#### Scenario: web-client/R33-S1 Tooltip and accessible name share a live translation
- **GIVEN** an enabled icon-only button with an action translation key and an optional object of that action in a browser fixture
- **WHEN** a person focuses the button with a keyboard and the locale or action label changes while the button remains focused
- **THEN** the native button has the current localized accessible name starting with the tooltip text, followed by the object when supplied
- **AND** the tooltip uses the current action text alone, is an `aria-hidden` sibling of the button and the button has no `title` attribute
- **AND** activating the button with Enter or Space invokes its action once per activation

#### Scenario: web-client/R33-S2 Disabled controls suppress the tooltip
- **GIVEN** an icon-only button whose enabled tooltip is visible
- **WHEN** it becomes disabled and a person tries to hover, focus or activate it
- **THEN** the tooltip is hidden and the native disabled button cannot be focused or activated

### Requirement: R34 Tooltip visibility and safe placement

A tooltip SHALL be available on hover and keyboard-visible focus when the primary input supports hover. While visible, it SHALL support pointer movement onto the tooltip and dismissal with Escape without moving focus. It SHALL stay inside the viewport without obscuring the trigger, its focus ring or the row below its trigger. A tooltip SHALL be hidden while its trigger's menu is open.

#### Scenario: web-client/R34-S1 Pointer hover shows a persistent tooltip after the delay
- **GIVEN** an enabled trigger with hover support and no keyboard focus
- **WHEN** the pointer enters and remains on the trigger
- **THEN** the tooltip stays hidden during the first 400 ms and appears when the delay elapses
- **AND** moving onto the tooltip keeps it visible, and leaving both trigger and tooltip hides it
- **AND** leaving the trigger before the delay elapses cancels the pending tooltip
- **AND** pressing Escape while hovering hides the tooltip without moving focus, it stays hidden with the pointer stationary beyond another 400 ms, and leaving and hovering the trigger again allows it to show after the delay

#### Scenario: web-client/R34-S2 Keyboard focus shows the tooltip immediately and Escape dismisses it
- **GIVEN** an enabled trigger with hover support
- **WHEN** a person brings keyboard-visible focus to it
- **THEN** the tooltip shows immediately and remains visible while focus stays there unless dismissed
- **AND** Escape hides it without moving focus, and leaving and returning with the keyboard allows it to show again

#### Scenario: web-client/R34-S3 Primary touch input suppresses the tooltip at either width
- **GIVEN** an enabled icon-only trigger with `hover: none`, in separate runs at 360 CSS px and at 64 rem or wider
- **WHEN** it receives keyboard focus or a person taps it
- **THEN** the tooltip stays hidden, the accessible name remains available and the tap activates the button directly

#### Scenario: web-client/R34-S4 Tooltip placement keeps the viewport and nearby controls clear
- **GIVEN** fixture triggers with room above, near the top or side viewport edge, or in bordered compact rows with another row below, and the Close trigger in a scrollable admin modal, in separate runs
- **WHEN** a person reveals the tooltip
- **THEN** it centres above the trigger when possible and shifts within a `0.5rem` viewport inset when needed
- **AND** with insufficient room above it tries below if the lower row stays clear, then to the side, and stays hidden if no safe position fits
- **AND** a displayed tooltip leaves the trigger and its focus ring unobscured, remains reachable from the trigger by pointer, and never covers the row below
- **AND** when fixture scrolling or viewport resizing moves the trigger after reveal, or when the real admin modal scrolls with its Close tooltip visible, the tooltip moves to a valid placement beside the trigger or hides if the trigger is no longer visible or no safe position fits, without moving keyboard focus

#### Scenario: web-client/R34-S5 Opening the trigger's menu hides its tooltip
- **GIVEN** a menu button with a visible tooltip
- **WHEN** a person opens its menu and returns the pointer to the trigger while the menu remains open
- **THEN** the tooltip hides when the menu opens and stays hidden while the menu is open

### Requirement: R35 Shared menu keyboard and focus behavior

A shared menu SHALL have a native opener and be named by its noninteractive header. It SHALL manage focus through its actionable items and preserve the normal focus destination on Tab, outside click and selection. Escape SHALL close the menu and restore focus to the opener. It SHALL fill at most one item that is not pressed: the focused one only for keyboard focus, a hovered one only where the primary input hovers. A pressed enabled item SHALL show the pressed fill; a busy item takes none.

#### Scenario: web-client/R35-S1 The menu opens from the native trigger and focuses its first action
- **GIVEN** a closed menu with a native opener, a noninteractive heading and multiple actions
- **WHEN** the opener is activated by click, Enter or Space in separate runs
- **THEN** the opener identifies a menu with `aria-haspopup="menu"`, `aria-expanded` changes from false to true, and `aria-controls` identifies the menu
- **AND** the menu has role `menu`, is labelled by the heading with `aria-labelledby`, and focuses its first actionable `menuitem`

#### Scenario: web-client/R35-S2 Arrow keys and endpoints move focus among the actions
- **GIVEN** the open menu has several actionable items
- **WHEN** a person presses ArrowDown, ArrowUp, Home or End
- **THEN** focus moves to the next, previous, first or last actionable item respectively, wrapping for ArrowDown and ArrowUp
- **AND** the heading and dividers do not receive focus

#### Scenario: web-client/R35-S3 Tab and Shift+Tab close the menu and continue the page focus order
- **GIVEN** the menu button sits between two focusable page controls and a middle menu item has focus in the open menu
- **WHEN** a person presses Tab or Shift+Tab in separate runs
- **THEN** the menu closes, the opener reports its collapsed state and focus goes to the next or previous page control respectively

#### Scenario: web-client/R35-S4 Escape closes the menu and restores the opener
- **GIVEN** an open menu with a menu item focused
- **WHEN** a person presses Escape
- **THEN** the menu closes, the opener reports its collapsed state and focus returns to the opener

#### Scenario: web-client/R35-S5 Outside click closes the menu and preserves resulting focus
- **GIVEN** an open menu and a focusable control outside it
- **WHEN** a person clicks the outside control
- **THEN** the menu closes, the opener reports its collapsed state and focus stays on the clicked control

#### Scenario: web-client/R35-S6 Selecting an action follows its focus destination
- **GIVEN** the open menu contains a same-view action targeting the opener and a view-changing action targeting the destination heading
- **WHEN** a person selects each action by pointer or by its native keyboard activation keys, in separate runs using Enter and also Space where the action is a native button
- **THEN** the selected action runs once, the menu closes and focus goes to the destination designated by the caller for that action

#### Scenario: web-client/R35-S7 At most one menu item is filled
- **GIVEN** the Profile menu in a browser whose primary input hovers
- **WHEN** in one run it is opened by a pointer press and the pointer then rests on another enabled item, in a second run it is opened from the keyboard and moved with the arrow keys, with the pointer away, in a third run the pointer rests on one enabled item while the arrow keys move focus to another, and in a fourth run the logout request is held, the busy item (R36-S30) is given keyboard focus, and the pointer then rests on it while another item has keyboard focus
- **THEN** in the pointer run the focused first item has no fill (also before the pointer reaches an item), and the hovered item is the only filled one
- **AND** in the keyboard run the focused item has the `--color-surface-sunken` fill and its `:focus-visible` ring
- **AND** in the third run the focused item keeps its ring and has no fill, and the item under the pointer is the only filled one
- **AND** in the fourth run the busy item is filled only while it has keyboard focus, and the pointer resting on it takes no fill from the other focused item
- **AND** while the pointer is held down on the keyboard-focused item, it has the `--color-neutral-background` fill
- **AND** the CSS declares the hover fill only inside `@media (hover: hover)`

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

### Requirement: R37 Data table semantics

The shared data table SHALL be native table elements with explicit ARIA roles (`table` named by a required label, `rowgroup`, `row`, `columnheader` on `th` with `scope="col"`, `cell`). Header cells SHALL stay in the accessibility tree at every width: below 64rem the header row SHALL be visually hidden, never `display: none`; at 64rem and wider it SHALL be visible. The actions column SHALL have a consumer-supplied header text, visually hidden at every width.

#### Scenario: web-client/R37-S1 The table, its rows and its cells carry explicit roles
- **GIVEN** a data table with a label, three column headers plus an actions column with a header text, and two rows, rendered in a unit test
- **WHEN** it is rendered
- **THEN** one element with role `table` has the label as its accessible name
- **AND** the head and the body each have role `rowgroup`, the header row and each data row have role `row`
- **AND** each header cell is a `th` with `scope="col"` and role `columnheader`, named by its header text (the actions header cell too), and each data cell has role `cell`
- **AND** the number of cells in each data row matches the number of columns

#### Scenario: web-client/R37-S2 Below 64rem the header row is visually hidden and still exposed
- **GIVEN** the data table in a browser fixture, in separate runs at 360 CSS px and at 1023 px (just below 64rem)
- **WHEN** the table is rendered
- **THEN** `getByRole('columnheader')` finds every header cell
- **AND** the header row's computed `display` is not `none`, and it occupies at most 1 CSS px in each dimension and shows no visible text
- **AND** the page has no horizontal scroll

#### Scenario: web-client/R37-S3 At 64rem and wider the header row is visible
- **GIVEN** the data table in a browser fixture, in runs at 1024 px (64rem) and at 1280 px
- **WHEN** the table is rendered
- **THEN** each header cell except the visually hidden actions one shows its text, in small, muted, 600-weight type, on one row above the first divider
- **AND** each header cell sits above the data column it names

### Requirement: R38 Data table wide layout

At 64rem and wider the data table SHALL be one grid with gutter tracks, so dividers (above, between and below rows; the first data row owns the top one) and hover fill reach the main edge and content stops at 72rem; surface rows, no outer box. Spare width after any fit column SHALL be shared 2 : 1 : 1 (two secondary columns) or 2 : 1 (one). The sunken row fill SHALL apply only where hover is supported; there a quiet control in a hovered data row SHALL take the surface fill on its own hover.

#### Scenario: web-client/R38-S1 Dividers and fill reach the main edge while content stops at the list width
- **GIVEN** the table in a browser fixture whose main column is offset by the rail width, in separate runs at 1280 px and at 1920 px, with at least three rows
- **WHEN** it is rendered
- **THEN** each row's box, its dividers and the divider above the first row and below the last row run from the left edge to the right edge of the main column
- **AND** the first header cell's and first data cell's content start at the page's left padding, and the content right edge is at most 72rem from the left content edge
- **AND** at 1920 px the content is left-aligned beside the rail, not centred
- **AND** an unhovered row's computed background is the surface colour
- **AND** the table has no border or shadow around it

#### Scenario: web-client/R38-S2 Spare width is shared 2 : 1 : 1 after the fit column
- **GIVEN** a table with a primary, two secondary and one fit-to-content column in a browser fixture at 1280 px
- **WHEN** it is rendered with rows whose content is shorter than every column
- **THEN** the primary column is twice as wide as each secondary column within 1 CSS px, and the two secondary columns have equal width
- **AND** the fit column is as wide as its widest cell, with no wrapping of an English action label beside the name

#### Scenario: web-client/R38-S3 Hover fills the whole row, to the edge, only where hover exists
- **GIVEN** the table in a browser fixture, in a run with a hovering pointer (desktop project) and in a run whose primary input has no hover (phone projects)
- **WHEN** the pointer is placed over a row, and in the second run a row is tapped
- **THEN** with a hovering pointer the whole row, its gutters included, takes the sunken fill and the other rows keep the surface fill
- **AND** without hover support no row takes the sunken fill

#### Scenario: web-client/R38-S4 The Courses table shares spare width 2 : 1
- **GIVEN** the table with the Courses preset (a primary Title, one secondary Language and a fit actions column) in a browser fixture at 1280 px
- **WHEN** it is rendered with rows whose content is shorter than every column
- **THEN** the Title column is twice as wide as the Language column within 1 CSS px
- **AND** the actions column is as wide as its widest cell, with no wrapping of an English action label beside the title

#### Scenario: web-client/R38-S5 A table with no actions column shares its width 2 : 1 : 1
- **GIVEN** the table with a primary column and two secondary columns, no fit column and no actions column, in a browser fixture at 1280 px
- **WHEN** it is rendered with rows whose content is shorter than every column
- **THEN** the primary column is twice as wide as each secondary column within 1 CSS px, and the two secondary columns have equal width
- **AND** the dividers and hover fill reach the main column's edge as in R38-S1, and the header has no empty or hidden actions cell

#### Scenario: web-client/R38-S6 The no-actions table keeps its three columns in Russian at 64rem to 72rem
- **GIVEN** the table of R38-S5 with Russian copy and a long Russian time zone cell, in a browser fixture whose main column is exactly 64rem, 72rem and 1 CSS px wider than 72rem (a viewport of about 1024 to 1232 px with the rail)
- **WHEN** it is rendered
- **THEN** in every run the name, language and time zone cells stay in three columns on the row's lines (the name cell's email line under the name), with none moved under the name by the Russian actions rule (R40)
- **AND** no cell is truncated or clipped, and the table's `scrollWidth` equals its `clientWidth`

#### Scenario: web-client/R38-S7 A quiet control shows its own hover in a hovered row
- **GIVEN** the Courses table with at least one course, in a run with a hovering pointer (desktop project) and in a run whose primary input has no hover (phone projects)
- **WHEN** the pointer is placed over the row's "Rename" and then pressed and held on it, and in the second run "Rename" is hovered or tapped
- **THEN** with a hovering pointer the row keeps the sunken fill and "Rename" takes the surface fill, and while pressed it takes the neutral background, the pressed fill it has everywhere
- **AND** without hover support neither the row nor "Rename" takes a hover fill
- **AND** the surface fill in a data row is the one exception to the quiet control's `--color-surface-sunken` hover fill of R27-S5 and R27-S7, which holds everywhere else

### Requirement: R39 Data table narrow layout

Below 64rem each row SHALL be one block layout at every width: the name then the email, the status, the time zone on the email line, and the actions below; in the Courses table the title, then the language with its target line, and the actions below. The primary cell SHALL span two rows as a subgrid, so the time zone stays on the email line when the name or badge wraps, and keep the name basis width; the track beside it is bounded. Rows and the follow row SHALL have `--space-group` inline padding and edge-to-edge dividers; content SHALL wrap, with no horizontal scroll at 360 CSS px.

#### Scenario: web-client/R39-S1 At 360 px each row is a block with the name, email, status, time zone and actions in their lines
- **GIVEN** the table in a browser fixture at 360 CSS px with rows holding a name, an email, a status badge, a time zone and two actions
- **WHEN** it is rendered
- **THEN** in each row the name and the status badge share the first line, the email and the time zone share the second line, and the actions sit below on their own line, in that vertical order
- **AND** the dividers above the first row, between rows and below the last row run from the left to the right edge of the main column, the one above the first row also with the header row hidden
- **AND** with a name that wraps to two lines and with a badge wrapped under the name, the email's and the time zone's box tops (and vertical centres) still align
- **AND** the document has no horizontal scroll

#### Scenario: web-client/R39-S2 The same narrow layout holds at every width below 64rem
- **GIVEN** the table in a browser fixture, in separate runs at 360, 600 and 1023 CSS px
- **WHEN** it is rendered
- **THEN** the time zone stays on the email line, the status stays on the name line and the actions stay below, in each run
- **AND** the table's content is not capped at 72rem and no gutter track is used
- **AND** the row text's left edge is `--space-group` from the main column's left edge in each run

#### Scenario: web-client/R39-S3 Long content wraps and keeps icon and word together
- **GIVEN** the table in a browser fixture at 360 CSS px, in English and in Russian, with a long name, a long email, a long time zone name, the "Just added" badge in the name's badge slot, a status badge and long action labels
- **WHEN** it is rendered
- **THEN** no text is truncated or clipped and nothing overflows the column
- **AND** the name cell keeps at least the name basis width (8rem) with the long time zone `America/Argentina/ComodRivadavia`, which wraps inside its track of at most half the row, and the badge wraps under the name when the name leaves no room
- **AND** each badge keeps its icon and its word on one line
- **AND** the document has no horizontal scroll

#### Scenario: web-client/R39-S4 The Courses table is a block per row below 64rem
- **GIVEN** the Courses table in a browser fixture, in separate runs at 360 and 1023 CSS px, with a 200-letter Cyrillic title without spaces, a short title with a target language line, and a "Rename" action
- **WHEN** it is rendered
- **THEN** in each row the title is on the first line, the language and its target line below it and the action on its own line below, in that vertical order
- **AND** the title wraps and is never truncated, the dividers run from the left to the right edge of the main column, and the document has no horizontal scroll

### Requirement: R40 Russian actions line

In Russian, with a main container of at most 72rem, row actions from 64rem SHALL by default take their own line under the name, from its column to the end, with icon and word. Above 72rem, and in English at every width, they SHALL stay beside it. A table MAY opt in (Students SHALL, exactly while a shown student has `hasPassword` `false`); its actions SHALL then take that line from 64rem: at every width in Russian, at 72rem or less in English. Widths are fixed per language, no measuring script.

#### Scenario: web-client/R40-S1 Russian actions drop under the name at 72rem and go back above it
- **GIVEN** the table in a browser fixture with Russian copy and long Russian action labels, with the main column exactly 72rem wide and then 1 CSS px wider, at 64rem and wider
- **WHEN** it is rendered
- **THEN** at 72rem the actions of a row sit on a second line directly under the name, starting at the name column's left edge, and the actions track no longer takes width beside the name
- **AND** at 1 CSS px wider the actions sit beside the name again on the same line
- **AND** in no run is any label truncated or clipped
- **AND** in every run the header row has no overflow: the visible header cells do not overflow the table and the table's `scrollWidth` equals its `clientWidth` (the visually hidden actions `th` is excluded from the box check)

#### Scenario: web-client/R40-S2 English actions stay beside the name
- **GIVEN** the table in a browser fixture with English copy and the same long action labels, in separate runs with a main column of 64rem, 72rem and 90rem
- **WHEN** it is rendered
- **THEN** the actions sit on the name's line, beside it, in every run

#### Scenario: web-client/R40-S3 Russian actions of the Courses table drop under the title
- **GIVEN** the Courses table in a browser fixture with Russian copy and the action «Переименовать», with the main column exactly 72rem wide and then 1 CSS px wider, at 64rem and wider, and in further cases with English copy and a 64rem, a 72rem and a 90rem main column
- **WHEN** it is rendered
- **THEN** at 72rem the actions of a row sit on a second line directly under the title, starting at the title column's left edge, and the Language column keeps its place beside the title
- **AND** at 1 CSS px wider, and in English at every width, the actions sit beside the title on the same line
- **AND** in no run is any label truncated or clipped, and the table's `scrollWidth` equals its `clientWidth`

#### Scenario: web-client/R40-S4 A table that opted in puts its actions under the name
- **GIVEN** the Students table that opted in, in a browser fixture with the actions "Dictionary", "Send invite again", "Change email" and "Remove" of an invited row, in English copy and in Russian copy, with the main column exactly 72rem wide and then 1 CSS px wider, at 64rem and wider
- **WHEN** it is rendered
- **THEN** in Russian at both widths, and in English at 72rem, the actions of a row sit on a second line directly under the name, starting at the name column's left edge, the actions track takes no width beside the name, and the language and time zone cells keep their columns
- **AND** in English at 1 CSS px wider the actions sit beside the name on the same line
- **AND** in no run is any label truncated or clipped, and the table's `scrollWidth` equals its `clientWidth`

### Requirement: R41 Follow row and badge slot

A data table row SHALL accept an optional follow row: its own row with one cell, directly after the row, spanning every column. A row SHALL also accept a badge that renders on the name line after the name. A row that has a follow row SHALL have no divider between it and the follow row. The follow row's content SHALL line up with the name column and the follow row SHALL show no hover fill.

#### Scenario: web-client/R41-S1 The follow row is its own row with one cell spanning all columns
- **GIVEN** a data table and one row with a follow row holding a text and a button, in a unit test, and a row without one
- **WHEN** it is rendered
- **THEN** the row with a follow row is followed by a separate element with role `row`, holding one element with role `cell`
- **AND** that cell spans all columns: its `colspan` and `aria-colspan` both equal the number of columns
- **AND** the row without one has no follow row, and the number of rows in the body equals the number of rows plus follow rows

#### Scenario: web-client/R41-S2 The badge sits on the name line after the name
- **GIVEN** a row with a name and a badge in the badge slot, in a unit test
- **WHEN** it is rendered
- **THEN** the badge's text follows the name's text in the first cell, in DOM order, and the badge is inside the name line, not in a separate cell or under the email

#### Scenario: web-client/R41-S3 On wide screens the follow row has no divider above it and its content lines up with the name
- **GIVEN** the table in a browser fixture at 1280 px with a pinned row holding a badge and a follow row holding the issued link, and a normal row after it
- **WHEN** it is rendered
- **THEN** there is no divider between the pinned row and its follow row, and a divider below the follow row
- **AND** the follow cell's left content edge equals the name column's left content edge and it ends at the last content column's right edge, inside both gutters
- **AND** hovering the pinned row fills only the pinned row, and hovering the follow row leaves its fill as the surface colour

#### Scenario: web-client/R41-S4 On narrow screens the follow row is a block with the row's inline padding
- **GIVEN** the same table in a browser fixture at 360 CSS px
- **WHEN** it is rendered
- **THEN** the follow row is a block directly under its row, with the same inline padding as the rows, no divider between them and a divider below, and no horizontal scroll

### Requirement: R42 Page header

The page header SHALL show title and muted count left, action right, capped to list width. The title SHALL be the page's `h1` (`tabindex="-1"`), the count separate. Below 64rem the `h1` has its own line, then count and action (wrapping under), with `--space-group` inline padding. From 64rem: one row if all fit, else count and action together below the title, action not narrowed. No outer margin. With `reserveCount`, below 64rem the count's line is kept while the count can still come (R42-S5).

#### Scenario: web-client/R42-S1 The header renders the h1, the count beside it and the action
- **GIVEN** a page header with a title, a count text and an action button, in a unit test
- **WHEN** it is rendered
- **THEN** there is one `h1` with `tabindex="-1"` and the title as its accessible name, which does not contain the count text
- **AND** the count text is in a separate element after the `h1`, and the action is a button that is the last item in the header

#### Scenario: web-client/R42-S2 On wide screens the header lines up with the table and is capped
- **GIVEN** the page header above the table in a browser fixture whose main column is offset by the rail width, in separate runs at 1280 px and at 1920 px, and in a further run at 1024 px with a title that leaves less than the action's own width beside it and still fits on one line
- **WHEN** it is rendered
- **THEN** in the 1280 and 1920 runs the title and the count are on one line at the left, and the action is at the right end of the capped header, vertically centred with the title
- **AND** the title's left edge equals the table's first content edge
- **AND** the header's right edge is at most 72rem from its left edge, and at 1920 px it is left-aligned beside the rail
- **AND** in the 1280 and 1920 runs the count is muted, in base-size type, and aligned to the title's baseline
- **AND** in the 1024 px run the count and the action are below the title with a gap, the action is at the right end of the header, and its label is on one line

#### Scenario: web-client/R42-S3 Below 64rem the header keeps the h1 and the action wraps
- **GIVEN** the page header above the table in a browser fixture at 360 CSS px with a long action label, in English and in Russian, and with a short action, and a run at 600 CSS px
- **WHEN** it is rendered
- **THEN** the `h1` is rendered and visible and its box bottom is above the count's box top (the `h1` is on its own line)
- **AND** with a short action the action's box top is above the count's box bottom (the action is on the count's line, after it), and with the long action the action's box top is at or below the count's box bottom (it wrapped under the count)
- **AND** the header's left content edge equals the table rows' text left edge at 360 and at 600 px, both being `--space-group` from the main column's edge
- **AND** the document has no horizontal scroll

#### Scenario: web-client/R42-S4 A title without the new option keeps its bottom margin
- **GIVEN** a title rendered without the option that drops its margin, and the title inside the page header, in a browser fixture
- **WHEN** their computed styles are read
- **THEN** the plain title's bottom margin equals the block space token
- **AND** the title inside the page header has no bottom margin
- **AND** the page header itself has a computed bottom margin of 0 and a bottom padding equal to the block space token

#### Scenario: web-client/R42-S5 The count's line is kept while the count can still come
- **GIVEN** at 360 CSS px, in English and in Russian, `/admin/teachers/<id>` and `/teacher/students` with the list request held and then answered with 12 students, and in further runs answered with status 500 and then, on "Try again", with the list; and at 1280 px the same pages
- **WHEN** the header is measured before and after each answer
- **THEN** below 64rem the header has the same height while loading, on the load error and with the count, so what is under it does not move when the count arrives
- **AND** while the count is not there the kept line shows no text and adds nothing to the header's accessible content, and the header's action, where there is one, stays usable
- **AND** on `/admin/teachers/<id>` answered 404 no line is kept for the count
- **AND** from 64rem no line is added: the header's height while loading equals its height with the count, within 1 px

### Requirement: R43 Public frame and form layout

The login, set-password, join, verify-email and forgot-password pages SHALL share one public frame: a banner-landmark band above `<main>` with the wordmark and the language select (R20), and below it a centred `--form-width` form column, `--login-top-offset` under the band from 40rem and `--space-section` below 40rem. The band SHALL stay while `/login` or `/forgot-password` shows its loading text or startup error. The form SHALL NOT be vertically centred, so a banner grows it downward only.

#### Scenario: web-client/R43-S1 The band is a banner landmark before main with a plain wordmark
- **GIVEN** an anonymous user on `/login` and on `/set-password` in `en` and in `ru`
- **WHEN** the page is rendered
- **THEN** one top-level `<header>` with the banner role, filled with `--color-rail`, comes before the one `<main>` in the DOM, and holds the wordmark "teachdash" as plain text with `translate="no"` that is not a link, and the language select
- **AND** the band holds no heading and the page's only heading is the title in `<main>`
- **AND** the Tab order starts with the select, then the email field, the password field, its Show button and the submit button on `/login`

#### Scenario: web-client/R43-S2 The band keeps its look and height
- **GIVEN** the local stack is running, `/login` and `/set-password` at 1280 and at 360 CSS pixels, in `en` and in `ru`
- **WHEN** the band is measured and its rules are read
- **THEN** its fill is `--color-rail`, it has a `--color-divider` line below it and no shadow, and its height equals `--topbar-height` at 360 and at 1280 (at least that when the content wraps)
- **AND** the wordmark is at the start and the select at the end, both inside the viewport, and the document has no horizontal scrolling
- **AND** at 320 CSS pixels or with large text the select drops below the wordmark inside the band, with no overflow or clipped focus ring

#### Scenario: web-client/R43-S3 The form column is narrow and centred
- **GIVEN** `/login` at 1280 and at 360 CSS pixels, and `/set-password` at 1280
- **WHEN** the form's fields are measured
- **THEN** at 1280 the form column is `--form-width` wide and centred, and each input is `--form-width` wide, never wider than the screen minus `--space-group` on each side
- **AND** at 360 each input is the screen width minus `--space-group` on each side
- **AND** the submit button width follows R27-S9

#### Scenario: web-client/R43-S4 The form top is measured from the band and does not move
- **GIVEN** `/login` at 1280x800, at 600 CSS pixels wide, and in a 1280x400 window, in separate runs
- **WHEN** the top of the title is measured from the bottom edge of the band
- **THEN** at 1280 wide it equals `--login-top-offset`, and at 600 wide, below 40rem (640 CSS pixels), it equals `--space-section`; in the 400-pixel-high window it is still below the band and the submit button can be reached by scrolling
- **AND** after a failed login, or with the unreachable or session-ended banner shown, the title's top is at the same position and only the content below it moves down
- **AND** the page is not vertically centred

#### Scenario: web-client/R43-S5 Set-password uses the same frame and offset
- **GIVEN** `/set-password` with a link token, one with a rejected password hint and a form-level error, and one without a token, at 1280 and at 360 CSS pixels
- **WHEN** each page is rendered
- **THEN** each has the band, and the title is at the same offset from the band as on `/login` at the same width
- **AND** with a hint and a form-level error the form grows downward and the page scrolls on a short window, with the submit button reachable
- **AND** without a token the title and its alert show in the same frame and no form is shown

#### Scenario: web-client/R43-S6 The banner under the title keeps its gap above the first field
- **GIVEN** `/login` with the unreachable banner, then with the session-ended banner, then with both, at 1280 and at 360 CSS pixels, in `en` and in `ru`, and `Page.module.css` read as text
- **WHEN** the banners and the first field's label are measured
- **THEN** the bottom of each banner is at least `--space-block` above the top of the next banner or of the label, and the banners come directly after the title
- **AND** the rule that sets that gap in `Page.module.css` lists the new form layout's class as well as the existing ones, so login leaving the reading layout does not remove it

#### Scenario: web-client/R43-S7 The login help line wraps without a lone last word
- **GIVEN** `/login` at 1280 and at 360 CSS pixels in `ru`, and in `en`, and `Text.module.css` read as text
- **WHEN** the help line under the form is rendered
- **THEN** the shared `Text` rule has `text-wrap: pretty` and the help line shows the words of `web-auth` R10, of which the wrapping rule changes none; in `ru` the space after each one-letter word in it is a non-breaking space (U+00A0)
- **AND** in `ru` no line of the help line ends on a one-letter word, at 1280 and at 360
- **AND** where the browser supports it, the last line of the Russian line at 360 holds more than one word

#### Scenario: web-client/R43-S8 The join page uses the same frame and offset
- **GIVEN** `/join#token=abc` for an anonymous visitor, in its checking state, with the visitor form and with the invalid-link banner, at 1280 and at 360 CSS pixels, in `en` and in `ru`
- **WHEN** each state is rendered
- **THEN** each has the band as in R43-S1 and the one heading in `<main>` is the title, at the same offset from the band as on `/login` at the same width
- **AND** the language select is the first tab stop, before the form's fields
- **AND** the visitor form is `--form-width` wide and centred (R43-S3), grows downward only, and the page scrolls on a short window with the submit button reachable
- **AND** for a signed-in student, teacher and admin on `/join#token=abc` the band and the language select are the same (R20), and the select is the first tab stop
- **AND** the document has no horizontal scrolling at 360

#### Scenario: web-client/R43-S9 The verify-email page uses the same frame and offset
- **GIVEN** `/verify-email` loading, without a token, with a 410 answer and with a retryable error (web-auth R12), for a visitor and for a signed-in student, at 1280 and at 360 CSS pixels, in `en` and in `ru`
- **WHEN** each state is rendered
- **THEN** each has the band as in R43-S1 and the one heading in `<main>` is the title "Email confirmation" (Russian «Подтверждение электронной почты»), at the same offset from the band as on `/login` at the same width
- **AND** the language select is shown, for the signed-in student too, and is the first tab stop, before the message's link or "Try again"
- **AND** the column is `--form-width` wide and centred (R43-S3) and the document has no horizontal scrolling at 360

#### Scenario: web-client/R43-S10 The forgot-password page uses the same frame and offset
- **GIVEN** `/forgot-password` for a visitor with the form, a field error, a 429 alert, the confirmation, the loading text and the startup error, at 1280 and at 360 CSS pixels, in `en` and in `ru`
- **WHEN** each state is rendered
- **THEN** each has the band as in R43-S1, and in the form and confirmation states the one heading in `<main>` is the title, at the same offset from the band as on `/login` at the same width
- **AND** the language select is shown and is the first tab stop
- **AND** the column is `--form-width` wide and centred (R43-S3) and the document has no horizontal scrolling at 360

### Requirement: R44 Not-found page

The not-found page SHALL offer a link to the start page. For a signed-in user it SHALL be a page inside the signed-in frame (R36), leaving for `/login` when the user logs out or the session ends (R44-S5). While the session check loads it SHALL show only plain loading text. For an anonymous user, and when the session check failed, it SHALL be a bare text page that never depends on the backend.

#### Scenario: web-client/R44-S1 A signed-in user sees not found inside the frame
- **GIVEN** a logged-in teacher, in separate runs at 1280 and at 360 CSS pixels, in `en` and in `ru`
- **WHEN** `/no-such-page` is opened directly, and in another run reached by in-app navigation (a test reaches a dead path by a history push to `/no-such-page` followed by a `popstate` event, since no in-app link leads to an unknown path)
- **THEN** at 1280 the rail with the Profile menu is shown (`--content-width` page, a failed Log out as an alert under the h1), and at 360 the title bar and the fixed tab bar are shown
- **AND** the page's h1 is the not-found title, followed by the message and the link to the start page, and the content is at most `--content-width` wide
- **AND** after in-app navigation the focus is on that h1, and the page has no interface language select and no horizontal scrolling

#### Scenario: web-client/R44-S2 A failed Log out shows an alert on the signed-in not-found page
- **GIVEN** a logged-in teacher on `/no-such-page` and a logout request that fails
- **WHEN** the teacher chooses Log out in the Profile menu
- **THEN** the danger alert is shown under the h1 and the teacher stays on the page, with the same text as R36-S11

#### Scenario: web-client/R44-S3 An anonymous user sees the bare page
- **GIVEN** an anonymous user, and in another run a failed session check, at 1280 and at 360 CSS pixels, in `en` and in `ru`
- **WHEN** `/no-such-page` is opened directly
- **THEN** the page is the not-found title, the message and the link to the start page in a `<main>`, without the band, the rail, the title or tab bar, or a language select
- **AND** the link goes to `/`, and the page has no horizontal scrolling
- **AND** the page is shown although the backend is not reachable (R11-S2)

#### Scenario: web-client/R44-S4 Not found waits for the session check
- **GIVEN** a held current-user request on `/no-such-page`, in `en` and in `ru`
- **WHEN** the route starts
- **THEN** the page body shows `ui.loading` in plain text, without the rail, the bars, the band, the select or the not-found text; the plain text is not a banner or status message
- **AND** when the request returns, the signed-in or the bare version replaces it as R44-S1 or R44-S3 says

#### Scenario: web-client/R44-S5 Log out success or session end leaves the signed-in not-found page
- **GIVEN** a logged-in teacher on `/no-such-page`, in separate runs with a Log out request that succeeds, one that returns 401 `UNAUTHENTICATED`, and a session end reported by the app's shared 401 handler (a request of the app answers 401 `UNAUTHENTICATED`; the page sends no request of its own)
- **WHEN** the teacher chooses Log out in the Profile menu, or the shared 401 handler reports the session end
- **THEN** the app goes to `/login` and the history entry of `/no-such-page` is replaced, so Back does not return to it
- **AND** after a Log out, whether it succeeded or returned 401, the login h1 has focus (R36-S10), and after a session end reported by the 401 handler the session-ended message is shown and focus is not moved (R36-S17)
- **AND** the signed-in navigation is gone, and the page is not left as a bare not-found page

### Requirement: R45 The password toggle keeps its width

The Show/Hide toggle of `PasswordInput` SHALL be as wide in "Show" as in "Hide", in `en` and `ru`, so the input beside it keeps its width and position, with no horizontal scroll at 360 CSS pixels. The width SHALL come from a shared `Button` option that reserves the widest label, not from a `.toggle` rule (R30-S8). The toggle SHALL keep its accessible name, `aria-pressed` and disabled behaviour; a `Button` without the option and without a `busyLabel` SHALL render as before.

#### Scenario: web-client/R45-S1 The profile password fields do not shift
- **GIVEN** a logged-in teacher on `/profile`, in `en` and in `ru`, at 1280 and at 360 CSS pixels
- **WHEN** the toggle of the new password field is pressed to show the password and pressed again
- **THEN** the toggle's `getBoundingClientRect().width` and the input's left edge and width are the same in both states, and in both states the toggle is not narrower than an offscreen probe button with the toggle's classes and font that holds the longer word
- **AND** the test fails on current main in `ru` (the toggle is narrower in «Скрыть» than in «Показать» and the input changes width); that failing run is the red-before proof, noted in the PR

#### Scenario: web-client/R45-S2 Login and set-password do not shift
- **GIVEN** the login page and the set-password page with a valid link, in `en` and in `ru`, at 1280 and at 360 CSS pixels
- **WHEN** each password toggle is pressed and pressed again
- **THEN** the same widths and positions are kept as in R45-S1 (measured the same way), and the page has no horizontal scroll
- **AND** the test fails on current main in `ru`, as R45-S1 does

#### Scenario: web-client/R45-S3 The toggle keeps its name, state and disabled behaviour
- **GIVEN** `PasswordInput` rendered hidden and shown, enabled and disabled (a unit test)
- **WHEN** the toggle is read by role
- **THEN** its accessible name, `aria-pressed` and `disabled` follow R30-S8, and pressing it still switches the field type between `password` and `text`

#### Scenario: web-client/R45-S4 Button reserves the width of its widest label
- **GIVEN** a `Button` rendered with the reserve option and two labels of different length (a unit test in `Button.test.tsx`), and one rendered without the option and without a `busyLabel`
- **WHEN** each is read
- **THEN** the button with the option holds both labels in one cell, the shown one visible and the other hidden from the accessibility tree (`aria-hidden`, `visibility: hidden`), its accessible name is the `ariaLabel` or the shown label only, and the button without the option renders exactly its label as before (web-client R29 stays green)
- **AND** with the option and `busy` with a `busyLabel`, the busy grid is the only one rendered; with `busy` and no `busyLabel` the reserve grid is still rendered and the button is disabled; with the option and `rowAction`, the `rowAction` branch wins (one test line each)

### Requirement: R46 Headings balance their lines

`Title` (the page `h1`, including the phone title bar's) and the `Section` heading SHALL use `text-wrap: balance`, so a heading that wraps, such as a long Russian title on a phone, breaks evenly.

#### Scenario: web-client/R46-S1 The heading rules balance wrapped lines
- **GIVEN** `Title.module.css` and `Section.module.css`, read as text
- **WHEN** the `.title` and `.heading` rules are read
- **THEN** each contains `text-wrap: balance;`

#### Scenario: web-client/R46-S2 A long Russian title wraps evenly on a phone
- **GIVEN** the UI language is `ru` and a page with a long title at the natural 360 CSS pixel width
- **WHEN** the page is opened
- **THEN** the heading's computed `text-wrap-style` is `balance`, the page has no horizontal scroll and the heading is not truncated (its `scrollWidth` does not exceed its `clientWidth`)
- **AND** in a heading whose text the test sets to a phrase of short words of its own choosing and narrows to a width where `text-wrap: wrap` gives an uneven wrap of exactly 2 lines, the balanced lines are strictly more even than with `text-wrap: wrap` set by the test, that is the ratio of the shortest line to the longest line (measured with a `Range` over the heading's text) is greater

### Requirement: R49 Link state counts only for the user who wrote it

The state a link passes to the student's lessons page, the results page, the lesson preview, the student's course page and the student's lesson page SHALL count only for the signed-in user who wrote it. Every link to these pages SHALL add that user's id, as the key `userId`, to the keys other scenarios list. A page SHALL take no name or title from a state of another user or with no user id: it reads the page as opened with none, and passes none on.

#### Scenario: web-client/R49-S1 Back after another teacher logs in shows nothing of the first teacher
- **GIVEN** (Playwright against the real backend, one tab, UI language `en`, at 64rem and wider and in a second run at 360 CSS px) teacher A's course "English B1" with the assigned student "Anna Smith" and the lesson "Greetings", and teacher B who owns none of them. A opens Anna Smith's lessons page from the course page, activates "Results: Greetings", goes to Courses (rail or tab bar) and logs out; B logs in on the login page that shows
- **WHEN** B presses the browser's Back button to the results page, and then Back again to the student's lessons page, each time with the page's requests held (`page.route`) and then released to the backend, which answers 404
- **THEN** on the results page, while held and after the answer, the `h1` reads "Results"; at 64rem and wider the back link reads "Back: Lessons", and below it the parent line reads "Lessons" and the back button is named "Back: Lessons"; after the answer the alert reads "These results are not available. The student may have been unassigned or the lesson removed." with the link "Go to the course"
- **AND** on the student's lessons page, while held and after the answer, the `h1` reads "Lessons"; at 64rem and wider there is no back link, and below it the parent line reads "Course" and the back button is named "Back: Course"; after the answer the alert reads "This student is no longer assigned to this course." with the link "Go to the course"
- **AND** at every one of these points the texts "Anna Smith", "Greetings" and "English B1" are nowhere in the page: not in visible or hidden text, not in an accessible name, not in an `alert` or `status` region and not in the document title, which stays "teachdash"

#### Scenario: web-client/R49-S2 A teacher's page takes nothing from another user's state or a state without a user id
- **GIVEN** (Vitest, below 64rem) for each of the student's lessons page, the results page and the lesson preview, the state that the real link wrote while teacher A was signed in, with the page's requests held, UI language `en`
- **WHEN** the page is mounted with that state while teacher B is signed in, and the requests then answer 404; and in a second run it is mounted with the same state without the key `userId` for B's own data, and the requests answer 200
- **THEN** in both runs, while the requests are held, no name or title of the state is shown: the student's lessons page reads "Lessons" with the back button "Back: Course" below 64rem and requests the course's students; the results page reads "Results" with "Back: Lessons"; the preview reads "Lesson" with "Back: Lesson" and, below 64rem, the parent line "Course"
- **AND** after the 404 each page shows its not-found state with the same generic `h1`, back link and parent line
- **AND** after the 200 the student's lessons page shows the name from the students list and the preview the titles from its own reads, while the results page, which has no lookup, keeps "Results" and "Back: Lessons"

#### Scenario: web-client/R49-S3 A student's page takes nothing from another user's state or a state without a user id
- **GIVEN** (Vitest, below 64rem) for each of the student's course page and lesson page, the state that the real link wrote while student A was signed in, with the titles "Old course title" and "Old lesson title", which the backend no longer holds, and the page's requests held, UI language `en`
- **WHEN** the page is mounted with that state while student B is signed in, and the requests then answer 404; and in a second run it is mounted with the same state without the key `userId` for B's own data, and the requests answer 200
- **THEN** in both runs, while the requests are held, neither title is shown: the course page reads "Course" and requests the student's courses for the title; the lesson page reads "Lesson" with "Back: Course"
- **AND** after the 404 each page shows its not-found state with "Course" or "Lesson" as the `h1` and no title of the state
- **AND** after the 200 the titles of B's own reads are shown
- **AND** in a third run B's courses read on the course page is still held while the lessons are shown, and the state of a lesson link that B follows holds B's user id and no course title of A

#### Scenario: web-client/R49-S4 The writer's own state still names the page
- **GIVEN** (Vitest) a signed-in user and, one by one, the links: the course link of the student's home, the student's name link on the course page, "Results" on the student's lessons page, "Preview" on the lesson page and the lesson link on the student's course page
- **WHEN** the link is activated, and the target page is mounted with the written state while its requests are held, a second time as after a reload, and a third time after that user has logged out and logged in again
- **THEN** every link writes the key `userId` with the signed-in user's id beside the names and titles
- **AND** every time the target page shows the name or title of the state at once, the student's lessons page makes no students request and the student's course page no courses request for the title

### Requirement: R47 The phone tab bar has at most four columns

Below 64rem the bottom bar SHALL have at most four columns. When the role's links plus the Profile button make four or fewer, it SHALL show every link, then Profile. Otherwise it SHALL show the first two links in list order, then "More" (Russian «Ещё»), then Profile, with the other links only in the "More" menu (R48). At 64rem and wider the rail SHALL show every link and no "More". The columns SHALL share the width equally, on one row, with every label visible.

#### Scenario: web-client/R47-S1 A list that fits is shown whole
- **GIVEN** a signed-in page below 64rem whose role list has one, two or three links, in separate runs
- **WHEN** the bar is rendered
- **THEN** it shows every link in list order and then the Profile button, with as many columns as items
- **AND** there is no "More" button and no "More" menu

#### Scenario: web-client/R47-S2 A longer list keeps two links and puts the rest under More
- **GIVEN** a signed-in page below 64rem whose role list has four links, and in a second run five, in `en` and in `ru`
- **WHEN** the bar is rendered
- **THEN** it shows, in this order, the first link, the second link, a "More" button (`ru` «Ещё») with the `more` icon and its visible word, and the Profile button, in four columns
- **AND** the other links are not in the bar, and while the "More" menu is closed they are not in the accessibility tree
- **AND** Tab moves through these four controls in that order

#### Scenario: web-client/R47-S3 The desktop rail shows every link
- **GIVEN** a signed-in page at 64rem and wider whose role list has five links
- **WHEN** the rail is rendered
- **THEN** it shows all five links in list order, then the Profile button, and no "More"

#### Scenario: web-client/R47-S4 Only the student's role list shows More
- **GIVEN** a logged-in admin, teacher and student in separate runs at 360 CSS px, with their own role lists of one, two and four links (R36-S2)
- **WHEN** each landing page is rendered
- **THEN** for the admin and the teacher the bar shows every one of those links and then Profile, and no "More"
- **AND** for the student it shows Home, Homework, "More" and Profile, and the "More" menu holds Teachers and then Dictionary

#### Scenario: web-client/R47-S5 Four columns fit a narrow phone in both languages
- **GIVEN** a role list of five links, the first two carrying the longest current rail labels («Учителя» and «Ученики» in Russian, the same keys in English), at 360 and at 320 CSS px, in English and in Russian
- **WHEN** the bar is rendered
- **THEN** its four columns have equal width and the four items are on one row
- **AND** every label is visible in full, wrapping where it must, with nothing truncated or clipped
- **AND** "More" (Russian «Ещё») and the Profile button are fully visible
- **AND** the page has no horizontal scroll

### Requirement: R48 The More menu holds the further links

"More" SHALL be a menu button with a visible icon and word and the look of the other bar items. Its menu SHALL be titled "More" and hold the links not in the bar as links with icon and word, in list order. Choosing one SHALL navigate within the app, close the menu and focus the destination h1. Keyboard and focus SHALL follow R35. On a route of a link in the menu, "More" and that link SHALL be marked as the current page.

#### Scenario: web-client/R48-S1 The More button opens a menu above the bar
- **GIVEN** a bar with "More" below 64rem, also at 320 CSS px
- **WHEN** "More" is activated by click, Enter or Space in separate runs
- **THEN** the button has `aria-haspopup="menu"`, `aria-expanded` changes from false to true and `aria-controls` names the menu
- **AND** the menu opens above the tab bar and stays inside the viewport inset
- **AND** the button has the `more` icon and its word, no chevron and no tooltip, and while open it has the "menu open" fill

#### Scenario: web-client/R48-S2 The menu holds the further links in list order
- **GIVEN** a role list of five links below 64rem, in `en` and in `ru`
- **WHEN** the "More" menu is opened
- **THEN** the menu is named by its noninteractive title "More" (`ru` «Ещё»), with no name and no role line
- **AND** it holds the third, fourth and fifth links in list order, each a link with its `href`, icon and word, and nothing else: no "Log out" and no language group
- **AND** focus is on the first of them

#### Scenario: web-client/R48-S3 Choosing a link navigates within the app
- **GIVEN** the open "More" menu on a page that is not the chosen link's
- **WHEN** a link is chosen by a plain click, Enter or Space in separate runs
- **THEN** its page is shown with no reload, the menu is closed and focus is on that page's h1
- **AND** a click with Cmd, Ctrl or the middle button is not intercepted, so the browser opens the link itself and the current page stays

#### Scenario: web-client/R48-S4 Choosing the link that is already current
- **GIVEN** the "More" menu open on the page of one of its links, and in a second run on a nested route of that link
- **WHEN** that link is chosen
- **THEN** the link's own page is shown with no reload, the menu is closed and focus is on its h1

#### Scenario: web-client/R48-S5 Unsaved changes are asked about before a link in the menu leaves
- **GIVEN** a page with unsaved changes and the "More" menu open
- **WHEN** a link is chosen, then "Keep editing"; in a second run the link is chosen and then "Discard changes"
- **THEN** the choice opens "Discard changes?" and the address does not change
- **AND** "Keep editing" closes it with the draft kept and focus on "More"
- **AND** "Discard changes" opens the link's page with focus on its h1

#### Scenario: web-client/R48-S6 Escape, Tab, outside press and arrows follow the shared menu
- **GIVEN** the open "More" menu with three links
- **WHEN** a person presses ArrowDown, ArrowUp, Home or End, or Escape, Tab or Shift+Tab, or presses outside, in separate runs
- **THEN** the arrows, Home and End move among the links only, wrapping at the ends
- **AND** Escape closes the menu, "More" reports `aria-expanded="false"` and has focus
- **AND** Tab and Shift+Tab close it and continue the page's focus order, and a press outside closes it and leaves focus where the press put it

#### Scenario: web-client/R48-S7 The current page under More is marked in the bar and in the menu
- **GIVEN** a bar with "More", on the route of a link in its menu, and in a second run on a nested route of it
- **WHEN** the bar is shown and the menu is opened
- **THEN** "More" has `aria-current="page"` and the accent bar on its top edge, also while its menu is open
- **AND** that link in the menu has `aria-current="page"`, an accent bar on its start edge, weight 600 and an accent icon
- **AND** the other links in the bar and the menu, and the Profile button, are not current
- **AND** with keyboard focus on "More" or on the current menu link, the focus ring and the accent bar stay apart and both are visible
- **AND** on the route of a link in the bar, and on `/profile`, neither "More" nor any link in its menu is current

#### Scenario: web-client/R48-S8 A held press fills only the pressed button
- **GIVEN** a bar with "More" below 64rem with a touch primary input
- **WHEN** a press is held, then released, in separate runs: on the Profile button and on "More" on a page where "More" is not current, and on "More" on the route of a link in its menu
- **THEN** only the held button has the `--color-tabbar-pressed` fill, not the other button and no link
- **AND** on the route of a link in the menu, the accent bar on "More" stays visible while the press is held
- **AND** after release no hover fill stays

#### Scenario: web-client/R48-S9 Crossing 64rem closes the menu and keeps focus off the body
- **GIVEN** a role list of five links below 64rem, with focus on "More", and in a second run on a link in its open menu
- **WHEN** the viewport reaches 64rem
- **THEN** the menu is closed, the rail shows every link and no "More", and focus is on the rail's Profile button
- **AND** focus does not fall to `<body>` in either run
- **AND** going back below 64rem shows "More" with its menu closed

### Requirement: R50 Confirmation dialogs

A confirmation dialog (one that asks before an action and has no fields) SHALL have its body text as its accessible description, except the lesson, part and item delete dialogs. Its body and count line SHALL be in the normal text colour. Its top SHALL be anchored, not centred. Its request error SHALL stand below the footer buttons, and where the dialog with the error fits below its anchored top the buttons SHALL NOT move when the error appears or goes away. Form dialogs are not covered.

#### Scenario: web-client/R50-S1 The body text is the dialog's description
- **GIVEN** the confirmations: start an item again, start a lesson again, unassign a student from a course, remove a student, turn off the join link, deactivate a teacher, remove an entry, column, question, statement or picture, discard changes, delete a course, close all lessons, close a lesson for all students, end a live lesson, and move an item to another lesson (its confirm step)
- **WHEN** each dialog opens
- **THEN** its accessible name is its title, its accessible description is its body text, and focus is on the safe choice
- **AND** the course delete dialog's description is the body paragraph only, without the count line, also when the count has arrived
- **AND** the lesson, part and item delete dialogs have no `aria-describedby` (web-content-structure R13-S7)

#### Scenario: web-client/R50-S2 The body and the count line are not muted
- **GIVEN** the unassign dialog, the item delete dialog and the course delete dialog, each with its count answered where it has one
- **WHEN** each dialog is shown
- **THEN** every paragraph of its body, the item's position line included, and the count line have the normal text colour, the colour of the dialog's title, not the muted colour

#### Scenario: web-client/R50-S3 A confirmation's top is anchored
- **GIVEN** the lesson delete dialog and the discard changes dialog, which sends no request, in a window of 1280x800 CSS px and in one of 640x360
- **WHEN** each dialog opens
- **THEN** at 1280x800 its top edge is 12% of the window's height from the top of the window, within 1 CSS px
- **AND** in the window shorter than 30rem its top edge is the group spacing from the top, within 1 CSS px
- **AND** in both the dialog's box is inside the window, and content that does not fit scrolls inside the dialog

#### Scenario: web-client/R50-S4 The request error is below the footer buttons
- **GIVEN** the request fails with 500 in each confirmation that shows a request error: start an item again, start a lesson again, unassign, remove a student, turn off the join link, delete an item, delete a lesson (the same dialog as part and course delete), close all lessons, close a lesson for all students, end a live lesson, and move an item to another lesson (its confirm step)
- **WHEN** the danger button is pressed
- **THEN** the dialog stays open and its one alert, with the dialog's error text, comes after both footer buttons in reading order
- **AND** pressing the danger button again takes the alert away while the request runs

#### Scenario: web-client/R50-S5 The buttons do not move with the error
- **GIVEN** the lesson delete dialog with its count answered, in English at 1280x800 and in Russian at 360x640, and a `DELETE` that answers 500, its second answer held
- **WHEN** the teacher presses "Delete lesson", waits for the alert, and presses it again
- **THEN** the dialog's top edge and both buttons are where they were before the first press, within 1 CSS px, both while the alert is shown and after it has gone for the second request
- **AND** the alert is shown below the buttons

#### Scenario: web-client/R50-S6 In a short window the error is scrolled into view
- **GIVEN** the lesson delete dialog in a window of 640x360 CSS px, where the dialog with the error is taller than the window, and a `DELETE` that answers 500
- **WHEN** the teacher presses "Delete lesson"
- **THEN** the alert is scrolled into view and is wholly visible inside the dialog, also after focus is back on the dialog's button

### Requirement: R51 Request time limit

An API request SHALL have 30 seconds (translate and region extraction: 150) for headers and body, then be cancelled, not repeated. A caller awaiting headers or the body SHALL get an error with no status, the `errors.timeout` text and no 401/403 handling; an unread 2xx body means success. Caller cancels, shorter limits and page failure texts stay. File uploads, browser-loaded media, live streams and the check after a 403 are exempt. Other "no time limit of its own" means none beyond this.

#### Scenario: web-client/R51-S1 A request with no answer is given up after 30 seconds
- **GIVEN** a request the server never answers, in `en` and in a second run in `ru`
- **WHEN** 30 seconds pass from its start
- **THEN** just before that it is still waiting, and then it fails with an error without a status whose text is "The server did not answer in time. Your change may or may not have been saved. Reload the page to check." («Сервер не ответил вовремя. Изменение могло сохраниться, а могло и нет. Обновите страницу и проверьте.», with a non-breaking space after «а» and after each «и»)
- **AND** the request is cancelled, one request was sent in all, and an answer that arrives later changes nothing

#### Scenario: web-client/R51-S2 A successful answer whose body stalls
- **GIVEN** 2xx headers that arrive after 20 seconds and a body that never ends, in one run for a caller that reads the body and in a second for one that does not
- **WHEN** 30 seconds pass from the start of the request
- **THEN** the reading caller gets the error of R51-S1, without a status, and the request is cancelled
- **AND** the caller that does not read the body gets a success

#### Scenario: web-client/R51-S3 A stalled 401 or 403 runs no session handling
- **GIVEN** a problem answer whose headers say 401, and in a second run 403, and whose body never ends
- **WHEN** 30 seconds pass
- **THEN** the request fails with the error of R51-S1, without a status
- **AND** neither the lost-session handling nor the forbidden handling runs

#### Scenario: web-client/R51-S4 The calls that wait for the language model have 150 seconds
- **GIVEN** a translate request of a student, in other runs a translate request of the teacher preview and a region extraction, none of them answered
- **WHEN** 30 seconds pass
- **THEN** the request is still waiting and is not cancelled
- **AND** just before 150 seconds it is still waiting
- **AND** at 150 seconds it is cancelled and fails with the error of R51-S1

#### Scenario: web-client/R51-S5 A cancel by the caller stays silent
- **GIVEN** a request whose caller cancels it, in one run before it is sent, in a second while it waits for the headers and in a third while a 2xx body that the caller reads is arriving
- **WHEN** the caller cancels before the limit and then 30 seconds pass
- **THEN** the caller gets its own cancel, not the error of R51-S1, then or later

#### Scenario: web-client/R51-S6 An answer in time leaves nothing behind
- **GIVEN** a request answered before the limit, in one run with a body and in a second with 204 and, as in a browser, an empty body stream
- **WHEN** the caller has the answer
- **THEN** both runs succeed, with no error, the request is not cancelled and no timer is left
- **AND** a later cancel of the caller's signal no longer reaches the request

#### Scenario: web-client/R51-S7 End live lesson unlocks
- **GIVEN** the teacher has confirmed "End live lesson" and the request is never answered, so both buttons of the dialog are disabled
- **WHEN** 30 seconds pass
- **THEN** both buttons are enabled, one alert with the text of R51-S1 stands below them and focus is on the confirm button
- **AND** Escape closes the dialog

#### Scenario: web-client/R51-S8 A form dialog keeps what was typed
- **GIVEN** the rename dialog of a course with a new title typed, submitted in one run with Enter in the title field and in a second with "Save", and the save never answered
- **WHEN** 30 seconds pass
- **THEN** the dialog stays open with the typed title, its controls are enabled and an alert above the buttons shows the text of R51-S1
- **AND** focus is in the title field in the first run and on "Save" in the second

#### Scenario: web-client/R51-S9 A polling page goes on
- **GIVEN** the import page of a file that is being processed, and one poll that is never answered
- **WHEN** 30 seconds pass from that poll and then the poll wait
- **THEN** the next poll is sent

#### Scenario: web-client/R51-S10 A file upload and a live stream have no limit
- **GIVEN** a file upload that is not finished, and an open live stream
- **WHEN** more than 30 seconds pass
- **THEN** the upload is not cancelled and shows no error, and it completes when the server answers
- **AND** the stream is not closed

#### Scenario: web-client/R51-S11 A page's own failure text stays
- **GIVEN** the translation panel of an item with a translation request that is never answered
- **WHEN** 150 seconds pass
- **THEN** the panel shows its own "No connection to the server. Check your internet and try again." with "Try again", not the text of R51-S1

#### Scenario: web-client/R51-S12 A caller's shorter limit is unchanged
- **GIVEN** a request whose caller has its own limit of 10 seconds, and no answer, in `en`
- **WHEN** 10 seconds pass and the caller aborts its own signal with a `TimeoutError`
- **THEN** the request fails with an error without a status whose text is "Something went wrong. Please try again.", not the text of R51-S1

#### Scenario: web-client/R51-S13 The check after a 403 is outside the limit
- **GIVEN** a request answered 403 `FORBIDDEN` after 25 seconds, and the current-user read that follows answered 8 seconds later
- **WHEN** that read answers
- **THEN** the request fails with the 403 `FORBIDDEN` error, not with the text of R51-S1

### Requirement: R52 One left edge on pages with a side panel

On a page with the homework layout (the teacher's live page and the student's homework page) the content under the title bar and the text column SHALL start at one left edge at every width, with and without a side panel. Below 64rem the title bar SHALL stay as wide as the main area. On the teacher's live page the head under the title bar SHALL end no further right than the text column.

#### Scenario: web-client/R52-S1 The running live page with its panel
- **GIVEN** the teacher's page of a running live lesson, with its participants panel, a lesson with a part and no part or exercise shown to students, in a window of 1023x800 with no classic scrollbar
- **WHEN** the page has loaded
- **THEN** the "Started: …" line, the "End live lesson" button and the line "Students do not see what you enter here." start at the same left edge
- **AND** the "Started: …" and "Connected: …" lines end no further right than the text column of the lesson
- **AND** the title bar starts at the left edge of the main area and is as wide as it
- **AND** the three left edges are also equal in windows 943 px wide, with the panel under the text, 944 px wide, the first with the panel beside the text, and 1024 and 1280 px wide, where the title is not a bar

#### Scenario: web-client/R52-S2 The ended live page with no panel
- **GIVEN** the teacher's page of a live lesson that had already ended when the page was opened, so it has no side panel, in a window of 1023x800
- **WHEN** the page has loaded
- **THEN** the banner of the notice "The live lesson has ended." (its box, not its text), the "Started: …" line and the link "Go to the lesson" start at the same left edge
- **AND** the banner ends no further right than the text column, which is 40rem wide
- **AND** the title bar starts at the left edge of the main area and is as wide as it
- **AND** the three left edges are also equal in windows 943 and 1280 px wide

#### Scenario: web-client/R52-S3 The student's homework page
- **GIVEN** a student's homework with an instruction, opened in a window of 1023x800, in one run with questions and in a second with none
- **WHEN** the page has loaded
- **THEN** the title bar starts at the left edge of the main area and is as wide as it
- **AND** the course line and the instruction start at the same left edge as the first question's number, or as the text of the empty homework
