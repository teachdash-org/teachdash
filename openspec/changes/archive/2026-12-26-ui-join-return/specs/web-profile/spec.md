## MODIFIED Requirements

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
