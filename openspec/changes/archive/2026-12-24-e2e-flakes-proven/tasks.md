# Tasks: e2e-flakes-proven

Tooling change (`skip_specs: true`): no "Failing tests" section and no test review. Each task says
how it is proven; the numbers go into the PR block "Proofs".

## 1. Baseline

- [x] 1.1 Before any edit, run the forced orders of design.md on the old helpers, phone-safari:
      publicFrame held order at 1280x400 and 360x400; parts with the unmodified click. Proof: the
      wrong offsets with the expected ones, and the parts error.

## 2. Edits (`frontend/e2e/`)

- [x] 2.1 `publicFrame.spec.ts`: `titleOffset` reads both rects in one `evaluate`. Proof: the held
      order of 1.1 against the edited helper passes at both sizes; in the diff the box check remains
      as a non-zero width and height of title and band, and no other assertion changes.
- [x] 2.2 `parts.spec.ts`: `realLesson` waits for one "Add item" button per part title. Proof: the
      order of 1.1 against the edited helper passes; no assertion removed or changed in the diff.

## 3. Checks

- [x] 3.1 Targeted e2e of both spec files on desktop-chromium, phone-chrome and phone-safari.
      Proof: counts per project.
- [x] 3.2 `npm run lint`, type check (`npm run build`), `scripts/check-scenario-coverage.sh`.
      Proof: results.
- [x] 3.3 The temporary files and lines are not committed. Proof: `git status` and
      `git diff origin/main --stat` (of the code, only the two spec files).

## 4. PR and issue

- [x] 4.1 PR blocks "Proofs" (the forced orders, the numbers, each result, and that a forced order
      does not rule out another cause of the CI failures) and "Decisions to check". Proof: the
      blocks in the PR.
- [x] 4.2 Comment on #817 with `scripts/flow/issue-comment`: what is fixed, what is not
      (`joinFrame` R43-S8: same helper, the held order did not fail, not changed), the
      results of the D and E diagnostic runs (or that none was made). The issue stays open.
      Proof: the comment link.

## Workflow follow-up

- [x] Code review gate
- [x] Archive the change in the same PR
- Mark the PR ready for the final code owner review
