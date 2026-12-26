# Select a region of an imported page and save it as an item (issue #502)

## Clarifications

Unattended run: the questions were not put to the engineer. Each item below (D1-D17, O1-O6, 18-30) was decided by the main agent on the engineer's delegation. Items marked (o) are refinements by the orchestrator, decided on the same delegation; 31-46 settle the findings of the spec critic. "Engineer must look" marks a departure from the issue or a choice the engineer should check.

- D1. The editor stands beside the page from 64rem, below it narrower. The issue says 50rem; the editor's footer does not fit beside the page below 64rem (read from CSS). 64rem is final for this change; the check in the first working shots only reports to "Decisions to check" (32). **Engineer must look.**
- D2. Thumbnails and pager are hidden while a draft is open; the page arrow keys are off in the mode.
- D3. A page change drops the region and keeps the mode; page, region, type and course are locked while a request runs.
- D4. A region can be made without dragging: tap or click two opposite corners. **Engineer must look.**
- D5. Keys: arrows move by 1%, Shift and arrows resize; the first arrow or Enter makes a centred region; Enter focuses "Get draft" and does not send (the issue says "Enter confirms"); Escape clears the region, a second Escape leaves the mode. With a draft open Escape never discards it. **Engineer must look.**
- D6. The position is announced in percent, 500 ms after the last key or at pointer release.
- D7. A region under 32 px stays drawn, with a message; nothing is sent. The check uses the server's rounding.
- D8. `touch-action: pinch-zoom` on the selection surface, so in the mode only; "Done" is there for every pointer.
- D9. Primary: "Get draft", then the editor's "Save"; all else secondary.
- D10. The draft carries the existing label "Not saved yet" instead of the issue's "Draft, not saved": one text for one state. **Engineer must look.**
- D11. `answerSource: suggested`: a banner until Save says that the model proposed the answers and they must be checked.
- D12. `partTitle` of `EditorPane` becomes optional.
- D13. A lesson with no part: a link to the lesson page in a new tab (the issue says a link), plus "Check again". **Engineer must look.**
- D14. Discarding or leaving with a draft always asks.
- D15. After Save: "Item saved." with "Open the item"; the mode stays, the choices are kept, focus goes to the image.
- D16. Focus goes to the editor's heading when a draft opens and to the alert after a failure.
- D17. Daily limit: "Try again tomorrow", without reading Retry-After.
- O1. One PR. It is split after R4 only if the critic finds it too large.
- O2. No guard for leaving while the request runs; the request is aborted. No text promises that the server stopped or that nothing was counted.
- O3. The course is fixed after the draft until Discard; lesson and part stay free.
- O4. `partId` is read from the URL now, for #503.
- O5. The mode is offered when no extractor is listed, with a message (#594 needs it).
- O6. No `design-code.md` edit.
- 18. The bridge #1126 is on main. The extraction may be tried once by hand on the local stack with a page drawn by us, never a page of a book; no paid provider and no key. It is an extra check, not a gate.
- 19. The type list comes from the server at run time; the flow is built and tested with `theory`, and with mocked answers for the other types that have an editor.
- 20. (o) #441 is on main: the server lists seven types; all but `theory` answer `answerSource` `page` or `suggested`. No new error code. `suggested` also when only a part was proposed.
- 21. (o) PR #1167 adds 409 `IMPORT_NOT_READY` for an import that is processing or failed: the import is read again and the viewer shows its own state (as for 404). The page works with and without #1167.
- 22. (o) The two-corner way listens to `click`, so mouse, finger and assistive technology work; the drag uses pointer events, and the `click` that follows a drag is ignored.
- 23. (o) Extractors and courses are read when the mode is first opened, so the viewer of #501 sends no new request.
- 24. (o) Types are offered in the order of the item type picker, none preselected unless only one.
- 25. (o) A Save with an unknown outcome (network or 5xx) says the item may have been saved and links to the lesson in a new tab; pressing Save again is the teacher's choice. This is how "never saved twice" holds without a backend idempotency key. **Engineer must look.**
- 26. (o) A create answered 404 keeps the draft, reads lessons and parts again and asks to choose.
- 27. (o) Discard keeps region, type and course; Save clears the region.
- 28. (o) `web-import/R3-S13` (tab order) is modified: the mode button stands between the pager and the image. The other R3 scenarios describe the viewer with the mode off and stay.
- 29. (o) In the mode the selection surface is the one tab stop of the image; arrows, Enter and Escape handled there do not reach the viewer.
- 30. (o) A region can be drawn only when the page image has loaded.
- 31. (o) From 64rem `EditorPane` is used as in the lesson builder (sticky, window-high, own scroll) beside the image, which scrolls with the document. Lesson and part selects and the suggestion banner are in its `notice` slot. When the draft opens, the editor's top is brought to the window's top without smooth scrolling, at every width (critic F19). No CSS change of the pane.
- 32. (o) D1 is final at 64rem: `EditorFooter` and `useIsWide` are built for it, and 50rem would change shared builder files.
- 33. (o) `touch-action` is on the selection surface and asserted there; after "Done" the surface is gone.
- 34. (o) A failed Save puts focus on the first invalid field or select, else on "Save"; the pickers' "Check again" and "Try again" on the select that appeared (else it stays on "Check again"). Focus the person has moved is left alone.
- 35. (o) While a Save runs the draft's fields are inert, through one optional prop of `EditorPane`; "Save" stays outside.
- 36. (o) Leaving while a Save runs asks with "The item is being saved and may already be in the lesson."; a late 201 does nothing.
- 37. (o) The reads that follow 404, 409 and `UNKNOWN_TYPE` belong to the request (busy, "Cancel", late answers dropped); a failed one shows the generic or network text with "Try again". The reads after a create 404 likewise keep the draft and say "Lessons and parts could not be loaded." with "Try again".
- 38. (o) The chosen lesson and part are kept for the next draft of the same course, after Save and Discard; the address counts for the first draft only.
- 39. (o) Shift and arrows stop at the page's edge and never move the left or top edge. On a region under 32 px a shrinking key does nothing, a growing one adds its step.
- 40. (o) Enter moves focus on keyup when its keydown was on the selection; with no "Get draft" it does nothing.
- 41. (o) "Open the lesson" belongs to the lesson of the sent request and stands with the message.
- 42. (o) While a request runs, presses on thumbnails and pager are ignored; "Done" and the selects are disabled.
- 43. (o) "Item saved." goes with the next region started, the next request, a page change or "Done".
- 44. (o) With `suggested` the announcement is "The draft is ready." followed by the warning.
- 45. (o) A type or course that no longer exists is cleared. A 400 for `rect.*` shows the too-small message with focus on the selection, as the client's check.
- 46. (o) New-tab links carry the app's hidden hint `content.opensInNewTab`.

## Research

- `frontend-researcher-1` (`.agents/reports/ui-import-region/`): backend contract, reuse, drawing, the editor outside the lesson builder, pickers, copy and layout. Conclusion: a new overlay on the page image with its state in stored pixels, the existing `EditorPane` in its draft mode, no new dependency, token or identity. It was made before #501's code; names were checked against main for this proposal.

## Why

A teacher can upload a page and look at it (#501), and the server can read a region of it as an exercise (#440, #441), but there is no way to mark the region or to save the result.

## What Changes

- A "Select exercise" mode on the page viewer: mark one rectangle by drag, two corners or keyboard.
- Choice of item type and course, the extraction request with busy state and "Cancel".
- The draft opens in the type's item editor beside or below the page; lesson and part pickers; "Save" creates the item.
- A text and a way on for each failure.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-import`: adds R4 (select a region), R5 (type, course, request), R6 (edit and save the draft), R7 (failures); modifies R3 for its text (the keys, thumbnails and pager in the mode and with a draft) and scenario R3-S13 (the tab order gains the mode button).

## Out of scope

- Saving the region as an image item (#594), whole-page drafts (#503), several regions at once, editing the image.
- Any backend change; reading `Retry-After`; keeping a draft across a reload or browser Back (#666).
- A new dependency, token or identity; any edit of `.agents/design/`.

## Impact

`frontend/` only: `pages/ImportPage.tsx` and new page parts, a geometry module and an overlay in `ui/`, `api/imports.ts` (extractors, extract), small changes of `ui/PageImage`, `ui/PageViewer`, `ui/EditorPane` and `ui/TextLink`, `en.json`, `ru.json`, Vitest and Playwright tests. No migration, endpoint or configuration.
