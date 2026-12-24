# Tasks

Frontend-only change: no "Failing tests" section and no test review task. One slice, then verification.

## 1. Focus ring of the current rail item

- [ ] 1.1 Before editing the CSS, take the "before" crop of shot 2 (design.md "UI design", "Shot list") in `frontend/screenshots/rail-focus-ring-label/before/` by `.agents/zshots.md`.
- [ ] 1.2 Replace the `.item[aria-current='page']:focus-visible` rule in `frontend/src/ui/Rail.module.css` with the two focus blocks of design.md "Decisions" and add its `.tabBar > .item[aria-current='page']` padding block.
- [ ] 1.3 Reword the focus bullet of `.agents/design/design-code.md` "States" as design.md "Decisions" says; change nothing else under `.agents/design/`.
- [ ] 1.4 Change the tests of `[web-client/R36-S25]` in `frontend/e2e/rail.spec.ts` (add the student on `/student/homework` at 1280 and 320) and the "More" half of `[web-client/R48-S7]` in `frontend/e2e/railMore.spec.ts` to the icon ring asserts of design.md "Tests": gaps strictly above 0 to the label and (Profile) the chevron, the two-line label case at 320 in S25, and the focused non-current item in S25. Keep the marker size and fill asserts.
- [ ] 1.5 Run `rail`, `railMore` and `focusRing` on `desktop-chromium` with `--workers=2` (and `--grep-invert zshots` while that temporary spec exists), and `scripts/check-scenario-coverage.sh --strict`. Done when all pass.

## 2. Verification

- [ ] 2.1 If `origin/main` moved, merge it with a plain merge commit (no rebase).
- [ ] 2.2 Run the full Vitest suite (`VITEST_MAX_WORKERS=4`, through `lockf -k /tmp/teachdash-unit.lock`) and, by the `test-runner`, the full Playwright suite on all 3 projects (through `lockf -k /tmp/teachdash-e2e.lock`). Done when both pass.
- [ ] 2.3 Take the final shots of design.md "Shot list".
- [ ] 2.4 Write the "Live check" PR block from design.md "Live-check items" with `scripts/flow/pr-block`.
- [ ] 2.5 A fresh `reviewer` checks the test diff of 1.4 against R36-S25 and R48-S7 (proposal D6).

## Workflow follow-up

- Run the PR-level reviews (`code-gate-reviewer` and `visual-reviewer`).
- Code gate.
- Archive the change in the same PR, sync the delta, verify scenario coverage and mark the PR ready for the final code owner review.
