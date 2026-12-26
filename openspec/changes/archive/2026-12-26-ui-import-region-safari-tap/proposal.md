# Proposal: ui-import-region-safari-tap

Closes #1179.

## Clarifications

All of these were decided by the main agent on the engineer's delegation (unattended run).

1. **Fix the page or the test?** The page. `RegionSelect` calls `preventDefault()` on `pointerdown` only for `pointerType === 'mouse'` (not `!== 'touch'`: a pen goes the touch way). Text selection and the callout are already off by the surface's CSS.
2. **Upgrade Playwright?** Not here: it is wider, and the page would stay exposed. It is the option not done.
3. **Proof before the merge?** A Vitest test that `pointerdown` is canceled for `mouse` and not for `touch` and `pen`, shown failing on the old code. The existing tests of the surface stay as they are.
4. **E2E?** R4-S8 already asks for two corners by tap; the e2e spec is not changed. No THEN of an approved scenario changes.
5. **Final proof?** The next `main` run on phone-safari, including the lines of R4-S8 after the failing one, which have never run in WebKit.
6. **Live check?** For a person: two taps and a finger drag on a real iPhone or iPad. It is not known whether real Safari has the fault.
7. **`web-import` R1-S20, red in the same run?** It is #1173 and not part of this change.
8. **Spec shape?** `web-import` R4 MODIFIED, 0 ADDED requirements, one new scenario R4-S9 (R4 on `main` ends at S8; no open PR touches it).
9. **UI?** "UI design: none", no screenshots, visual review skipped: nothing visible changes.

## Research

- Frontend behaviour (`frontend-researcher`): the page cancels `pointerdown`, corners are set on `click`, and the pinned Playwright WebKit sends no `click` for a tap canceled that way (playwright#43569). Canceling for a mouse only fixes it. Whether current real Safari has the fault is not known.

## Why

On phone-safari R4-S8 fails on `main`: two taps on the page image set no corner (#1179). A browser with the same defect would leave a teacher without the two-tap way to mark a region.

## What Changes

- The region selection cancels the press of a mouse only; the press of a finger or a pen is left to the browser.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-import`: the text of R4 and S1-S8 are unchanged; new scenario R4-S9 says what a tap and a mouse click do.

## Out of scope

- Upgrading Playwright.
- Any change of the e2e specs.
- `web-import` R1-S20 (#1173).
- Any change of the surface's look, copy, CSS, keyboard or drag behaviour.

## Impact

`frontend/src/ui/RegionSelect.tsx`, `frontend/src/ui/RegionSelect.test.tsx`. No backend, API, migration or dependency change.
