## Context

`accounts` R19 limits password reset requests per normalised address. R19-S10 claims that a request rejected by CSRF or validation does not count for the address, but its validation request uses "a@", another limiter key.

## Decisions

- **Spec:** the MODIFIED R19 is a whole copy; only the WHEN and THEN of S10 differ from `main`. The GIVEN and the ID stay.
- **Scenario title:** `openspec validate --strict` (1.15.0) matches a scenario of a MODIFIED requirement by its whole title, so the delta keeps the title of `main`. After the sync, in the archive commit, R19-S10 is renamed in `openspec/specs/accounts/spec.md` to "A request rejected by CSRF does not count for the address" (ID and steps unchanged), as `2026-12-23-ui-question-preview-picks` did. The coverage script matches IDs only.
- **No validation claim:** S10 drops the validation half (proposal, decisions 1 and 6). The behaviour is observable: with limit 2, the same malformed address three times gives 400, 400, 400 today and would give 400, 400, 429 if rejected requests counted before validation. The current "a@" request, sent once, cannot show this. The requirement text is unchanged.
- **Test:** only the S10 method of `PasswordResetEmailLimitTest` changes: display name `[accounts/R19-S10] A request rejected by CSRF does not count for the address`, method name `aRequestRejectedByCsrfDoesNotCountForTheAddress`, step comments, and removal of the malformed request and its 400 assertion. The two 403 and two 202 assertions stay. The engineer explicitly allows the fewer assertions and the changed THEN (proposal, decision 1).
- No production code, Flyway migration or dependency.

## Tests gate

**The changed test is green at once. This departs from the Red step (constitution §2), and the engineer accepts it, or not, at his approval.** The test and the production code already behave as the narrowed scenario says, so there is no honest failing test.

Decided by the main agent on the engineer's delegation, 2026-12-25: `gate-approve` cannot approve this gate (`red` needs n above 0; the re-approval path needs an earlier tests approval of this PR), so it waits for the engineer's own comment, exactly `tests approved`, plus the ticked box. Spec, code and archived stay delegated. Not taken: a spec-only change (leaves the assertion to be dropped, and the workflow has no tests-gate exemption for it) and a workflow change for already-green tests (needs its own owner-approved PR; #787 would wait). No fake failing test and no script change.

The tests phase records mutation evidence (tasks.md 1.3): a temporary, uncommitted edit that counts CSRF-rejected requests makes S10 fail, then is reverted. It is evidence for the engineer and is not reported as `red`.

## Risks

- No red proof for the changed test; the reviewer's report must not claim a `red` count. The mutation evidence (tasks.md 1.3) is for the engineer and is not reported as `red`.
- Coverage gap: after this change no R19 scenario checks that a request rejected by validation does not count for the address.
