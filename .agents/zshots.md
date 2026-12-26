# Screenshot method (zshots)

Read by the `frontend-implementer` only when it takes shots (a before set, working shots or the final set; the same method for all of them) or measures a layout.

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
   `fullPage`; a crop of a changed component's state is a page clip:
   `page.screenshot({ clip })` of the element's box, scrolled into view, with a margin on every
   side of at least 6 px (the focus ring's offset plus width), cut at the viewport edge;
   neighbours may show. Never `locator.screenshot()`, for dialogs and panels neither. An element
   taller than the viewport is cut there, so it gets a second crop after scrolling. Both with
   `scale: 'css'` (device scale factor 1, never 2x). One method for all shots.
5. Before each shot: move the pointer off the content (`page.mouse.move(0, 0)`), then let every
   running finite animation or transition of `document.getAnimations()` end (an endless one is not
   waited for; give the wait a limit and name in the report a shot that reached it). Press a
   state's button with `focus()` and Enter, not a click, so the focus ring shows. A shot of the
   hover itself keeps the pointer there and says so in its shot-list line.
6. Run `npm --prefix frontend run test:e2e -- zshots --project=desktop-chromium`.
7. A state you cannot reach is named for what it shows (for example "error banner
   after a failed save") and listed as unreachable in the report; do not fake it.
8. Delete `frontend/e2e/zshots.spec.ts` before you commit, and also when any step
   fails, before you stop. It is never committed.
9. After a UI fix made from visual findings, retake by what the fix touched: shared CSS, a
   token or a `src/ui` component retakes every shot of the (small) agreed set; a page-local
   fix retakes only that screen's shots and crops. On a retake the report lists the retaken file names.