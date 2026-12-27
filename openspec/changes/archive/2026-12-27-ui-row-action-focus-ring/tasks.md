# Tasks

Frontend-only change: no "Failing tests" section and no test review task. The slice writes its tests first; the report names, per new test, the break and the failure. No agent runs e2e: the Playwright test is written, never run (it runs on `main` after the merge).

Every Vitest run, `scripts/check-scenario-coverage.sh` and `scripts/full-build` start through the machine lock, from the `frontend` folder (adjust the path of a script):

    python3 -c 'import fcntl,subprocess,sys; f=open("/tmp/teachdash-vitest.lock","a"); fcntl.flock(f,fcntl.LOCK_EX); sys.exit(subprocess.call(sys.argv[1:]))' npx --no-install vitest run <arguments>

Never start Vitest directly, nor through `scripts/frontend-files test` or `late`. Waiting for the lock is not a hang.

No edit under `.agents/design/`, no edit of `StudentsPage.tsx`, no locale key.

## 1. Ring and fills of a row button with a busy label (one slice, `frontend-implementer`; design.md D1-D5)

- [x] 1.1 `frontend/src/ui/Button.test.tsx`: add tests titled "[web-client/R29-S10] ...". DOM: with `variant="quiet"`, `rowAction`, an icon and a longer `busyLabel`, the face holds the icon (first, web-client/R27-S8) and the shown label and not the reserve, idle and busy, and the accessible name and the hidden label are as before; a row action without `busyLabel`, a row action of another variant with a `busyLabel`, a submit and a `reserveLabel` button have no face. CSS text: the faced button's focus outline colour is transparent, the face has the `--border-width-strong` / `--color-focus-ring` / `--focus-offset` outline, the hover (surface-sunken, surface in a data row) and pressed fills target the face for an enabled button only, the faced button paints no fill or border, and no rule gives a disabled button a fill; the face has the icon-led start inset and the gap, the `.button` transition and `transition: none` under reduced motion; the muted-icon rule and the `.quiet[aria-disabled='true'] > svg` dimming still reach the icon inside the face. Verify that they fail before any code change and name the failing assertion.
- [x] 1.2 `frontend/e2e/busyButton.spec.ts`: add a test titled "[web-client/R29-S10] ..." for `/admin` "New invite link" in `en` and `ru` with the measurements of the scenario: keyboard focus, hover (where hover exists), pressed, a press in the kept width, and busy with the request held. Existing tests and selectors stay. Verify by `scripts/frontend-files check` and the TypeScript check of the full build; it is not run.
- [x] 1.3 The code of design.md D1-D5 in `frontend/src/ui/Button.tsx` and `Button.module.css`, the face with the `.button` transition and its reduced-motion rule included. Verify that 1.1 passes and that `ui/Button.test.tsx`, `styles/cssRules.test.ts`, `pages/AdminTeachersPage.test.tsx` and `pages/StudentsPage.test.tsx` pass unchanged; a needed change of an existing test is reported, not made.
- [x] 1.4 Search `frontend/e2e` and `frontend/src` for older tests and texts that expect the ring or a fill on the whole of one of these row buttons, and report each one before changing it (proposal D8); no assertion gets weaker. Report `none` when there is none.
- [x] 1.5 Run `scripts/frontend-files check` on the changed files and verify it passes.
- [x] 1.6 Fix round after the full build (proposal D14, D15): the shown label keeps its `labels` wrapper inside the face, and the face and the ghost keep the icon's room only in an icon-led button; the unit tests of 1.1 cover both. Verify that `pages/StudentsDictionaryLink.test.tsx` passes unchanged with the files of 1.3, and take the shots of 2.1 again.

## 2. Final shots (`frontend-implementer`, by `.agents/zshots.md`, into `frontend/screenshots/ui-row-action-focus-ring/`)

- [x] 2.1 Take the shots of design.md "Shot list" and verify each file exists and the temporary zshots spec is deleted:
  - full: `/admin`, `en`, keyboard focus on "New invite link";
  - full: `/teacher/students`, `en`, keyboard focus on "Password reset link";
  - crop: the button of the first shot, "before" from `main`;
  - crop: `/admin`, focused "Reactivate" on a deactivated teacher;
  - crop: `/admin`, hovered row with the pointer on "New invite link" (the pointer stays there);
  - crop: `/admin`, busy "Creating invite link…".

## Workflow follow-up

- The orchestrator runs `scripts/full-build` once, under the lock above, with the scenario coverage check.
- Put the "Live check" block in the PR from design.md "Live-check items".
- Run the PR-level reviews and the code review gate (`code-gate-reviewer` and `visual-reviewer` together).
- Archive the change in the same PR (MODIFIED web-client R27 and R29); verify that every scenario ID has a test.
- Mark the PR ready for the final code owner review.
