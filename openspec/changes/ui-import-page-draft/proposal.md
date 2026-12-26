# Proposal

## Clarifications

Every item below is decided by the main agent on the engineer's delegation (unattended run). "DQn" is a design question of `frontend-researcher-1`, "Nn" of `frontend-researcher-2`; `design.md` holds the texts and the mechanics.

1. #438 (import spike) stays under Depends on and stays open: the owner decided that it blocks nothing. The whole-page route is built as if its comment said GO.
2. The contract is the one of #443 on `main` (merged as `e0a723aef`). No backend change.
3. One change with R8, R9 and R10 and a modified R3; no split. If a critic finds it too large for one review, R10 is split off.
4. DQ1: a select mode entered from the toolbar, with a native checkbox per undrafted page under its thumbnail; the thumbnail still opens the page. Escape does not leave the mode.
5. DQ2: on a one-page import the button opens the dialog at once; drafted, it is disabled with the reason.
6. DQ3: "Select all" ticks at most 40 undrafted pages; "Choose a lesson" with none ticked stays enabled and says what is missing.
7. DQ4, DQ5: drafted pages carry a badge and no checkbox; the select mode is not offered in the region mode or with an open draft, and the selection is dropped on leaving with no question.
8. DQ6, amended by item 22: "Add pages to a lesson" is disabled while the shown draft is active. A shown result is not replaced by another tab's draft.
9. DQ7, DQ8, DQ9: a dialog with course and lesson; a lesson with 20 parts sends nothing, a nearly full one says how many pages fit; a static notice says that students with the lesson open see each page, also as images that may show printed answers. No student count, no confirmation step.
10. DQ10, DQ11: one panel with a progress bar and one row per page; one live region, and the end said once.
11. DQ12: polling every 3 s with `usePolling` and `now: true`, no hand-made first read; also a cancelled draft with a page still running.
12. DQ13, N1: "Stop adding pages", no confirmation. The text promises nothing: "Page N is still being read and may still be added."
13. DQ14, DQ15: a summary, a link to the lesson and "Convert by region" per page with image items; "added" counts pages with a part. The image items are kept.
14. DQ16: "Convert by region" starts the region mode (`select=1`). A link without `select=1` does not, as before (R10 says both).
15. DQ17, DQ18, DQ19: a failed drafts load is an error with retry and disables only the new button; each refusal of the start has its way on; the name is "Add pages to a lesson", not "Draft pages".
16. C0b: the drafts are read only when the import is `ready`; course and lesson titles only when there is a draft to show, so R5-S1 stays true.
17. C1: the shown draft is the newest `queued` or `running` one, else the newest one, whatever its end. If the newest is `cancelled`, its own read tells whether a page still runs; an older cancelled draft with a running page is not looked for. After "Close" the panel is gone until a reload or a new start and no older draft takes its place, except a queued or running draft found by the last list read, which is shown.
18. C2: when a followed draft ends the list is read once more, for the marks only. The result stays until "Close".
19. C3: following ends with the draft and when the page is left; an answer for another draft or after leaving is ignored; a failed read keeps what is shown and tries again. A draft answered 404 reads the import again. While the region mode or an exercise draft is open the panel is hidden, following goes on and announces nothing.
20. C4: a press is blocked while busy. After a network failure, a 5xx, `DRAFT_RUNNING` or `PAGE_ALREADY_DRAFTED` the list is read again; a draft not known before the press, of the chosen lesson, with every chosen page in `draftedPages` is this press and is shown as after a 202. Else the dialog keeps its values with the failure's message. A draft of another tab found this way is shown once the dialog is closed; the select mode ends then and focus goes to the panel heading.
21. C5: `PAGE_ALREADY_DRAFTED` that is not this press reloads the marks and unticks the taken pages; with none left ticked the dialog and the mode close and the message is announced.
22. N2: a stopped draft with a running page counts as active until that page ends: "Add pages to a lesson" stays disabled with the reason.
23. C6, C8: a plain click of "Convert by region" is handled in place with replace. `select=1` is consumed when the import is ready: removed by replace, the mode started, the course set from the address over an earlier choice, the held lesson and part forgotten. Not started, only removed: a page too small, a wrong `n`, a failed or missing import. The kept course and lesson of the address are then the drafted ones.
24. C7: the panel is hidden in the region mode and while a draft or image form is open; `select=1` reaching an open mode is only removed.
25. C9: the held picture does not know the image items of a page draft; named in the design, no new text.
26. C10: each failed page has its own text in its row. A draft that ended `failed` has one danger banner with the code of its last page; pages without a part carrying it read "Not added".
27. C11, C12, C13, C14: focus targets, announcements, the headings "Adding pages to “X”", "Pages for “X”" and "Added pages", and counted texts in colon form, as `design.md` lists them.
28. C15: the panel of an ended draft stays while pages are chosen for the next one; a new start replaces it.
29. N3: a shown draft whose lesson or course is gone shows the panel without the lesson name and links.
30. N4: R3 is modified: "Add pages to a lesson" stands after "Select exercise" in the tab order of R3-S13. Every other step and assertion of the scenario stays.
31. C16, C17: a new e2e file with mocked import and draft requests, never a real provider; existing mocks that open a ready import get a stub of the drafts read, which changes no assertion.

### Engineer must look

- One followed draft at a time in the UI, although the server allows one per lesson (item 8), and a stopped draft's running page blocks a new start (item 22).
- Printed answers can be seen by students in image items (item 9).
- "Stop adding pages" asks no confirmation, and the running page may still be added (item 12).
- The name "Add pages to a lesson" departs from the issue's wording (item 15).
- An ended draft stays visible after a reload (item 17).
- R3-S13, an approved test, gets one more tab stop (item 30).

### Routine

- Only one draft is reachable in the panel: results of older drafts of the file are not listed (their pages keep the "Added" mark).
- The import delete dialog does not say that a running draft stops.

## Why

#443 drafts whole pages of an import into a lesson, but only through the API. A teacher needs to choose pages in the viewer, start the draft, follow it and act on what could not be read.

## What Changes

- The viewer gets "Add pages to a lesson": a select mode on the thumbnails (a dialog at once for one page), then a course and lesson, then one page draft.
- A panel follows the draft: progress, per-page status, counts and failure texts, "Stop adding pages", and it comes back after a reload.
- The result links to the lesson and, per page with image items, to "Convert by region", which starts the region mode on that page.
- The tab order of the viewer gets the new button after "Select exercise".

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-import`: ADDED R8 (choose pages and start), R9 (progress, stop, reload), R10 (result and "Convert by region"); MODIFIED R3 (tab order of R3-S13).

## Impact

- `frontend/` only: the import viewer page, a new API module, new hooks, a dialog and a panel, `en.json` and `ru.json`, Vitest files and `e2e/importDraft.spec.ts`; stubs in the existing import tests.
- Uses the #443 endpoints as they are. No backend change, migration, dependency, token or identity.
- No page text, course or lesson title or draft content goes into a log or an outside request.
- Depends on #443, #501, #502, #594 (all on `main`) and #438 (blocks nothing, item 1).

## Out of scope

- Editing the drafted lesson (the lesson builder does it) and deleting the image item.
- Listing older drafts, following several drafts, showing drafts of other imports.
- Saying which lesson or import blocks `DRAFT_RUNNING`, the number of students of a lesson, and why a draft waits.

## Research

- `frontend-researcher-1` (the UI and the #443 contract): buildable as one frontend change with no new dependency; the contract differs from the issue (running drafts are per lesson, Cancel lets the running page finish, 12 page failure codes, no course or lesson in the status answer).
- `frontend-researcher-2` (the contract on the branch of #443): the facts hold; the running page of a stopped draft may also fail, a draft can name a deleted lesson, and R3-S13's tab order is affected.
