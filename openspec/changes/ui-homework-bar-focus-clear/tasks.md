# Tasks

## 1. Frontend: keep every focused homework control clear

- [x] 1.1 Add to `frontend/src/ui/HomeworkLayout.test.tsx` (mock `Element.prototype.scrollIntoView` as the file does), with no scenario ID in the titles: (a) called for a key-focused button, link, `summary` and a button in the `panel` prop; (b) guards: not called after `pointerDown`; not called for `pointerDown`, `click`, then `button.focus()`, while after a following key press a focus does call; not called for an element with `tabindex="-1"`, or for a button inside a wrapper whose `position: sticky` is set through the DOM after render (the design check forbids a JSX `style`; jsdom loads no CSS modules, so the real bar cannot prove the skip here; the e2e test does). Verify the tests of (a) fail before 1.2; record the failing run in the PR. After 1.2, prove that each guard case of (b) can fail: break its guard, see the test fail, restore.
- [x] 1.2 Implement design decisions 1-5 and 7 in `frontend/src/ui/keepFieldClear.ts` and `HomeworkLayout.tsx`; `EditorPane.tsx` is not edited. Verify `HomeworkLayout.test.tsx` and `EditorPane.test.tsx` pass (the latter keeps proving web-content-items R10-S9, a button included).
- [x] 1.3 Add `scroll-margin-block: var(--space-adjacent)` to `.main :where(a[href], button, input, select, textarea, summary, audio[controls], video, iframe, [tabindex]:not([tabindex='-1']))` in `frontend/src/ui/HomeworkLayout.module.css` (design decision 6). Verify by reading the selector against the hook's list (decision 2), and that `scripts/frontend-files` passes on the changed files.
- [x] 1.4 Read the `[web-homework/R16-S4]` test in `frontend/e2e/studentHomeworkDo.spec.ts` against the new behaviour; do not change, weaken or run it. Verify `git diff main -- frontend/e2e` is empty.

## 2. Integration

- [ ] 2.1 Run `scripts/full-build`; verify it is green, scenario coverage included.

## Workflow follow-up

- Code gate review by `code-gate-reviewer`. No `visual-reviewer`: no screenshots, nothing looks different.
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review; the PR has `Closes #1132`.
- web-homework/R16-S4 on phone-safari is proven by the next run of main after the merge.
