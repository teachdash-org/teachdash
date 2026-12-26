# Tasks

Frontend-only change: no "Failing tests" section and no test review task. No e2e run in any task: e2e runs on `main` after the merge. The slice writes its tests first; the report names, per test, the break and the failure.

## 1. Focus after a sign-in (one slice, `frontend-implementer`; design.md D1-D3)

- [x] 1.1 `frontend/src/frame.test.tsx`: rewrite the R36-S20 test as "[web-client/R36-S20] Signing in moves focus to the new page's h1", at both widths, with the runs of the scenario but the `/join` one (1.2): a login to the cabinet; a login after a session end back to a page of the cabinet, and for a student to a signed-in not-found page; a set-password submit, by an anonymous and in another run by a signed-in person; a login after a session end back to `/profile`. Each run asserts the h1 focused while the page's data is held and after it is answered (in one more run, after it has failed), and no focus after a remount at the location and history state the sign-in left (a new `BrowserRouter` on the same history entry, the reload; the break it catches: the request kept in history state); one run is under StrictMode. Verify that it fails at the focus assertion before any code change.
- [x] 1.2 `frontend/src/frame.test.tsx`: add "[web-client/R36-S20] ..." for the `/join` return, at both widths: a student logs in from a "Sign in" link of `/join` and is back on `/join`, then opens `/admin`, is redirected to `/student`, and focus is not on its h1. It passes before the code; prove it by the break "call `focusNextTitle()` also for the `/join` return".
- [x] 1.3 The code of design.md D1-D3: `auth/AuthProvider.tsx` (`focusNextTitle`), `auth/guards.tsx` (export `withStartupFocus`), `pages/LoginPage.tsx`, `pages/SetPasswordPage.tsx`, `App.tsx` (the `*` route). Verify that 1.1 and 1.2 pass, that the other tests of `frame.test.tsx` and `pages/pages.test.tsx` pass unchanged, and that removing the wrap of `*` fails the not-found run of 1.1.
- [x] 1.4 Correct the stale comments of design.md "Files and comments" (`auth/AuthProvider.tsx`, `auth/guards.tsx`, `ui/AppFrame.tsx`). Verify by reading each against the code.
- [x] 1.5 Search `frontend/e2e` and `frontend/src` for older tests and texts that say a sign-in moves no focus or that start a Tab sequence right after a sign-in, and update them; no assertion gets weaker. Report `none` when there is none.
- [x] 1.6 Run `scripts/frontend-files` on the changed files and verify it passes.
- [x] 1.7 Take the crop of design.md "Shot list" by `.agents/zshots.md` into `frontend/screenshots/focus-after-sign-in/`; verify the file exists and the temporary zshots spec is deleted.

## Workflow follow-up

- The orchestrator runs `scripts/full-build` once, with the scenario coverage check.
- Put the "Live check" block in the PR from design.md "Live-check items".
- Run the PR-level reviews and the code review gate (`code-gate-reviewer` and `visual-reviewer` together).
- Archive the change in the same PR (MODIFIED web-client R36); in the archive commit rename web-client/R36-S20 in the main spec to "Signing in moves focus to the new page's h1" (design.md "Scenario title"); verify that every scenario ID has a test.
- Mark the PR ready for the final code owner review.
