# Design: ui-import-region-safari-tap

## Context

See proposal.md, "Why". In `ui/RegionSelect.tsx` `onPointerDown` calls `preventDefault()` on every primary press, and the two corners are set only in `onClick`. The pinned Playwright WebKit (revision 2370, Playwright 1.64.1) sends no `click` for a tap whose `pointerdown` was canceled (playwright#43569). So on phone-safari no corner is set.

## Goals / Non-Goals

**Goals:** a tap with a finger or a pen sets a corner also in such a browser; the mouse behaves as before (R4-S9).

**Non-Goals:** no change of the corner or drag logic, of the CSS or of the e2e specs.

## Decisions

### Cancel `pointerdown` for a mouse only

`event.preventDefault()` runs only when `event.pointerType === 'mouse'`. A pen is not `mouse`, so it goes the way of a finger. This narrows the archived design of `ui-import-region` ("`preventDefault` on `pointerdown`") to the mouse.

What a finger or pen press does now:

- `onPointerDown` still calls `focus({ preventScroll: true })` and `setPointerCapture` itself, so focus does not depend on the browser's default.
- After a tap the browser also sends the compatibility `mousedown` and `mouseup`, then `click` (inferred from the Pointer Events model and playwright#43569). The default focus of `mousedown` lands on the surface, which already has focus, so nothing moves or scrolls (inferred).
- No corner is set twice: compatibility mouse events are not pointer events, so `onPointerDown` does not run again; the surface has no `mousedown` or `mouseup` handler; only `onClick` sets a corner, and one tap gives one `click`. After a drag `ignoreClick` swallows a `click` if one comes, and the next `pointerdown` resets it.

What stays:

| Concern | What holds it |
|---|---|
| Page scrolling and pinch zoom | CSS `touch-action: pinch-zoom` on the surface, not the canceled press. A second finger during a press returns before the `preventDefault` line, as today |
| Text selection and callout | `user-select: none`, `-webkit-user-select: none`, `-webkit-touch-callout: none` on the surface |
| Native image drag | `PageImage` sets `draggable={false}` on the image when it has children, which the surface is |

The mouse is exactly as before. It stays canceled because the cancel also stops the default action of `mousedown`, such as starting a text selection or a native drag, and nothing is wrong with a mouse click.

**Alternatives not taken.**

- Upgrade Playwright: a dependency change for all e2e, and the page stays exposed.
- `click()` instead of `tap()` in the e2e: hides the touch path that R4-S8 checks.
- Set corners in `pointerup`: assistive technology sends only a `click`, so `onClick` would stay, with a double setting to guard against.

No new dependency. No Flyway migration.

## Risks / Trade-offs

- [Vitest proves only that the page no longer cancels the press and that the event sequence sets one corner per tap] → only the next `main` run can prove that WebKit really sends the `click` and that R4-S8 is green on phone-safari.
- [The lines of R4-S8 after the failing one have never run in WebKit] → the same run shows them.
- [On a real device a finger drag could select nearby text or be lost] → CSS should prevent it (inferred); live-check item.
- [It is not known whether real Safari has the fault] → live-check item.

## UI design

UI design: none, nothing visible changes: no layout, state, copy, a11y text or token is touched.

### Live-check items

- `/teacher/imports/<id>`, teacher, `en`, real iPhone and iPad Safari: two taps give a region. Reason: real touch path; the e2e is emulation.
- Same: draw, move and resize by finger; the page does not scroll or select text inside the image; pinch zooms; "Done" restores scrolling. Reason: no e2e drags by finger.
- Same, with Apple Pencil if available: one drag and two taps. Reason: the press of a `pen` is no longer canceled.
- Same route, teacher, `en`, real Android Chrome: two taps give a region; draw and move by finger; a long press inside the image. Reason: the press of a finger is no longer canceled there either.

### Shot list

no screenshots: nothing visible changes. The visual review is skipped for this reason.
