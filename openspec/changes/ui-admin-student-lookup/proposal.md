# Proposal

## Clarifications

The run is unattended. Every answer below was decided by the main agent on the engineer's
delegation. There is no stop-list item.

### Engineer must look

- **D1. A deactivated student: is "Send password link" offered?** No: the status reads
  "Deactivated" and there is no button. Reason: `web-admin-teachers` R5 does the same for a
  teacher, and the server answers 409 anyway. This departs from the issue's "the result has a
  button". Options: hide / show and answer 409 / disable with a note. Undo: one condition.
- **D2. Does the student's mailed-link notice have "Wrong address?"** No: it has the same text,
  "Send again" and "Close". Reason: `POST /api/admin/teachers/{id}/email` answers 404 for a
  student and no admin endpoint corrects a student's address. This departs from the issue's
  "same text and buttons". Options: omit / show a broken button / a new endpoint (backend,
  outside the issue). Undo: pass the action once an endpoint exists.
- **D3. The existing test `AdminTeachersPage.test.tsx` line 1452 (the one-box case) counts every
  textbox on the page and expects 1; the new email field makes it 2.** Change only that count:
  it stays page-wide and leaves out only the lookup's email field, so a second link field still
  fails it. It is not weakened and its THEN is the same.

### Routine

- **D4. How many link boxes or notices?** One on the whole page: a student's closes a teacher's
  and the reverse (R3, R8-S2). The student's stands in the section under the result. It is
  removed by "Close", a newer box, a new lookup submit and leaving the page, not by the list's
  search or pager. Stated in R11, scoped to the student's box.
- **D5. Lookup and teacher request: one wait or two?** The details show as soon as the lookup
  answers. The Teacher row reads "Loading…", then the name, "No teacher", or an error with "Try
  again" that repeats only the teacher request. The link button works meanwhile.
- **D6. Input and request errors.** Blank email: field error, no request. Malformed or too long:
  the backend's field error under the field. 404: "No student with this email." as status text,
  the value stays. Other failures: a danger banner in the section, "Find" repeats. 401: the usual
  session-ended flow. A new submit drops the earlier result, teacher answer, errors and box at
  once; late answers of an older lookup are ignored. While a link request runs, "Find" is
  disabled and Enter does nothing.
- **D7. Where do the email and the result live?** Only in component state: not in the URL,
  history state or storage. Back from the teacher page shows an empty section.
- **D8. Does the teacher's name link?** Yes, to `/admin/teachers/<id>` as names in the list do.
- **D9. Layout, components, focus, announcement, copy.** As the researcher's report design
  questions 1-5, 7, 8 and 10-15 recommend: no card, both buttons secondary, a new
  `ui/DetailList`, a `Section` variant without the top margin, `StatusBadge`, the native language
  row omitted when absent, no new token. Caveat (logged): "Active" does not say that the student
  has a password, because the lookup has no `hasPassword`.
- **D10. Which request machinery?** The section's own requests, never `runRowAction`; the list,
  toolbar and row messages are not moved or restyled (issue #931 follows).
- **D11. Where does the code go?** API functions in `api/adminTeachers.ts`; the page test in
  `pages/AdminStudentLookup.test.tsx`; the e2e spec in `e2e/adminStudentLookup.spec.ts`.
- **D12. Link errors.** Under the button. 409 `TARGET_ACCOUNT_DEACTIVATED` has its own copy (the
  existing one says "Reload the list"), also on "Send again", and the shown status becomes
  Deactivated without the button. `LINK_CONFLICT`, 429, 422 and 404 keep `errors.*`. A link
  answer that cannot be shown: `adminTeachers.linkNotShown` with the new button's label.

### Research angles

- A1, the whole section (the code of `AdminTeachersPage` and its reuse points, states, design
  questions, visual plan; `frontend-researcher` 1). One page section, so one angle. Conclusion:
  it can be built with no backend, token or dependency change, on the page's existing one-box
  state and notice portal plus its own requests; "Wrong address?" cannot work for a student (D2);
  one existing unit test breaks (D3).

## Why

An admin cannot recover a student who has no teacher: nothing in the web client finds a student
or sends one a password link, although the endpoints exist. It is needed before the first
release (issue #348).

## What Changes

- A "Find a student" section on `/admin`, between the page title and the teacher list: look a
  student up by email and see the name, email, time zone, status and native language.
- The result shows the student's teacher, linked to the teacher page, or "No teacher".
- "Send password link" for an active student: the link in the issued-link box (`response` mode)
  or the mailed-link notice (mail mode), without "Wrong address?".

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-admin-teachers`: ADDED R9 (lookup and the student's details), R10 (the student's teacher)
  and R11 (the password link). No existing requirement changes.

## Impact

- `frontend/` only: `AdminTeachersPage`, a new lookup component, `api/adminTeachers.ts`, a new
  `ui/DetailList`, a `Section` variant, `en.json`, `ru.json`, tests and one e2e spec.
- Existing endpoints only: `POST /api/admin/students/lookup` (`student-enrolment` R6),
  `GET /api/admin/students/{id}/teachers` (R3), `POST /api/admin/users/{id}/reset-link`
  (`accounts` R8). No backend, database, dependency or token change.

## Out of scope

- Correcting a student's email address, and any other backend change.
- Deactivating, reactivating or editing a student; a list of students.
- The teacher list, its toolbar, row actions and messages (#931).
- Keeping the lookup across navigation.
