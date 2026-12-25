# Screenshot method (zshots)

Read by the `frontend-implementer` only when it takes shots: a before set, working shots or the final set. The same method for all of them.

1. These shots are no e2e tests; no other Playwright run belongs to a change. Build the stack as in Steps item 3 of `frontend-implementer.md`, so the web port (`TEACHDASH_WEB_PORT`, default 8081) serves the code under review
   (for a before set: the branch before your first production-code change).
2. Clear from `frontend/screenshots/<change-name>/` only what the run replaces; keep its
   `before/` folder.
3. Write a temporary `frontend/e2e/zshots.spec.ts`, one test per state. Each test
   builds its own state through the `frontend/e2e/accounts.ts` helpers
   (`createTeacherAndLoginInUi`, `createTeacher`, `loginAsAdminInUi`) with a fresh,
   uniquely named account; a new teacher is the "empty" state. Never wipe the database
   and never depend on data from earlier tests or runs. You may add a helper to
   `e2e/accounts.ts` for a state the existing ones cannot build.
4. File name `<screen>-<state>.png`, taken at 1280x800 under `desktop-chromium`. Full
   screens: call `page.setViewportSize({ width: 1280, height: 800 })` before navigation (the
   `desktop-chromium` default is 1280x720), then `page.screenshot` of the viewport only, never
   `fullPage`; crops of a changed component's states use
   `locator.screenshot()`; both with `scale: 'css'` (device scale factor 1, never 2x). One
   method for all shots.
5. Run `npm --prefix frontend run test:e2e -- zshots --project=desktop-chromium`.
6. A state you cannot reach is named for what it shows (for example "error banner
   after a failed save") and listed as unreachable in the report; do not fake it.
7. Delete `frontend/e2e/zshots.spec.ts` before you commit, and also when any step
   fails, before you stop. It is never committed.
8. After a UI fix made from visual findings, retake by what the fix touched: shared CSS, a
   token or a `src/ui` component retakes every shot of the (small) agreed set; a page-local
   fix retakes only that screen's shots and crops. On a retake the report lists the retaken file names.