## MODIFIED Requirements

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
