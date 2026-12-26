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
- **D18. The e2e tests `e2e/adminTeachers.spec.ts` R6-S16 and R6-S17 expect `window.scrollY` below
  200 after a bottom pager press; the new section moves the list down by about 137 px** (decided by
  the main agent on the engineer's delegation). The assertion becomes "the list table's top is at
  the top of the viewport" (within 1 px), which is the THEN of R6-S17; it is not weakened. R6-S16
  gets a 400 px high window before its bottom press, because its 5 rows cannot scroll that far in
  600 px. On WebKit the page goes back to its top after the scroll, with and without this change
  (comment on #694), so there both ask only that the list top is inside the window. That proves no
  scroll in WebKit, and the old check proved none there either; the Chromium projects prove it.
  Undo: revert with the section.
- **D21. The full build is red on the machine of this run** (decided by the main agent on the
  engineer's delegation). It has no JDK, so the backend half of `scripts/full-build` cannot start;
  Vitest, the checks and the coverage are green. The change has no backend file, and the backend
  jobs of the PR's CI stand in for it. Task 4.3 stays unticked.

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
- **D13. The busy label** (decided by the main agent on the engineer's delegation). It mirrors
  the button as the existing pair does: en "Creating password link…", ru «Создание ссылки для
  сброса…».
- **D14. The 409 copy** (decided by the main agent on the engineer's delegation). One sentence,
  because the shown status changes at once: en "This account is deactivated, so a password link
  cannot be sent." / ru «Эта учётная запись деактивирована, поэтому ссылку отправить нельзя.»
- **D15. Focus when "Send password link" is gone** (decided by the main agent on the engineer's
  delegation; amended after critique round 1). "Close" and the 409 move focus to the lookup's
  email field, never to "Add teacher": the student's flow stays in its section. "Gone" means
  absent or disabled.
- **D16. Existing requirements** (decided by the main agent on the engineer's delegation).
  MODIFIED `web-admin-teachers` R3 and R8 and `web-client` R29, only to add the student's
  exception, because their text on main would become false. No open pull request modifies them
  (checked 2026-12-26); #931 changes R4 and R5, not these.
- **D17. A student's request beside a teacher's box** (decided by the main agent on the
  engineer's delegation). "Wrong address?" of a teacher's notice is disabled while a student's
  link request runs. The answer of "Send password link" that arrives later than a teacher's box
  replaces it (R3: the newest link wins, it is the only valid one for that student). A late answer
  of the student's "Send again" after its notice is gone is dropped, as R8-S9.
- **D19. The stack component** (decided by the main agent on the engineer's delegation). `ui/Stack`
  (a column with `--space-block` between blocks) is new and replaces the unused `ListArea` of
  `ui/List.tsx`, which is deleted. `DetailList` has no outer margin; the section spaces it with
  `Stack`.
- **D20. The teacher error in the Teacher row** (decided by the main agent on the engineer's
  delegation). An opt-in compact variant of `ErrorWithRetry`, used only there, puts
  `--space-group` between the banner and "Try again"; the banner text stands on the baseline of the
  "Teacher" label through one line in the shared `StatusMessage`, which moves no other banner.
- **D22. Two code gate findings outside this change** (decided by the main agent on the engineer's
  delegation) are comments on #931, no new issue: the list's search label does not say that it
  searches teachers, and "Try again" in a mailed-link notice looks enabled while another link
  request runs.
- **Critique round 1** (`frontend-spec-critic` 1, F1-F13, no questions): all fixed in the spec
  with the critic's fixes. Among them, a 409 on the button also removes the student's own box or
  notice, and `e2e/skeleton.spec.ts` asks for the level 1 heading.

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
  and R11 (the password link). MODIFIED R3 (issued link) and R8 (mailed-link notice): a student's
  box and notice are named as their exception.
- `web-client`: MODIFIED R29 (busy button): the student's "Send password link" and "Send again"
  are named among the busy buttons.

Size: 3 ADDED requirements (the number the limit counts) and 3 MODIFIED.

## Impact

- `frontend/` only: `AdminTeachersPage`, a new lookup component, `api/adminTeachers.ts`, a new
  `ui/DetailList`, a `Section` variant, `en.json`, `ru.json`, tests, one new e2e spec and
  small edits of `e2e/skeleton.spec.ts` and `e2e/adminTeachers.spec.ts` (D18).
- Existing endpoints only: `POST /api/admin/students/lookup` (`student-enrolment` R6),
  `GET /api/admin/students/{id}/teachers` (R3), `POST /api/admin/users/{id}/reset-link`
  (`accounts` R8). No backend, database, dependency or token change.

## Out of scope

- Correcting a student's email address, and any other backend change.
- Deactivating, reactivating or editing a student; a list of students.
- The teacher list, its toolbar, row actions and messages (#931).
- Keeping the lookup across navigation.
