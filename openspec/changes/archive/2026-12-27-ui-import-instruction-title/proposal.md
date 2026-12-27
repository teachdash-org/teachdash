# Proposal

## Why

The extract answer carries the printed task line of the exercise as `title` (`content-import` R23), and the web client drops it: the draft opens with an empty Title field and the teacher types the line again (#1232).

## Clarifications

Decided by the engineer (the issue):

- E1. `title` null or missing: the field is empty, as today.
- E2. A draft whose only content is the returned title is unsaved as any draft; the discard question is unchanged.
- E3. "Also save the region as an image" is unchanged; the image item gets no title.
- E4. No new strings.
- E5. Edge cases: a 200-character title fits the field at 360 CSS px; Russian content; the type editor keeps its own errors.
- E6. Out of scope: titles in the page draft panel. Size: 1 requirement (R14), R6 MODIFIED.

Decided by the orchestrator on the engineer's delegation:

- D1. A `title` that is not a string (number, object, array, boolean) is read as null and the draft opens. Reason: the exercise is worth more than its title; a throw would lose a good draft and a model request. The checks of `type`, `payload` and `answerSource` stay strict. Undo: one line in `toDraft`.
- D2. The client neither trims, cuts nor cleans a returned string: for a title the contract allows, the field shows it exactly (Markdown marks and formulas as typed text; the contract has no line breaks). A string over 200 units breaks the contract; it is shown whole, and the server's refusal stands at the Title field as for a typed one. Reason: nothing is cut silently.
- D3. Every answer opens a new draft with the title of that answer, also for the same region or another type. A title typed in an earlier draft does not go over to it. Reason: an earlier draft always ended by "Save" or by "Discard changes", which said it will be lost, and no request can be made while a draft is open. An answer with title null after one with a title opens with an empty field.
- D4. A cleared field saves the item without a title: the create request has no `title` key, as today. The returned title does not come back, also not after a failed save.
- D5. A failed save, a re-read of lessons and parts, and a width change keep the field as it is (R6-S6, S7, S8, S10).
- D6. Focus (the editor's heading) and the announcement ("The draft is ready.") are unchanged, and no mark says that the title was read from the page. Reason: E4 forbids a new string, and the title is a copy of a printed line, not an answer. The banner for suggested answers is unchanged.
- D7. R6 keeps all its scenarios and ids; only what the title changes is edited (S1: the answer has `title` null, so the field is empty). New behaviour goes to R14, in at most 4 scenarios.
- D8 (as corrected after the research). No new e2e spec and no change of `frontend/e2e/importRegion.spec.ts`: R6-S11 already proves a long title at 1280, 900 and 360 px. Vitest proves R14. No shot at 360 (only desktop is shot): the shot of a 200-unit Russian title is the Title field of an open draft at 1280, UI `en`, course content `ru`; 360 px is also a live-check item.
- D9. The existing Vitest test that compares the whole parsed draft (`frontend/src/api/imports.test.ts`, R5-S6) gets `title` added in both assertions: more is checked, nothing less.
- E5, as read after the research: "fits" means that field and page do not overflow. The one-line field scrolls inside; a long title is not fully visible at once.

## Research

One `frontend-researcher`, on whether the draft editor takes a title filled at opening. Conclusion: it does, with nothing else to change: `toDraft`, the `ExtractedDraft` type and one line of `useRegionDraft.open`; no editor, string or token changes. It corrected D8 (no 360 shot).

## What Changes

- The draft of a region opens with the answer's `title` in the Title field; "Save" sends what the field holds.

## Out of scope

- Titles in the page draft panel.
- The backend and the contract of `content-import` R23.
- The field's `lang` stays the course's content language, as for typed titles, also when the printed task line is in another language: not filed.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-import`: ADDED R14 (the draft's title); MODIFIED R6 (its first scenario states that the answer has no title).

## Impact

`frontend/src/api/imports.ts`, `frontend/src/pages/useRegionDraft.ts` and their tests. No backend, API, dependency or migration change.
