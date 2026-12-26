# Tasks

Frontend only: no "Failing tests" section and no test review. One slice (the hook, two locale keys, tests). Its tests carry "[<scenario ID>]" at the start of the title (IDs below are `web-live-lesson/`), one per scenario. Read design.md first. The slice runs only its own tests and `scripts/frontend-files <check|format|test> <file>...`; every new test is proven able to fail (break the code, see it fail for the right reason, restore). There are no e2e tasks: no route renders the hook.

## 1. The stream hook (Vitest)

- [x] 1.1 Add `web-live-lesson` to `FRONTEND_CAPABILITIES` in `scripts/check-scenario-coverage.sh`, committed together with the first tests: without it the script looks for backend tests and reports MISSING once a task here is ticked. Verified by 2.2.
- [x] 1.2 `frontend/src/test-eventsource.ts` and `frontend/src/api/useLiveStream.ts`: types, one stream per url, dispatch, status, `ended`, another session, url changes and unmount (design decisions 1, 2, 4, 5), with the doc comment about `answer-updated`. Vitest: R13-S1, R13-S2, R13-S3, R13-S4, R13-S5, R13-S8, R13-S9, R13-S10, R13-S11.
- [x] 1.3 Reconnect: the session read and its two wait positions, the 8 s grace, `onLost`, `onRestored`, the announcement, keys `liveStream.lost` and `liveStream.restored` appended to `en.json` and `ru.json` (design decisions 2 to 4 and 6). Vitest: R13-S6, R13-S7, R14-S1, R14-S2 (both languages), R14-S3, R14-S4, R14-S5, R14-S6, R14-S7, R14-S8, and the waiting and read parts of R13-S9 and R13-S11.
- [x] 1.4 Keep-alive, return to the tab and `online` (design decisions 7 and 8). Vitest: R14-S9, R14-S10, R14-S11, R14-S12, R14-S13, R14-S14, and the keep-alive, return and `online` parts of R13-S5, R13-S8, R13-S9 and R13-S11. The i18n tests (parity, copy rules) pass.

## 2. After the slice

- [x] 2.1 Compare the scenarios with what was built; every spec correction goes in one commit before the code review.
- [x] 2.2 `scripts/full-build` once, in the background, before the code gate request; its scenario coverage check reports no missing `web-live-lesson` ID.
- [x] 2.3 The PR says "no screenshots: the change adds one hook with no UI and no page uses it yet (#504 is next)", and that there are no live-check items and no e2e specs, for the same reason.

## Workflow follow-up

- Code review gate: the whole-PR review (`code-gate-reviewer`); no visual review.
- A comment on #1056 (`scripts/flow/issue-comment`) proposing a named server heartbeat event (design "Known limit").
- Archive the change in the same PR; check that the new `web-live-lesson` main spec has the delta's Purpose, not a `TBD` placeholder.
- Mark the PR ready for the final code owner review.
- CI of the archived head: `pr-ready` started two runs at the same second and the one with the higher id was cancelled, so `gate-check archived` read the cancelled one (#1168). A rerun of it cannot pass, because the tests of `scripts/flow/test` inherit `GITHUB_RUN_ATTEMPT` 2. This note starts a first-attempt run.
