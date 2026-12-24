# The student's homework list

## Why

A student has no screen that shows the homework their teacher sent, although the backend already lists it (`GET /api/student/homework`, `homework` R4). This change adds the list page and the "Homework" link of the student's rail and tab bar. Issue #494; #495 adds doing a homework.

## Clarifications

Unattended run (orchestrator mode). The engineer delegated all gates and questions of this issue, not the final review and not a merge.

### The engineer's written decisions

Issue #494, "Scope" and "Decisions":

- A new page `/student/homework` lists the student's homework newest first: title, course, due date (overdue shown as text), status with icon and word (`new` and `returned` `todo`, `on review` `send`, `completed` `right`; a homework without a title shows 'Homework of <created date>', as #492); empty and error states; a row opens #495. D1 and D4 below depart from the last two points.
- The student's rail and phone tab bar get a link "Homework" (Russian «Задания», icon `todo`, route `/student/homework`, current on that route and below it) in the shared link list of `Rail.tsx`. `web-client` R36 is modified and its scenarios are adjusted: three links and Profile are four columns, so there is no "More" item yet.
- The last requirement is "in Russian, on phones and by keyboard", as `web-course-students` R2 and R4.
- UI strings in `en` and `ru` (constitution §9). The backend checks access; the UI only hides what the user cannot do (§3). Every screen works at 360 CSS px and by keyboard.

The run message:

- #581 is merged, so `web-client` R36 is copied from `main` and new scenario IDs continue after the last. The student's links are Home, Homework and Teachers; with Profile they are four columns, with no "More".
- `web-homework` R11 is the list and R12 is Russian, phones and keyboard. The capability is created if it is absent on `main`, else added to, and it is registered in `FRONTEND_CAPABILITIES`.
- A MODIFIED requirement that an open PR's delta also changes blocks the change.

Stop-list answers of 2026-12-23 (the engineer: "as recommended", «По рекомендациям»): no token, radius or shadow is changed or added (C5) and no new dependency is taken (C16); what would need one is left out and logged, the issue is not parked.

### Decisions D1-D11, each decided by the main agent on the engineer's delegation

- **D1** Rows are plain, not links, until #495 adds the route (title in `--weight-strong` and `--color-text`, no accent; changed after the critique from regular weight). Decided by the main agent on the engineer's delegation. **DEVIATION from the issue's "a row opens #495": the route does not exist (precedent #134, #135). ENGINEER MUST LOOK.** Commented on #495, which adds the link and modifies R11.
- **D2** Title, course and due line are stacked at the left and the status badge is at the right at every width. Decided by the main agent on the engineer's delegation.
- **D3** Status words: "New" «Новое» (`todo`), "On review" «На проверке» (`send`), "Returned" «Возвращено» (`todo`), all neutral; "Completed" «Выполнено» (`right`), success. Keys `homework.status.new`, `homework.status.onReview`, `homework.status.returned`, `homework.status.completed`, reused if already on `main`. Decided by the main agent on the engineer's delegation.
- **D4** A homework without a title shows "Untitled homework" / «Задание без названия». Decided by the main agent on the engineer's delegation. **DEVIATION from the issue's 'Homework of <created date>': the API sends no `createdAt`; adding it modifies `homework` R4, held by open PR #941, and is another layer. Follow-up #983. ENGINEER MUST LOOK.**
- **D5** Due line "Due March 20, 2026" / «Срок: 20 марта 2026 г.», formatted as a calendar date (`timeZone: 'UTC'`), so it is the same day in every zone. Decided by the main agent on the engineer's delegation.
- **D6** Overdue means `dueDate` is before today in the browser's zone (as other dates in the UI), only for `new` and `returned`; the due day itself is not overdue. Text "Overdue: was due March 20, 2026" / «Просрочено. Срок: 20 марта 2026 г.», weight 600, no danger colour. No due date: no line. Decided by the main agent on the engineer's delegation.
- **D7** h1 "Homework" / «Задания»; list label "Your homework" / «Ваши задания»; empty "You have no homework yet. Your teacher gives it." / «Заданий пока нет. Их даёт учитель.»; error "Your homework could not be loaded." / «Не удалось загрузить задания.» with "Try again". Decided by the main agent on the engineer's delegation.
- **D8** No item counts. Decided by the main agent on the engineer's delegation.
- **D9** MODIFIED: `web-client` R36 and R47, `web-student-content` R1, `web-student-teachers` R1 (only the counts and names of the rail links; copied from `main`). No open PR modifies any of these. ADDED: `web-homework` R11, R12. Decided by the main agent on the engineer's delegation.
- **D10** `.agents/design/design-code.md` is edited in the same PR: tab column counts, the student's items, the meaning of the `todo` icon, the Russian rail label, the homework row variant in "Short link list" (title, course and due line stacked at the left, status badge at the right, a plain non-link row until #495) and the "Two list types" line. Decided by the main agent on the engineer's delegation.
- **D11** The existing tests that assert the old counts change; each edit also asserts the Homework link, so none is weakened. A fresh reviewer checks the test diff. Decided by the main agent on the engineer's delegation.

An earlier note of the clarify log (no `createdAt`, so a fallback without a date and a backend follow-up) is D4.

- **D12** (code phase) Two existing test files that `tasks.md` does not name change too: `StudentTeachersPage.test.tsx` `[web-student-teachers/R1-S6]` (`data-columns` 3 to 4, plus the Homework link) and `e2e/join.spec.ts` `[web-auth/R8-S7]` (the "Home" locator is `exact: true`, because "Home" also matches "Homework"; the same in `e2e/rail.spec.ts`). No assertion is removed. A fresh reviewer checks them with D11. Decided by the change-orchestrator on the engineer's delegation.
- **D13** (code phase) `origin/main` was merged twice before the reviews. The first full Playwright run found verdict tests red on `main` itself, fixed there by #995, so `main` was merged again and the full run repeated. Decided by the change-orchestrator on the engineer's delegation.

- **D14** (code review) The focus ring of the current "Homework" rail item touches its label (visual-reviewer F1, low). It needs another ring shape or a different `--rail-width`, a token decision (C5), so it is left out here and filed as #1000. Decided by the change-orchestrator on the engineer's delegation.

### Research angles

Two angles, agreed under the delegation.

- **A1**, `frontend-researcher` (the list page, the rail link, design questions, visual plan). Conclusion: no new token, dependency or pager; the page reuses `Page layout="home"`, `TitleBar`, `ShortLinkList` with one new row variant, `StatusBadge` and `ErrorWithRetry`. The student list has no `createdAt`. A date-only `dueDate` must not be formatted in the browser's zone.
- **A2**, `researcher` (API facts, spec and test impact of the third link, the row before #495). Conclusion: `GET /api/student/homework` is a plain array with no parameters and no paging, ordered newest first, 401/403 only, `no-store`; its fields are `id`, `courseId`, `courseTitle`, `title` (string or null), `dueDate` (`YYYY-MM-DD` or null), `status`, `itemCount`, `answeredCount`. The third link makes parts of `web-client` R36 and R47, `web-student-content` R1 and `web-student-teachers` R1 false and turns their tests red.

Overlap check (2026-12-24, all open PRs): no open PR modifies any of the four modified requirements; #973 only adds `web-student-content` R12 and R13 and #951 modifies its R4.

### Critique

`frontend-spec-critic` round 1 ran on 2eea0790: 7 findings (1 medium, 6 low), no questions, all accepted on the engineer's delegation. Changed: the `design-code.md` edit also covers "Short link list" and "Two list types" (D10); R36-S12 names «Задания»; `web-homework` is registered in the first task; the row title is `--weight-strong` (D1); the load-error shot is a full screen; the status keys are named (D3); R11-S13 refuses a `dueDate` that is not a real calendar date.

## What Changes

- The page `/student/homework` for students: the list with statuses and due dates, loading, empty and load-error states, in `en` and `ru`.
- A "Homework" link between Home and Teachers in the student's rail and tab bar; the phone bar has four columns.
- `.agents/design/design-code.md` follows (D10).
- `web-homework` is registered in `scripts/check-scenario-coverage.sh`.

## Capabilities

### New Capabilities

- `web-homework`: ADDED R11 (the student's homework list) and R12 (in Russian, on phones and by keyboard). #491 creates this capability with R1-R3; R1-R10 stay reserved. If it is on `main` first, this change adds to it.

### Modified Capabilities

- `web-client`: MODIFIED R36 (the student's three links; S1, S2, S12, S26, S29) and R47 (S4).
- `web-student-content`: MODIFIED R1 (S8, the bar's item count).
- `web-student-teachers`: MODIFIED R1 (S6, the bar's item count).

## Out of scope

- Opening, answering and sending a homework, and the row link to it (#495).
- The created date in the student list and in the untitled title (#983), and any backend change.
- Item and answer counts, paging, search, sorting and filtering.
- A document title per page.

## Impact

Frontend only: one route, one API function, one rail entry, one row variant in `src/ui`, a date helper, strings, tests and `design-code.md` (rail and tab bar, icons, copy, short link list and list types). No backend change, no migration, no new dependency, token, radius or shadow.
