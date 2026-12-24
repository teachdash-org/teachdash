## MODIFIED Requirements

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
- **THEN** each icon is the first child, `aria-hidden="true"` and `focusable="false"`, with its own path from the icon table, and the button has the icon-led class; a button without an icon has no such class
- **AND** the icon-led rule has `padding-inline-start: calc(var(--space-group) - var(--button-icon-inset))`, written with logical properties and without `:has`, and the gap stays `--space-inline`
- **AND** "Add teacher" has the icon-led class and "Create teacher" does not

#### Scenario: web-client/R27-S9 The full-width variant is for the lone submit on phones
- **GIVEN** `Button.module.css` and the TSX files under `frontend/src`, read as text
- **WHEN** the full-width rule and its uses are read
- **THEN** the rule is inside `@media (max-width: 63.999rem)` and makes the button fill its row, and above that width the button keeps its natural width
- **AND** only the submit buttons of `LoginPage`, `SetPasswordPage`, `JoinPage` and `ForgotPasswordPage` and the "Join {teacher}" button of `JoinPage` use it, so the files that use it are exactly `LoginPage.tsx`, `SetPasswordPage.tsx`, `JoinPage.tsx` and `ForgotPasswordPage.tsx`, and the `ButtonRow` rules do not set a width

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
