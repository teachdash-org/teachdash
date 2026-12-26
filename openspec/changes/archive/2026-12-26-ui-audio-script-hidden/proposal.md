# Proposal: ui-audio-script-hidden (issue #1276)

## Clarifications

The engineer's decisions (issue #1276):

1. Editor only: the backend default (`item-audio`: no flag means shown) does not change, and saved items keep their value.
2. `scriptHidden` is sent only together with a script that is not blank. This replaces the "also with no script" part of `web-item-audio` R1-S6.
3. The box text stays; the teacher unticks it to show the script.
4. Edge cases: a blank script; "Replace audio" keeps the box as it is; a copied lesson keeps the value; strings in `en` and `ru`; 360 CSS px; keyboard.
5. Out of scope: showing the script by itself after several wrong answers.

Points the issue left open:

- D1 (engineer must look): an audio item with a blank script and no flag, new or saved, opens with the box ticked. The stored payload is untouched and the item stays "Saved". "Saved items keep their value" is read as: the stored value is kept, and only the box of a script-less item shows ticked. Reason: the first script typed there would otherwise be shown at once, the problem of the issue; nothing in the payload tells such an item from a new draft; this is the easiest choice to undo. (decided by the main agent on the engineer's delegation)
- D2: the default is derived in the Editor from "no flag and blank script". `draftPayload` stays `{}` and there is no `isDraft` prop. (decided by the main agent on the engineer's delegation)
- D3: with a blank script the box stays enabled; the choice is not saved and moves neither the footer nor Save; it is kept while the Editor stays mounted and reads ticked after a reopen. No extra text. (decided by the main agent on the engineer's delegation)
- D4: a stored flag with no script opens ticked and not dirty; the flag leaves the payload with the next edit (an accepted effect of decision 2). (decided by the main agent on the engineer's delegation)
- D5: a new draft has no preview; after the first Save the preview shows no transcript while the box is ticked. No new text or string. (decided by the main agent on the engineer's delegation)
- D6: a stored `"scriptHidden": false` opens unticked, also with a blank script. (decided by the main agent on the engineer's delegation)
- D7: the tests of R1-S2, R1-S6 and R1-S5 (`frontend/src/items/audio/Editor.test.tsx`, `frontend/e2e/itemAudio.spec.ts`) change to the new behaviour; none is weakened, and R1-S6 "also with no script" is replaced by decision 2. The e2e test is written and never run by an agent. (decided by the main agent on the engineer's delegation)
- D8: a copied lesson needs no frontend work: the copy keeps the stored payload.
- D9 (engineer must look): the one local full build was red on one Vitest test of the video Editor, which this change does not touch; the CI Vitest jobs passed on the same commit. It is taken as a failure under load, which is inferred and not proven, and a green `ci-ok` on the head is the proof. (decided in the unattended run)

Research: one `frontend-researcher` angle (the default in the Editor, its states, the spec and test effects). Conclusion: two expressions in `frontend/src/items/audio/Editor.tsx`; only `web-item-audio` R1 changes; no new string.

## Why

At a team test call on 2026-12-26 a student could open the script of a listening exercise at once. The box that hides it exists but is off in a new audio item, so the teacher has to remember to tick it.

## What Changes

- The box "Hide the script from students" is ticked in an audio item with a blank script and no stored flag, so a new item starts ticked.
- The Editor sends `"scriptHidden": true` only with a script that is not blank.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-item-audio`: R1 (the box's default and when the flag is sent).

## Impact

- `frontend/src/items/audio/Editor.tsx` and its tests; the R1-S5 test in `frontend/e2e/itemAudio.spec.ts`.
- No backend, API, database, dependency or string change.

## Out of Scope

- The backend default and the values of saved items.
- Showing the script by itself after wrong answers: an audio item has no answer and no link to the exercise about it.
- Any change to the box text, the preview or the student view.
