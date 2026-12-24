## MODIFIED Requirements

### Requirement: R43 Public frame and form layout

The login, set-password, join and verify-email pages SHALL share one public frame: a banner-landmark band above `<main>` with the wordmark and the interface language select (R20), and below it a centred `--form-width` form column that starts `--login-top-offset` under the band from 40rem and `--space-section` under it below 40rem. The band SHALL stay while `/login` shows its loading text or startup error. The form SHALL NOT be vertically centred, so a banner grows it downward only.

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
- **THEN** the shared `Text` rule has `text-wrap: pretty` and the help line's words are unchanged; in `ru` the space after each one-letter word in it is a non-breaking space (U+00A0)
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
