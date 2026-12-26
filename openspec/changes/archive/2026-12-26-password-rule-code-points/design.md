## Context

`lengthProblem` in `frontend/src/passwordRules.ts` compares `password.length` (UTF-16 units) with
8. It feeds `passwordProblem` (the check before sending) and `passwordHints` (the typing hints),
used by the set-password, join and profile password forms and by `ui/useHintAnnouncement.ts`. The
server counts code points (`accounts` R28).

## Goals / Non-Goals

**Goals:** the frontend minimum counts what the server counts.

**Non-Goals:** the byte limit, texts, look, server behaviour, new tests of server field errors.

## Decisions

- Count with `[...password].length`. It equals Java's `codePointCount`, including 1 for a lone
  surrogate (which the server rejects earlier; this does not change). `Array.from(password).length`
  is the same and longer. `Intl.Segmenter` is rejected: it counts graphemes, so the client would
  refuse passwords the server accepts (4 decomposed accented letters are 8 code points).
- Only the minimum changes. The 72-byte check already agrees with the server.
- Delta on `web-client` R14 only (proposal, D1).

### R14 text

R14 on `main` has 498 characters and `--strict` allows 500. No behaviour is removed:

- "Forms asking for a new password twice (profile, set-password, join)" is now "Profile,
  set-password and join forms", the same three forms.
- "a translated hint while the user types" is now "translated hints as users type".
- Added: "The minimum SHALL count code points." The maximum stays counted in bytes (S2).

S1-S17 are unchanged.

## Risks / Trade-offs

- A wrong `password.length / 2` passes the emoji-only cases, and also 3 Latin letters and 4 emoji
  (5.5, still too short) → the valid mixed case, 7 Latin letters and 1 emoji (9 UTF-16 units,
  8 code points; `/ 2` gives 4.5), catches it.
- An emoji joined from several code points counts as more than 1 of the "characters" of the hint →
  accepted: the server counts the same way and the texts do not change.

## Dependencies and migrations

No new dependency. No Flyway migration.

## UI design

### Screens touched

`/set-password`, `/join` and the password form of `/profile`.

### Layout (desktop and 360 px)

Unchanged.

### States per screen

The same three screens: the existing "too short" hint (error state of the new password field) now
also shows for a password of fewer than 8 code points that has 8 or more UTF-16 units. Empty,
loading, disabled and success states are unchanged.

### Copy

No new or changed key or text. The hint stays `password.tooShort`.

### A11y

Unchanged: the hint keeps `aria-invalid`, the description link, the announcement and the focus on
a refused submit (`web-client` R14).

### Components and tokens

Existing fields and hint, reused. No new token.

### Visual plan

No screen or state changes its look. Set-password, join and the profile password form reuse the
existing length hint: same hierarchy, tokens (no new one), layout and density.

### Live-check items

- `/set-password#token=<valid>` (new teacher, en), and `/profile` (teacher, ru): type 4 emoji in
  the new password: the length hint shows, a submit sends nothing. Reason: real emoji input, no
  shot.
- `/join#token=<live>` (visitor, en, 360 px): the same with 4 emoji, then 8 emoji (hint gone).
  Reason: real keyboard input on a phone, no shot.

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- `design-code.md#States`: "Error: an input gets a `--border-width-strong` `--color-danger-text` border (...), an alert icon at `--icon-size-small` and the message below it in danger text at `--text-small`; `aria-invalid="true"` and `aria-describedby`. A form-level error is a banner."
- `design-code.md#Components/Fields`: "A field is a label (600), the control, an optional hint (`--text-small`, muted) and an error, with `--space-adjacent` between them".
- `design-code.md#Copy and languages`: "a non-breaking space (U+00A0) between a number and its unit («8 символов», «72 байт», «7 дней»)".
- `project-rules.md` C10: "Copy is neutral, in the second person, with no apologies. A message says what happened and how to fix it."
- `project-rules.md` C12: "Focus on error follows the specs: `openspec/specs/web-client/spec.md` R14 (R14-S12) and R17 (R17-S3)."
- `accessibility.md#Understandable`: "Show each error under its field, set `aria-invalid="true"` on the field and link the message with `aria-describedby`".
- `checklist.md#Forms`: "Submit button stays enabled until request starts"; "Never block paste".

### Shot list

no screenshots: the existing "at least 8 characters" hint only appears for more inputs (e.g. 4
emoji); look, copy and layout are unchanged (states covered by the `web-client/R14-S18` test and
the live-check items).
