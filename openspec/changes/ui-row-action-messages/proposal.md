# ui-row-action-messages

Issue #931.

## Clarifications

The run is unattended. There is no PR yet.

### Engineer must look

- D1. Where does a row action's error go? In the pressed row's follow row (below the row), on both
  pages, above any link box or notice of that row. (Not taken: a reserved slot, an overlay, below
  the table, scroll compensation.) Decided by the main agent on the engineer's delegation.
- D2. How many messages? One per row. A link, Reactivate or confirmed Deactivate press clears only
  its own row's message, not another row's: a message removed from an earlier row would move the
  pressed row up. The admin R4 clause and R4-S10's WHEN "another row action" narrow to "another
  action of the same row"; the THEN is kept; a new scenario says another row's message stays. The
  existing test run that presses another row changes to the same row, and a "stays" test is added.
  Decided by the main agent on the engineer's delegation.
- D3. What clears a message that stands above the list? It is cleared as today, also by a row press
  (students R5-S12 and the admin no-link instruction keep their THEN). Rows can still move up at
  that press. The researcher recommended keeping these messages (DQ4); not taken, because it
  reverses the THEN of an existing scenario. Follow-up #1216. Decided by the main agent on the
  engineer's delegation.
- D4. `errors.TARGET_ACCOUNT_DEACTIVATED`: en "This account is deactivated, so a new link cannot be
  created."; ru «Эта учётная запись деактивирована, поэтому новую ссылку создать нельзя.»
  (web-client R2-S4 quotes it). Decided by the main agent on the engineer's delegation.

### Routine

All decided by the main agent on the engineer's delegation.

- D5. Above the list stay: a message whose row is not in the view, 404 (the row goes), create
  without a link, correct-email 404, removal results, list load errors. A failed list reload after
  a row action stays above the list (a list message with its own retry): follow-up #1216.
- D6. No auto-scroll to a message below the fold: scrolling would move the pressed button.
- D7. Focus after a failure, only when focus is unmoved: the pressed button; 409 deactivated on
  `/admin`: her "Reactivate" after the reload; 404: "Add teacher" / "Add student" once the row is
  gone; Reactivate 204 with a failed reload: the pressed "Reactivate"; Deactivate held, Back,
  Forward, failure: her "Deactivate".
- D8. Search label: en "Search teachers by name or email", ru «Поиск учителей по имени или
  электронной почте» (no extra h2).
- D9. `/admin` uses `ui/NoticeSlot.tsx`; the local copy is deleted.
- D10. The Safari focus condition of Send again on `/admin` covers the teacher's and the found
  student's notice.
- D11. `MailedLinkNotice` "Try again": natively disabled while another request of the owner runs,
  `aria-disabled` during its own retry.
- D12. Not here: another row's link box that closes when this row's link arrives moves the pressed
  row (today's behaviour, success path): follow-up #1216.
- D13. One change for both pages and every point of the issue; only MODIFIED requirements, no ADDED
  one. The issue asks for both pages together.
- D14. `e2e/errorBanner.spec.ts` (web-client R31-S12, students) must not pass trivially: it asserts
  the row alert in its follow row and the reload banner above the list.

## Research

One angle, agreed by the main agent: where the message goes on both pages, which messages count,
focus per failure, the further points of the issue's comments, and the tests and requirements each
one touches (`frontend-researcher`, report
`.agents/reports/ui-row-action-messages/frontend-researcher-1.md`, local). Conclusion: show a row
action's error in the pressed row's own follow row, above any link box or notice, one message per
row; this holds only if a press also stops removing messages above the pressed row. The further
points are all small and none has to be dropped.

## Why

On `/admin` and `/teacher/students` a row action's error is shown above the list, pushes the rows
down and puts another row's button under the pointer.

## What Changes

- A row action's error stands in the pressed row's follow row, above the row's link box or notice.
  One per row; a press clears its own row's and what stands above the list.
- Above the list stay: an error without its row in the view, 404, create without a link,
  correct-email 404, removal results, list load errors.
- Focus after a failed row action goes to a named control, never to `<body>`, in the cases of D7.
- The `TARGET_ACCOUNT_DEACTIVATED` text loses the reload hint and fits both link kinds (D4).
- The admin list's search label names teachers (D8).
- The mailed-link notice's "Try again" is disabled while another request runs (D11).
- On `/admin`, a link answering "Send again" gets focus also from `<main>` (D10), and the page uses
  the shared `NoticeSlot` (D9).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-admin-teachers`: R4 (text and new S19 to S29), R6 (S1 label), R8 (new S20, S21), R9 (S13),
  R11 (S2).
- `web-teacher-students`: R3 (new S15 to S21), R5 (S12), R6 (S22 to S24, new S28).
- `web-client`: R2 (S4, S5), R31 (S2, S12), R32 (S6).

### Changed existing scenarios

| Scenario | Change | Reason |
|---|---|---|
| admin R4-S10 | GIVEN: the alert's place; WHEN: "another row action" of the same row; "that alert goes" narrowed to the same row; new AND for an alert above the list. THEN unchanged | D1, D2, D3 |
| admin R6-S1 | new accessible name, `ru` added | D8 |
| admin R9-S13 | GIVEN and the order in the last AND: the alert is in a teacher's row, not above the list | D1 |
| admin R11-S2 | last AND: "shown above the list" becomes "shown in a teacher's row" | D1 |
| students R5-S12 | GIVEN: the link alert is the 404 one, above the list. WHEN and THEN unchanged | D2: an alert in another row now stays |
| students R6-S22 | "page alert" becomes the alert in the student's row | D1 |
| students R6-S23, R6-S24 | the alert is in the student's row, not above the list | D1 |
| web-client R2-S4 | new `en` text | D4 |
| web-client R2-S5 | added AND with the `ru` text; THEN unchanged | D4 |
| web-client R31-S2 | the admin row action alert is in the row, not "in the list's feedback area" | D1 |
| web-client R31-S12 | the two students errors are no longer stacked | D1, D14 |
| web-client R32-S6 | the deactivation error is in the teacher's row, not "in the list feedback area" | D1 |

## Out of scope

- Follow-up #1216: an earlier row's link box closing when this row's link arrives (D12); messages
  above the list cleared by a row press (D3); a failed list reload after a row action shown above
  the list (D5).
- Errors inside dialogs and inside the mailed-link notice, the Find a student section, sign-out and
  list load errors: their places do not change.
- No backend, API, database, token or dependency change.

## Impact

`frontend/` only: `pages/AdminTeachersPage.tsx`, `pages/StudentsPage.tsx`, `ui/MailedLinkNotice.tsx`,
`ui/NoticeSlot.tsx` (comment), a small new `src/ui` wrapper, `i18n/en.json` and `ru.json`, and their
tests (design.md "Existing tests to change"). Open PRs that modify `web-client` R16, R24 and R36
touch none of the requirements modified here.
