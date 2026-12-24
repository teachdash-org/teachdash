# Proposal

## Why

When "Homework" is the current rail item and has keyboard focus, its focus ring runs through the label. The label (68px at weight 600) does not fit between the ring's two sides in the 79px rail item or in the 80px column of the 320px tab bar. Issue #1000.

## Clarifications

The engineer's decisions (2026-12-24, "По рекомендациям" to the main agent's recommended options):

- **E1.** Another ring shape for the current rail item only; no token change and no `--rail-width` change. The focus rule in `.agents/design/design-code.md` "States" is reworded; nothing else under `.agents/design/` changes. The ring clears the label in the rail and in the 320px tab bar and still clears the 3px accent bar.
- **E2.** No token, radius or shadow is changed or added (design rule C5), and there is no new dependency (C16).
- **E3.** A change to an existing test is a run decision, logged and checked by a fresh `reviewer`, unless it weakens the scenario.

Decided in the unattended run:

- **D1.** The ring goes around the current item's icon. Decided by the main agent on the engineer's delegation. Reason: the only shape measured that holds with any label, font, language and width; a small CSS-only change in one file, the easiest to undo. Rejected shapes are in design.md. **Engineer must look.**
- **D2.** The item's own outline gets `outline-color: transparent`, not `outline: none` (precedent `Page.module.css`), so forced-colors mode still draws it. Decided by the main agent on the engineer's delegation. **Engineer must look.**
- **D3.** It applies to every current item in both layouts: the role links, Profile and "More". Decided by the main agent on the engineer's delegation. Reason: one rule, the same look everywhere. Routine.
- **D4.** The icon ring has square corners. Decided by the main agent on the engineer's delegation. Reason: as every other rail ring; no radius change (E2). Routine.
- **D5.** `web-client` R36 is MODIFIED in scenario S25 only: the GIVEN also covers the student's current Homework link at 1280 and 320 CSS px, both THEN lines stay, and a THEN says the ring does not touch or cross the item's label. No new scenario; R30 and R48-S7 keep their text. Decided by the main agent on the engineer's delegation. Reason: states the behaviour of the issue where the marker gap is already stated. Routine.
- **D6.** The existing tests of web-client R36-S25 (`frontend/e2e/rail.spec.ts`) and of the "More" half of R48-S7 (`frontend/e2e/railMore.spec.ts`) read the item's outline offset and change to the geometry of the icon ring. Neither gets weaker. A fresh `reviewer` checks the test diff in the code phase. Decided by the main agent on the engineer's delegation. Reason: the measured ring moves to another box. **Engineer must look** (changed existing tests).
- **D7.** `design-code.md` line 197 is reworded: the rail and tab bar part, and the menu part's "(as the current tab bar item's)", which becomes false. Decided by the main agent on the engineer's delegation. Reason: a changed behaviour updates the design source in the same PR. Routine.
- **D8.** The current tab bar item gets `padding-block: var(--space-inline)`, at rest too, so focus moves nothing; a one-line item does not move. Decided by the main agent on the engineer's delegation. Reason: keeps the ring off the bar when the label takes two lines. **Engineer must look.**
- **D9.** Code phase: the geometry of the icon ring is read by one helper, `iconRing` in `frontend/e2e/layout.ts`, and both changed tests also assert that the current icon has no ring before focus (reviewer finding F1). Decided by the main agent on the engineer's delegation. Reason: two specs need the same measure; the resting assert proves that the ring marks focus. Routine.

## Research

One angle, `frontend-researcher`: ring shapes that clear both the accent bar and the label without a token change, with measurements in Chromium and WebKit. Conclusion: in the rail the label starts 5.44px from the edge, and the bar (3px) and the ring (2px) leave 0.44px for both gaps, so no full-height ring fits. A ring around the icon clears the label by 2px and the bar by 22.5px (rail) and 4.7px (tab bar) in every language, font and width measured. Firefox, real Safari and the running app were not measured.

## What Changes

- The keyboard focus ring of the current rail or tab bar item is drawn around the item's icon; the item's own outline is transparent. Same width and colour as the global ring. CSS only.
- The current tab bar item gets a larger block padding (D8): focus moves nothing and a one-line item does not move; with a two-line current label the bar is slightly taller.
- The focus rule of `design-code.md` "States" is reworded to match.
- `web-client` R36-S25 gains the student's Homework link and the label condition; two existing e2e tests follow the new ring box.

## Out of scope

- "Homework" overflowing its item at text-only 200%.
- The current item's accent bar not being visible in forced-colors mode.
- Rings of items that are not current, the menu item's ring, any token or `--rail-width`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-client`: R36 (scenario S25).

## Impact

`frontend/src/ui/Rail.module.css`, `.agents/design/design-code.md`, `frontend/e2e/rail.spec.ts`, `frontend/e2e/railMore.spec.ts`, `frontend/e2e/layout.ts` (the `iconRing` helper both specs use). No API, dependency, i18n, markup, backend or migration change.
