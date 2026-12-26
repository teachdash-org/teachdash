# Proposal: fix-translate-tab-focus

Closes #1165. Also fixes the test defect #1164, which is closed by hand after the merge.

## Clarifications

All of these were decided by the main agent on the engineer's delegation (unattended run).

1. **One change or two?** #1165 is a product defect, #1164 a test defect. One change for both, because one PR (#1150) caused both and both keep `main` red. The PR closes #1165; #1164 is named here and closed by hand after the merge.
2. **What is the rule?** In the `keydown` handler of `ui/useTranslateSelection.ts`, a Tab without Shift, Ctrl or Meta, not `defaultPrevented`, with the button shown and no panel open, and `document.activeElement` null or an element that contains the selected words (`body`, `main`, an item frame, a marked fieldset; see 10), moves focus to "Translate" with `{ preventScroll: true, focusVisible: true }`. The default is prevented only when the button really took the focus.
3. **What stays native?** Focus in a control (link, input, radio) that does not contain the words, and Shift+Tab. With no selection and no button nothing changes.
4. **Alt+Tab?** Alt+Tab (Option+Tab, Safari's key for all controls) counts as Tab. Plain Tab in Safari reaches the button too, whatever the user's setting: it is what the reader asked for by selecting.
5. **Selected words scrolled away?** The button is focused without a page scroll also then: it is `position: fixed` and stays visible while focused.
6. **Tab before the button shows?** A Tab within 250 ms of the selection, before the button shows, stays native (unchanged).
7. **Spec shape?** MODIFIED `web-translate` R4 only, 0 ADDED. R4-S3 stays with its lines, clarified; the exceptions get a new scenario with the next free number of R4.
8. **E2E?** `translate.spec.ts` R4-S3 is not changed. `itemWordBoxAnswer.spec.ts` `textLayout` reads the text nodes inside `:scope > span:not([class])`; `itemGapFill.spec.ts` reads `el.nextSibling!.firstChild!`. No assertion is removed or weakened. Vitest covers the new rule.
9. **Screenshots?** None: nothing visible changes except where the focus lands, and the ring is the existing one.
10. **What must the focused element contain?** (Code review, F1.) The selected words, not the whole marked element, and the marked element must still be in the document: the scroll region of a table or code block stands inside the mark and a mouse drag leaves focus on it. A focused element that itself contains all the selected words, a link included, is a container of the text (R4-S3), with no special case for links: R4-S12 speaks only of a control that does not contain all the selected words. The wording of R4-S12 was made exact after the spec gate, decided by the main agent on the engineer's delegation, with no change of behaviour.

Rejected: moving focus when the button appears (against R4-S3); changing only the e2e test (hides the defect); removing `tabindex="-1"` from `main` (the skip link needs it).

## Research

- Frontend behaviour and design (`frontend-researcher`): the cause is that `main` has `tabindex="-1"`, so a mouse selection leaves focus on it and Tab goes to the first link inside, not to "Translate". A rule limited to focus on the page or a container of the text fixes it; checked on a static replica in Chromium and WebKit, not in the app.
- Red `main` (`researcher`): confirmed the cause and the fix direction. Its selector for #1164 is unsafe and is not used.

## Why

`main` is red since #1150. A reader who selects words with the mouse and presses Tab does not reach "Translate", as `web-translate` R4 promises (#1165). Two e2e specs still read text nodes where #1150 added wrapper spans (#1164).

## What Changes

- Tab from the page, or from a container of the selected text, moves focus to "Translate" while the button is shown. Everything else keeps its native Tab.
- `itemWordBoxAnswer.spec.ts` and `itemGapFill.spec.ts` read the text nodes where they now are.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-translate`: the text of R4 is unchanged; its scenarios say from where Tab reaches the button (R4-S3) and what stays native (new scenario R4-S12).

## Out of scope

- Shift+Tab, and Tab from a control.
- Showing the button sooner than the 250 ms settle.
- Any change of the button's look, copy or place in the document.
- Other failures of the same red run that these two issues do not name.
- `itemLabelPicturesAnswer.spec.ts` R7-S4 (#1151), a further cause of a red `main` that this change does not fix: the next `main` run is read per spec.

## Impact

`frontend/src/ui/useTranslateSelection.ts`, `frontend/src/ui/TranslateProvider.test.tsx`, `frontend/e2e/itemWordBoxAnswer.spec.ts`, `frontend/e2e/itemGapFill.spec.ts`. No backend, API, migration or dependency change.
