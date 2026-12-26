# Design

## Context

See proposal.md. In `ImportPage.tsx` a gone or not ready import ends the mode during the render
(`stopSelecting` -> `imageForm.close()` -> `reset()`), after every queued update, so a `say` or
`setNote` of the same batch is wiped, in either answer order. `openNow` is updated in an effect,
so the 404, refused-`rect` and long-caption branches of `explain` still see an open form and set
no alert. On page 2 or later the empty page list also drops `current` to 1, which counts as a
page change and runs `clearSaved()` and `imageForm.clearMessages()`.

## Goals / Non-Goals

**Goals:** decide what was "not yet shown" at the closing itself, so the order of the two
answers does not matter.

**Non-Goals:** any change to `read`, `readImportAgain`, `openNow` or the order of the effects;
new requests, texts or components; the limit D8.

## Decisions

1. In `useRegionImageForm`, a ref `shown = { alert, note }` is written in a `useLayoutEffect`
   without dependencies: what the last commit showed. It holds a quiet alert (decision 3) too, so a
   failure the form showed at the caption, by the image or by the lists is not repeated (D3).
2. `close({ unavailable })`, used by the `keepSaved` path of `stopSelecting`, does not clear the
   two messages outright: `setAlert(a => a === shown.current.alert ? undefined : a)`, the same
   for `note`. Updates queued before are applied first, so both orders work. Cancel and Done
   keep the plain `reset()`, else a stale alert would be left for the next closing.
3. The 404 (form open), refused-`rect` and long-caption branches also set the alert, built as
   `imageFailure(outcome, 'form')`, with a new `quiet: true` flag on `Message`. The form does not
   render a quiet alert (`form.alert && !form.alert.quiet`), so it shows what it shows today;
   at the top `closedFailure` words it.
4. The page-change block of `ImportPage.tsx` skips `clearSaved()` and
   `imageForm.clearMessages()` when the import is gone or not ready.

Alternatives: closing the form in `read`/`readImportAgain` with `openNow` set there (D7;
rejected: loses save-first failures, keeps the page fallback wipe, needs a stable callback for
`read`, and the render-time `close()` would wipe again); `useLayoutEffect` for `openNow` alone
(only narrows the gap); timers.

No new dependency. No Flyway migration.

## Risks / Trade-offs

- [A new failing branch added later without an alert is silent again] -> keep the quiet alert
  beside each exit of `explain` that does not call `say`.
- [Save-first order with a refused `rect`: focus handling may also announce "too small" while
  the top says the image could not be saved; screen reader only, found by reading] -> accepted.
- [A failure rendered just before the import goes is not repeated at the top] -> D8.

## UI design

No screenshots: only an existing message appears in its existing place.

### Screens touched

`/teacher/imports/:id`, when the import is gone or not ready.

### Layout (desktop and 360 px)

Unchanged: the `PageContent` column; the existing `StatusMessage`s above the state text; text
wraps.

### States per screen

- Empty, loading, disabled: unchanged.
- Error: the existing danger banner at the top, for a save that failed.
- Success: the existing success banner, on any page number; the note in its neutral banner.
- Form open with a ready import: unchanged; a quiet alert is not rendered.

### Copy

No new key: `imports.region.image.closedFailed`, `imports.region.image.closedMaybeSaved`,
`imports.region.image.errors.quota`, `media.upload.errorQuotaUnknown`,
`imports.region.image.errors.unreadable`, and the note and "saved" keys as they are.

### A11y

The failure is an alert (`role="alert"`), the note a `role="status"` region already in the page.
Focus goes to the page heading when the mode closes, not to the message.

### Components and tokens

Reused: `StatusMessage`, `TextLink`. No new component or token.

### Visual plan

Screen `/teacher/imports/:id`, import gone or not ready. Existing places only.
- State "save failed": primary is the page's own state text ("This file is not available..." or
  the processing line) with the danger banner above it; `closedMaybeSaved`, `closedFailed`,
  quota or unreadable text. Back link/list link tertiary.
- State "note" (elsewhere, caption not added): neutral status banner with "Open the item" link
  (new tab), above the state text.
- State "saved": success banner with "Open the item", on any page number.
- Tokens: the existing `StatusMessage` tones; none new. Layout: `PageContent` column, unchanged
  at desktop and 360 px; text wraps. Density unchanged.
- Form open (import ready): unchanged. A 404, refused region or long caption shows only what it
  shows today.

### Live-check items

- `/teacher/imports/{id}?n=2`, teacher, en: make the image save fail while the import is deleted
  (throttled network); the banner shows. Reason: a timed race, no shot or e2e.
- Same at 360 px, ru: the longest text (quota) wraps with no horizontal scroll. Reason: phone
  width and locale are not shot.

### Shot list

- Save failed after the import is gone: no shot: an existing message in its existing place;
  Vitest `ImportRegionImageFailures.test.tsx` R13 rows and the first live-check item.
- Note after the import is gone: no shot: same; Vitest note rows.
- "Image saved." after the import is gone on page 2: no shot: same; Vitest `?n=2` row.
- Form open (import ready): no shot: unchanged; Vitest R13-S5 and R13-S7 rows.

### Design rules in play

(valid for this change only; on a conflict `design-code.md` wins)
- design-code.md#Components/Banner: "A block with the tone's fill and text, padding
  `--space-group`, `--radius`, icon at `--icon-size` and text side by side, no shadow. Error
  banners are `role="alert"`; success and neutral banners are `role="status"`." "A banner fills
  its column or container".
- design-code.md#Direction: "Status is never colour alone: success, neutral and danger always
  carry an icon and a word."
- design-code.md#States: "Error: ... A form-level error is a banner." "Loading (a request in
  flight): the button is disabled, its label becomes the progressive form".
- design-code.md#Accessibility: "When the pressed control disappears, focus moves to a named
  target, never to `<body>`"; "nothing is restored when the person moved focus to another control
  during the request."
- design-code.md#Layout and screens: "At 360 every page fits without horizontal scroll";
  "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping ... not by truncating."
- design-code.md#Copy and languages: "UI copy is neutral, sentence case, second person, no
  apologies".
- frontend-design-copy.md#Writing in the interface: "Say what went wrong and how to fix it
  (C10). Errors don't apologise and are never vague about what happened."
- project-rules.md C10: "A message says what happened and how to fix it."; C3: "Reuse an
  existing token first".
- refactoring-ui-patterns.md#Text wrapping and truncation: "Don't truncate: body text, important
  information, search results, error messages."
- critique-rubric.md#4. Deliberate stress tester: "Riley": "Report: silent failures or wrong results; ...
  data lost on refresh or navigation".
- accessibility.md#Live regions (4.1.3): "`src/ui/StatusMessage` renders error banners with
  `role="alert"` and success or neutral banners with `role="status"`."
