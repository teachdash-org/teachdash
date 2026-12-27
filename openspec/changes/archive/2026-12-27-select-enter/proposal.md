# Proposal

## Clarifications

Decisions of the issue (#1121):

- D1: all forms, one rule in one place (`ui/Select.tsx`).
- D2: accepted price: where the browser opens the list on Enter (Chromium on Linux), it no longer does; Space still opens it and the arrow keys change the value.
- D3: `keydown` stays untouched.
- D4: no reproduction on macOS first; a Vitest test proves that the keypress is prevented.
- D5: if #1261 removed the form around the answer, keep `ui/Select` and drop the scenario.
- D6: the local copy of the handler goes where it becomes redundant. Out of scope: radio buttons and checkboxes.

Decisions of the run:

- D7 (decided by the main agent on the engineer's delegation), **engineer must look**: the accepted price of D2 holds on Chromium on Windows too. D2 names Linux as its example of "where the browser opens the list on Enter"; the sources show that Windows does the same, so the price is "Linux and Windows".
- D8 (decided by the main agent on the engineer's delegation): the default is prevented on every `ui/Select`, also outside a form. Rejected: only when the select has a form.
- D9 (decided by the main agent on the engineer's delegation), **engineer must look**: a key handler on a native `<select>` departs from `checklist.md#Accessibility` and `design-code.md#Accessibility`. The issue's written decision stands and no design file is edited: Space, the arrow keys and Alt+Down keep working and `keydown` is untouched.
- D10 (decided by the main agent on the engineer's delegation): `InlineSelect` keeps its own handler, which is not redundant (its own `<select>`). Rejected: a shared function.
- D11 (decided by the main agent on the engineer's delegation): the handler and comment in `ItemSettingsForm.tsx` are removed as redundant; the existing test of `web-content-items/R29-S3` stays unchanged and proves the settings select through `ui/Select`.
- D12 (decided by the main agent on the engineer's delegation): the stale e2e comments (`itemAttempts.spec.ts` line 1064, `itemDropdown.spec.ts` lines 1092-1093) are left unless the implementer touches those lines anyway. No e2e is added: Chromium on Linux never submits from a select, so an e2e could not fail without the fix.
- D13 (decided by the main agent on the engineer's delegation): final screenshot set: "no screenshots: no markup, CSS, copy or token change". The visual-reviewer is skipped.
- D14 (decided by the main agent on the engineer's delegation): spec-critic round 1: F1 (low) is fixed, the test of `ui/Select` also covers a select with no form. F2 (low, already on `main`: `web-item-dropdown` R3 says "no key handler of the page" while `ui/InlineSelect.tsx` has one) is outside the change and not filed.

Research (one angle, `frontend-researcher-1`: the form around the answer, the users of `ui/Select`, the specs and the browsers): the form is still in `ui/AnswerFrame.tsx`, so D5 does not apply; Enter on the pick select activates "Check" (on the homework page "Save") on macOS while that button is shown; no code or test relies on the default; no spec text conflicts, so only the scenario is added.

## Why

On macOS (Chromium, and Safari by source) Enter on a closed `<select>` submits its form. In the picture labels answer this sends it by accident and can cost an attempt; the dialogs and pages with a select are submitted the same way.

## What Changes

- `ui/Select` prevents the default of the `keypress` of Enter, in every place it is used.
- Where the browser opens the list on Enter (Chromium on Linux and Windows), it no longer does; Space still opens it.
- The local copy of the handler in `ui/ItemSettingsForm.tsx` is removed.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-item-label-pictures`: R5 gets one scenario, R5-S10 (Enter on a closed select does not send). Its text and other scenarios do not change.

## Impact

- Frontend: `ui/Select.tsx`, `ui/ItemSettingsForm.tsx` and two test files. No backend, API, dependency, copy, style or migration.

## Out of scope

- Radio buttons and checkboxes.
- `ui/InlineSelect.tsx`, which already has the handler.
- New e2e tests and edits of design files.
