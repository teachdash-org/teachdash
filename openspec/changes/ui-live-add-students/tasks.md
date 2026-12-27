# Tasks

**Vitest rule.** never start Vitest directly, in any form (not `npx vitest`, `npm test`, `npm run test`, `scripts/frontend-files test` or `scripts/check-scenario-coverage.sh`). Every Vitest run, from the `frontend` folder: `python3 -c 'import fcntl,subprocess,sys; f=open("/tmp/teachdash-vitest.lock","a"); fcntl.flock(f,fcntl.LOCK_EX); sys.exit(subprocess.call(sys.argv[1:]))' npx --no-install vitest run <arguments>`. The wait can take many minutes: long timeout, not a hang. `scripts/full-build` is unchanged; `scripts/frontend-files check` and `format` are fine.

Frontend only: no "Failing tests" section and no tests gate. Each slice writes its tests with its code; a test of a scenario has `[web-live-lesson/<id>]` at the start of its title. A slice runs only the Vitest files it wrote or changed, by the rule above. No agent runs e2e. Every new or changed Vitest test is proven able to fail: break the code it covers, see it fail for the right reason, restore it, and name the break and the failure in the report. Scenario IDs below are short. Paths are under `frontend/`. Each slice stays under about 150k tokens of context. `web-live-lesson` is already in `FRONTEND_CAPABILITIES`.

## 1. Shared pieces

- [x] 1.1 Extract `src/pages/useStudentPick.ts` from `StartLiveDialog` (design.md "Components and state") with no change of behaviour; verify `src/pages/StartLiveDialog.test.tsx` passes unchanged.
- [ ] 1.2 Add the add request and the presence read to `src/api/liveSessions.ts`; verify in `src/api/liveSessions.test.ts`: path, method and body, the parsed answers, a wrong shape rejected.
- [ ] 1.3 Add `participant-added` and `participant-removed` to `LiveEvents` and `EVENT_NAMES` in `src/api/useLiveStream.ts`; verify with a case added to `src/api/useLiveStream.test.tsx` that each reaches its handler, its existing tests unchanged.

## 2. The page follows the events (R18, R2)

- [ ] 2.1 In `src/pages/LiveTeacherPage.tsx` handle `participant-removed`, `participant-added` with the presence read (one in flight plus one trailing, 10 s abort, repeats after 2, 5, 10, then 30 s), the `state` trigger, and the rules for older answers (design.md "The page follows the events"); verify R2-S18, R18-S1 to R18-S8 and R18-S12 to R18-S14 (the "Add students" assertion of R18-S6 is added in 3.3) in a new `src/pages/LiveTeacherParticipants.test.tsx`.
- [ ] 2.2 Give the page the one function that applies an add's answer and the session read after `TOO_LONG` (the table of design.md "The page follows the events") and keep older session reads from taking those names away; it is proven by R17-S17 in 3.2 and R18-S9 to R18-S11 in 3.3, which need the dialog.
- [ ] 2.3 Verify `LiveTeacherPage.test.tsx`, `LiveTeacherAnswers.test.tsx` and `LiveTeacherFollow.test.tsx` pass unchanged (`R7-S6`: design.md "Tests").

## 3. The button and the dialog (R17)

- [ ] 3.1 Add the `live.add` keys of design.md "Copy" to `en.json` and `ru.json`, and `live.add.adding` to `BUSY_KEYS` in `src/i18n/busyLabels.test.ts`; verify it, the i18n parity tests and `copyRules.test.ts`.
- [ ] 3.2 Add the button to `src/ui/LiveParticipants.tsx` and `src/pages/LiveAddStudentsDialog.tsx`, its state in `LiveTeacherPage`; verify R17-S1 to R17-S23 in a new `src/pages/LiveAddStudentsDialog.test.tsx`.
- [ ] 3.3 Verify R18-S9 to R18-S11 (the add's answer, its events and an older session read) and the button assertion of R18-S6 in `LiveTeacherParticipants.test.tsx`, and the start dialog's tests again, unchanged.
- [ ] 3.4 Search `frontend/e2e` and `frontend/src` for older tests and texts of the participants panel and update them; read `e2e/liveLesson.spec.ts` and change it only if the button or the presence read breaks one of its tests (written, not run; each changed test read once more: it waits for the state it reads, uses no macOS font or focus behaviour, works on all 3 projects).

## 4. Verification

- [ ] 4.1 Take the final shots of design.md "Shot list".
- [ ] 4.2 Run `scripts/full-build` once, with the scenario coverage check.

## Workflow follow-up

- [ ] Code review gate (slice review, whole-PR review and visual review).
- [ ] Archive the change in the same PR.
- [ ] Mark the PR ready for the final code owner review.
