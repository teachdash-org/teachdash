# Tasks

No e2e run, local or on GitHub. E2e specs are written and read once more before the code gate.

## 1. Reproduce and "before" shots (frontend, before any code change)

- [x] 1.1 Reproduce point 4 in the running app at 1280x800: Tab into an empty multi-line field partly under the footer and measure the field's bottom against the footer's top (or take the "before" shot 5). Verify: the numbers or the shot are in the report. If it does not happen: skip group 3 and task 4.4, say so, and take `R8-S41` out of the delta, proposal and design by a spec correction that the main agent approves again.
- [x] 1.2 Take the "before" shots of the shot list (1, 3, 4, 5). Verify: the files exist locally.

## 2. Head and footer edges (frontend)

- [x] 2.1 `EditorPane.module.css` and `EditorPane.tsx`: the 64rem shift of `.head` and `.identity`, `buttonStyles.startEdge` on `.moves`, and the two comments that omit the badge line (above `EditorHead` and above `.moves`). Verify: `scripts/frontend-files` format and Vitest on `EditorPane.test.tsx`; the pixels by the shots (`R3-S2`, `R3-S3`; CSS only, no class-name test).
- [x] 2.2 `EditorFooter.module.css`: the inset `::before` divider from 64rem. `ItemSettingsForm.module.css`: delete the 64rem block and its comment. Verify: the shots and `R8-S32` in e2e.

## 3. Focused field from 64rem (frontend)

- [x] 3.1 `EditorPane.tsx`: enable `useKeepFieldClear` at every width, handlers on `.formColumn` from 64rem; update the comment above `.pane`. Vitest in `EditorPane.test.tsx`, titles starting "[web-content-items/R8-S41]", each proven able to fail and the break named in the report:
  - from 64rem, focus on the textarea and on the hint field calls `scrollIntoView({block: 'nearest'})` (break: restore the `phone` gate);
  - with a `gap-fill` item, focus on the input "Gap 1" in "How students see it" does not call it (break: put the handlers on the `section` at all widths);
  - a pointer press followed by focus does not call it (break: leave `onPointerDown` off from 64rem).
  Verify: these pass, and the `R10-S9` test loses only its "the pane from 64rem leaves the page alone" half.

## 4. E2e specs (frontend)

- [ ] 4.1 `items.spec.ts` `R3-S2` and `R3-S27`: the label of "Up" (not its box) starts at the icon's left edge; in the run with the tree hidden the icon is on the column's left edge; update the test titles. Verify: read once.
- [ ] 4.2 `itemsPhone.spec.ts` `R3-S3`: the box of "Up" starts 8 px before the column; the badge line stands between the position line and the buttons. Verify: read once.
- [ ] 4.3 `R8-S32`: in `items.spec.ts` read the divider from the footer's `::before` (width, colour, ends equal to the form column's) and check the settings divider has the same ends and the surface reaches past them; in `itemsPhone.spec.ts` check the divider spans the footer. Verify: read once.
- [ ] 4.4 `items.spec.ts` (desktop): add `R8-S41`, with no banner, a field that is partly under the footer first (the second "Words, one per line" of a Sorting draft, or a theory textarea with 19 rows; the default theory textarea is never covered) ends at or above the footer's top after focus by keyboard; the test asserts the covered start too. Verify: read once.
- [ ] 4.5 Read the other desktop editor specs for positions measured right after `fill()`, `focus()`, or a `click()` on a field's label or on a button that moves focus to a field (Add or Remove of a row), and fix those the new scroll moves. Verify: the specs read are listed in the report.

## Workflow follow-up

- "After" shots of the shot list and the visual review.
- `scripts/full-build` (scenario coverage included), then the code review gate.
- "Decisions to check": the changed THENs of `R3-S2`, `R3-S3`, `R8-S32` and the two `design-code.md` texts of design.md.
- Archive in the same PR, then mark the PR ready for the final code owner review.
