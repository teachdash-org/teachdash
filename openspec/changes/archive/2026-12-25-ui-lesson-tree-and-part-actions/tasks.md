# Tasks

Frontend-only change: no "Failing tests" section and no test review task. Each group lands its own Vitest or Playwright tests, one per scenario, with "[web-content-structure/R<n>-S<m>]" at the start of the title; tests and code are reviewed together at the code gate. A changed test keeps or raises what it checks.

Run rules for every task that runs tests: every Vitest run sets `VITEST_MAX_WORKERS=4`; a full Vitest run goes through `lockf -k /tmp/teachdash-unit.lock`; the full 3-project Playwright run goes through `lockf -k /tmp/teachdash-e2e.lock`, in the background; targeted Playwright runs take no lock, use `--project=desktop-chromium --workers=2` and add `--grep-invert zshots` while the temporary zshots spec exists. Never rebase and never force-push.

`web-content-structure` is a frontend capability already. Until slice 3 is done, `scripts/check-scenario-coverage.sh` may report only the R9-S45 to S50 and R27 IDs as missing.

## 1. Hidden actions keep their space (design.md decisions 1, 3, 4)

- [x] 1.1 `ui/PartOutline` and its CSS: both lines always rendered when given, `aria-hidden` and `visibility: hidden` when not revealed; `LessonPage` passes no actions in Select mode.
- [x] 1.2 First, on the current code, check on a phone viewport whether Tab out of the last picker entry holds the next control by the focus measurement (compare with the measurement removed). Then `ui/useRevealedParts` and `LessonPage`: remove the focus-change measurement (if that check finds it holding, keep it below 64rem, with F in the effect's key there); keep `holdPosition(row)` on choosing a row and the measurement in `markAction` (D12), the effect keyed on the selected item id and the action part. Report the result of the check. Result: it does not hold it (no `window.scrollBy` call on Tab out, in Chromium and WebKit phone viewports), so it is removed at every width and F is not in the key (D15).
- [x] 1.3 Vitest. `useRevealedParts.test.tsx` R9-S17 changes: its title and "no gap" assertion (`children` count 2) become "both lines are there, marked hidden, and no role query finds their buttons". The other tests of that file and the R9-S17 to S23, S39, R15-S6 and R17-S1 tests of `LessonPage.test.tsx` pass with their assertions unchanged; `LessonPage.test.tsx` R9-S17 gains "the hidden buttons exist". A test that walks focusable elements in jsdom is not used to prove hidden-ness. `PartDialogs.test.tsx`: its `headButton` helper returns null for a button of a hidden head (D16); R9-S34 to S36 check the same. A new unit test pins D12 (no scenario of its own, no ID in its title): with the button rectangle mocked, `markAction` with a new part while a head button has focus scrolls the window by the button's shift.
- [x] 1.4 Playwright `e2e/items.spec.ts`, changed because lines no longer come and go: R9-S17 (the "less than 20px gap" becomes "same head height and row top as revealed, no role, not reached by Tab, a press there does nothing"); R9-S27 and S30, S31, S32, S37 (also every head and row steady and `window.scrollY` unchanged); R9-S38 (the shortfall assertions become "no row or head moves and the scroll does not change" at both ends). R9-S16, S18, S22, S23, S29, S33 stay.
- [x] 1.5 Playwright, new or extended: R9-S21 (equal head places; Tab and tap reach the buttons), R9-S45 (`en` and `ru`, 1280 and 1024), R9-S49 (the untouched "Gap fill" draft, mid-page and both ends), R9-S50 (touch at 1280 and 1024, keyboard).
- [x] 1.6 Run lint, format check, the full unit tests under the unit lock, build and targeted Playwright of `items.spec.ts`, `parts.spec.ts`, `itemDraft.spec.ts` and `russianFit.spec.ts`.

## 2. The press state (design.md decision 2)

- [x] 2.1 `ui/useRevealedParts`: the one press state with its start, held parts, ends, F worked out at the end (D8) and unmount cleanup.
- [x] 2.2 Changed unit tests in `useRevealedParts.test.tsx`: every `pointerDown` passes `isPrimary: true` and `button: 0` (jsdom's default is not a primary press); R9-S40 releases its press by a click, the harness "Rename" marking the part as the page does, and then asserts the head is held as the last action; R9-S41 releases too, and its ignored-press run where the button takes focus now expects the pressed head to stay (`p1 p2`) until focus leaves (D8), the Safari run still `p1`.
- [x] 2.3 New unit tests: R9-S40 with a loading part (its items arrive between the press and the release of "Delete": the head stays and the click lands); R9-S47 (ignored press: focused action button keeps its head; button with no focus does not); R9-S48 with one test each for `pointercancel`, `contextmenu`, a right and a middle button, a `pointerup` with no click (fake timers, 500 ms) and unmount (all `window` listeners removed, no state update after). Each R9-S48 test names the heads shown: none where focus left the second part's row, the second part's alone where it stayed.
- [x] 2.4 Playwright: R9-S28 (`items.spec.ts`, plus the held focus-only head run); R9-S40 and S41 (`parts.spec.ts`, plus heads, rows and scroll unmoved; S40 also the loading run, the items request held and released while the mouse button is down); new R9-S46, S47 (position request held; the WebKit branch follows whether the click focused the button) and S48 (right, middle, release outside the row; no head is shown in Chromium after each run) in `parts.spec.ts`.
- [x] 2.5 Run lint, format check, the full unit tests under the unit lock, build and targeted Playwright of `parts.spec.ts` and `items.spec.ts`.

## 3. The lesson tree (web-content-structure R27, design.md decision 5)

- [x] 3.1 `ui/LessonTree.module.css`: the name and count as one row, the link's padding, the current block's padding, row hover and the focus ring. Done in CSS alone: the name-and-count wrapper, the link's `::after` and the class replacing `.counts + .parts` are not needed: the wrapper changes the lesson's markup, which the R9-S8 and R21 unit tests (to stay unchanged) assert; the lesson is a grid instead and the link spans the name's and the count's rows (subgrid), so `ui/LessonTree.tsx` is unchanged (D13).
- [x] 3.2 Playwright `e2e/lessonTree.spec.ts`: R27-S1 to S11, each geometry test in `en` and `ru`, in the pane (1280) and the drawer (1024), with coarse-pointer runs for S3 and S11 and forced colours for S8. S4's "parts are loading" run is not needed: the app never shows the current lesson's parts as loading (the lessons and its parts arrive together); the loading note is the element and CSS of the "no parts" note, which is run (D14).
- [x] 3.3 Run lint, format check, the full unit tests under the unit lock (R21 and R9-S8 tree tests unchanged), build, targeted Playwright of `lessonTree.spec.ts`, `parts.spec.ts` and every spec that names the tree, and `scripts/check-scenario-coverage.sh --strict`.

## 4. After the last slice

- [x] 4.1 Merge `origin/main` into the branch only if `git merge-tree` shows a conflict (on 2026-12-25 against 5e696286e there is none): then with a plain merge commit, before the full test run, the final shots and the PR-level reviews, and verify lint and build pass. After the reviews start, main is merged only when the engineer asks.
- [x] 4.2 The full 3-project Playwright suite runs on Linux by `gh workflow run ci.yml --ref ui-lesson-tree-and-part-actions` on the pushed head, together with the PR-level reviews (the owner's rule for this run). The full Vitest suite ran locally after section 3 (5890 passed) and runs in CI. All green, or each failure explained as not from this change. Result: run 51711948239 on 7f703c19d, all jobs green, 4403 e2e tests passed, 0 failed. The first run (51706791372 on bfbbbcba9) failed R9-S47 on phone-safari and R9-S45 (`ru`, 1024) on desktop-chromium, both tests of this change that assumed macOS; both were fixed in the tests.
- [x] 4.3 Final shots of design.md "Shot list" from a temporary zshots spec; verify the files exist and the spec is not committed.
- [x] 4.4 Put the "Live check" block in the PR from design.md "Live-check items" (`scripts/flow/pr-block live-check <file>`); verify the PR description holds it.
- [x] 4.5 Put the "Decisions to check" block in the PR (`scripts/flow/pr-block decisions <file>`): D1 with option A as the alternative the engineer may choose (design.md "Rejected options"); D5 to D9 and D12 in one line each; D11 with the text of design.md "Text for design-code.md". Verify the PR description holds it.

## Workflow follow-up

- Run the PR-level reviews.
- Run the code review gate (`code-gate-reviewer` and `visual-reviewer` together).
- Archive the change in the same PR after code approval (MODIFIED `web-content-structure` R9, ADDED R27) and verify that every scenario ID has a test.
- Mark the PR ready for the final code owner review.
