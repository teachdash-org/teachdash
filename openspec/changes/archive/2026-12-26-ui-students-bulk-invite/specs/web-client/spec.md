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
- **THEN** the caller gets the message "This account has been deactivated, so a reset link cannot be created. Reload the list to see the current status."
- **AND** it is not the generic error message

#### Scenario: web-client/R2-S5 Deactivated target account has its Russian message
- **GIVEN** the UI language is `ru` and the backend answers with a problem response with code `TARGET_ACCOUNT_DEACTIVATED`
- **WHEN** the API client handles the response
- **THEN** the caller gets the message from `ru.json` key `errors.TARGET_ACCOUNT_DEACTIVATED`, which is not the `en` text and not the generic message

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
