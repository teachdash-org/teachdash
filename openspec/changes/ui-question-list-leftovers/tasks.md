# Tasks

Frontend only: no failing-tests pass and no tests gate. One slice.

## 1. Token

- [x] 1.1 Add `--hint-width: 56ch` after `--answer-width` in `frontend/src/styles/tokens.css`; add its row (design.md, "Components and tokens") after `--answer-width` in `.agents/design/design-code.md`, "Tokens/Layout"; in `frontend/src/styles/tokens.test.ts` add it to the list in the same place and count 97 (`web-client/R24-S1`, `R24-S2`). Verify: `npm --prefix frontend run test -- tokens` passes.

## 2. Hint width

- [x] 2.1 Add `max-inline-size: var(--hint-width);` to `.hint` in `frontend/src/items/rowList/RowList.module.css`, and to the `[web-item-numeric/R1-S3]` test in `frontend/e2e/itemNumeric.spec.ts` add assertions only: in every run no rendered line of the group hint holds more than 80 characters, and in the 360 px runs the hint is as wide as its column. Verify: on a stack built from the current code (`docker compose up --build --wait`), `npm --prefix frontend run test:e2e -- itemNumeric -g "R1-S3" --project=desktop-chromium --project=phone-chrome` passes; with the `max-inline-size` line removed and the stack rebuilt, the 1280 px `en` run fails on the line length; the line is then restored.

## 3. True-false layout read

- [x] 3.1 In `frontend/src/items/true-false/entry.tsx` remove the layout effect, its comment, the `view` ref, `ref={view}` and the `useLayoutEffect` import. Verify: with the stack rebuilt, `npm --prefix frontend run test:e2e -- itemTrueFalseAnswer -g "R5-S(4|7|10)\]" --project=phone-safari --repeat-each 5` passes.
- [x] 3.2 Run the same tests with the same repeat against the same stack in the Linux image `mcr.microsoft.com/playwright:v<version of @playwright/test in frontend/package.json>-noble`, in a container with its own name that the agent starts and stops itself (the baseURL stays `http://localhost:<web port>`, so inside the container that port is forwarded to the host; no config file is changed). Verify: they pass; the command and result are recorded in the PR. If a run fails because of the removal, restore the read and record the evidence under "Engineer must look" (design.md, fallback).

## 4. Checks, shots and live check

- [x] 4.1 Run `npm --prefix frontend run lint`, `format:check`, `test`, `build` and `scripts/check-scenario-coverage.sh --strict`. Verify: all pass.
- [ ] 4.2 The `test-runner` role runs the full suite on all 3 projects (`npm --prefix frontend run test:e2e -- --project=desktop-chromium --project=phone-chrome --project=phone-safari --grep-invert zshots`). Verify: no failure caused by this change.
- [x] 4.3 Take the shots of design.md "Shot list" by `.agents/zshots.md` (the "before" crop from the code without the cap). Verify: the images exist and match design.md.
- [ ] 4.4 Put design.md "Live-check items" into the PR's live-check block. Verify: every item is there.

## Workflow follow-up

- Code review gate with `code-gate-reviewer` and `visual-reviewer`.
- Archive in the same PR after confirming every scenario ID has a matching test.
- Mark the PR ready for the final code owner review.
