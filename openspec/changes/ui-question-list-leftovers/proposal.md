# Proposal

## Clarifications

Decided by the owner on 2026-12-24 (issue #919):

1. Hint width: a new token `--hint-width`, start about `60ch`; the final value is measured in the browser so that a line holds at most 80 characters. It goes into `design-code.md`, "Tokens/Layout". No other token is added, changed or deleted. The measuring scope (every `RowList` editor, `en` and `ru`, 1280 px) comes from the main agent's brief, not from the owner.
2. Remove the `offsetHeight` layout read of the true-false View, its comment, and the `view` ref if unused. If WebKit shows it is needed, keep it with the evidence and log it under "Engineer must look".

Decided by the main agent on the engineer's delegation (unattended):

- D3. The value is `56ch`: the largest tested value that never passed 80 characters. `ch` is kept. Columns under about 455 px cannot change.
- D4. The line limit goes into `web-item-numeric/R1-S3` as one new AND; its browser test only gains assertions.
- D5. `web-client/R24-S1` counts 97 names; `R24-S2` gains the value.
- D6. True-false: remove the effect, the comment, the ref and the import; no new scenario. The guard is `web-item-true-false/R5-S10` on `phone-safari`; R5-S4, R5-S7 and R5-S10 run there locally and in the Linux Playwright image, repeated. A failure caused by the removal keeps the read, logged under "Engineer must look".
- Accepted costs: at 1280 px the `ru` sort hint goes from 1 line to 2 and the `en` numeric hint from 3 to 4.

## Why

The hint above the rows of an item editor runs to about 91 characters a line, over the design limit of 80. The true-false View still holds a layout read that the answer frame now does itself.

## What Changes

- New token `--hint-width` (`56ch`), the largest width of the hint above the rows in the six editors that share the row list (reorder, test, sort, true-false, numeric, labelled pictures). Columns narrower than that do not change.
- The redundant layout read of the true-false View is removed; no behaviour changes.

## Research

No angle was agreed with the engineer (unattended). One `frontend-researcher` angle: `56ch` (about 458 px) keeps every measured line at 80 characters or fewer in Chromium and WebKit, `en` and `ru`; `57ch` reaches 82 and `60ch` 86. The layout read is redundant in code.

## Out of scope

Field hints and other texts, hint copy, any other token, firefox and real Linux or Windows fonts. The matching editor's hint and the reorder mode hint stay uncapped; they are follow-up issue #1014.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-client`: R24, the token list and the value of `--hint-width`.
- `web-item-numeric`: R1-S3, the line limit of the group hint.

## Impact

Frontend only: `tokens.css`, `tokens.test.ts`, `RowList.module.css`, `items/true-false/entry.tsx`, `e2e/itemNumeric.spec.ts`; `.agents/design/design-code.md`. No API, database or dependency change; no Flyway migration.
