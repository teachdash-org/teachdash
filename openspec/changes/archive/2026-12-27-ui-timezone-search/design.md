# Design

## Context

See proposal.md "Why". `ui/TimeZoneSelect.tsx` is the one time zone control of the five forms. Its search input filters a native select with `zoneMatcher` of `zoneText.ts`, a substring test of name, id and offset; the chosen zone stays an option even when it does not match. Today every Enter keydown in the search is prevented and nothing else happens. The zone list comes from `Intl.supportedValuesOf` (`timeZones.ts`), so engines differ in old and new ids.

## Goals / Non-Goals

**Goals:** abbreviations and Enter in the shared control only, with no change of its callers.

**Non-Goals:** see proposal.md "Out of scope". No change of the shared `Select`, no new token, no edit under `.agents/design/`.

## Decisions

### The table in its own file

`frontend/src/zoneAbbreviations.ts`, beside `zoneText.ts`: one array of ids per family and a `Map` from the folded abbreviation (`cet`, `cest`, ..., `мск`) to the family's set. A comment names IANA tzdata 2026f and the membership rule (2025 or 2027; `Area/City` ids of Africa, America, Asia, Atlantic, Arctic and Europe only, so no link such as "US/Pacific" or "Canada/Eastern", which browsers do not offer; CST North America only; BST and GMT the United Kingdom only; old names included) and says that the table is updated by hand. About 160 ids, one per line after Prettier, would double `zoneText.ts`.

Rejected: a library (E1); deriving from `Intl`'s `short` names, which give offsets such as "GMT+1" for most zones and differ by locale and engine; a list per abbreviation instead of per family, twice the lists and still in need of a rule for "found all year".

### The lists (D1)

Generated from tzdata 2026f; Europe/Guernsey, Europe/Isle_of_Man and Europe/Jersey, which also use BST, are left out (D12).

- **CET/CEST** (36): Africa/Algiers, Africa/Ceuta, Africa/Tunis, Arctic/Longyearbyen, Atlantic/Jan_Mayen, Europe/Amsterdam, Europe/Andorra, Europe/Belgrade, Europe/Berlin, Europe/Bratislava, Europe/Brussels, Europe/Budapest, Europe/Busingen, Europe/Copenhagen, Europe/Gibraltar, Europe/Ljubljana, Europe/Luxembourg, Europe/Madrid, Europe/Malta, Europe/Monaco, Europe/Oslo, Europe/Paris, Europe/Podgorica, Europe/Prague, Europe/Rome, Europe/San_Marino, Europe/Sarajevo, Europe/Skopje, Europe/Stockholm, Europe/Tirane, Europe/Vaduz, Europe/Vatican, Europe/Vienna, Europe/Warsaw, Europe/Zagreb, Europe/Zurich
- **EET/EEST** (23): Africa/Cairo, Africa/Tripoli, Asia/Beirut, Asia/Famagusta, Asia/Gaza, Asia/Hebron, Asia/Nicosia, Europe/Athens, Europe/Bucharest, Europe/Chisinau, Europe/Helsinki, Europe/Kaliningrad, Europe/Kiev, Europe/Kyiv, Europe/Mariehamn, Europe/Nicosia, Europe/Riga, Europe/Sofia, Europe/Tallinn, Europe/Tiraspol, Europe/Uzhgorod, Europe/Vilnius, Europe/Zaporozhye
- **WET/WEST** (5): Atlantic/Canary, Atlantic/Faeroe, Atlantic/Faroe, Atlantic/Madeira, Europe/Lisbon
- **BST** (2): Europe/Belfast, Europe/London
- **MSK** (4): Europe/Kirov, Europe/Moscow, Europe/Simferopol, Europe/Volgograd
- **EST/EDT** (30): America/Atikokan, America/Cancun, America/Cayman, America/Coral_Harbour, America/Detroit, America/Fort_Wayne, America/Grand_Turk, America/Indiana/Indianapolis, America/Indiana/Marengo, America/Indiana/Petersburg, America/Indiana/Vevay, America/Indiana/Vincennes, America/Indiana/Winamac, America/Indianapolis, America/Iqaluit, America/Jamaica, America/Kentucky/Louisville, America/Kentucky/Monticello, America/Louisville, America/Montreal, America/Nassau, America/New_York, America/Nipigon, America/Panama, America/Pangnirtung, America/Port-au-Prince, America/Rainy_River, America/Thunder_Bay, America/Toronto, America/Winnipeg
- **CST/CDT** (31): America/Bahia_Banderas, America/Belize, America/Chicago, America/Chihuahua, America/Costa_Rica, America/Edmonton, America/El_Salvador, America/Guatemala, America/Havana, America/Indiana/Knox, America/Indiana/Tell_City, America/Inuvik, America/Knox_IN, America/Managua, America/Matamoros, America/Menominee, America/Merida, America/Mexico_City, America/Monterrey, America/North_Dakota/Beulah, America/North_Dakota/Center, America/North_Dakota/New_Salem, America/Ojinaga, America/Rainy_River, America/Rankin_Inlet, America/Regina, America/Resolute, America/Swift_Current, America/Tegucigalpa, America/Winnipeg, America/Yellowknife
- **MST/MDT** (17): America/Boise, America/Cambridge_Bay, America/Ciudad_Juarez, America/Creston, America/Dawson, America/Dawson_Creek, America/Denver, America/Edmonton, America/Fort_Nelson, America/Hermosillo, America/Inuvik, America/Mazatlan, America/Phoenix, America/Shiprock, America/Vancouver, America/Whitehorse, America/Yellowknife
- **PST/PDT** (6): America/Ensenada, America/Los_Angeles, America/Santa_Isabel, America/Tijuana, America/Vancouver, Asia/Manila

GMT uses the list of BST (D3). "America/Rainy_River" and "America/Winnipeg" stand in both the EST and the CST list, and Vancouver, Edmonton, Inuvik and Yellowknife in two lists each: they changed rules between 2025 and 2027.

### Matching

`zoneMatcher` looks the folded, trimmed query up in the map once. The predicate is true when that set holds `zone.id`, or by today's substring test. The lookup is of the whole text, so "cet x" and "ce" use no list, and the table can only add matches (E2). The count, the options and the order need no change: they come from `matches`.

Rejected: adding the abbreviations to the texts of each zone for the substring test, which would match "ce" and "st" against the table.

### Enter (D4 to D8, D14 to D16)

All in `TimeZoneSelect`:

- `keydown` of Enter in the search: `preventDefault` always. Each press that is not a repeat sets an "armed" ref, true only when it does not end a composition: `if (!event.repeat) armed.current = !isComposing && keyCode !== 229`. So a composing Enter also drops an arm left by an earlier press whose release never arrived (D16). WebKit can send the Enter that ends a composition after `compositionend`, hence `keyCode`.
- `keyup` of Enter in the same input, when armed: disarm and act on the search as it is now. `blur` of the input disarms.
- Act: nothing for an empty or spaces-only query or no match. One match: call `onChange` when it differs from `value`, so each form clears what a choice in the select clears, and note the id as picked. Several: focus the select by the id the component already owns (`selectId`), which leaves the forms' `inputRef` as it is.
- Announcement: the `LiveStatus` message is `timeZone.picked` with the option label while the picked id equals `value`, else the count text as today. The search's `onChange` and the select's `onChange` forget the picked id, so a later change never brings "Selected" back. The visible line keeps the count text.

Rejected: acting on keydown, because the repeats of a held Enter would then go to the select: the shared `Select` stops their submit since #1121, but the safety of this control would rest on another component's handler (D8, D15); `showPicker()`, which not every engine has and which opens a list the user did not ask for; a guard in the form's submit, five callers instead of one control.

### No overlap with PR #1333

#1333, merged into `main` after this branch started, changes `web-client` R27-S8, R29 and R29-S10 and `Button`. This change shares no requirement and no source file with it, only `openspec/specs/web-client/spec.md`, in distant places. #1356 (#1121), also merged since, edits `ui/Select.tsx`, which this change uses and does not edit.

### Proof

No Flyway migration, no new dependency.

- Vitest: the matcher and the table (`zoneText.test.ts`, with a test that states every family's exact members against "The lists", typed out in the test and not read from the module, "Europe/Belfast" included, and a test that `Intl` accepts every id and that no id stands twice in one list), and in component tests the keydown that is prevented, the action on keyup, composing (also after a press whose release never came), a release with no press of its own after an earlier Enter, repeat and blur, focus, value and status text, and the Enter `keypress` that is prevented in the select (by the shared `Select`; the break removes its `onKeyPress`).
- The expected zones of R2-S17 rest on the runtime's zone names in two places only: "Western European Time" (en, "EST" and "WEST" find "Atlantic/Canary") and «Омск» (ru, «МСК» finds "Asia/Omsk"). The other hits come from the table or an id. The tests use a stubbed list and a fixed clock, and run on the Node of `frontend/.nvmrc` as in CI; a renamed zone in a new ICU would fail them visibly, as it would R2-S6. The unit tests of the table check ids only, not zone names.
- A browser only: jsdom has no implicit submission and moves no key between elements, so "does not submit" for Enter in the search and the held key are shown by `e2e/timeZone.spec.ts` (written, run on `main` only) and the live check. No e2e is added for Enter in the select, because Chromium on Linux never submits from a select: the proof is the Vitest `keypress` break and the live check on macOS (D17).

## Risks / Trade-offs

- [With several matches and the chosen zone not among them, an arrow key on the closed select on Windows or Linux changes the value at once, and the old zone leaves the options until the search is cleared; inferred platform behaviour, not tested] → accepted: it is how the filtered select works today; live-check item.
- [Enter in the select no longer opens its list in Chromium on Linux and Windows] → the accepted price of #1121 (D9); Space opens it and the arrow keys change the value.
- [A browser with old or new zone data shows offsets for Canada that do not fit the typed abbreviation] → out of the client's control; D1 keeps both years.
- [The table ages with zone laws] → the comment names the tzdata release; updating is manual.
- [A second Enter on the same single match sets the same status text, which is not announced again] → accepted.

## UI design

### Screens touched

The time zone field of the admin's "Add teacher" dialog, the teacher's "Add student" and "Add several students" dialogs, `/join` and `/profile`.

### Layout

Desktop and 360 px: unchanged.

### States per screen

The same on all five forms.

- Empty search: unchanged; Enter does nothing.
- Error: no match reads "No time zones match" as today; a time zone field error is cleared by a pick, as by a choice in the select.
- Loading: none; the search is local.
- Disabled (a save or submit runs): unchanged; a disabled input gets no keys.
- Success: one match picked (select text and hint change, "Selected: ..." in the hidden region); several matches (focus on the select).

### Copy

| Key | en | ru |
|---|---|---|
| `timeZone.picked` (new, beside the other `timeZone` keys) | Selected: {{zone}} | Выбран часовой пояс: {{zone}} |

`{{zone}}` is the option label. `escapeValue` is off, so "/" stays as it is.

### A11y

- Focus order unchanged: search input, then select.
- Keyboard: Enter in the search picks the only match (focus stays) or moves the focus to the select; the arrows there are native. This change adds no key handler to the select; the shared one of #1121 prevents the Enter `keypress`.
- ARIA unchanged (`aria-controls`, `aria-describedby`). The existing `LiveStatus` region announces the pick (WCAG 4.1.3). Moving the focus is announced by the select itself, so nothing more is added.

### Components and tokens

Reused: `TimeZoneSelect`, `Select`, `LiveStatus`, the field styles and the existing focus ring. New components: none. New or changed tokens: none.

### Visual plan

No new look, component or token. Density and layout unchanged on all five forms, desktop and 360 px.

- Field at rest and while typing an abbreviation: primary = chosen value in the select; secondary = search input; tertiary = count line and hint (`--text-small`, `--color-text-muted`). Same as today, only the set of options and the count differ.
- One match, after Enter: select text and hint change; focus stays in the search (existing ring); count line stays; "Selected: …" only in the hidden `LiveStatus`.
- Several matches, after Enter: focus ring moves to the select (`--border-width-strong`, `--color-focus-ring`, `--focus-offset`); nothing else changes.
- No match / empty, after Enter: no change.

### Live-check items

- `/profile` (teacher, en): real Chrome and Safari on macOS, type "CET", Enter: ring on the select, then arrows and a second Enter, which sends nothing. Reason: native picker behaviour is not a shot.
- `/profile` (teacher, en) on Windows or Linux, in Chrome and Firefox, "Asia/Tokyo" chosen: type "CET", Enter, then an arrow key: does the value change at once, and is the old zone gone from the options. Reason: platform behaviour, not a shot. Done only where such a machine is at hand.
- `/join#token=…` (visitor, ru): type «МСК», Enter; hold Enter: no submission. Reason: browser-only, other locale.
- `/profile` at 360 px and on a phone (teacher, ru): type "tokyo", press the keyboard's Enter/Search key: pick, hint visible with the keyboard open; several matches: whether the picker opens. Reason: device keyboard.
- `/admin` "Add teacher" (admin, en) with VoiceOver or NVDA: "Selected: …" is read after the pick. Reason: audio.
- `/teacher/students` "Add student" and "Add several" (teacher, en): Enter keeps the dialog open. Reason: same control, behaviour only.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- "Native elements first (`<button>`, `<a>`, `<input>`, `<select>`, `<dialog>`). Never add key handlers to a `<button>`" (`project-rules.md#Resolved conflicts`, C7).
- "All colours, fonts, sizes, spacing, radii and shadows are tokens"; "UI copy goes through i18n: sentence case, neutral tone" (`project-rules.md#Base rules`).
- "Copy is neutral, in the second person, with no apologies." (`project-rules.md#Resolved conflicts`, C10).
- "UI copy is neutral, sentence case, second person, no apologies" (`design-code.md#Copy and languages`); ru: formal, neutral, `…`, «» quotes, always ё.
- "Focus: `:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`, on every interactive element" (`design-code.md#States`).
- "A field is a label (600), the control, an optional hint (`--text-small`, muted) and an error" (`design-code.md#Components/Fields`).
- "A query-only change made by a page's own controls ... the page keeps focus where it was (typing keeps it in the search field)" (`design-code.md#Accessibility`).
- "A visually hidden always-rendered `role="status"` region (`LiveStatus`) announces the result after a search" (`design-code.md#Components/Data table`).
- "Status messages announced to screen readers" (`accessibility-wcag22.md#Level AA (standard)`, 4.1.3); 3.2.2 "Input doesn't trigger unexpected changes" (`#Level A (minimum)`).
- "All functionality must be keyboard accessible. Prefer native interactive elements" (`accessibility.md#Keyboard accessible (2.1)`).
- "key handlers only on custom widgets, never on a `<button>`" (`checklist.md#Accessibility`).
- "If it is said elsewhere, do not repeat it here." (`visual-passes.md#Distill`).
- "At 360 every page fits without horizontal scroll" (`design-code.md#Layout and screens`).

### Shot list

- Field at rest: no shot: unchanged.
- Typing an abbreviation: no shot: same as today's filtered state.
- One match picked: no shot: looks like today's chosen state; R2-S18 test and live check.
- Several matches after Enter: crop of the time zone field on `/profile` after "CET" + Enter (focus ring on the select, count line). Reason: the only new visible state.
- No match, empty, spaces, disabled: no shot: unchanged; existing tests.

No "before" shot and no full screens: the look does not change.
