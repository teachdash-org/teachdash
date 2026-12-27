# Tasks

A frontend change: no "Failing tests" section and no tests gate. One slice; tests first, then code.

Binding rule for every Vitest run (also `scripts/check-scenario-coverage.sh`, which starts Vitest): never start it directly, nor through `scripts/frontend-files test` or `late`, unlocked. From the `frontend` folder:

```
python3 -c 'import fcntl,subprocess,sys; f=open("/tmp/teachdash-vitest.lock","a"); fcntl.flock(f,fcntl.LOCK_EX); sys.exit(subprocess.call(sys.argv[1:]))' npx --no-install vitest run <arguments>
```

Use the same python wrapper before the coverage script, with the script as the command. It waits for other clones; that is not a hang. `scripts/full-build` has its own lock and runs plain, without the wrapper. Start no e2e run. Never read `.env`.

## 1. Abbreviations and Enter in the time zone search (frontend)

- [x] 1.1 In `frontend/src/zoneText.test.ts` add the "[web-client/R2-S17]" tests on the stubbed list of the scenario: each abbreviation in en and ru, January and July, any case and spaces, "cet x" and "ce", "BST" and "CST" exclusions; a test that states every family's exact members (typed out in the test from design.md "The lists", not read from the module), "Europe/Belfast" included; a test that `Intl.DateTimeFormat` accepts every id of the table and that no id stands twice in one list. Verify: red before 1.4 for the right reason.
- [x] 1.2 In `frontend/src/pages/timeZoneField.test.tsx` add the component tests, titled with their IDs: R2-S17 ("CET" in "Add teacher", the count), R2-S9 (the region after a pick and after the next change), R2-S11 (the five forms: the keydown is prevented, "Asia/Tokyo" is chosen on release, the other values stay, no request), R2-S18 (en and ru, focus and text stay; a run with the time zone error on screen after the backend refused `timeZone`, and a run on `/profile` that types "tokyo", saves, sees "Saved.", then focuses the search and presses Enter: both messages cleared; the same two states with the only match already chosen: both stay), R2-S19 (the five forms, the stubbed list of the scenario, "Europe/Moscow" chosen, "CET" with two matches: focus, value, no request, Enter in the select not prevented: its `keydown`; the `keypress` is now prevented, see 2.1), R2-S20 (no match, empty, spaces, composing by `isComposing` and by `keyCode` 229, repeat with one match "tokyo" and with several "CET", one action on release, blur before release). Verify: the tests of a new behaviour are red before 1.5.
- [x] 1.3 In `frontend/e2e/timeZone.spec.ts` change the R2-S11 helper so that it expects "Asia/Tokyo" (D11; every other assertion stays), and add "[web-client/R2-S20]": a held Enter with several matches: `keyboard.down` twice, the focus still in the search and nothing submitted; then `keyboard.up`, the focus on the select and still nothing submitted. Written and not run; verify by reading it again and by `scripts/frontend-files check`.
- [x] 1.4 Add `frontend/src/zoneAbbreviations.ts` with the lists and the comment of design.md, and use it in `zoneMatcher` of `zoneText.ts`. Verify: the tests of 1.1 pass.
- [x] 1.5 Change `frontend/src/ui/TimeZoneSelect.tsx` as design.md "Enter" says, and add `timeZone.picked` to `frontend/src/i18n/en.json` and `ru.json` beside the other `timeZone` keys. Verify: the tests of 1.2 and the i18n tests pass.
- [x] 1.6 Search `frontend/e2e` and `frontend/src` for older tests and texts that expect the old behaviour of the zone search (Enter does nothing, the zone stays) and update them. Verify: the changed test files and `src/i18n/parity.test.ts`, `copyRules.test.ts` are green under the lock; `scripts/frontend-files check` and `format` on the changed files are clean.
- [x] 1.7 Prove that each new or changed Vitest test can fail: break the code it covers, see the right failure, restore. Include a removed table entry, an id mistyped into another valid id (both caught by the exact-members test of 1.1), the lookup made a substring test, no `preventDefault`, the action on keydown, no repeat or composing check, no disarm on blur. Verify: the report names each break and its failure.

## 2. Fix round after the first code review (frontend)

- [ ] 2.1 R2-S19 test in `frontend/src/pages/timeZoneField.test.tsx`, in the five forms: the Enter `keypress` in the select is prevented (`fireEvent.keyPress(select, { key: 'Enter', charCode: 13 })` is false), beside the assertion on `keydown`, which stays. Break: remove `onKeyPress` of `ui/Select`, see the failure, restore. No e2e step is added for Enter in the select: Chromium on Linux never submits from a select, so the proof is this Vitest `keypress` assertion with its break, and the live check on macOS (D17). Verify: the test passes under the lock and fails on the break; `scripts/frontend-files check` on the changed files is clean.
- [ ] 2.2 In the same test file add two R2-S20 runs, the zone staying in both. (a) Keydown of Enter with "zzzz" and no keyup, then type "tokyo" and send a composing Enter, down and up; it fails on the break "set the ref only to true". (b) Press and release Enter with "zzzz", type "tokyo", then send a keyup of Enter with no keydown; it fails on the break "no disarm in `onKeyUp`". In `onKeyDown` of `frontend/src/ui/TimeZoneSelect.tsx` let each press that is not a repeat set the ref: `if (!event.repeat) armed.current = !isComposing && keyCode !== 229` (design.md "Enter"). Breaks, each restored after: "set the ref only to true" is `if (!event.repeat && !isComposing && keyCode !== 229) armed.current = true`; "no disarm" removes `armed.current = false` in `onKeyUp`. Verify: both runs pass under the lock, each fails on its break, and the held, repeat and composition tests stay green.

## Workflow follow-up

- The final shot of the shot list.
- `scripts/full-build` once, plain (it has its own lock).
- The reviews and the code gate.
- Archive the change in the same PR.
- Mark the PR ready for the final code owner review.
