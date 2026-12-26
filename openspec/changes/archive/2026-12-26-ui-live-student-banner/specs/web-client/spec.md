# Spec Delta

## MODIFIED Requirements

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
