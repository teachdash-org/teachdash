# Design

## Context

`.item[aria-current='page']:focus-visible` in `Rail.module.css` insets the whole ring past the accent bar, to 5-7px from each edge. "Homework" starts 5.44px from the edge in the rail and 5.94px in the 320px tab bar, so the ring overlaps the label box by 1.56px and 1.06px. `outline-offset` is the same on all sides, so a different inset per side needs another box and the item's own outline hidden. See proposal.md for the decisions.

## Goals / Non-Goals

**Goals:** the current item's focus ring clears the label and the accent bar in the rail and tab bar; the change is CSS only, in `Rail.module.css`.

**Non-Goals:** as proposal.md "Out of scope". No new token, dependency or Flyway migration.

## Decisions

**Ring around the icon.** It replaces the `.item[aria-current='page']:focus-visible` rule:

```css
/* A full ring cannot clear both the bar and a long label: the current item's ring goes
   around its icon. The item's own outline is transparent, not removed, so forced-colors
   mode still draws it. */
.item[aria-current='page']:focus-visible {
  outline-color: transparent;
}

.item[aria-current='page']:focus-visible > svg,
.item[aria-current='page']:focus-visible .iconRow > svg:first-child {
  outline: var(--border-width-strong) solid var(--color-focus-ring);
  outline-offset: 0;
}

/* Keeps the icon ring off the top bar when the label takes two lines. At rest too, so
   focus moves nothing; a one-line item stays centred where it was. */
.tabBar > .item[aria-current='page'] {
  padding-block: var(--space-inline);
}
```

The last block is new, next to the other `.tabBar > .item` rules (D8). The ring then starts 6px from the item's top, 3px below the bar, also with a two-line label. A one-line item (59.6px with the padding, in a 63px row) stays where it was.

The item then keeps the `-4px` offset of `.item:focus-visible` for the transparent outline. `.iconRow > svg:first-child` is the icon of Profile, not its chevron; the role links and "More" have their icon as a direct `svg` child, and "More" has no chevron. `cssRules.test.ts` R30-S1 (`outline: none|0`) still passes.

Rejected alternatives:

- **Three-sided frame** (the bar closes the fourth side in the rail, a full frame in the tab bar): clears "Homework" by 1.45px only and collides with a wider font (Verdana).
- **Full ring** between bar and label: no room, 0.44px is left for both gaps.
- **Shifted content** to make room: moves icon and word at rest, depends on the font, and is not a ring-only change.
- **Shifted bar** on focus: still overlaps the label and moves the marker off the start edge, against R36-S3.

**Why R30 and R48-S7 still hold.** R30 asks for one global `:focus-visible` ring and no `outline: none`: the ring keeps the global width and colour, only its box differs, and the global rule in `base.css` is unchanged. R48-S7 asks that the focus rings stay apart from the current bars: the icon ring is farther from the bar than the old ring.

**`design-code.md` "States".** In the focus bullet (line 197), the rail part becomes: "rail and tab bar items by `calc(-1 * var(--border-width-strong) - var(--focus-offset))`; the current item shows the outline around its icon instead, at no offset, and its own outline is transparent (forced-colors mode draws it), so the ring meets neither the marker nor the label". In the menu part "(as the current tab bar item's)" becomes "by a further `--selection-bar-width` and `--focus-offset`".

**Tests.** R36-S25 and R48-S7 ("More" half) read the icon ring instead of the item's offset: ring style solid, width `--border-width-strong`, colour `--color-focus-ring`; the item's own outline colour transparent; the ring box (icon box plus offset and width) inside the item, its gap to the accent bar above 0, its gap to the label's box strictly above 0 (touching fails) and, on the Profile run, to the chevron's box too ("More" has none). The marker size and fill asserts stay. S25 adds the student on `/student/homework` at 1280 and 320 CSS px, and at 320 a case with the label on two lines (on `/student/homework`, the current link's `font-size` set to `1.625rem` and its label text set to "Home work", because the one word "Homework" overflows instead of wrapping; the test first asserts two lines) with the same gap above 0 to the bar. S25 also focuses one item that is not current and asserts its own outline is solid in `--color-focus-ring` and its icon has `outline-style: none`. The R48-S7 menu item half is unchanged.

## Risks / Trade-offs

- The indicator is smaller than the full ring of the other items (about a third of the area of a ring around the item), and may be read as a selection on the icon. Accepted for D1; the current marker stays the primary cue.
- Forced-colors mode shows two rings, the item's and the icon's.
- A later icon wrapper or badge could break the selector; the S25 and S7 geometry asserts catch it only for the items they cover.
- Open PR #987 also edits `design-code.md`. This is shared lines, not a requirement overlap; it is merged at the merge of `origin/main`.

## UI design

### Screens touched

Every signed-in page: the rail (64rem and wider) and the tab bar. Only the state "current item with keyboard focus".

### Layout (desktop and 360 px)

Focus moves nothing, and a one-line item does not move. The ring is the icon box (`--icon-size-rail`) plus 2px, above the label, with 2px to the label box and to the chevron. `--rail-width` and the rail item heights are unchanged. The tab bar height is unchanged with one-line labels, the same at 360 and 320px; with a two-line current label the bar is slightly taller (about 8px, D8). The scroll padding still holds: `Rail.tsx` measures the bar's border box with a `ResizeObserver` into `--tabbar-occupied-height` (R36-S24).

### States per screen

Empty, error, loading, disabled, success: none touched. Resting, hover, pressed and non-current focus are unchanged. With the menu open, focus is in the menu; the ring returns on the trigger after Escape.

### Copy

None; no i18n key is added or changed.

### A11y

Focus order, keyboard and `aria-*` are unchanged. The ring keeps width 2px and `--color-focus-ring`, at least 3:1 on every fill the item has (5.39:1 at the lowest, tab bar pressed).

### Components and tokens

`Rail` styles only. Reused: `--border-width-strong`, `--color-focus-ring`; `transparent` for the item's outline colour. New tokens: none.

### Visual plan

Screen: every signed-in page, rail and tab bar; state: current item with keyboard focus.

- Hierarchy: the current marker (accent bar, surface tab, weight 600, accent icon) stays primary; the focus ring is secondary, drawn around the icon; other items unchanged.
- Tokens: `--border-width-strong`, `--color-focus-ring`; item outline colour `transparent`. No new token.
- Layout: the ring is the icon box plus 2px; label and chevron stay; 2px to the label box and to the chevron.
- Density: unchanged with one-line labels; a two-line current label makes the tab bar slightly taller (D8).

### Live-check items

| Route, account | State | Why not a shot |
|---|---|---|
| `/student/homework`, student, en, 320px | Homework current, keyboard focus | phone width |
| `/student/teachers` and `/profile`, student, ru, 360px and 1280px | «Учителя», «Профиль» focused | other locale |
| `/teacher/students`, teacher, ru, 1280px, Safari and Firefox | current focused | other engines |
| `/student/homework`, student, en, Windows high contrast | both rings, label clear | forced colors |
| `/student/homework`, student, en, 320px, text size 200% | ring clear of the top bar; a two-line current label makes the bar slightly taller | zoom |
| `/admin`, admin, en, 1280px | "Teachers" focused | same rule, third role |

"More" appears in no real role today (at most 3 links plus Profile); only the `mountRail` fixture reaches it, so the focused current "More" is reached by no real role and R48-S7 is its only proof.

### Design rules in play

Valid for this change only; on a conflict `design-code.md` wins.

- `design-code.md#States`: "`:focus-visible` shows a `--border-width-strong` outline in `--color-focus-ring` at `--focus-offset`, on every interactive element; `outline: none` is never used. Where a row meets a pane edge the outline is inset so it is not clipped" (the change rewords the current rail item's part).
- `design-code.md#States`: "Selected / current: `aria-current` (`page` in the rail ...) plus the look in Direction."
- `design-code.md#Direction`: "in the rail, the current page is a white tab plus a 3px accent bar"; "The 3px bar is reserved for these two meanings and is never used as decoration."
- `design-code.md#Components/Rail and phone tab bar`: "Current: white surface, 3px accent bar on the left, weight 600, accent icon (`aria-current="page"`)"; on phones "the current marker on its top edge".
- `design-code.md#Space and shape`: "One radius, one border width, one focus ring."
- `design-code.md#Accessibility`: "Contrast: ... focus ring 3:1 on every fill it meets."
- `project-rules.md` C3, C5: tokens only; changing an existing token, radius or shadow is an engineer decision.
- `accessibility.md#Focus visible (2.4.7)`: "Never remove focus outlines without a replacement"; "A custom ring must reach 3:1 against every background it lands on (1.4.11)."
- `accessibility.md#Focus not obscured (2.4.11), new in 2.2`: a focused element "must not be entirely hidden by other author-created content".
- `checklist.md#Focus States`: "Interactive elements need visible focus"; "Use `:focus-visible` over `:focus`".
- `index.md#Precedence`: a change which alters a behaviour stated in a `.agents/design/` file updates that file in the same PR.

### Shot list

Desktop 1280x800. Fewer than 3 full screens: only one focus state changes.

1. Full `/student/homework`, student, en, Homework focused: the ring in context.
2. Crop of the rail, same state, before and after: the reported collision.
3. Crop of the rail on `/profile`, student, en, Profile focused: the ring next to the chevron.
