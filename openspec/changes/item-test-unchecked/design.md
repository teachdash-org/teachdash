# Design

## Context

`TestItemType.autoChecked()` is per type. Three places read checking: `AnswerService.submit` (`ItemType.check`), `AnswerVerdictService.refuseAutoChecked` (409 `ANSWER_AUTO_CHECKED`) and `ItemService.setMaxAttempts`. `AnswerReadService` computes marks and accepted answers from the answer's snapshot. See proposal.md for why.

## Goals / Non-Goals

**Goals:** one per-item rule that #1070 can use; every answer read keeps following its snapshot.

**Non-Goals:** anything for `mark-text`; any frontend change; a new column or a backfill.

## Decisions

### The flag lives in the payload
`TestPayload(questions, Boolean unchecked)`. Absent, `null` and `false` mean checked; `null` is dropped by the stored mapper and `false` kept, as for `multiple`. Snapshots, copies and share copies carry it with no code. **No Flyway migration.**
Rejected: a column on `items` (a migration, plus copy, share and snapshot code for one type); inferring from "no option is correct" (today such a question is `correct` exactly when nothing is selected, item-test R4-S4); a second type code (the teacher could not switch an item, and every type list grows).

### `ItemType.autoChecked(P payload)`
A default method returning `autoChecked()`. `test` returns `false` for `unchecked` true. The no-argument method stays (answers R8-S14 reads it).
- Verdict: `AnswerVerdictRepository.lockAnswer` also selects `item_snapshot`; the service converts `snapshot.payload` to the type's class and asks. The snapshot, not the item: an old checked answer of a now unchecked item stays 409, and an unchecked answer of a now checked item can still get a verdict.
- Both conversions are wrapped as `AnswerReadService.project` does: a failure is an `IllegalStateException` with ids only, no cause and no stored value (a conversion message can quote it). A snapshot with no payload, or a `null` one, throws the same exception before `autoChecked` is asked: 500, as the answer reads do.
- Limit `PUT`/`DELETE`: `ItemRepository.Locked` also carries the stored payload of the row locked `FOR UPDATE`.
Rejected: a type-level `false` for `test` (verdicts on checked answers, no attempt limit); a type-level `true` kept for unchecked items (their answers could never leave the waiting list).

### The test type
`extraChecks`: when unchecked, one `INVALID_FORMAT` at `questions[i].options[j].correct` per marked option, and no several-correct check; the other structure checks stay. `check` returns `UNCHECKED`; `marks` and `acceptedAnswers` return null. All three keep the corrupt-payload guard before the branch. `validateAnswer` is unchanged. `StudentView` gets a `Boolean unchecked` after `questions`, left out unless true.

### The edit clears the limit in the same UPDATE
`ItemPayloadValidator.Validated` also says whether the validated payload is auto-checked. `ItemRepository.updatePayload` takes a flag and writes `max_attempts = case when :clear then null else max_attempts end` in the statement that writes the payload, so there is one version step and no state with both. It runs after validation and the version check, so a refused or stale save clears nothing. Checked items keep their limit.
Rejected: keeping the number and ignoring it (submit, R20 hiding, the student projection and the item response would each need the special case); a second UPDATE; refusing the save until the teacher clears the limit.

### Races
- Submit against the save: the edit locks the item `FOR UPDATE`, submit takes `FOR KEY SHARE` (`AnswerRepository.lockItemInLesson`) and reads payload, version and `max_attempts` from that locking select. Save first: the submit waits and reads the new row. Submit first: the save waits for the commit, so the answer is stored as checked, with the old snapshot. No path mixes the two. Submit takes no course or lesson row that the edit holds (`answers` references `course_assignments` and `items` only).
- Limit `PUT` against the save: both lock the teacher's user row first, so they run one after the other, and the second reads the first one's committed row.
- Deterministic tests: `HeldLock` on the item row (save first), on the `answers` table (submit first) and on the part row (limit against save), as in answers R19-S10 and items R12-S8.

## Checklist

| # | Point | Covered by |
|---|---|---|
| 1 | Malformed, misplaced, repeated flag | R5-S2, R5-S3 |
| 2 | Marked options with the flag | R5-S4; `false` stored: R5-S1, R5-S10, R5-S11 |
| 3 | Flag switched with answers present | R5-S9, R5-S10 |
| 4 | Attempt limit, refused and stale saves, races | R5-S11, R5-S12, R5-S13 |
| 5 | Hint | R5-S6 |
| 6 | Copies and share preview | R5-S14. There is no endpoint that copies a single item or a whole own course |
| 7 | Homework, progress, group results, live | R5-S15, R5-S16 |
| 8 | What the student sees | R5-S5, R5-S6 |
| 9 | Waiting list, verdict, comment | R5-S8, R5-S9 |
| 10 | Other teachers and roles | R5-S17 |
| 11 | Limits and answer shape | R5-S7 |
| 12 | Logs | No scenario: no new log statement and none changes. The edit and the submit log no text today; the verdict's no-content rule is answers R10-S15, which the change does not touch. The verdict and limit conversions are wrapped ("`ItemType.autoChecked(P payload)`"): their 500 logs ids only: `UncheckedTestCorruptPayloadTest` |
| 13 | Items without the flag, corrupt payload | Every existing scenario of item-test, answers and items stays unchanged; the corrupt `null` option also with the flag: R5-S5, R3-S5 |

## Risks / Trade-offs

- [Until #1071 the UI editor sends only `{questions}`, so saving an API-made unchecked item drops the flag, and with no option marked every non-empty answer is then `wrong`] → no user can make one in the UI; named in "Decisions to check"; #1071 follows directly.
- [Until #1071 the web client offers "Check" and may show the Attempts field for such an item] → the backend refuses the limit at that field.
- [Clearing the limit shows the accepted answers of old answers that were hidden] → accepted (Clarifications 1, 15); the same happens today on `DELETE` of the limit.
- [Clearing loses the number] → the teacher sets it again after switching the flag off.
- [The verdict and limit paths now convert a stored payload] → stored payloads were validated; the default method ignores the value.

## Migration Plan

None. Rollback is a redeploy of the previous version: stored `unchecked` keys are ignored by it (those items are then checked).

## Existing tests

`ChoiceItemTypeTest` and `ChoiceCorruptGuardTest` call `new TestPayload(...)` and need the second argument (`null`) once pass 2 adds the component: a compile-only edit of both, made with it. After pass 2 `ChoiceCorruptGuardTest` also runs the corrupt payloads with the flag and asserts `check` for both, and R5-S17 reads the answer rows between a refused verdict `PUT` and its `DELETE` (proposal, Clarification 20): assertions are only added, none is changed or weakened. The new tests build no `TestPayload` in Java. item-test R3-S5 names `new TestPayload(null)`; its THEN is unchanged.
