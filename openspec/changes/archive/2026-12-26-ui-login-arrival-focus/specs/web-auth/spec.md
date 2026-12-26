# Spec Delta

## ADDED Requirements

### Requirement: R17 Focus on arrival at the login page
The login page SHALL focus its h1 once when the person arrives at `/login` inside the running app, Back and Forward included. It SHALL NOT do so on a first load, a reload, a redirect from `/` or a guarded route, or a session end, apart from a successful startup retry (web-auth R2-S7). After a Log out, focus is as web-client R36 says. On such an arrival the h1 SHALL take focus even if the person moved focus while the page loaded; this wins over R2-S7's "unless the person moved focus" clause.

#### Scenario: web-auth/R17-S1 A "Sign in" link focuses the title
- **GIVEN** a visitor, in separate runs on `/forgot-password`, on `/join` with a live link and on `/verify-email` with an incomplete link
- **WHEN** the visitor activates the page's "Sign in" link
- **THEN** `/login` is shown with focus on its h1

#### Scenario: web-auth/R17-S2 Back and Forward focus the title
- **GIVEN** a visitor, in a first run who went from `/login` to `/forgot-password`, and in a second who went from `/forgot-password` to `/login` by "Sign in" and then Back
- **WHEN** the visitor presses Back in the first run, and Forward in the second
- **THEN** `/login` is shown with focus on its h1

#### Scenario: web-auth/R17-S3 A first load and a reload move no focus
- **GIVEN** a visitor, in separate runs
- **WHEN** `/login` is opened by its URL, and in a second run `/login`, first reached by "Sign in" on `/forgot-password`, is reloaded
- **THEN** the login page is shown and the app moves focus nowhere

#### Scenario: web-auth/R17-S4 Back after a reload elsewhere focuses the title
- **GIVEN** a visitor who went from `/login` to `/forgot-password` and then reloaded the page
- **WHEN** the visitor presses Back
- **THEN** `/login` is shown with focus on its h1

#### Scenario: web-auth/R17-S5 A redirect to the login page moves no focus
- **GIVEN** a visitor, in separate runs
- **WHEN** `/teacher` or `/` is opened by its URL, the visitor activates the link to `/` on the not-found page, or, after a Log out and with focus moved off the login title, presses Back onto a cabinet entry
- **THEN** the login page is shown and the app moves focus nowhere

#### Scenario: web-auth/R17-S6 A session end moves no focus
- **GIVEN** a signed-in person on a page of their cabinet
- **WHEN** a request of that page is answered 401
- **THEN** the login page is shown with the "your session has ended" message and its h1 does not have focus

#### Scenario: web-auth/R17-S7 An arrival after a session end focuses the title
- **GIVEN** the login page shown by a session end, with its "your session has ended" message
- **WHEN** the person activates "Forgot password?" and then, in separate runs, activates "Sign in" or presses Back
- **THEN** `/login` is shown with focus on its h1
- **AND** the "your session has ended" message is still shown

#### Scenario: web-auth/R17-S8 A later return after a Log out focuses the title
- **GIVEN** the login page shown by a Log out, after which focus has left its h1
- **WHEN** the person activates "Forgot password?" and then "Sign in"
- **THEN** `/login` is shown with focus on its h1

#### Scenario: web-auth/R17-S9 The title is focused once the startup check answers
- **GIVEN** a visitor who reloaded `/forgot-password`, reached from `/login`, with the current-user request held
- **WHEN** the visitor presses Back, moves focus to the interface language select, and the request then answers 401
- **THEN** the login page appears with focus on its h1

#### Scenario: web-auth/R17-S10 Focus is not taken back after the arrival
- **GIVEN** a visitor who arrived at `/login` by "Sign in" and then moved focus to the email field
- **WHEN** the visitor types in the field, so the page renders again
- **THEN** focus stays on the email field
