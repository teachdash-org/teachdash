# Proposal

## Clarifications

Issue #1055, merged from #525 (homework and answer events) and #981 (the test of the group open and join). The engineer delegated all gates and questions of this run to the main agent. "Source" says where an answer comes from: "issue" is fixed by the issue; "MA" is "decided by the main agent on the engineer's delegation". "LOOK" rows go to "Engineer must look" in the PR block "Decisions to check". Reasons are in design.md.

| # | Question | Answer | Source |
|---|---|---|---|
| 1 | Requirements? | Two ADDED requirements (R4 teacher events, R5 student events) and R1 MODIFIED with two new scenarios, `R1-S10` (group open) and `R1-S11` (group join); the text of R1 is unchanged. Within the size limit, no split. | MA |
| 2 | `lessonId` in `HOMEWORK_SENT`? (LOOK) | None, although the issue lists it: a homework spans several lessons, so there is no such id, and the page the notification links to (#493) has only course, student and homework in its path. Adding it later is easy, removing it is not. A deviation from the issue. | MA |
| 3 | Does a resend notify? (LOOK) | `HOMEWORK_SENT` on every successful send, also `returned` to `on review`. The issue names only `new` to `on review`; the resend came with homework-review, and without it the teacher does not learn that the rework is in. Wider than the issue. | MA |
| 4 | Locks of the send? (LOOK) | The send locks the teacher's row first, then the assignment, then the homework row, as adding a notification needs. The HTTP results do not change: an inactive teacher or a gone assignment is the same 404. Cost: the sends of one teacher's students run one after another, and wait for the teacher's own short writes. | MA |
| 5 | Repeated verdict or comment? | `ANSWER_CHECKED` and `ANSWER_COMMENTED` compare with the stored value under the answer row lock: an equal value adds nothing, a different one or none before adds one. Text is compared exactly. After `DELETE` or after a new submission the same value counts as set again and notifies. | issue; MA |
| 6 | Closed lesson or teacher-only item? | Still notifies. `params` hold ids only, no title, so nothing hidden is told. The link gives the usual 404. | MA |
| 7 | `HOMEWORK_ASSIGNED` without title or date, and later changes? | `title` and `dueDate` keys are always present, JSON null when not given; `dueDate` as `YYYY-MM-DD`. Values as at the create: `PATCH`, item changes and deletion of the homework neither add nor change a notification. | issue; MA (the rest) |
| 8 | Names and later changes? | Names, title and date are a snapshot, as `notifications/R1-S7`. | MA |
| 9 | A cap on repeated changes? | None, also when a teacher switching a verdict makes a row each time: it reaches only the teacher's own student, the same trust as closing and opening a lesson. | MA |
| 10 | `R1-S10` and `R1-S11` cannot be red. | They test behaviour that `main` already has, so their tests are green in pass 1 (constitution section 2 asks for red). The issue asks for exactly this ("Tests only"). Instead of red each is proven by a mutation in pass 1 (reverted), written in stubs.md. | issue |
| 11 | External calls, failures, logs? | No external call in any producer; a failed insert is the ordinary 500 and undoes the action; no new log line. | MA |

## Research angles

Agreed by the main agent on the engineer's delegation, read from the code of `origin/main` at `b7d33653d`:

- Producers, callers and locks: each producer write (send, return, completion, homework insert, verdict, comment) has exactly one caller; there is no bulk verdict and no homework path that writes a verdict or comment, so one action gives one notification. The teacher's calls lock the teacher row first; the student's send locks only the assignment and the homework row. Opening a lesson for a group and joining a group already call the one-student open per member and lesson, so they notify already. `R4` and `R5` are free; `notifications.type` is text without a CHECK.
- End of an assignment and races: it deletes every notification with the pair, whoever the recipient is; assignments, homework and answers go by cascade. `add` with a pair needs the teacher row held.
- Hidden content and `params`: verdict and comment are accepted in a closed lesson and on an item made teacher-only later; a new submission clears both; a repeated verdict or comment is 204 and renews its time; titles and names refuse control characters and lone surrogates before the store, so `params` hold only validated values and ids.
- Open PRs #1045, #1047, #1062 and #1063 touch neither `notifications` nor the homework and answer producers.

## Why

A teacher does not learn that a homework is in, and a student does not learn about a new homework, its review, a verdict or a comment, unless they look. The inbox of #457 is there for these events. The group open and join notify today with no test that would notice if they stopped.

## What Changes

- A homework sent to review notifies the teacher (R4).
- A created, returned or completed homework and a new verdict or comment notify the student (R5).
- The send of a homework locks the teacher's row first; its responses do not change.
- Scenarios and tests for the notifications of the group open and join (R1); no behaviour change.

## Out of scope

The frontend (the inbox page and links), the mail digest (#607), a purge, class-change and other events, a cap on repeated changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `notifications`: homework and answer events (R4, R5) and two group scenarios of R1.

## Impact

- Database: no migration. API: no new endpoint, no changed response; six new values of `type` with their `params`.
- Code: `notifications` (six types), `homework` and `answers` (they call it). No new dependency.
