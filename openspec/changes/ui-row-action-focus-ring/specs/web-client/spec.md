## MODIFIED Requirements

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

### Requirement: R29 Busy button

A button awaiting a request SHALL be natively disabled and `aria-busy="true"`, with its busy label, no spinner and unchanged width. This covers only form submits, the deactivate dialog's "Deactivate", pressed row buttons, a mailed-link notice's "Send again" and a found student's "Send password link" (not Log out: R36-S30). A busy label ends with "…" (Russian: a noun). Outside forced colours, a quiet row button keeping width for its busy label SHALL ring and fill only its shown icon and label.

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
