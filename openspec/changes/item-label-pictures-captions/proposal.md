# Proposal

## Clarifications

Decisions from the issue (#1068):

- G1: a caption is at most 300 characters; at most 4 further accepted answers of at most 100 characters each.
- G2: further answers and repeated labels exist in the `type` mode only; `pick` and `drag` stay as today.
- G3: the same picture file twice stays refused.
- G4: teacher scoping is tested with another teacher at each level the change touches.
- G5: the scenarios have `en` and `ru` content.
- G6: `item-label-pictures` R5 and R6 are ADDED, R2 and R4 MODIFIED and copied from `main`; scenario IDs continue after the last `S<n>`; unused numbers stay unused.

Open questions, answered from the research:

- D1 (decided by the main agent on the engineer's delegation): the property of the further answers is `otherAnswers`, an optional list on a picture with the answers accepted besides `label`. `extra*` names mean distractors in the other types and `answers` reads as including the label. A rename is free until data exists.
- D2 (decided by the main agent on the engineer's delegation): `caption` is an optional string on a picture in all three modes, at most 300 UTF-16 units, stored raw as sent, line breaks included. `null` is dropped; a blank one is `REQUIRED` at `payload.pictures[i].caption`, as for `alt`; a longer one is `TOO_LONG`.
- D3 (decided by the main agent on the engineer's delegation): a caption that contains the answer is accepted and sent as it is; the server does not compare them.
- D4 (decided by the main agent on the engineer's delegation): `otherAnswers` has at most 4 entries (`TOO_LONG` on the list), each required and at most 100 UTF-16 units (`REQUIRED` or `TOO_LONG` at `payload.pictures[i].otherAnswers[j]`). `null` is dropped and `[]` is stored as sent, in every mode.
- D5 (decided by the main agent on the engineer's delegation): after the limits, a non-empty `otherAnswers` in `pick` or `drag` is `INVALID_FORMAT` at `payload.pictures[i].otherAnswers`, as `extraLabels` in `type`. A list refused for the mode is not also checked for repeats.
- D6 (decided by the main agent on the engineer's delegation): in `type`, after the limits, an entry equal to the picture's own `label` or to an earlier entry is `INVALID_FORMAT` at the later entry (exact match, as gap-fill). Texts equal only after normalisation are accepted. It can be relaxed later without a data change.
- D7 (decided by the main agent on the engineer's delegation): in `type`, labels and further answers may repeat across pictures. In `pick` and `drag` a repeated label stays `INVALID_FORMAT`. A repeated `mediaId` stays refused in every mode. An edit that switches a `type` item with repeated labels or further answers to `pick` or `drag` is refused by the same rules.
- D8 (decided by the main agent on the engineer's delegation): `acceptedAnswers` of a picture is `[label, ...otherAnswers]` in stored order, only `[label]` when there are none.
- D9 (decided by the main agent on the engineer's delegation): a picture is `correct` iff its text equals the label or one of the further answers after the normalisation of answers R4 and R5. Attempts, `complete`, merging, when `acceptedAnswers` are shown and the order of the element checks (type, length, characters) are unchanged. An edit of `caption` or `otherAnswers` is a content edit like any other (answers R31).
- D10 (decided by the main agent on the engineer's delegation): the student view of a picture has `caption` when stored, in every mode, and never `otherAnswers`.
- D11 (decided by the main agent on the engineer's delegation), **ENGINEER MUST LOOK, a deviation from the issue**: R1 is MODIFIED too, only its description (the payload shape and the student view shape), because it would be untrue otherwise; its scenarios stay word for word. The issue names only R2 and R4. No new requirement number is used.
- D12 (decided by the main agent on the engineer's delegation): a `null` entry in a stored `otherAnswers` of a `type` item throws `IllegalStateException` with the fixed message, without echoing values. Count, blanks and lengths are not guarded, as for `extraLabels`.
- D13 (decided by the main agent on the engineer's delegation): no migration, no dependency, no new endpoint. The records keep their present constructors beside the new ones, so no existing test is edited.
- D14 (decided by the main agent on the engineer's delegation, spec critique round 1): the findings F1-F5 are accepted as written. R1 says what the view leaves out (label and further answers; a caption is the teacher's own text), the lost words of R2 are restored, and R6-S1, R6-S6 and R6-S7 get the missing cases.
- D15 (decided by the main agent on the engineer's delegation, code phase): the one full build, on 1b5f9ed04, was red on one frontend test, "The lesson rename status shows while the parts list alert is shown" (`LessonPageActions.test.tsx`). This change touches no frontend file, the file passed alone and CI was green on the same commit, so it is taken as a load failure: no fix, no second build, no issue.

Research (one angle, `researcher-1`: the code and specs of label-pictures on `main` and the open questions above): the change is inside the label-pictures item type; no migration is needed; other consumers of the payload (copy, share preview, live lesson, homework, student lesson, answer snapshot) need nothing.

## Why

A picture of a label-pictures item has only one accepted text and no visible description. A teacher needs a caption that the student sees next to the picture and, when the student types the answer, several accepted wordings and the same answer for two pictures.

## What Changes

- A picture gets an optional `caption` (at most 300), shown in the student view in every mode.
- In the `type` mode a picture gets optional `otherAnswers` (at most 4, each at most 100), and two pictures may have the same label.
- A `type` answer is correct on the label or any further answer; `acceptedAnswers` lists all of them.
- `pick` and `drag` are as today; the same picture file twice stays refused.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `item-label-pictures`: R1, R2 and R4 modified, R5 (caption) and R6 (further answers and shared labels in `type`) added.

## Impact

- Backend: the label-pictures item type and its records. No migration, dependency or endpoint.
- API: two new optional payload properties; existing payloads and stored answers read unchanged.
- Frontend: none here (#1073).

## Out of scope

- The editor and the student page (#1073). Until then, facts for that issue: the present student page ignores `caption` and the result shows only the first accepted answer (the label); the present editor drops `caption` and `otherAnswers` on any form change and refuses repeated labels in every mode. Only an API client can create such data before #1073.
- Comparing a caption with the answers; a repeat check after normalisation.
