# Design: ui-teacher-comment-measure

## Context

See proposal.md "Why". The teacher's comment of the student's result block is `frontend/src/ui/TeacherComment.tsx` with `TeacherComment.module.css`: a box (`.box`) holding a label and the text (`.text`, `white-space: pre-wrap`). The box fills the text column (`--reading-width` 40rem, text 616 px at 1280). The scenarios are in the delta spec (web-student-content R6, new R6-S10).

## Goals / Non-Goals

Goals: lines of the comment text of at most about 80 characters on a wide screen, in en and ru.

Non-goals: proposal.md "Out of scope". No new token (C3, C5), no new dependency (constitution §7), no backend, auth or data change (§8), no copy change (both languages stay, §9).

## Decisions

1. **`max-inline-size: 50ch` on `.text`, not on the box (D1, D2).** `.text` sets its own `--text-base`, so `ch` is of the right font and a parent's size cannot shift it. The box stays the full column, so web-student-content R7-S2 ("the box fills the column", asserted at 360, 320 and 640 px in `studentVerdict.spec.ts`) stays true; a box cap of `calc(50ch + 2 * var(--space-group))` would be 528 px against a 616 px column at 640 px and fail it.
2. **Why not 75ch.** 1ch is the width of "0": 10.08 px (Chromium) / 9.77 px (WebKit) at 16 px, while prose averages about 7.2 px per character, so N characters need about 0.72 N ch. Any cap of 61ch or more is a no-op in a 616 px column, `75ch` included. Measured (standalone page, same CSS values, 640 px column, `pre-wrap`, `overflow-wrap: anywhere`, `text-wrap: pretty`, 3 corpora of 40 sentences), the most characters on a full line, Chromium / WebKit:

| cap | text px (Chromium) | en | ru |
|---|---|---|---|
| none | 616 | 91 / 87 | 76 / 75 |
| 75ch | 616 (no-op) | 91 / 87 | 76 / 75 |
| 56ch | 564 | 85 / 80 | 70 / 66 |
| 54ch | 544 | 81 / 76 | 68 / 65 |
| 52ch | 524 | 79 / 74 | 66 / 63 |
| 50ch | 504 | 77 / 71 | 63 / 60 |

   `50ch` meets "about 75" and "under 80" with a margin; `52ch` is the largest value under 80 on this corpus and has none. 1280 and 1920 share the 40rem column; at 360 px the text (about 288 px) is under any cap above 28ch, so nothing changes there.
3. **No token.** `frontend/scripts/check-design-tokens.mjs` flags only raw `px` and `rem` lengths, colours, fonts and custom properties outside `tokens.css`; other units are not checked. Precedents of a literal `ch`: `Content.module.css` (`min-inline-size: 8ch`, `max-inline-size: 30ch`), `MediaUpload.module.css` (`4ch`). The researcher ran the check with the change on a scratch copy: exit 0. Open PR #1013 adds `--hint-width: 56ch` and modifies web-client R24; this change does not touch either.
4. **Spec (D4).** R6 is MODIFIED with one sentence and one scenario R6-S10; R6-S2 (box look), R6-S7 and R7-S2 stay true. The e2e test asserts the computed `max-inline-size` of the text against `50ch` resolved in the page (a probe element with `max-inline-size: 50ch` in the text's font) and the box spanning the column with the R6-S2 fill and padding, in `en` and `ru` at 1280x800. It does not count characters per line: the 80-character bound is font dependent (measured on macOS fonts only, and e2e runs in CI only after the merge), so it stays a measurement here and live-check item 4 (D5).
5. **Sent answer box (D3).** Left as it is; follow-up #1015.

## Risks / Trade-offs

- Font dependence: `ch` shrinks with a narrower font (Arial: 54ch gave at most 75), so the line length stays near the same on Windows and Android. A font whose "0" is narrow relative to prose would give longer lines; low risk, system stack only. Firefox and Linux CI fonts were not measured, so CI asserts only the font-independent part (the width is at most `50ch` of the text's own font, the box spans the column); the 80-character line count is a live-check item (D5), and no CI run can fail on a font metric.
- A long text leaves a strip of fill (about 112 px at 1280) to its right, like a textarea. Accepted (D2).
- A long comment grows about 15 percent taller (more lines).

## UI design

### Screens touched

`/student/courses/:courseId/lessons/:lessonId` (student): the comment box of the result block after a teacher-checked answer. The teacher's results page is unchanged.

### Layout (desktop and 360 px)

Desktop: the box keeps the 640 px column; the comment text is at most `50ch` (about 504 px in system-ui) from the left padding; a long comment shows lines of at most about 77 characters in en and 63 in ru and a strip of sunken fill to the right. A short comment looks as today. 360 px and 320 px: the text column (about 288 px) is under the cap: no change. 200% zoom (640 px CSS viewport, column about 616 px): the box fills the column and the text is capped.

### States

Empty (no or blank comment) draws nothing, as today. Loading, error, disabled and success: none added; `aria-busy` of the block unchanged.

### Text

No copy or i18n change. The comment is the teacher's text, shown as typed.

### Accessibility

No change of focus, keyboard or `aria-*`: no tab stop, role or live region (R7-S3). Zoom 200% and reflow at 360 px stay (R7-S2); no height is fixed, so text spacing is not affected.

### Components and tokens

`TeacherComment.module.css` only. Reused: `--text-base`, `--color-text`, `--color-text-muted`, `--color-surface-sunken`, `--radius`, `--space-group`, `--space-adjacent`. New tokens: none (a literal `ch`).

### Visual plan

- Hierarchy unchanged: the result word is primary; the verdict line and the comment text are secondary (`--text-base`, `--color-text`); the labels are tertiary (muted).
- Desktop, long comment (en and ru): the box at full column width, the text capped at `50ch`; a short comment unchanged. Density: padding and gaps unchanged.
- 360 px and 320 px: unchanged.

### Live-check items

1. `/student/courses/<id>/lessons/<id>` as a student, UI `ru`, a comment of 800+ characters and a long free-text answer, 1280 and 1920: lines about 60-65 characters, the text ends before the box's right edge. Not a shot: locale and width are not in the shot list.
2. Same route, `en`, 200% browser zoom (about 640 px CSS viewport): the box fills the column, the text is capped. Not a shot: zoom state.
3. Same route, `en` and `ru`, 360 px and 320 px, a comment of 2000 characters with the 60-letter word: no horizontal scroll, the box full width (the phone assertions of R7-S2 cover 360; 320 by hand).
4. A long comment (about 900 characters), `en` and `ru`, at 1280 and 1920, and on a Windows or Android font (Segoe UI or Roboto) at 1280: no full line holds more than about 80 characters (counted by eye or from line rects; not asserted in CI, D5).

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- "Default to line lengths of less than 80 characters." (`frontend-design-principles.md#Design principles`)
- "Keep prose in the 45-75ch range. Tune line height inversely with measure: wider lines generally need more leading." (`visual-type.md#Apply`)
- "Reading: Does body copy stay within a comfortable 45-75 character measure?" (`visual-type.md#Typographic assessment`)
- "Are body lines shorter than about 80 characters, with comfortable line height?" (`visual-criteria.md#3. Type scale`)
- "Constrain widths: text and forms sit inside `--content-width` (short lines, under about 80 characters); full width is almost never right" (`refactoring-ui.md#2. Spacing and sizing`)
- "Is every gap, padding and margin a token from the scale, with no raw pixel values (C3)?" (`visual-criteria.md#2. Spacing scale`)
- "CSS has no raw colours and no raw px or rem lengths (a bare `0` is fine; `@media` conditions are not checked)" (`project-rules.md#Base rules`); "Other units (em, %, vw, ...) are not checked: they are relative" (`frontend/scripts/check-design-tokens.mjs`, header)
- "Reuse an existing token first; add a new token only when none fits ... Changing, renaming or deleting ... any other existing token, is an engineer decision." (`project-rules.md#Resolved conflicts` C3, C5)
- "A box is a surface fill plus a divider; a card is not wrapped around everything." (`design-code.md#Space and shape`); `--color-surface-sunken`: "hover fill, read-only boxes, preview box" (`design-code.md#Tokens/Colour`)
- "Space by role: `--space-adjacent` inside a thing ... `--space-group` inside a group" (`design-code.md#Space and shape`)
- "`--reading-width` 40rem: lesson and homework text column" (`design-code.md#Tokens/Layout`)
- "Body and field text: `--text-base`. ... Paragraphs `text-wrap: pretty`." (`design-code.md#Type`)
- "Text wraps and is never truncated"; "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping" (`design-code.md#Copy and languages`, `#Layout and screens`)
- "User-generated content: anticipate short, average, and very long inputs" (`checklist.md#Content Handling`)
- "At 360 every page fits without horizontal scroll (`specs/web-client` R7)." (`design-code.md#Layout and screens`); "Desktop screenshots prove the layout; 360 px is proven by the phone Playwright assertions and the live check" (`refactoring-ui-patterns.md#Responsive layout`)
- "Long text remains comfortable across relevant widths and languages." (`visual-type.md#Verify`)
- A11y: "Zoom: Content usable at 200% zoom"; "Reflow: No horizontal scroll at 360 px" (`accessibility.md#Checklist`); no tab stop, heading, role or live region for the comment (`web-student-content` R7-S3).
- Precedence: spec > design code > project rules > `visual-criteria.md` > vendored sources (`index.md#Precedence`).

### Shot list

Desktop 1280x800, `en`, student, a teacher-checked free-text answer with a long comment (about 900 characters, paragraph breaks):

1. Full screen: the lesson page, result block with the Sent answer box and the long comment box. Reason: one full screen is enough because one block of one page changes (the width of one text); against `frontend/screenshots/ui-student-verdict/result-long-comment.png` as the "before" crop (no new before needed).
2. Element crop: the result block in `ru` with the same long comment (lines at most about 65 characters). Reason: Russian is the other language of the criterion.
3. Element crop (required): the result block with a short comment ("Well done"), unchanged. Reason: the cap does not touch short comments.

No phone shot (the phone Playwright assertions and the live check cover 360). Shots go to `frontend/screenshots/ui-teacher-comment-measure/`.
