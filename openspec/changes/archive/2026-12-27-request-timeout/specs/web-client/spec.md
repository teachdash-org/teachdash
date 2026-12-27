# Spec Delta

## ADDED Requirements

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
