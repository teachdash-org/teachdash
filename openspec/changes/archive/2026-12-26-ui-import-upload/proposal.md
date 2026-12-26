# Upload a page for import, list the imports and view their pages (issue #501)

## Clarifications

Unattended run: the questions were not put to the engineer. Items 1-37, O1 and O2 were each decided by the main agent on the engineer's delegation.

1. The viewer is a child route, `/teacher/imports/:importId`. It departs from the issue's single route. Decided by the main agent on the engineer's delegation.
2. No rail item is current on the import screens. A `design-code.md` text that would make "Courses" current goes to "Decisions to check". Decided by the main agent on the engineer's delegation.
3. With `courseId` and `lessonId` the list page offers "Back to the lesson"; the viewer offers "Back to imports". Both query parameters are kept on every link between the pages (#502 and #503 read them). Decided by the main agent on the engineer's delegation.
4. The entry is a quiet "Import from a file" in the lesson head, with the unsaved-changes guard, as a small edit of `LessonPage.tsx`. Decided by the main agent on the engineer's delegation.
5. The upload starts on pick, drop or paste. Decided by the main agent on the engineer's delegation.
6. After success the teacher stays on the list, with a success line and "Open". Decided by the main agent on the engineer's delegation.
7. An upload error is a focused banner above the zone; "Try again" only for a network or unknown error. Decided by the main agent on the engineer's delegation.
8. A drop outside the zone must not make the browser open the file. Of several files the first is taken, and a visible text says that one file is imported at a time. No leave guard during the upload. Decided by the main agent on the engineer's delegation.
9. An import of one page has no thumbnails and no pager. Decided by the main agent on the engineer's delegation.
10. The page is always fitted to the width, never enlarged, with no toggle. The issue's "zoom to fit width" can be read as a toggle. Decided by the main agent on the engineer's delegation.
11. Left and Right arrows work only while focus is in the viewer. Decided by the main agent on the engineer's delegation.
12. The list shows date, status, contents, expiry and "Delete", with no thumbnails. Decided by the main agent on the engineer's delegation.
13. A processing row re-reads the list page every 3 s and the viewer polls the import every 3 s; both stop on `ready` or `failed`, when the page is left and while the tab is hidden. Decided by the main agent on the engineer's delegation.
14. The selected thumbnail looks as the design sources say. Decided by the main agent on the engineer's delegation.
15. A 409 carries no used amount: the page reads `/limits` again; if the used amount is in no answer, only the allowed amount is shown. This departs from the issue, where the 409 itself names the used amount. Decided by the main agent on the engineer's delegation.
16. The issue's reason "never a `blob:` image URL because of the CSP" is out of date (the CSP allows it), but the canvas way stays: it is what the issue asks for. Decided by the main agent on the engineer's delegation.
17. One PR. It is split only if the spec critic finds it above the limit: upload, list and lesson button first, then the viewer. Decided by the main agent on the engineer's delegation.
18. The selected page is the query parameter `n` (from 1, absent = 1); a wrong or too large value is rewritten to page 1 with replace. A page change is a replace, not a new history entry. Decided by the main agent on the engineer's delegation.
19. While an import is `processing` the viewer shows only the text with `pagesRendered` when it is a number; thumbnails, pager and image appear on `ready`. Decided by the main agent on the engineer's delegation.
20. A failed poll in the viewer keeps what is shown and the next read follows 3 s later; a 404 shows "not available" and stops. In the list a failed poll shows the normal load error with "Try again" and polling waits for its success. Decided by the main agent on the engineer's delegation.
21. A second file (pick is disabled; drop or paste) during preparing or upload is not sent, the running one goes on, and the "one file at a time" text shows. Paste is ignored while a dialog is open. Decided by the main agent on the engineer's delegation.
22. When `/limits` fails, the upload part shows a load error with "Try again" and no upload control; the list works on its own. Decided by the main agent on the engineer's delegation.
23. The client offers only the types it knows (JPEG, PNG, PDF) that `/limits` lists. A full quota is not refused on the client: the server's 409 decides. Decided by the main agent on the engineer's delegation.
24. `useVocabularyList` gets a small options argument (announcement text, focus target instead of the search field); its name and its existing tests stay. No second list hook. Decided by the main agent on the engineer's delegation.
25. An unknown `status` is a malformed answer (load error), as the other parsers do. Decided by the main agent on the engineer's delegation.
26. An image the browser cannot decode has its own "could not be read" text and nothing is sent. A re-encoded file over `maxBytes` gets the too-large text. Decided by the main agent on the engineer's delegation.
27. Polling pauses while the tab is hidden (pattern: `api/useReachability.ts`) and reads at once when it is visible again. Decided by the main agent on the engineer's delegation.
28. One PR with both pages: a cut would leave "Open" and the row links dead, and #502 needs the viewer (with 17). Decided by the main agent on the engineer's delegation.
29. From 64rem the thumbnail column is sticky, at most as high as the visible area, and scrolls on its own; the current thumbnail is scrolled into view inside its strip (both layouts) without moving the document. The document still scrolls for the image. Decided by the main agent on the engineer's delegation.
30. After a cancel, a network error, an unknown error or an unreadable 201 page 1 of the list (see 35) and the limits are read again, and no text claims that the file was not stored. Decided by the main agent on the engineer's delegation.
31. "Try again" on a failed page image reads the import again first: 404 gives "not available", a lost session goes to login, otherwise the image is loaded again. A failed thumbnail shows its page number. Decided by the main agent on the engineer's delegation.
32. Dates of imports show seconds. The list has a top and a bottom pager and no count beside the title. The e2e scenario of drop and paste (R1-S21) is dropped. Decided by the main agent on the engineer's delegation.
33. The viewer's toolbar row exists as a place also for a one-page import (for #502); it renders nothing while it has no control. Decided by the main agent on the engineer's delegation.
34. Focus stays on a control that survives the re-read of the list; when the focused row leaves the list, focus goes to "Choose file", else the h1. Decided by the main agent on the engineer's delegation.
35. The re-read after a cancel or a failed upload shows page 1, as after a success, so "Check the list" is true. Decided by the main agent on the engineer's delegation.
36. After "Try again" on the page image, focus goes to the image area group (the viewer region of the arrow keys) when focus was on the button; the "Try again" of a failed import read gives focus to the h1 in the same way. Decided by the main agent on the engineer's delegation.
37. F19 (shot list) and F20 (sticky column) of the second spec critic round repeat the classes of F3 and F2, so by the re-review rule they get no further fix round: a follow-up issue holds them. Decided by the main agent on the engineer's delegation.
38. Code phase, instead of the follow-up of 37: the three points of #1160 are done in this PR. The sticky thumbnail column always ends inside the window, also with the document at its top; the shots show a failed thumbnail; a "Try again" in the viewer that is answered with 404 gives focus to the h1. The approved scenarios stay as they are. Decided by the main agent on the engineer's delegation.
39. A click on a thumbnail or a pager button gives it focus in every browser (Safari does not do it by itself), so Left and Right work after a click. Decided by the main agent on the engineer's delegation.

- O1. The `processing` and `failed` states are built to the field names of #548 as written there; #548 is told the names only if they differ from its issue. Decided by the main agent on the engineer's delegation.
- O2. The capability is `web-import` with R1-R3; the entry button is a scenario of R1. Decided by the main agent on the engineer's delegation.

## Research

- `frontend-researcher-1`: the backend contract, reuse, screens and copy. Conclusion: one frontend change with no new dependency, token or identity; JPEG and PNG work on main today, PDF and `processing`/`failed` follow #548 and are mocked; no file name is stored, so a row is told apart by date, type and page count; three requirements in one PR.

## Why

The backend stores page images for import (#439), but a teacher has no screen to put one there, and #502 and #503 need a viewer to build on.

## What Changes

- A quiet "Import from a file" link in the lesson page's head.
- A teacher page `/teacher/imports`: upload by picker, drop or paste with re-encoding, limits, progress, cancel and errors; the list of imports with paging and delete.
- A teacher page `/teacher/imports/:importId`: the page viewer with status.

## Capabilities

### New Capabilities

- `web-import`: the teacher's upload, list and page viewer of imported files (R1-R3).

### Modified Capabilities

Only the statements of the lesson head's tab order, control count and labels, which gain the new link; no requirement text changes.

- `web-content-items`: R1, R14, R21.
- `web-content-structure`: R9, R20.
- `web-homework`: R1.

## Out of scope

- Selecting a region (#502), drafting pages (#503), saving a region as an image (#594).
- Any backend change, including PDF rendering (#548).
- A new rail item, dependency or token; a zoom control; renaming an import.
- Editing `.agents/design/`.

## Impact

`frontend/` only: two routes, `api/imports.ts`, `media/prepareImage.ts`, new `ui/` components, `pages/useVocabularyList.ts`, `pages/LessonPage.tsx`, `en.json`, `ru.json`, Vitest and Playwright tests; `web-import` in `scripts/check-scenario-coverage.sh`. No migration, endpoint or configuration.
