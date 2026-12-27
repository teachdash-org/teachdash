# Announce the next step only after the last one is rendered

## Why

The hidden live region of the photo answer and of the voice recorder is emptied and written with `setTimeout(..., 0)`, and the next step does not wait until React has rendered the one before. With a slow render two steps land in one render: the clear is lost, so a repeated text is not announced again, or a text is overwritten before it is shown (#1124).

## Clarifications

Unattended run. The sources are `.agents/reports/media-announce-after-render/clarify.md` (D1 to D17) and `frontend-researcher-1.md` (ids F1 to F24, Q1, Q2). Every item is decided by the main agent on the engineer's delegation unless it is marked "orchestrator" (unattended run, `.agents/delegated-mode.md`).

- **D1** Take the issue's "Possible fix": the next step starts from an effect on the announcement, so it runs only after the last step is rendered. Changed only if the researcher finds it wrong.
- **D2** No new dependency.
- **D3** A test's `flush` helper may need more than one wait. That is an edit of an existing test helper (`frontend/src/items/photo-answer/Upload.test.tsx`), allowed when no assertion gets weaker. It goes under "Engineer must look". Unused, see D11.
- **D4** The new tests prove the order with a slowed render, as the issue's evidence did, not by timing luck.
- **D5** No requirement change is invented only to have one.
- **D6** (orchestrator) The change has spec deltas: MODIFIED `web-item-photo-answer` R3 (scenario R3-S10) and MODIFIED `web-item-voice-recording` R2 (scenario R2-S7), nothing ADDED. `workflow.md` has only one kind of change without a delta, `skip_specs`, and it may not touch `frontend/src` code; and the scenarios do not state the render order (R2-S7 even prescribes the mechanism that falls short). The delta states only the missing order: a step starts only after the one before it is rendered, also when a render is slow. No text, no order of texts and no other behaviour changes.
- **D7** (research Q1) Both component tests are added: `web-item-voice-recording/R2-S7` in Vitest (`Recorder.test.tsx`; today it has only a Playwright test) and a held-render case of `web-item-photo-answer/R3-S10` (`Upload.test.tsx`), by the recipe F13 to F15. Each must fail on today's code and pass with the fix, and the implementer records both runs. The existing R3-S10 and Playwright R2-S7 tests stay.
- **D8** (research Q2) Two local effects, no shared hook (option A; B and C rejected for the reasons in the report). The effect depends on a state object that is new at every step, not on the announcement string, which would stall at `''` to `''`.
- **D9** The inner `setTimeout(0)` stays, so the write stays a later task.
- **D10** Voice keeps "the last text wins"; the photo queue stays a queue.
- **D11** D3 is unused: `flush` in `Upload.test.tsx` does not change. The implementer corrects only the stale part of its comment, no logic. The header comment of `Recorder.test.tsx` (lines 9 to 13, "R2-S7 is Playwright only") is corrected too, because D7 makes it false (orchestrator).
- **D12** The deltas take the wording F23 and F24 literally. Each MODIFIED requirement is copied whole from main, with every scenario; no other word changes and no scenario is renumbered.
- **D13** UI design: the "UI design: none, <reason>" line and the two `no shot:` lines of the report. No "Design rules in play" in `design.md` (`.agents/design/index.md`: such a change has none). So no screenshots and no `visual-reviewer`. The live-check item of the report is optional.
- **D14** (orchestrator) F21 lists no other place with the pattern; no follow-up issue is filed.
- **D15** (critique F1) Each of the two scenarios gets one more AND, which names the held-render component run (actions and expected log of design.md). D12 therefore holds for the rest of each requirement: the wording F23 and F24 stays, and one AND is added per scenario.
- **D16** (critique F2) The first risk of design.md is corrected: the new risk is that the voice timer is registered only after React renders, so one `runFor` that spans a `say` may end before the timer exists. The old sentence already held before this change.
- **D17** (critique F3) Fixed in this PR, no issue: the GIVEN of R3-S10 loses the claim "Playwright for the log", because no such test exists. The scenario names the tests that exist, the component tests. No check is removed and no e2e test is added. Goes under "Engineer must look".
- **D18** (code gate F1) The voice write timer writes only when the region object is still its own, so a due timer cannot overwrite a newer text before that text is rendered; one more held-render test of R2-S7; no spec delta. Decided by the main agent on the engineer's delegation.

## Research

One angle, agreed by the main agent on the engineer's delegation. `frontend-researcher-1`: D1 is right for both hooks if the effect depends on a state object that changes at every step; no shared hook; nothing visible changes; a test that holds React's renders fails on today's code for both hooks and passes with the fix, and the six test files of the two types pass with no existing assertion or helper edited (174 of 174, tried in a scratch copy). The e2e specs were read, not run.

## What Changes

- In the photo answer and the voice recorder, each step of an announcement starts only after the step before it is rendered, also when a render is slow.
- A component test for each of the two proves this order.
- No text, order of texts, visible element or other behaviour changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-item-photo-answer`: R3, only R3-S10: one clause (the render order), one added AND (the held-render component run) and a GIVEN without the Playwright claim (D17).
- `web-item-voice-recording`: R2, only R2-S7: one clause (the render order) and one added AND (the held-render component run).

## Impact

Frontend only: `frontend/src/items/photo-answer/usePhotoList.ts`, `frontend/src/items/voice-recording/useRecorder.ts`, `Upload.test.tsx` and `Recorder.test.tsx`. No backend, API, migration, string or dependency change.

## Out of scope

- Other live regions of `frontend/src`, for example `ui/IssuedLink.tsx` (it clears, then waits a fixed time) and the sites that clear at a request's start and write at its end. No follow-up issue (D14).
- A shared announcement hook.
- Any change of a text, of the order of texts or of "the last text wins" of the recorder.
