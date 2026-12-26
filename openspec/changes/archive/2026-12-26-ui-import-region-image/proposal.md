# Proposal

Closes #594.

## Clarifications

No question was put to the engineer. Every answer below was decided by the main agent on the engineer's delegation (unattended run), the choices of the spec critique round included. "Engineer must look" marks what the final review should check.

1. **Image form (D1).** A secondary "Save as image" stands in the button row beside "Get draft" (primary when it is the only button). It opens, in the same column, course, lesson, part, caption (3 rows), primary "Save image" and secondary "Cancel"; the type and "Get draft" are hidden.
2. **Entry (D2, D3).** The press needs a region of at least 32 px (else the message by the image, focus on the selection) and at least one course; no type. Course, lesson and part are checked on "Save image", focus on the first missing. Focus on open is on the course select; "Cancel" returns it to "Save as image". With no extractor the "no types" text stays and "Save as image" is offered; with no course there is no button.
3. **Success of the image form (D4).** Banner "Image saved." with "Open the item", region cleared, form closed, caption cleared, focus on the selection.
4. **Locks (D5).** While saving, the surface is read-only, a page change is ignored, "Done", selects, caption and "Cancel" are disabled, the busy label is "Saving…". A create is never canceled.
5. **Leave guard in the form (D6).** It asks while saving (the existing "item is being saved" body) and while the caption is not blank (a new body). Leaving the mode ("Cancel", "Done", the second Escape, an import gone or not ready) closes the form and drops the caption without a question, and no guard for it stays. When the image of the region is already saved, the body for a typed caption says that the caption is not saved.
6. **Checkbox (D7).** `Choice` in the draft's notice slot, after lesson and part, before the "proposed answers" banner; unchecked for each draft; disabled while saving; no caption field. `EditorFooter` is not changed. Clarification 40 adds a hint under it.
7. **Two free places (D8).** The part's items are read on Save. One free and the box checked: footer banner, nothing sent; none free: the part-full text. The image form's save reads them too before any crop. The held file is looked for in the read items before the places are counted (Clarification 23). A failed read sends nothing and shows the network or generic text.
8. **Image saved, exercise not (D9).** A status line replaces the checkbox in a draft of the course the image was saved in: "The image is saved in the part “{{part}}”." with "Open the item" (new tab). A lesson or part change or a new Save creates only the exercise. When the lesson or part that holds the image is found gone, the image is no longer counted as saved: the checkbox returns, checked, and the next Save creates the image again in the newly chosen part from the same cropped file. Every re-read after a 404 reports it, also one from "Try again" after a failed read.
9. **Discard and leaving (D10).** With the image saved the body reads "The draft is not saved and will be lost. The image stays in the part."; while saving with the box checked, "The image and the exercise are being saved and may already be in the lesson." With the image already saved, the body while saving is the existing "The item is being saved and may already be in the lesson."
10. **Fallback placement (D11).** In the failure block, secondary, in one row under the banner with "Try again" (an optional slot of `ui/ErrorWithRetry`; its other callers render as before), and alone there where there is no "Try again"; while it shows, the row's "Save as image" is not rendered. It opens the form and removes the alert.
11. **Fallback failures (D12). Engineer must look.** The button stands in the failure block for `NOTHING_RECOGNISED`, `NOT_THIS_TYPE`, `EXTRACTION_INVALID`, `LLM_UNAVAILABLE`, `LLM_LIMIT_REACHED`, `LLM_BUDGET_EXHAUSTED`, `RATE_LIMITED`, `LLM_TIMEOUT`, generic, network and `UNKNOWN_TYPE`; not for `PAGE_UNREADABLE`, a refused region, `notReady`, `courseGone` or a gone import. This narrows the issue's "every failure state".
12. **Focus on a failed save (D13). Engineer must look.** Image form: the alert takes focus. Draft: footer banner, focus on the first invalid field or "Save" as R6-S6. The draft departs from the issue's "focus moves to it".
13. **Alt text. Engineer must look.** The saved image has no alt text, so students get an unnamed textbook picture until the teacher adds it in the item editor. Out of scope per the issue; no open issue covers it and none was filed because the issue calls it "not planned".
14. **Copy (D14).** The table of `design.md`. The quota text names no time, since the clean-up grace is a deployment setting. The draft has its own "cannot be read" text. Without `limitBytes`, the existing "Your library is full.".
15. **Accessibility (D15).** Order in the form: selection, course, lesson, part, caption, "Save image", "Cancel". Success `role="status"`, errors `role="alert"`. Caption and titles carry the course `lang`. The status line is plain text with no live role of its own, announced once through the page's live region. Focus never falls to `<body>`.
16. **Pre-read in the image form (Q1).** Yes.
17. **`ui/EditorPane` (Q2).** It gets an optional `bannerValues` only. No existing caller changes, the lesson builder looks and behaves as before, and its existing tests stay unchanged.
18. **429 (Q3).** `Retry-After` is not read. Crop's 429 has its own text, different from extraction's 429.
19. **Enter (Q4).** Enter on the region does nothing while the form is open.
20. **Base (Q5).** From `main` (which holds #502 and #1167), not stacked.
21. **Not ready.** Crop's 409 `IMPORT_NOT_READY` shows the existing `notReady` text.
22. **One held picture** is kept in page state for both flows. It belongs to exactly one import page and one region (equal page pixels): any change of the region, no region or another page drops it (an import found gone is not a page change). It holds the `mediaId`, the place an unanswered image create was sent to, and, for each course, where the image was saved. So "Cancel" in the form or "Discard" of a draft keeps it while the region stays, and the other flow uses it: no second crop.
23. **Chain of one press.** Each call only if the page is still mounted (checked before every call, reads included): (a) client checks (region of 32 px, lesson, part, caption at most 1000; draft: the editor's own check), nothing sent on a failure; (b) if an image create with an unknown outcome is open, read the items of the part it was sent to: an `image` item with the held `mediaId` means saved in that part, a 404 means not there, any other failure sends nothing more and keeps the outcome unknown, so the next press reads it again; (c) read the items of the chosen part (one read if it is the same part), look for the held `mediaId` first, then count the places needed, 2 (image and exercise) or 1; (d) crop, unless a `mediaId` is held; (e) image item create: the form sends none when the chosen part holds the `mediaId` (a deleted image is created again, and another part gets one create), a draft sends none once the image is known saved in the draft's course, in whatever part; (f) the exercise create, in a draft.
24. **Refused image create (4xx):** the `mediaId` is kept, also after another lesson or part is chosen. 400 on `payload.mediaId` (file gone): dropped, generic text, the next press crops again. 400 on `payload.caption`: at the caption field.
25. **Unknown image create** (network, 5xx, unreadable 201): "may have been saved", `mediaId` and place kept, the next press does step (b) first. If found, no create; when found in a part other than the one now chosen, the message names the part where it is, and the next "Save image" creates it in the chosen part.
26. **Unknown crop. Engineer must look.** The server gives the client no way to find that file, so nothing is held and the next press by the teacher crops again: one unused library file remains for each lost crop answer, removed by the clean-up; never a second item.
27. **Unknown exercise create:** exactly R6-S8; the next Save sends only the exercise, never the crop or the image.
28. **Image saved, later.** The status line also shows in a later draft of the same region, page and course (after "Discard"). A draft of another course shows the unchecked checkbox and uses the held `mediaId`. In the image form the same region saved again uses it too: a chosen part that already has an item with it gets nothing created; another part gets one item. When the form creates nothing for that reason, the typed caption is compared with the stored one: blank (whatever is stored, since nothing typed is lost) or equal, it ends as a save and the form says the image is saved; else the form, region and caption stay and a neutral message says the caption was not added, with "Open the item". The form's "already saved" message goes with a changed region, a page change, "Cancel", "Done" and the next "Save image".
29. **After a success** of either flow the region is cleared, so the picture is dropped too.
30. **Double press:** one chain at a time (in-flight ref), in both flows.
31. **Crop 404.** The crop's page and fractions are taken when the draft opens, or when the form's save starts, and kept, so a draft whose import is gone still sends the crop and gets the text. Image form: the import is read again as R7-S5 does: gone, the viewer's own state; else the generic text with the form kept. Draft: the "no longer available" text, the draft stays.
32. **Crop 409 `IMPORT_NOT_READY` in the form:** the re-read of R7-S6 is reused (decided with 31, which already reads the import); in a draft the text only.
33. **Crop 400 on `rect.*`:** image form: the too-small message by the image, focus on the selection, as R7-S4; draft: generic text. 413: generic.
34. **Item list or create 404** (lesson, part or course gone): the texts and re-read of R6-S7 in both flows.
35. **Page change with the form open:** the region goes, form and caption stay. Drag, corners and keyboard work with the form open.
36. **Course select** in the form is the mode's own course; changing it re-reads lessons and parts. With no course chosen the lesson and part selects are empty and disabled, and nothing is read; when the course is found gone, focus goes to "Course". The last lesson and part used in either flow are chosen next time for the course used last, not for each course.
37. **Around other states.** While an extraction runs "Save as image" is disabled; while a draft is open the form cannot be opened.
38. **Leaving during the chain:** the running call is not aborted, no further one starts, a late answer does nothing.
39. **A chain that ends after the import turned "not available":** the saved message still shows there.
40. **Printed answers. Engineer must look.** When the draft's `answerSource` is `page`, a hint stands under the checkbox: "The answers are printed in this region: students will see them in the image." The box stays unchecked and allowed. No hint for `suggested` or none, and none with "Save as image", where nothing is known.

Research angle (agreed by the main agent on delegation): the UI of the region mode for saving an image (screens, states, copy, partial failures). Conclusion: no new dependency, token, identity or backend change; the image form takes the setup column; the two-request save is made safe by keeping the crop's `mediaId` and settling an unknown image create from the part's item list.

## Why

A teacher cannot bring a picture of the textbook page into a lesson from the region mode: a drawing, a picture task or a region no extractor reads is lost, although the crop endpoint exists (#593).

## What Changes

- "Save as image" in the region mode: a form (course, lesson, part, optional caption) that crops the region and creates an `image` item.
- A checkbox on the draft that saves the region as an image item just before the exercise, with a hint when the region has printed answers.
- "Save the region as an image instead" in the alert of a failed draft.
- Failure texts for crop and image create in `en` and `ru`; nothing that succeeded is repeated.
- `ui/EditorPane` takes optional values for its banner text, and `ui/ErrorWithRetry` an optional second button.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-import`: ADDED R11 (save as image), R12 (image with the exercise), R13 (fallback and errors); MODIFIED R6, whose "one request for one press" no longer holds with the box checked.

## Out of scope

Editing the crop; several regions at once; alt text in this flow; reading `Retry-After`; any backend change.

## Impact

- Frontend only: `pages/ImportPage.tsx` and its region files (`ImportRegionSetup`, `ImportRegionFailure`, `ImportRegionDraft`, `ImportRegionPickers` among them), `api/imports.ts`, `ui/EditorPane.tsx`, `ui/ErrorWithRetry.tsx`, `i18n/en.json`, `i18n/ru.json`, `e2e/importRegion.spec.ts`.
- Uses `POST /api/teacher/imports/{importId}/pages/{n}/crop` and the item list and create calls as they are. No new dependency, no migration.
