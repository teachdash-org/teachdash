# Tasks

Frontend only: no "Failing tests" section and no test review. Each group lands its own tests, one per scenario, with "[<scenario ID>]" at the start of the test title (R51 IDs are `web-client/`). Read design.md before the first group, "Tests" included. A slice runs only its own Vitest files and `scripts/frontend-files <check|format> <file>...`; every new or changed test is proven able to fail. No e2e run (openspec/workflow.md "Test runs"). Paths are under `frontend/src`.

## 1. The limit in the shared client (Vitest)

- [x] 1.1 `api/client.ts`: the `timeoutMs` option, the forwarded caller signal, the own timeout flag, `ApiError.isTimeout`, the 2xx body read and rebuilt `Response` (a 204 or 205 returned as it is), one `finally` before the session handlers (design "Decisions"); `errors.timeout` in `i18n/en.json` and `ru.json` next to `errors.generic`, texts as in design "Copy". Tests in `api/client.test.ts`: R51-S1, R51-S2, R51-S3, R51-S5, R51-S6 (reads the rebuilt body, which proves the rebuilt `Response` works under Vitest; its 204 mock has status 204 and a non-null empty `body` as in a browser, the run succeeds, and the test fails when only `!response.body` is checked), R51-S12 (asserts on the rejected error: the `errors.generic` text, no status, `isTimeout` false), R51-S13. R51-S1 also asserts `isTimeout` true.
- [x] 1.2 `api/translate.ts` and `extractDraft` in `api/imports.ts` pass 150 s. One test titled [web-client/R51-S4] in `api/client.test.ts` covers the two translate functions and `extractDraft`, and checks that each is still waiting just before 150 s. Run also `api/imports.test.ts`.
- [x] 1.3 `api/liveSessions.test.ts`: each of the five `expect(init.signal).toBe(signal)` becomes a check that aborting the caller's signal while the request is in flight aborts the signal given to `fetch` with the same reason. The other assertions of those tests stay.
- [x] 1.4 `api/deleteImpact.test.ts`: where `lastCall()` is compared with `signal`, keep the URL and method comparison and replace the signal by the same in-flight abort check as in 1.3, for every call that compares it today.

## 2. Pages (Vitest)

- [x] 2.1 R51-S7 in `pages/LiveTeacherPage.test.tsx`; R51-S8 in `pages/CoursesPage.test.tsx` (two runs: Enter in the title field, and "Save"; focus as in the scenario); R51-S9 in `pages/ImportPage.test.tsx`; R51-S11 in `ui/TranslatePanel.test.tsx`, or in `pages/translate.test.tsx` if the panel's test cannot use the real request.
- [x] 2.2 R51-S10 as two tests with the same title ID: the upload past 30 s in `api/media.test.ts`, the open live stream in `api/useLiveStream.test.tsx`.
- [x] 2.3 `pages/ForgotPasswordPage.test.tsx` [web-auth/R9-S10]: keep the checks (busy, no alert, one request, not aborted) at a time before the limit and after more than 10 s; add at 30 s: aborted, still one request, the `errors.timeout` alert, value kept, controls enabled, focus on the button. The test title stays.
- [x] 2.4 `pages/VerifyEmailPage.tsx`: the `failed` outcome keeps `isTimeout` and the render shows `errors.timeout` for it (design "Verify-email shows the timeout text"). `pages/VerifyEmailPage.test.tsx` [web-auth/R12-S4]: keep the checks (title and "Loading…", focus not moved, not aborted) after more than 10 s and before the limit; add at 30 s: aborted, one request, focus on the title, the `errors.timeout` alert and "Try again"; then switch the language to `ru`: the alert reads the Russian text and no request is sent. The test title stays, as the scenario title does (design "Tests").
- [x] 2.5 Reword the "`apiRequest` never times out" comments in `api/useLiveStream.ts`, `pages/StudentLivePage.tsx` and `pages/useLiveAnswers.ts`.
- [x] 2.6 Search `frontend/e2e` for a request held longer than 30 s (`e2e/hold.ts` users, `page.route` handlers that wait, long timeouts) and `frontend/src` for other older tests and texts that expect a request to wait for ever; update them, or record that there are none. `pages/LessonPageSettings.test.tsx` (web-content-items/R25-S31) stays as it is. No e2e run. Result (read, not run): no e2e spec holds an API request past 30 s; no other text expects a request to wait for ever. Older Vitest helpers that wrap the mock's own `Response` (`LiveTeacherPage`, `StudentLivePage`, `translate` tests) break; task 2.8 changes them.
- [x] 2.7 The five older tests of D14 in `pages/LessonPage.test.tsx` and `pages/pages.test.tsx`: only the way they observe the answer changes, every other assertion stays. Check the older tests that read `bodyUsed` of a mock's response (`pages/StudentLivePage.test.tsx`, `pages/StartLiveDialog.test.tsx`): `apiRequest` now sets it before the caller has the data, so where it stood for "the page has read the answer" the test waits for the caller's own read.
- [x] 2.8 The `backend` helpers of D15 in `pages/StudentLivePage.test.tsx`, `pages/translate.test.tsx` and `pages/LiveTeacherPage.test.tsx`; then the breaks of the same kind that the full build finds, helper only.
- [x] 2.9 `pages/ItemDialogs.test.tsx` [web-content-structure/R14-S1]: the signal check and the wait of D16, found by the full build.
- [x] 2.10 Code gate fix round 1: the readers of a failed 2xx body in `api/client.ts` (design "A successful body is read inside `apiRequest`") with R51-S2 and R51-S5 made to fail on an errored stream; "not repeated" counted again 60 s after the alert in `pages/ForgotPasswordPage.test.tsx` and `pages/VerifyEmailPage.test.tsx`.
- [x] 2.11 The `backend` helper of `pages/LessonPageUnchecked.test.tsx` (new on `main`, D15): `pending` goes down at the caller's read; helper only.

## 3. After the last slice

- [x] 3.1 Compare the scenarios with what was built; every spec correction goes in one commit before the code review.
- [x] 3.2 `scripts/full-build` once before the code gate request (with `scripts/check-scenario-coverage.sh`), in the background. Result at d2280f6a3: red on two Vitest tests (task 2.9, and `items/true-false/Outline.test.tsx` R1-S4, checked alone in task 2.9), everything else green; no second local build, the proof is `ci-ok`.
- [x] 3.3 The "Live check" block from design "Live-check items"; the "Decisions to check" block with D2, D3, D6, D7, D8, D9, D13, D14, D15 and D16. No screenshots (design "Shot list").

## Workflow follow-up

- Reviews: the whole-PR review (`code-gate-reviewer`) and a fresh `reviewer` of the changed existing tests (D7, D9, D14, D15, D16); code review gate.
- Archive the change in the same PR (sync `web-client` and `web-auth`).
- Mark the PR ready for the final code owner review.
