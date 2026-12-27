# Proposal

## Why

The student's answer frame and the live page keep several states about one stored answer, and every
page read, own read, load and teacher reset has to correct each of them. A slow or failed read at the
wrong moment then shows an older verdict, brings back a removed answer or hides unsent work (issue
#1200, from the reviews of #1188). #596, #1263 and #1261 rewrite the same frame, so the root is fixed
first.

## What Changes

- The page holds one record per item, ordered by one counter. An older read is never applied, and a
  failed read writes nothing. The frame renders the record and keeps only the field (value, baseline)
  and what a refused or failed request said; a pending send is in the record.
- Visible changes, only under a slow or failed read or two devices:
  - a newer verdict is not replaced by an older result, and a failed own read then shows no error;
  - a removed or reset answer does not come back, and after a reset what is left counts as unsent;
  - an item remounted by "Reload" during its send stays busy with the sent value, takes no second
    send and shows how the send ended;
  - a save that fails after the homework turned read-only leaves the stored answer in the field;
  - a press on an untouched empty field sends nothing over an answer of another device;
  - a homework reset that removes the focused control leaves focus on the question heading;
  - the student's own removal is not announced as the teacher's;
  - a stored answer changed on another device makes a differing field count as "Not saved"; files
    deleted there leave the photo or recording field;
  - an all-blank submit causes no false "Answer removed";
  - on the homework page a failed "Try again" keeps the page when a read was applied meanwhile.
- A small extra fix, for a fault that is on `main` too: after a removal that answers when its item was
  remounted, the item is read again.
- No new copy, look, component, token, dependency or backend change, and no new request but that read.
  The typed text is never replaced by a read.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-student-content`: R4, new scenarios R4-S29 to R4-S32.
- `web-homework`: R13, new scenarios R13-S35 to R13-S39; R14, new scenarios R14-S15 and R14-S16.
- `web-live-lesson`: R6, new scenarios R6-S25 to R6-S36, one sentence of R6-S11 changed.

No requirement text changes and no requirement is added.

## Impact

`frontend/src` only: `ui/AnswerFrame.tsx`, new `pages/readOrder.ts` and `pages/answerStore.ts`,
`pages/useStudentLesson.ts`, `StudentLivePage.tsx`, `StudentHomeworkDoPage.tsx`,
`StudentLessonPage.tsx`, `StudentLessonParts.tsx`, `items/photo-answer/usePhotoList.ts`,
`items/voice-recording/View.tsx`, `items/registry.ts` and their tests. About 860 changed production
lines, one PR. The open PR #1349
also edits `StudentLivePage.tsx` and `StudentLessonPage.tsx`.

## Clarifications

The engineer is away. Every entry below was decided by the main agent on the engineer's delegation.
Where the issue's text and a decision differ, the decision holds.

- **A1** Is case 5 (409 `NO_ATTEMPTS_LEFT` on a submit) built? No, it is dropped: a submit no longer
  returns that code (#1289), so the issue's case 5 cannot happen. Its other form (409
  `RESTART_NOT_ALLOWED` treated as a homework lock) stays with #596, which lists it. The new state
  keeps the kind of a refusal, not a bare "locked", so that fix is easy.
- **A2** Two defects outside the issue's list, in scope? Yes, they have the same root causes and can
  lose data: a "Reload" that answers after a submit puts an older answer into the field (loads get an
  order number too); a photo or recording replaced on another device leaves deleted files in the
  field (the replaced answer is passed as removed).
- **A3** The all-blank submit with a later false "Answer removed": in scope only if the one stored
  entry solves it without extra code (checked by research, see A13).
- **A4** (LOOK) Case 6: what does the field show? It keeps the student's value, is never overwritten
  and counts as "Not saved"; the line "Result of your previous answer" stays. No new text and no new
  look, as the issue allows no visible change beyond its cases.
- **A5** Which stored answer becomes the baseline? Every stored answer with a new `submittedAt`,
  except the one the frame's own `PUT` returned: a finished unit may keep its old value (#1289), and
  a successful "Save" must not then say "Not saved".
- **A6** How is the lock test of the issue made to fail? Refuse with `HOMEWORK_LOCKED` and let the
  read bring another `submittedAt` with `locked: true`: the code change alone would not make it
  sensitive.
- **A7** Focus when a block disappears under it? It moves to the result line and never goes to
  `<body>`; focus that is elsewhere stays there. When no result line is left, as after a homework
  reset, it goes to the question heading (A21).
- **A8** Desktop shots? None, if the spec critic agrees that no state looks new; the reason is in
  design "UI design".
- **A9** Shape? One record per item in a store of the page (`pages/readOrder.ts`,
  `pages/answerStore.ts`); the frame renders it and keeps only the field (value, baseline) and the
  state of its request. A record inside the frame would leave two copies and lose #1263's queue on a
  remount.
- **A10** (LOOK, exception to A5) A blank field whose baseline is blank too does not take a new
  baseline: an empty field that the student never touched never says "Not saved", and its "Save"
  cannot store blanks over the answer of another device (enforced by A19).
- **A11** (LOOK, departs from the issue's "the number of its start") A read is numbered at its start;
  the result of a `PUT` or `DELETE` is numbered when its answer arrives: a start number would let a
  read that the server answered before the commit look newer.
- **A12** (LOOK) `web-live-lesson` R6-S11 says an own read is not taken when a re-read was applied
  while it ran; with start order the rule is "a re-read sent after it". The changed sentence goes to
  "Decisions to check".
- **A13** A3 is in scope through one guard: a `PUT` with `submittedAt: null` stored nothing.
- **A14** A request queue per item now? No, #1263 builds it on the store. The frame's handling of
  `NO_ATTEMPTS_LEFT` stays as it is, as #596 owns it.
- **A15** One PR of about 650 lines, below the split size; edits in `StudentLivePage.tsx` and
  `StudentLessonPage.tsx` stay small because of #1349. The estimate was about 810 lines after the
  first spec critique (A23) and is about 860 after the second.
- **A16** O1 to O5 are accepted. If OpenSpec refuses a changed title of R13-S27, the title stays word
  for word and the narrower meaning goes into its steps or a new scenario (LOOK).
- **O1** (corrected by A18) A `PUT` 200 adds no `sent` when a read that started after this send holds
  the same `submittedAt`: otherwise case 1 stays broken when the page read is applied before the
  `PUT` answers and the own read then fails. A read that started before the send does not cover it.
- **O2** (corrected by A18) A `PUT` 200 whose `submittedAt` is older than that of the held answer,
  brought by a read that started after this send (another device sent later), does not replace the
  held answer either; the field then differs from it and counts as unsent (A4, A5).
- **O3** (LOOK) The title of `web-homework` R13-S27, "An item the student did not touch is never
  "Not saved"", is no longer true for a filled field whose stored answer changed on another device.
  The title would be narrowed, its GIVEN, WHEN and THEN staying. `openspec validate --strict`
  refused the new title (it matches a scenario by its whole title), so by A16 the title and steps
  stay word for word: the scenario is about a content change, and the case of another device is the
  new R13-S35. The title is to be read in that narrower sense.
- **O4** `web-student-content` R4 gets scenarios where the lesson page alone shows a defect: the own
  read is the first to see a teacher's reset (case 3), and a "Reload" load sent before a "Send" that
  answers after it (A2). Both are visible, and a visible case gets a scenario.
- **O5** After an own read that is refused, the live page still reads the answers again, as R6-S11
  says today. No read is removed.
- **A17** A remount during a pending send ("Reload" of another item)? The record holds
  `sending: {value}` from the start of a send to its end; a mount starts from it, busy and refusing a
  second send; if the `PUT` fails, the typed value is in the field and unsent (A25: not in a homework
  that turned read-only, which shows the stored answer). Reason: without it a
  second send goes out beside the first and typed text can be lost. #1263's queue takes this over.
- **A18** When does a `PUT` 200 count as covered? Only when a read that started after the send holds
  that save; an own read that fails then announces the record's result. Reason: an unchanged answer
  sent again, or a result brought by a re-read, would otherwise end with nothing shown or announced.
- **A19** (LOOK) "Save" on an untouched empty field over another device's answer? The send is skipped
  when the value is blank, the baseline is blank and the shown stored answer differs. The press is
  not silent: focus goes to the result line of the shown answer, with no new text. An answer that the
  student emptied still sends. Reason: an unchecked test would store blanks over the other answer.
- **A20** A review behind a refused read? A page read of which one item was refused does not mark the
  events of that item as covered, so the review is still announced.
- **A21** Focus after a homework reset removes the focused block? It goes to the question heading,
  as no result line is left to take it (A7).
- **A22** A replaced recording? It keeps the note "You already sent a recording", as the server still
  holds one: the record tells the `View` "removed" and "replaced" apart, in the smallest form.
- **A23** O6 to O8 are accepted. One PR also a little above 800 lines, as the limit is a guideline;
  the first slice is split off only above about 1000.
- **O6** The end of a send is not silent after a remount (A17): the mounted frame shows the outcome
  the sending frame would have shown (result, "could not be sent" banner, refusal (none at the item of
  a read-only homework), unit errors), with no new text.
- **O7** `sending` ends in every case: `PUT` failed, `PUT` 200 with its own read answered, failed,
  timed out or refused. After a new session or another lesson a late outcome writes nothing. It is
  one entry per item with the value and what O6 needs: no list, waiting send, order or retry of its
  own (the queue is #1263).
- **O8** The announcement of A18 speaks only for an answer that this frame's send stored. A later one
  of another device (O2) or a reset announces nothing as the result of this send.
- **A24** (LOOK, exception to A17) The homework turned read-only while a save was pending and the save
  is refused with 409: what does the field show? The stored answer, the state of R14-S6, not the
  unstored value: a disabled field with a value the teacher does not have would mislead. `ended`
  beside `sending` is accepted. A25 corrects this decision.
- **A25** (LOOK, corrects A24) Any failed `PUT` on a homework that no longer takes answers resets the
  field to the stored answer, as a 500 or a timeout leaves the same misleading field. The homework
  page passes this state as its own prop; on the ended live page typed text stays (R6-S6). A24's claim
  that the refusal is still said is false: such an item has no lock line and no banner. The student
  learns it from the stored answer and the "Sent for review" line; no new text in this change.
- **A26** What do a remount and a resend keep? The end of a send does not move the baseline when a
  reset or a later save was seen since the send started, or the reset text would count as saved.
  During a resend the "details could not be loaded" block of the earlier send stays, as on main.
  After a remount a 400 whose units are not drawn shows the "could not be sent" banner, with no focus
  move, or the failure would show nothing.
- **A27** The recorder note after a remount? "You already sent a recording" is not shown for a take
  that is not stored: the `View` is told that the value is pending. About 10 lines, so it is built,
  not left to Risks.

Requirement numbers were compared with `main` at 4afd1b496 and with the open PRs: the last scenarios
are `web-student-content` R4-S28, `web-homework` R13-S34 and R14-S14, `web-live-lesson` R6-S24, and no
open PR changes these four requirements. The requirement bodies are all under 500 characters on
`main`, so none is shortened.

## Research

Angles (the main agent's brief) and conclusions:

1. The seven cases against today's code: cases 1 to 4, 6 and 7 still happen (read from code, not
   run), all visible; case 5 as written is dead. The issue's line-519 test stays green without the
   lock even after the code change (A6).
2. The shape of the one stored entry: a record per item in the page (option A) solves the cases, A2
   and A3 without a backend change and carries #596, #1263 and #1261 without a second rewrite.

## Out of scope

- Attempts and "Answer again" on limited items, including the 409 `RESTART_NOT_ALLOWED` (#596).
- Unfinished answers, saving without buttons, a request queue per item (#1263, #1261).
- The test-text fixes of the archived change `ui-live-student` that the issue allows to leave.
- Any backend, API or database change.
