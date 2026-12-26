# Proposal

## Why

Some questions of the type `test` have no right answer (an opinion, a habit). Today every answer to a `test` item is checked automatically, so such an answer is marked `wrong` or `correct` although there is nothing to check (issue #1066).

## Clarifications

Questions are answered by the main agent on the engineer's delegation unless marked otherwise.

1. Attempt limit on an unchecked item: refused as for a type that is not checked automatically; an edit that saves `unchecked: true` clears the limit. Old accepted answers may then be shown for an answer given before (answers R20 reads the current limit). (decided by the main agent on the engineer's delegation)
2. A teacher verdict on an unchecked `test` answer is allowed, decided by the snapshot of the answer. (decided by the main agent on the engineer's delegation)
3. The student view holds `unchecked: true`, sent only when true. (decided by the main agent on the engineer's delegation)
4. Marked options with the flag on give one error per marked option, at its `correct`. (decided by the main agent on the engineer's delegation)
5. `multiple` is unchanged. (decided by the main agent on the engineer's delegation)
6. The present editor sends only `{questions}`, so saving such an item in the UI before #1071 drops the flag. No user can make one in the UI before #1071; named in "Decisions to check"; #1071 follows directly. (decided by the main agent on the engineer's delegation)
7. Repeated JSON key: test what the application really does before a scenario says so. (decided by the main agent on the engineer's delegation)
8. One ADDED requirement, item-test R5. Every existing requirement whose text would contradict it is MODIFIED. Existing scenarios keep text and numbers; a scenario whose THEN would change is returned to the main agent. (decided by the main agent on the engineer's delegation)
9. Whether an answer is checked is read from the snapshot of that answer (verdict), and from the present item for the attempt limit and for new answers. (decided by the main agent on the engineer's delegation)
10. An attempt limit that exists when the flag is switched on is cleared in the same save; the response of that save shows `maxAttempts` null and one new version; switching the flag off does not bring it back. The race of a submit against that save is covered. (decided by the main agent on the engineer's delegation)
11. No book example is quoted; examples are invented, in English and Russian. (decided by the main agent on the engineer's delegation)
12. Until #1071 the editor in the UI would drop the flag of an item made through the API: "Decisions to check". (decided by the main agent on the engineer's delegation)
13. With the flag and marked options the only errors for the marks are one `INVALID_FORMAT` per marked option; the "several correct needs `multiple`" error at `options` is not added. Other structure errors still come together with them. (decided by the orchestrator in the unattended run)
14. `unchecked: false` is stored as sent and `null` is dropped, exactly as `multiple`; both mean checked. (decided by the orchestrator in the unattended run)
15. An old answer given while the item was checked keeps its result, marks and accepted answers from its snapshot. When the save that switches the flag on clears a limit, answers R20 no longer hides them, as after clearing the limit by `DELETE`. (decided by the orchestrator in the unattended run)
16. The per-item rule is `ItemType.autoChecked(P payload)`, defaulting to `autoChecked()`; #1070 will use it. Nothing is built for #1070. (decided by the orchestrator in the unattended run)
17. Measured fact (2026-12-26, a throwaway API test on main b8c3eface, removed after the run): for a repeated JSON key the last value wins and an earlier value is not looked at. `"multiple": "x", "multiple": true` is 201 with true; `true, "x"` is 400 `INVALID_TYPE` at the property; `true, null` is 201 without the property; the same for `questions` at payload level.
18. Pass 1 has no stub: the tests use HTTP, direct database rows and JSON only, and the component `TestPayload.unchecked` is added in pass 2 (constitution §2 allows only 501 stubs and migrations in pass 1). (decided by the orchestrator in the unattended run)
19. The guards of the design on stored data (verdict and attempt limit) are tested without a scenario, because the approved spec text does not change. (decided by the orchestrator in the unattended run)
20. Tests changed after pass 2, none weakened: a compile-only `null` argument in `ChoiceItemTypeTest` and `ChoiceCorruptGuardTest`; `ChoiceCorruptGuardTest` also covers corrupt payloads with the flag, and `check` for both; R5-S17 also reads the answer rows between a refused verdict `PUT` (foreign teacher, wrong role or visitor) and its `DELETE`. (decided by the orchestrator in the unattended run)

## Research

One angle for this change, plus the checked/unchecked section of the #1070 research:

- Behaviour by place: `test` is auto-checked per type; the check, the teacher verdict and the attempt limit must all depend on the payload. No migration. Copy, share, homework, progress, group results and live drafts need no code.
- #1070 (`mark-text`) needs the same per-item rule, so it takes the payload as its argument.

## What Changes

- The `test` payload gets an optional boolean `unchecked` (item-test R5).
- An unchecked item refuses marked options, its answers are `unchecked` without marks or accepted answers, and its student view says `unchecked: true`.
- The teacher sets a verdict on such an answer as on a free-text one (answers R10).
- It has no attempt limit: the limit is refused, and the save that switches the flag on clears it (items R12, R4).
- A payload without the flag behaves as today.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `item-test`: new R5; R1, R2, R3 and R4 reworded so they do not contradict it.
- `answers`: R10, the verdict is decided by the snapshot of the answer.
- `items`: R12 (no limit for an unchecked item) and R4 (the edit that makes an item unchecked also clears the limit).

## Impact

Backend only: the `test` item type, the item edit and attempt limit, the verdict. No migration, no new dependency, no new endpoint. The request and response of the `test` type gain one optional boolean.

## Out of scope

- The editor switch, hiding the Attempts field and "Attempt 1 of N", the "Send" button label, and the verdict buttons of an unchecked item on the teacher's pages (#1071).
- `mark-text` (#1070).
- An unchecked single question inside a checked item; other item types.
- Import: the `test` extractor keeps refusing a question with no correct option.
