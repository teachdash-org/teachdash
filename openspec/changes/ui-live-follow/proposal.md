# Proposal

## Why

A teacher and students each have a page for a running live lesson, but nothing brings the students to what the teacher is talking about. The backend already stores and streams the session's current part and item (#446). Issue #507 asks for the controls on the teacher's page and for the student's page to follow them.

## Clarifications

Unattended run. Spec and code gates, archiving and questions are delegated to the main agent. There is no tests gate.

### The engineer's standing decisions

- No token, radius, shadow or dependency is added or changed (C5, C16). A part that needs one is left out and logged in "Decisions to check".
- From the issue: strings in `en` and `ru`; every screen works at 360 CSS px and by keyboard; the backend checks access, the UI only hides what the user cannot do.

### Decisions the engineer must look at

- **D1. The teacher moves the page while the student types, has a dialog open or records.** Scroll anyway, never move keyboard focus. Decided by the main agent on the engineer's delegation. Reason: the issue's literal text, and the easiest to undo. Rejected: holding the scroll while a text field has focus, a dialog is open or a recording runs.
- **D2. The target was added after the student loaded the page.** Go to the part if it is known, else stay; no lesson re-read; follow-up issue #1223 shows the content. Decided by the main agent on the engineer's delegation. Reason: a state causes no read of the lesson (R6-S9), and the easiest to undo. Rejected: one in-place lesson re-read.
- **D3. The "switch" is the existing native checkbox (`Choice`) "Following the teacher"; no drawn switch.** This departs from the issue's word "switch". Decided by the main agent on the engineer's delegation. Reason: a drawn switch needs a new radius (C5). Rejected: a drawn switch; a checkbox with `role="switch"`.
- **D4. A changed existing test: the press loop of R2-S10 is narrowed to the item blocks.** The loop covers the item blocks only; the follow buttons stand beside them (D19), so it needs no exception. Its THEN and assertions do not change; a fresh `reviewer` checks that test diff in the code phase. Decided by the main agent on the engineer's delegation. Reason: the new buttons, which are in `main`, send a write, so pressing every button in `main` no longer tests what the scenario says. Rejected: keeping the follow buttons out of `main`, which this layout cannot do.
- **D5. A sticky bottom bar, like the homework bar, holds the checkbox and "Go to the teacher's place".** Existing tokens only; if it needs a new token, radius or shadow, it falls back to the page head and that is logged. Decided by the main agent on the engineer's delegation. Not the easiest to undo. Reason: in the head the controls are off screen exactly when the student has scrolled away. Rejected: the page head.
- **D6. `aria-disabled` on a press that would change nothing** ("Focus" on the focused item, "Bring students here" on the current part with no focused item); "Clear" and then "Focus" calls students back. Decided by the main agent on the engineer's delegation. Reason: a press that sends nothing must not look as if it worked. Rejected: keeping them enabled and sending.

### Routine decisions

Each was decided by the main agent on the engineer's delegation.

- **D7.** One scroll on both pages: "opens the part" is a scroll to its heading or to the item; the jump is always instant, which also covers reduced motion. Reason: both pages show all parts in one scroll. Rejected: a smooth scroll where motion is allowed.
- **D8.** "Go to the teacher's place" moves focus to the target heading or item; ticking the checkbox jumps, with focus staying on the checkbox. Reason: focus never falls to `<body>`. Rejected: an automatic jump moving focus.
- **D9.** Jump and announce only when the state differs from the last one applied; the first state after load always applies, once the lesson is shown. Reason: a network blip must not move a student who scrolled away. Rejected: jumping on every `state`.
- **D10.** The checkbox lives in page memory only (on again after a reload). Marks stay visible while following is off. Scrolling away while following gives no button. Reason: "on by default", and the issue ties the button to "off". Rejected: `sessionStorage`.
- **D11.** "Bring students here" clears the focused item. One "Clear" beside "End live lesson", in the head and not at the mark; when it is shown is D17. Rejected: a "Clear" at the mark.
- **D12.** During a write the pressed button is disabled and reads "Sending…", then gets focus back (a "Clear" that is gone: D17); the other follow buttons ignore presses. A lost connection disables nothing. Reason: the design's loading and focus rules. Rejected: `aria-disabled` with no busy label.
- **D13.** The teacher's marks come from the stream; on 204 the sent value is applied only if no event arrived since the press. The buttons work before the first state (no mark then). Reason: one ordered source, which also covers a lost stream. Rejected: marks from the writes alone.
- **D14.** 404, 400 and `ITEM_TEACHER_ONLY`: read the state again and say "That part or item has changed. Reload the page."; 409 or a 404 of that read: the existing ended state; another error or a failed read: an alert, marks unchanged. A stale item stays listed until a reload. Reason: refreshing the teacher's lesson in place is extra work. Rejected: that refresh.
- **D15.** A polite status region of its own on each page. The student hears "Your teacher moved to: {place}" only while following; the teacher hears own successes only; "Clear" is silent. Reason: the shared slot is overwritten by "Connection restored.". Rejected: the shared slot; assertive alerts.
- **D16.** The highlight is a 3px accent bar, an accent-subtle fill, a badge with a word and `aria-current="true"`; the buttons are quiet word buttons with no icon; the copy is as in design.md "Copy". Reason: never colour alone, and no icon of the set means "bring here" or "focus". Rejected: icon buttons.

### Decisions after the spec critique

Each was decided by the main agent on the engineer's delegation. D17 to D19 are for the engineer to look at.

- **D17. "Clear" is shown only while a part or item is set; when it disappears while it has focus, focus goes to the `h1`** (the rule of R3). This replaces "always present, `aria-disabled`" of the first D11. Reason: R3 and its scenario R3-S11 ("nothing is disabled") stay as they are, with no MODIFIED requirement. Rejected: MODIFIED R3, which overlaps PR #1225 and weakens an assertion; a "Clear" that is always enabled.
- **D18. One change covers two pages**, the teacher's and the student's live page, an exception to "one page or one dialog flow". Reason: the teacher's buttons alone would do nothing for students. Undo: split R11 and R12 into a second issue. Rejected: that split now.
- **D19. The follow buttons stand beside the item block, not in it, so R2 gets no delta; changed existing tests: the exact-count assertions of R2-S2 and R2-S3 get a third, empty status region.** Their THEN does not change. A fresh `reviewer` checks these edits with that of D4 in the code phase. Reason: "sending nothing entered there" of R2 and R2-S10 stay true, and the page has a status region of its own (D15). Rejected: MODIFIED R2; the shared status slot.
- **D20 (routine). The rest of the critique:** focus goes to the checkbox when a focused "Go to the teacher's place" is taken away, with no scroll; a focused control is scrolled clear of the bar (`useKeepFieldClear` and a scroll margin); "Clear" does not wait for the lesson, and the student's bar stands only while the lesson is shown; a write and a re-read are aborted after 10 s; the focused item's block is a named group; three shots are added; "the place differs" is measured from the last place applied while following; the bar stands at the end of a short lesson, else at the window's bottom. Existing tokens only. Rejected: leaving any of these to the implementer.

### Decisions in the code phase

Decided by the main agent's orchestrator in an unattended run.

- **D21. The text of the approved scenario R11-S12 changed: "nothing scrolls" became "the follow logic scrolls nothing".** Reason: at the end of the lesson the `h1` gets focus (the rule of R6) and a browser scrolls to it; the test keeps every assertion; undo by focusing the `h1` with `preventScroll`. Rejected: stopping that scroll, which changes shipped behaviour.
- **D22. R11-S11 also names a lesson with no parts among the cases without a bar.** Reason: it was built so. Rejected: leaving the case out of the scenario.
- **D23. When "Go to the teacher's place" makes the bar taller, a focused control that the bar left clear and now covers is scrolled clear**; not a control already partly under it, nor an item block or a heading. Reason: the taller bar must hide no focused control, and with following off the page must not otherwise move. Rejected: revealing on every appearance of the button.
- **D24. The ring of a highlighted part heading is kept whole by moving the edge between the two fills.** Reason: it uses tokens only and leaves the stacking as it is. Rejected: `z-index`, which put the heading over the bar or an open menu.

- **D25. After `ui-live-answers` (#506) was merged in (not rebased).** One function numbers items for the counters and for following (place among the part's shown items); the follow row is a slot of its own (`itemBefore`) before the item block, and #506's number and counter stay under the title (`itemExtra`); the lists of status regions in R2-S2 and R2-S3 have a fourth empty entry. Decided by the main agent on the engineer's delegation. Reason: both changes' scenarios hold with no MODIFIED requirement. Rejected: a rebase; the counter in the follow row.

Rule of the coordinator: keep the edits in files that #506 also changes as small as possible (own hooks and components, generic slots).

### Research angles

- UI (`frontend-researcher`): buildable on both pages with no backend, token or dependency change; R10-R12 can be ADDED with no requirement contradicted; the existing test of R2-S10 must be narrowed; the student's lesson must not be reloaded (typed text would be lost); "opens the part" means scrolling to it, as both pages show all parts in one document.

## What Changes

- Teacher's live page: "Bring students here" on each part, "Focus" beside each shown item, "Clear" in the head while a part or item is set, marks of the current part and item, and the write's progress and failures.
- Student's live page: it follows the teacher's part and item, highlights and announces them, and has a bottom bar with "Following the teacher" and "Go to the teacher's place".
- The page takes the current state on join and after a reconnect.
- New strings in `en` and `ru`.

## Out of scope

- Showing content added after the student loaded the page: follow-up issue #1223.
- Refreshing the teacher's lesson after it changed (the page asks for a reload).
- Answer counters and results (#506), drafts, the group shortcut (#606).
- Any backend change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-live-lesson`: ADDS R10 (teacher controls), R11 (the student follows) and R12 (join, reconnect, cleared state, reduced motion). No existing requirement changes.

## Impact

- `frontend/src`: the two live pages, the two lesson-part renders (optional slots), the item block, new hooks and `ui` components, the live API file, `en.json`, `ru.json`.
- The `Page` component gets optional handlers, so the student's page can keep a focused control clear of the bar.
- Existing tests that change, THEN unchanged (D4, D19): the press loop of `[web-live-lesson/R2-S10]`, and the status-region lists of `[web-live-lesson/R2-S2]` and `[web-live-lesson/R2-S3]` (`['', '']` becomes `['', '', '']`, and `['', '', '', '']` with #506's answer region, D25).
- #506 changes the same teacher page in parallel; this change merged `main` (D25).
- Uses the existing `PUT` and `GET /api/teacher/live-sessions/{id}/state` and the `state` and `state-changed` events. No dependency, no migration.
