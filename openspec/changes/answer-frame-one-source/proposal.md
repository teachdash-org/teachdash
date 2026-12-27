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
  and the state of its request.
- Visible changes, only under a slow or failed read or two devices:
  - a newer verdict is not replaced by an older result, and a failed own read then shows no error;
  - a removed or reset answer does not come back, and after a reset what is left counts as unsent;
  - the student's own removal is not announced as the teacher's;
  - a stored answer changed on another device makes a differing field count as "Not saved"; files
    deleted there leave the photo or recording field;
  - an all-blank submit causes no false "Answer removed";
  - on the homework page a failed "Try again" keeps the page when a read was applied meanwhile.
- No new copy, look, component, token, request, dependency or backend change. The typed text is never
  replaced by a read.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-student-content`: R4, new scenarios R4-S29 and R4-S30.
- `web-homework`: R13, new scenarios R13-S35 to R13-S37; R14, new scenario R14-S15.
- `web-live-lesson`: R6, new scenarios R6-S25 to R6-S33, one sentence of R6-S11 changed.

No requirement text changes and no requirement is added.

## Impact

`frontend/src` only: `ui/AnswerFrame.tsx`, new `pages/readOrder.ts` and `pages/answerStore.ts`,
`pages/useStudentLesson.ts`, `StudentLivePage.tsx`, `StudentHomeworkDoPage.tsx`,
`StudentLessonPage.tsx`, `StudentLessonParts.tsx`, `items/photo-answer/usePhotoList.ts`,
`items/registry.ts` and their tests. About 650 changed production lines, one PR. The open PR #1349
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
  `<body>`; focus that is elsewhere stays there.
- **A8** Desktop shots? None, if the spec critic agrees that no state looks new; the reason is in
  design "UI design".
- **A9** Shape? One record per item in a store of the page (`pages/readOrder.ts`,
  `pages/answerStore.ts`); the frame renders it and keeps only the field (value, baseline) and the
  state of its request. A record inside the frame would leave two copies and lose #1263's queue on a
  remount.
- **A10** (LOOK, exception to A5) A blank field whose baseline is blank too does not take a new
  baseline: an empty field that the student never touched never says "Not saved", and its "Save"
  cannot store blanks over the answer of another device.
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
  `StudentLessonPage.tsx` stay small because of #1349.
- **A16** O1 to O5 are accepted. If OpenSpec refuses a changed title of R13-S27, the title stays word
  for word and the narrower meaning goes into its steps or a new scenario (LOOK).
- **O1** A `PUT` 200 whose `submittedAt` equals that of the answer the record already holds from an
  applied read adds no `sent`: otherwise case 1 stays broken when the page read is applied before the
  `PUT` answers and the own read then fails.
- **O2** A `PUT` 200 whose `submittedAt` is older than that of the held answer (another device sent
  later and a read brought it first) does not replace the held answer either; the field then differs
  from it and counts as unsent (A4, A5).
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
