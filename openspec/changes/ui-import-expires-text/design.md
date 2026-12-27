# Design

## Context

`imports.list.expires` is the one string of an import's expiry. It is rendered by a cell of `ImportsPage.tsx` and by the `count` of `PageHeader` in `ImportPage.tsx`. The Russian text already speaks about the future.

## Goals / Non-Goals

**Goals:** the English text speaks about a removal still to come.

**Non-Goals:** the "Out of scope" list of the proposal.

## Decisions

- Only the value in `en.json` changes (D1); the key, the two call sites and `ru.json` stay.
- The expiry cell may take two lines on desktop; no truncation and no width change (D8).
- The tests assert the English literal beside the existing assertion built from `en.json`, which alone passes with any text (D5). No test asserts the number of lines: fonts differ between systems.

No new dependency and no Flyway migration.

## UI design

### Screens touched

- The list of imports, `/teacher/imports`.
- The import viewer, `/teacher/imports/{id}`.

### Layout (desktop and 360 px)

Unchanged.

- List, desktop: the expiry cell may take two lines with a long date, within the row's height. At 360: two lines, as the old English and the Russian text already are.
- Viewer: one line beside the h1 (from `64rem`) or under the title bar (below `64rem`), at 360 too; the loading reserve is unchanged.
- No horizontal scroll and nothing cut.

### States per screen

- List: empty, loading, error, disabled and success states are unchanged. The text stands in the rows of all three statuses (processing, ready, failed).
- Viewer: empty, loading, error, disabled and success states are unchanged. The text stands in the header line.

### Copy

| Key | `en` | `ru` |
| --- | --- | --- |
| `imports.list.expires` | "Will be deleted on {{date}}" (was "Deleted on {{date}}") | unchanged: «Будет удалён {{date}}» |

### A11y

Unchanged: focus order, keyboard and `aria-*`. The string stays plain text in an existing cell and header count.

### Components and tokens

Reused: `DataTable`, `PageHeader`. No new component and no new token.

### Visual plan

List `/teacher/imports`, rows ready, processing, failed

- Hierarchy unchanged: upload date link primary; status badge secondary; expiry and Delete muted.
- Tokens unchanged, none new. Layout unchanged; the expiry cell may take two lines at desktop, within the row's two-line height.

Viewer `/teacher/imports/{id}`

- Hierarchy unchanged: h1 primary; the muted count "Will be deleted on <date>" secondary.
- One line beside the h1 (from `64rem`) or under the title bar (below); no new token; loading reserve unchanged.

### Live-check items

- `/teacher/imports` and `/teacher/imports/{id}`, teacher, `en`, 360 px: cell on two lines, header on one line, no side scroll. Not a shot: phone widths are not shot.
- Same two routes, teacher, `ru`, 1280 and 360 px: unchanged text, sanity only. Not a shot: locale and unchanged copy.

### Design rules in play

valid for this change only; on a conflict `design-code.md` wins

- "Russian runs 20 to 40 percent longer: layouts absorb it with wrapping and fixed per-language widths [...], not by truncating." (`design-code.md#Layout and screens`)
- "At 360 every page fits without horizontal scroll (`specs/web-client` R7)." (`design-code.md#Layout and screens`)
- "UI copy is neutral, sentence case, second person, no apologies" (`design-code.md#Copy and languages`)
- "A flex row: the title and the count (muted) on the left [...]. A page whose count or action arrives after loading keeps its line below `64rem`, so its arrival moves nothing." (`design-code.md#Components/Page header`)
- "Spare width is shared name 2 : status 1 : time zone 1" and content "stops at `--list-width`" (`design-code.md#Components/Data table`)
- "Use active voice by default." (`frontend-design-copy.md#Writing in the interface`; here a passive is kept, the system acts)
- "UI copy goes through i18n (`frontend/src/i18n/`): sentence case, neutral tone." (`project-rules.md#Base rules`)

### Shot list

The rows, their three statuses and the long date come from import responses mocked with `page.route`: the running stack cannot give an import with a chosen expiry date or hold one in `processing`.

Two full screens, fewer than 3, because the string is rendered in only these two places.

1. List, rows processing, ready, failed: full shot, `en`, with a long date (September 30).
2. Viewer of a ready import: full shot, `en`, same long date.
3. List, before the change: crop of one row on the old string (the cell goes from one line to two).
4. Viewer of a processing or failed import: no shot: same header, covered by shot 2.

## Risks / Trade-offs

- A file is removed up to about a day after the shown date (D12); the same with the old and the Russian text.
- The line may break inside the sentence or the date in the list cell. Accepted (D8); the shot shows it.
- Widths were measured on hand-built markup in headless Chromium on macOS; the final shots show the running app.
