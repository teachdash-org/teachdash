# Design

## Context

See proposal.md. The six editors with rows render one hint, `.hint` in `items/rowList/RowList.module.css`, with no width limit; it is a stretched flex child, so `max-inline-size` clamps it. In the true-false View, `entry.tsx` reads `view.current?.offsetHeight` in a layout effect. No new dependency, no Flyway migration.

## Goals / Non-Goals

**Goals:** `RowList` group-hint lines of at most 80 characters; no change where the column is narrower than the cap; the dead layout read gone.

**Non-Goals:** see proposal.md, "Out of scope".

## Decisions

### `--hint-width: 56ch`

`.hint { max-inline-size: var(--hint-width); }`. No existing token is a text measure in the hint's own font. `ch` scales with the font, `rem` would not; `--answer-width` is a precedent.

Longest characters in a full (non-last) line, long text made of the six hints (`en` / `ru`):

| value | width px (Chromium / WebKit) | Chromium | WebKit |
|---|---|---|---|
| today, column 579.5 px (1920) | 579.5 | 100 / 87 | 100 / 87 |
| `56ch` | 458 / 454 | 79 / 69 | 77 / 66 |
| `57ch` | 467 / 462 | 80 / 71 | 77 / 69 |
| `60ch` | 491 / 487 | 84 / 74 | 81 / 74 |

A second corpus (700 words of long UI strings) gives at most 80 (`en`) and 70 (`ru`) at `56ch`, and `en` 82 at `57ch`, so `56ch` is the largest tested value that never passed 80. The real hints at 1280 px reach 76 at `56ch` (today 91). `60ch`, the owner's starting value, reaches 86 on full lines, so it does not meet the owner's limit.

### Remove the true-false layout read

`ui/AnswerFrame.tsx` reads `form.current?.offsetHeight` in its own layout effect, before it focuses and scrolls to the first marked statement. The form contains the View, so the child's read settles nothing more. Matching, word box, multiple choice, reorder and sort dropped the same read. Remove the effect, the comment, the `view` ref (no other use), `ref={view}` and the `useLayoutEffect` import.

Fallback (owner, decision 2): if `web-item-true-false/R5-S4`, `R5-S7` or `R5-S10` fails on `phone-safari` because of the removal, keep the read and log the evidence under "Engineer must look". The dropped scroll was seen on Linux WebKit and a PR runs no e2e, so the run is made in the Linux Playwright image too, repeated.

## Risks / Trade-offs

- The `ru` sort hint takes 2 lines instead of 1 and the `en` numeric hint 4 instead of 3 at 1280 px → accepted.
- The line assertion depends on fonts and CI Linux was not measured → forced Arial and Verdana give at most 73 at `56ch`.
- A later, longer hint with many narrow letters could reach 81 → R1-S3 guards the numeric hint only.

## UI design

### Screens touched

`/teacher/courses/:courseId/lessons/:lessonId?item=:itemId` (teacher): the editors of reorder, test, sort, true-false, numeric and labelled-pictures items. The student true-false View has no visual change.

### Layout (desktop and 360 px)

Desktop: the hint is at most `--hint-width` wide, left edge as the legend, and ends short of the fields' right edge. 360 px and any column under 458 px: no change.

### States per screen

No state is added or changed (empty, error, loading, disabled, success as today).

### Copy

No change to text or i18n keys.

### A11y

No change: focus order, keyboard and `aria-describedby` to the hint stay.

### Components and tokens

`RowList` reused. New token: `--hint-width` `56ch`, in `tokens.css` after `--answer-width` and in `design-code.md`, "Tokens/Layout": "the longest line of the hint above an item editor's rows, at most 80 characters in English and Russian; `ch` is of the hint's own `--text-small`".

### Visual plan

Item editors with rows, editor pane:
- Hierarchy unchanged: legend (strong) first, rows second, hint tertiary (`--text-small`, `--color-text-muted`).
- Change: hint capped at `max-inline-size: var(--hint-width)`.
- Desktop (columns 519-640 px): the hint may gain one line. 360 px: no change. Spacing and density unchanged.

### Live-check items

- `/teacher/courses/:courseId/lessons/:lessonId?item=:itemId` (teacher), numeric, test, sort and reorder items, UI `ru`, 1280 and 1920: hint lines read well.
- Same route, `en` and `ru`, 360 px: hint as before, no side scroll.
- Same route at about 1024 px: hint capped, no overflow.
- `/student/courses/:courseId/lessons/:lessonId` (student), a true-false item on a real iPhone: "Send" with nothing picked, from the bottom, brings the first marked statement into view.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- "Default to line lengths of less than 80 characters." (`frontend-design-principles.md#Design principles`)
- "Keep prose in the 45-75ch range." (`visual-type.md#Apply`)
- "Are body lines shorter than about 80 characters, with comfortable line height?" (`visual-criteria.md#3. Type scale`)
- "A token is still added only when no existing one fits" / "Names are roles, not values." (`design-code.md#Tokens/Rename map from today's tokens`, `design-code.md#Tokens`)
- "add a new token only when none fits, as a role-named token in `tokens.css` ... and list each new token in the "UI design" section." (`project-rules.md#Resolved conflicts`, C3)
- "`--text-small` ... the smallest size, never undercut: metadata, hints" (`design-code.md#Tokens/Type`)
- "Set ... `text-wrap: pretty` on body copy." (`visual-type.md#Line breaks`; already on `.hint`)
- "At 360 every page fits without horizontal scroll (`specs/web-client` R7)." (`design-code.md#Layout and screens`)
- "Left-align by default" (`refactoring-ui.md#7. Layout and composition`)

### Shot list

Desktop 1280x800, `en`. Fewer than 3 full screens: one CSS rule on one shared component, the same in all six editors.
1. Full: numeric editor, new item draft (the longest hint, four lines), tree shown. Reason: the cap in its page.
2. Crop before and after: the numeric group's legend and hint. Reason: the only look change.
