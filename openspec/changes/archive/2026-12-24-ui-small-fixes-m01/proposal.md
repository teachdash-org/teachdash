# Proposal: ui-small-fixes-m01 (#1002)

## Clarifications

Unattended run. Decision 1 is the owner's. Decisions 2-14 were decided by the change orchestrator on the engineer's delegation.

1. **OWNER, 2026-12-24: the three small fixes (#968, #971, #980) are one change, an exception to "a frontend change covers one page or one dialog flow".** The exception is agreed; the change touches several pages on purpose.
2. Student lesson page: only the two "Try again" presses (the lesson; the stored answers) get the `focusUnmoved` check, for success, failure and 404. "Reload", the restarts and the not-available move after a send keep their unconditional move. Reason: the issue's one-line condition over the whole effect breaks web-student-content/R9-S4 (run on a copy). R3-S9, R3-S10 and R4-S14 change (wording as R2-S9) and R3-S15 is added. Found by the spec critique and fixed here: a "Try again" that answers with a lesson without parts while the answers request fails shows no retry button, so focus goes to the h1, on the same condition (R3-S10).
3. Spec text only, where the code already has the check: web-course-students R1-S4 gets the condition; R1-S10 gets "unless the teacher moved focus to the close control", because that is what the code does (focus also moves off "Cancel"); web-admin-teachers R6-S11 gets the condition as R6's other retry scenario has it. Their tests are unchanged.
4. One shared user check for the current-user read, login, set-password and the profile save. It rejects only what makes the user unusable: an `id` that is not usable, a `role` other than `ADMIN`, `TEACHER`, `STUDENT`, or a `name` that is not a string (it labels the account menu). `email` and `timeZone` that are not strings become `''`; `nativeLanguage` is kept only when a non-empty string and is never required; unknown fields are ignored; no emptiness, format or zone check. Reason: a check stricter than the backend locks a signed-in person out.
5. A rejected user ends in an existing state (design.md "States per screen"). web-auth R1-S6, R2-S7, R2-S10 and web-profile R2-S6 get one run each. web-auth R5 (set-password) is not edited because open PR #1034 modifies it; set-password and join are proven by Vitest only.
6. Media limits: `maxBytes` of image and audio, `usedBytes` and `quotaBytes` are finite numbers and `types` are arrays of strings; no range, emptiness or used-within-quota check, as the backend may answer 0 or a use above the quota. A rejected answer behaves as a failed limits request does. web-media R3-S3 gets a run.
7. Upload answer: only a usable `id` and a finite `sizeBytes` are required; a `kind` or `contentType` that is not a string becomes `''` and never rejects, as nothing reads them (consistent with decision 8). A malformed 2xx is an error that carries the status, so the control shows the existing generic upload error with "Try again", not "The connection was lost. The file was not uploaded.", which would be false. web-media R3-S9 gets a run. Known and accepted: "Try again" stores a second copy, and the unused-media cleanup removes one (inferred, not verified).
8. Teacher `role`: the unused field is deleted instead of rejecting an answer without it. This deviates from the issue: nothing reads it, and a check would let one unused field break the admin list. No spec change.
9. `toId` replaces the own id checks of seven parsers. Only an empty id differs and the backend never answers one: Vitest only, no scenario. The same holds for every guard detail with no visible difference.
10. Dialog field: a constant margin on the field (the difference between the reserved height and the field height), limited to a field with a label; an equal shorter CSS form is allowed if the measurements stay the same. The auto margin is not just deleted, as that changes the 20px gap asserted by `courseAssign.spec.ts`. "Keep the field in place" means inside the dialog; the centred dialog still recentres when it grows. web-course-students R1-S8 gets one clause.
11. Overlap with open PRs was checked: none of #1034, #1028, #1027, #1020, #1019 modifies a requirement this change modifies.
12. The answer frame's own "Try again" (web-student-content R4-S9) moves focus to "Send" without the check: out of scope, added to issue #700.
13. Shots are element crops only.
14. Code phase: when a failed load leaves no retry button, the h1 takes focus also after "Reload" or a restart, not only after "Try again" (focus was lost before). No assertion of an existing test changed.

Research (angles agreed on delegation):

- Focus after a retry: the defect is open; a condition over the whole effect breaks R9-S4, so only the retry presses are guarded.
- Answer checks (frontend callers, backend shapes): every rejection lands in an existing state; every real account passes the user check.
- Dialog field: the 3.2px step is caused by the auto margin of `FieldSpace`; a constant margin removes it without changing the usual gap.

## Why

A retry on the student lesson page takes focus from a student who has moved on (#968), a malformed 200 for the user, media limits or an upload goes on with missing values (#971), and a dialog field moves up when its error appears (#980).

## What Changes

- Student lesson page: a "Try again" moves focus only when the student has not moved it.
- A current-user, login, set-password or profile answer that is not a user is an error; the existing error states show.
- A media limits answer that is not limits counts as a failed limits request; a 2xx upload answer that is not the media shows the generic upload error with "Try again".
- A dialog field stays in place inside its dialog when its error appears.
- Spec text for retries whose code already has the focus condition.
- Internal: seven parsers use `toId`; the unused teacher `role` field is deleted.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-student-content`: R3 (R3-S9, R3-S10, new R3-S15), R4 (R4-S14).
- `web-course-students`: R1 (R1-S4, R1-S8, R1-S10).
- `web-admin-teachers`: R6 (R6-S11).
- `web-auth`: R1 (R1-S6), R2 (R2-S7, R2-S10).
- `web-profile`: R2 (R2-S6).
- `web-media`: R3 (R3-S3, R3-S9).

Only MODIFIED requirements; no requirement is added.

## Impact

Frontend only: `pages/StudentLessonPage.tsx`, `auth/AuthProvider.tsx`, `api/` (user check, `profile`, `media`, `adminTeachers`, six parsers), `ui/FieldSpace.module.css`, tests. No backend, API, migration, dependency or i18n change. Open PR #1027 changes other functions of `api/adminTeachers.ts`.

## Out of scope

- The answer frame's "Try again" focus (R4-S9), issue #700.
- web-auth R5 and any new state or message for set-password or join.
- Stricter checks (email or zone format, value ranges, upload `kind` enum).
- Recentring of a form dialog when it grows.
