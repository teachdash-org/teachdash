# Focus after Reactivate and after a held Deactivate on the admin teachers page

## Why

On `/admin`, a pressed row button is disabled while its request runs, so a browser drops its focus to `<body>` and does not give it back. After a successful Reactivate focus ends on `<body>` (the row swaps to a link button), and after a held Deactivate whose row left the view (the admin pressed Back) it ends on `<body>` too. `design-code.md` says focus never ends on `<body>` when the pressed control disappears. Issue #926; the second case comes from the review of PR #924 (F3).

## Clarifications

Unattended run (orchestrator mode), on the engineer's delegation.

### The engineer's decisions (2026-12-24, "По рекомендациям")

- **E1** #926 includes the Deactivate-then-Back case of the issue comment (PR #924, F3).
- **E2** The change may change the held-deactivation run of the `web-admin-teachers` R3-S15 unit test (PR #924) from focus on `<body>` to focus on "Add teacher". It is a decided change of an existing test: "Engineer must look"; the code phase has it checked by a fresh `reviewer`.

### Checks

- Overlap, 2026-12-25: open PRs #1047, #1045 and #1043 have no delta for `web-admin-teachers` or `web-client` R32. No overlap.
- Depends on #562: closed.

### Decided by the orchestrator in an unattended run on the engineer's delegation (option easiest to undo)

- **D1** After a successful Reactivate, when focus was lost (on `<body>`, on `<main>`, or still on the pressed Reactivate when it disappeared), focus goes to the row's new link button: "Password reset link" after 204; "New invite link" after 200 with a link, with `mailedTo`, or with a link that cannot be shown. Focus the admin moved to another available control is kept (as web-client R32-S4). Reason: the issue names this target. Routine.
- **D2** The link box and the mailed-link notice take no focus on a Reactivate answer (no change; R8 does not say where focus goes when the notice appears; R2-S26 (create) is the precedent, so this change states it in R4-S14). Reason: easiest to undo. Routine.
- **D3** Focus after a FAILED Reactivate (and after a failed link press) is not in #926. It was commented on #931 (row action errors on /admin), https://github.com/teachdash-org/teachdash/issues/931#issuecomment-8048334737. Reason: outside the issue's scope; #931 moves those errors and can name the target there; it avoids overlap with #931. **Engineer must look** (deviation: a same-class case is left out).
- **D4** The deactivate dialog gets `fallbackFocus` = "Add teacher" (E1). It covers the held deactivation whose row left the view, on success and on failure, with and without a link box above the list. Routine (engineer-decided).
- **D5** If the reactivated row is not in the view after the reload (search, pager or view change while the request ran) and focus is lost, focus goes to "Add teacher" (as R2-S22, "when it would otherwise be lost"); moved focus is kept. Routine.
- **D6** The pending refocus intent (`setRefocusId`) is cleared when its row is not in the reloaded view, so a later reload cannot pull focus unasked. Routine.
- **D7** Close of the link box or notice keeps its current target, "Add teacher" (R3-S7). No change. Routine.
- **D8** Spec placement: MODIFY `web-admin-teachers` R4 with new scenarios R4-S12 onward and its body text unchanged (495 characters). R3, R5, R8 and `web-client` R32 stay unchanged and are referenced only; the text of R3-S15, "focus goes where it goes without a link box", stays true. Reason: fewest modified requirements. Routine.
- **D9** The held-deactivation run of the R3-S15 unit test changes from `<body>` to "Add teacher" (E2). **Engineer must look** (changed existing test); the code phase has a fresh `reviewer` check the test diff against the scenario.
- **D10** A Reactivate answered 204 followed by a failed list reload (the row keeps the stale "Reactivate", the intent is dropped, focus stays on `<body>`) is left to #931, commented there: https://github.com/teachdash-org/teachdash/issues/931#issuecomment-8048456392. Decided by the orchestrator in an unattended run on the engineer's delegation (option easiest to undo). **Engineer must look.** No scenario.

## What changes

Frontend only, `AdminTeachersPage` and the deactivate dialog's use of `Dialog`:

- After a successful Reactivate, lost focus goes to the row's link button (D1), in four answer kinds; the box, the notice and the alert take no focus (D2).
- When the reactivated row is not in the reloaded view, lost focus goes to "Add teacher" and the pending target is dropped (D5, D6).
- After a held Deactivate whose row left the view, focus goes to "Add teacher" on success and on failure (D4).
- Spec: MODIFIED `web-admin-teachers` R4 with scenarios R4-S12 to R4-S18, R4-S1 to R4-S11 and the body unchanged. No ADDED requirement.

## Out of scope

- Focus after a failed Reactivate or a failed link press (D3, #931).
- A failed list reload after a successful Reactivate (stale "Reactivate", focus on `<body>`): #931 (D10).
- The target of "Close" on the link box or notice (D7).
- Any new copy, token, radius, shadow, component or dependency; no backend change.

## Impact

`frontend/src/pages/AdminTeachersPage.tsx`; tests in `frontend/src/pages/AdminTeachersPage.test.tsx` and Playwright (`e2e/adminDialogs.spec.ts` or `e2e/adminTeachers.spec.ts`). The existing unit test `[web-admin-teachers/R3-S15]` held-deactivation run changes (D9).
