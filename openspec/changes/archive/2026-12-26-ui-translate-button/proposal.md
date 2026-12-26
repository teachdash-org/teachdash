# Proposal

## Why

The floating "Translate" button stands under the selected words and covers the text the reader is about to read (issue #1240). Escape and close leave it there, in a line with a form field it has almost no gap to the field, and Tab from a formula in the marked text does not reach it.

## Clarifications

"(issue)" marks what stands in issue #1240 and is not reopened. Unless a heading says otherwise, the answers are decided by the main agent on the engineer's delegation.

### Decisions

- D1 (issue) From 64rem the button is above the whole selection; below its end only when there is no room above.
- D2 (issue) Below 64rem it is docked above the tab bar, and above the homework bar when that is on screen, at the inline end. When the selection is under the dock, it stands above the selection. Never over the tab bar.
- D3 The dock is above the highest of ALL shown bottom bars (`data-bottom-bar`), so also the follow bar and the live session banner. Reason: the same attribute and the same problem.
- D4 "Under the dock" means that the selection's bounds, with the gap, meet the box of the docked button (hint included). With no room above the selection either, the button stays docked: a stable, reachable place.
- D5 From 64rem with no room above and none below (above the bars), it stays inside the window, as today. The inline position stays as today: the button ends where the selection ends.
- D6 (issue) The popover keeps its placement relative to the button from 64rem; the phone sheet is unchanged.
- D7 (issue) Gap: in a line with a form field the bounds include the fields of that line that overlap the selection vertically; the 12 px gap is measured from these bounds. Only the vertical edges count for the place.
- D8 (issue) Escape and close: panel and button go, the same selection does not bring the button back, focus goes to the item with `focusItem`. Tab out (R4-S5) and a press outside (R4-S6) stay.
- D9 (issue) Tab is also handled from a focused element with `tabindex="-1"` inside the marked text. A link or a field stays native (R4-S12).
- D10 No token, radius or shadow is added, deleted or changed; no new dependency. A needed `design-code.md` edit goes as text to the PR block "Decisions to check".
- D11 "Before" shots: the `frontend-researcher` is read-only, so the `frontend-implementer` takes them before its first production-code change.

### Decisions after research (main agent, on the engineer's delegation)

- D12 (Q1) The popover keeps today's rule: below the words, above the button only when there is no room below. Reason: it grows downward while the answer loads and does not jump; D6 says "keeps".
- D13 (Q2) Below 64rem a bottom bar counts for the dock only while the docked box fits above it; otherwise the next bar or the tab bar counts. Reason: on a homework page the bar rides up at the end of the page, and the button must not float to the window top with it.
- D14 (Q3) The docked box is aligned to the inline end, also when the hint wraps. Reason: D2; else the button would land at the inline start.
- D15 (Q4) The dock stands `--space-group` (12 px) above the highest bar or the tab bar, with the existing 8 px window inset (`--space-inline`) at the inline end. Reason: the focus ring stays clear of the bar.
- D16 (Q5) Words scrolled out of the window: the button is hidden, as today. Reason: no translation of words the reader cannot see; no code.
- D17 (Q6) A field is `input, select, textarea, button` of the mark's parent, without anything inside `[data-translate-ui]`. Reason: the word-box gap is a `button`; our own button stands in the same paragraph.
- D18 (Q7) No new aria and no announcement; focus goes to the item as today (R4-S7). What a screen reader says there goes under "Not checked".
- D19 (O1) On Escape or close `dismissed` is set only while the document selection still reads as that capture. Reason: after a collapsed selection a later double click on the same word must offer the button again. This needs a scenario of its own.
- D20 (O2) A pinch zoom may hide the docked button: accepted, a live-check item.
- D21 The points "Decided by sources" of the report are confirmed.
- D22 The button gets its own placement; the popover's placement function and preference do not change. Accepted for "Engineer must look": from 64rem the button can cover a gap or a radio of the line above; it follows from D1.
- D23 The phone's native selection menu over a button that stands above the selection: a live-check item.
- D24 The Vitest test of `web-live-lesson/R4-S21` and the homework-bar flip test (R1-S22) must fail when the bar is taken away after the change (today's geometry would pass with no bar). A task of its own, with the proof named in the report. No delta for `web-live-lesson`.

### Decisions by the orchestrator (delegated run, easiest to undo)

- D25 The bounds grown by the fields (D7) feed the popover too: they are the selection's bounds, read in `translateAnchor.ts` before either placement. This is compatible with D22: the popover's rule stays, only its input is right in a field line. Reason: below a gap line the popover would touch the field.
- D26 (research risk R4) The shown button is placed again when a bottom bar appears, goes or changes its height, without a scroll. Reason: otherwise a live banner that appears lies under the docked button and its "Join" cannot be pressed, against D3. Means: every bar change already rewrites `scroll-padding-bottom` on the root element (`reserveBottomBars`), so one `MutationObserver` on the root's `style` attribute is enough. It must not loop (placing the button does not write to the root). Needs a scenario and a Vitest test.
- D27 (research risk R5) The 12 px are measured from the bounds of the letters and fields. The painted highlight may be a little higher, so the visible gap can be about 8 px: accepted; the shot of the gap line shows it.
- D28 From 64rem the button above the words is still kept clear of the bars and inside the window, also when the words themselves are behind a bar (as today).
- D29 Escape and close remove the button for the whole panel, also in the run where the browser selection collapsed at the press (third run of R4-S4). "Stays while it has focus" is then shown with Tab out.
- D30 No separate tests gate (frontend). Tasks: (1) "before" shots; (2) placement with its tests; (3) Escape, close and Tab with their tests; (4) e2e spec updates, final shots, live-check report. Each new or changed Vitest test is proven able to fail. The implementer checks that the tests of R2-S10 and R3-S7 do not reuse the button on the same words after close.
- D31 The existing tests listed in the research report under "Tests" change with their scenarios: a THEN replaced as the issue decides, not weakened. They are listed in "Decisions to check".
- D32 Spec: `web-translate` only, R1 and R4 MODIFIED, nothing ADDED. No scenario is removed; new scenario ids continue after the last `S<n>` of the requirement on `main` (R1-S27 and R4-S12, to be checked). Each requirement text stays under 500 characters.

### Decisions after critic round 1 (`frontend-spec-critic-1.md`)

Main agent, on the engineer's delegation:

- D33 (F1-F9) Fix as the report says, with every "Fix touches" and "Same class elsewhere". For F7 the design gets a crop, not a `no shot:` line. D25 and D26 are accepted.
- D34 (F10) Low. If the watcher of D26 covers the open popover with no extra code, let it, and the design says so; otherwise it is one line under "Not filed".

Orchestrator, read from the code (delegated run):

- D35 (F10) It does cover it: the button and the popover from 64rem share `watchSelectionPosition` in `translateAnchor.ts`, so the observer goes there, once, for both. The design says so and R1-S29 gets one line: the open popover from 64rem is placed again too. Its placement rule does not change (D12). F10 is so fixed in this change and nothing goes under "Not filed" for it.
- D36 (F5) Besides the words "to the button or item" in R4, R4-S5 gets one line: Tab out while the button is gone (the item was read again) puts focus on the item. This is today's behaviour; it gets a Vitest case.

### Decisions of the code phase (orchestrator, delegated run)

- D37 A bar change that keeps the sum of the bar heights exactly the same does not place the button again until a scroll or resize. Accepted, no code: a bar that replaces another writes the root's style twice in between (each bar's cleanup and mount), so the button is placed again; only two shown bars that resize against each other by the same amount in one frame stay unnoticed, and no pair of bars does that.
- D38 (code gate round 1) F1-F5 are fixed in the change: tests, one CSS comment and the live-check text; the production code does not change. The e2e test of R4-S4 sets the same words again just before Escape and close, because WebKit may drop the selection when the panel takes focus (nobody measured it); both outcomes are right by R4-S4 and R4-S13.

### Research angles

One angle, a `frontend-researcher` pass on the open points of the clarify step (what the button covers, small windows and the keyboard, what a field is, every path that returns focus, `tabindex="-1"` in marked text, the dock on a phone, existing tests). Conclusion: D1-D11 are buildable with no new token, component, copy or i18n key; the button needs its own "above first / docked" placement while the popover keeps today's; Escape and close alone change the focus path; Tab needs one more condition. The open design questions it raised are decided in D12-D23.

## What Changes

- From 64rem the button stands above the whole selection, and below its end only when there is no room above. A button above the words stays clear of the bottom bars and inside the window.
- Below 64rem the button is docked at the inline end above the tab bar and the highest shown bottom bar; words under the dock move it above the selection.
- The shown button, and the open popover from 64rem, are placed again when a bottom bar appears, goes or changes its height.
- In a line with a form field the gap is measured from the fields too, for the button and the popover.
- Escape and close remove the panel and the button and put focus on the item. The same selection does not bring the button back.
- Tab from a formula of the marked text reaches the button.
- The popover keeps its placement rule; the phone sheet, copy, tokens and the API are unchanged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-translate`: R1 (where the button stands) and R4 (focus after Escape and close, Tab from a formula, bars on a phone).

## Out of scope

- The popover's placement rule and the phone sheet.
- New or changed copy, tokens, radii, shadows, dependencies or ARIA attributes and announcements.
- Handling of pinch zoom (`visualViewport`) (D20).
- The backend and the translate endpoint.
- `web-live-lesson`: R4-S21 stays true as written; only its test changes (D24).

## Impact

- `frontend/src/ui/`: `translatePlacement.ts`, `translateAnchor.ts`, `TranslateButton.tsx` and its CSS module, `TranslatePanel.tsx`, `TranslateControl.tsx`, `useTranslateSelection.ts`, with their Vitest files.
- `frontend/e2e/translate.spec.ts`.
- No API, database, dependency or deployment change.
