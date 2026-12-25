# Show the teacher's earlier check after an answer is sent again

Issue #580. Frontend only.

## Clarifications

Run: unattended. The spec gate, the code gate, the archived tick and all questions of #580 are
delegated to the main agent. The final review and a merge are never delegated.

### The engineer's answers of 2026-12-24

- E1. No edit under `.agents/design/`. If the design code contradicts the issue, follow the
  issue and log it under "Engineer must look".
- E2. No new dependency.
- E3. No new or changed design token, radius or shadow. If not buildable from existing tokens:
  QUESTION, the issue parks.

Default from the brief: the #495 "Save" point (it would MODIFY `web-homework` R15) stays out,
"Engineer must look".

### Decided by the main agent on the engineer's delegation

Options and reasons: the frontend research (`frontend-researcher-1.md`).

- D1. One new shared component `ui/EarlierCheck`, rendered in `AnswerReview` (teacher pages) and
  in the result block of `AnswerFrame` (student pages); no page copy. The API parsers
  `readStoredAnswer` and `toResult` read `previous` (a required field, `| null`), tolerant of
  malformed parts.
- D2. Teacher place: between the answer and the verdict buttons ("before judging the new
  answer"). Student place: last in the result block, after the current comment, before "Answer
  again".
- D3. Quieter: a flat block under a divider, muted icon, word and text, no box, no status
  colour, no heading element (a group labelled by its title), always open, no live region, no
  tab stop. ENGINEER MUST LOOK (the muted verdict departs from the result tones of the design
  code).
- D4. Words: the app's existing "Correct" / "Not correct" (specs, #135), not the issue's "Not
  quite": one verdict has one word. ENGINEER MUST LOOK.
- D5. Order: title, "For the answer sent <date>", verdict with date, comment with date. An
  unparsable date is left out. Nothing usable in `previous`: no block.
- D6. The block stays with a typed unsent change, `itemChanged`, redo, locked, teacher-only and
  an unknown type on the teacher side.
- D7. After a resubmit the existing re-read shows it at once; after a failed re-read (partial
  state) there is no block.
- D8. The restart sentence is always shown, as a second paragraph worded "Any earlier check ..."
  (MODIFIES `web-student-content` R8-S2, R9-S2, R9-S5); showing it only with `previous` needs
  more page state.
- D9. The e2e test of R6-S9 changes with its MODIFIED scenario: the current comment box is gone
  and the earlier check shows the old comment. It is edited without a run, its first run is on
  `main`. No assertion is dropped. ENGINEER MUST LOOK.
- D10. The second comment on #580 (focus scrolled away) is taken in: after the acted row is kept
  in place, a focus that the same re-read moved is brought into view (`scrollIntoView` nearest,
  instant). Keeping the row stays, so R9-S9 holds. MODIFIED `web-course-students` R9 with the
  new scenario R9-S11, a Vitest proof of the call order; visibility itself goes to the live
  check. ENGINEER MUST LOOK.
- D11. The first comment on #580 (a "To redo" item with a right answer has no "Save") stays
  out: it MODIFIES `web-homework` R15, outside the range. ENGINEER MUST LOOK.
- D12. `web-course-students` R6-S6 says "nothing of `previous` ... is shown": MODIFIED to "of
  `previous` only the earlier check of R14; nothing of `itemChanged`"; the e2e fixture in
  `studentResults.spec.ts` gets the real shape of `previous`. ENGINEER MUST LOOK.

The copy table of the research is accepted as it is, with the verdict words of D4.

Overlap check: this change MODIFIES `web-course-students` R6, R9 and `web-student-content` R5,
R6, R8, R9. No open PR (#1138, #1135, #1114, #1098) modifies one of them: no overlap. `web-homework`
R13 and R16 are modified by open PRs and are not touched here.

### After the first spec critique

- D13. F1-F4 of `frontend-spec-critic-1.md` are fixed as recommended (decided by the main agent
  on the engineer's delegation).

### During the code phase

- D14. The typed fixture of `src/items/photo-answer/Upload.test.tsx`, not named at the spec
  stage, gets `previous: null` too: the type check fails without it. No assertion changes
  (decided by the main agent on the engineer's delegation). ENGINEER MUST LOOK.
- D15. `src/confirmationDialogs.test.tsx`, `web-client` R50-S1, not named at the spec stage,
  expects the full description of both restart dialogs, so it gets the second paragraph of D8.
  Its THEN (the description is the body text) stays, and so do its assertions (decided by the
  main agent on the engineer's delegation). ENGINEER MUST LOOK.
- D16. Shot 11 is added after the first visual review: a typed, unsent change beside the earlier
  check (D6) (decided by the main agent on the engineer's delegation).

### Research angles and conclusions

The brief agreed one angle; one `frontend-researcher` ran.

1. UI of the earlier check: the backend already sends `previous` on every answer read
   (`answers` R22) and only two frontend parsers drop it; one shared component in two places
   covers all four pages; a student resubmit shows it at once through the existing re-read; no
   `web-homework` requirement changes; the restart dialogs need one paragraph; the focus point
   of #580 is true by reading the code and has a small fix.

## Why

When a student sends an answer again, the teacher's verdict and comment disappear from every
page, although the backend keeps them. The teacher judges the new answer without seeing what was
said before, and the student cannot check the new attempt against the comment.

## What Changes

- The results page and the homework review page show the earlier check of each answered item,
  before the verdict buttons.
- The student's lesson page and homework page show it at the end of the result block.
- Both restart dialogs say that an earlier check is removed too.
- On the results page, focus that a re-read moved is brought into view after the acted row is
  kept in place.
- The same in Russian, on phones, by keyboard and at 200% zoom.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-course-students`: ADDED R14 (the earlier check on the teacher's pages); MODIFIED R6
  (scenario S6), R9 (the focus exception, new scenario S11).
- `web-student-content`: ADDED R14 (the student sees the earlier check), R15 (Russian, phones,
  keyboard, all four pages); MODIFIED R5 (the once-only result
  is the current one), R6, R8, R9.

## Out of scope

- Any backend, API or database change.
- More than one earlier review (only the latest kept one exists, `answers` R21).
- "Save" on a "To redo" item with a right answer (D11).
- The earlier answer itself, and the earlier check in the "To check" list and the lesson
  preview.
- New dependencies, tokens, radii or shadows; edits under `.agents/design/`.

## Impact

`frontend/` only: the two answer parsers, a new `ui/EarlierCheck`, `ui/AnswerReview.tsx`,
`ui/AnswerFrame.tsx`, `ui/RestartDialog.tsx`, the two teacher pages, `en.json`, `ru.json`, and
the existing tests listed in design.md.
