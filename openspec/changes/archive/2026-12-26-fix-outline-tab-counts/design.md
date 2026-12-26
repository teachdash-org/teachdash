# Design

## Context

See proposal.md - Why. The head order from "Rename" is "Preview", "Select", "Import from a file", "Start live lesson", then the first skip link; the three tests still stop one control short.

## Goals / Non-Goals

**Goals:** the three tests match the specified Tab order.

**Non-Goals:** any change to assertions, scenario texts or product code.

## Decisions

- Change only the press counts (Clarifications 2). Rejected: an added assertion that "Start live lesson" is focused before the last press, as it changes what the tests check.
- Proof with a temporary `frontend/e2e/zshots.spec.ts` (the temporary-script method of `.agents/zshots.md`), run with `--project=desktop-chromium` on the local stack only, about a minute, then deleted. It copies the tests' own mock helpers from `items.spec.ts` (`openParts`, `openConflicting`, `openMovable` and what they need). It runs no test of the e2e suite. It records the names of the Tab stops from "Rename" on, in four states:

| State | Tests |
|---|---|
| an item selected | S2, S6 |
| no item selected | S6 |
| the item gone, its row still listed | S7, first block |
| the item gone, its row not listed | S7, second block |

For each state the record names the stop reached with the old count and with the new one: presses 4 and 5 for the first skip link, 15 and 16 for "Add part". Expected: press 4 lands on "Start live lesson" and press 5 on the first skip link; with an item selected, "Add part" is press 16. With no item selected there is no skip link: "Add part" is reached within 16 presses, and the record names the press.

## Risks / Trade-offs

- [The changed tests first run on `main`] → the recorded Tab stops before the merge, lint, format and types of the file, and the next `main` run after it.
