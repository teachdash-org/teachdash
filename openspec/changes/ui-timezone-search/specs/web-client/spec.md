## MODIFIED Requirements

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
- **AND** an Enter pressed afterwards in the select is left to the browser, as before: the client does not handle it

#### Scenario: web-client/R2-S20 Enter that does nothing, and a held Enter
- **GIVEN** each of the five time zone forms with every required field filled, "Europe/Moscow" chosen and the zone list of R2-S19
- **WHEN** the user presses Enter in the search input, one run each: with a text that no zone matches, with an empty input, with spaces only, with the Enter that ends an input method composition while the text has one match, with "tokyo" typed and the key released after the focus has left the search input, and held down until the key repeats, once with one match ("tokyo") and once with several ("CET")
- **THEN** in the first four runs the chosen zone and the focus do not change and nothing is announced anew, and no run submits the form or sends a request
- **AND** a held Enter does nothing until it is released, then acts once, as in R2-S18 with one match and as in R2-S19 with several, and its repeats do not submit the form, also when the focus moves to the select
- **AND** the Enter whose key is released after the focus has left the search input does nothing: the chosen zone does not change and nothing is announced anew
