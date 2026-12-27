# Design: live-content-changed-rest

## Context

`common/LessonContentChanged(lessonId)` is published inside the transaction, and
`LiveEventListener` receives it `AFTER_COMMIT`. The listener, the hub, the coalescing per stream and
the order after `state-changed` are those of the archived `2026-12-26-live-events-followups` (D2, D4,
D5) and do not change. See proposal.md for the motivation.

## Goals / Non-Goals

**Goals:** the three missing publishes.

**Non-Goals:** frontend changes; any change of the hub, the listener, hide or the R16 confirm.

## Decisions

### D1 Three publishes, each inside the transaction

| Method | Publishes when |
|---|---|
| `ItemService.setMaxAttempts` | after the write only, not on the early return for an item that is not checked automatically |
| `PartService.show` | after a row was updated, also when the part was already visible (A5) |
| `PartService.showAll` | only when `shown > 0`; one event for the lesson (A6) |

A refused or rolled-back write sends nothing, as the listener runs after commit. An edit that makes an
item unchecked clears its limit inside `edit`, which already publishes once. No Flyway migration and
no new dependency.

### D2 The suggested-answers confirm stays silent

`ItemService.clearAnswersSuggested` stores a row but changes nothing a student sees; `items` R16 and
R16-S9 say that it sends no live event (A3). It gets no publish.

### D3 Existing test files that change

Under `backend/src/test/java/com/teachdash/`. No stub is needed.

| File | Why | Changed THEN |
|---|---|---|
| `items/api/ItemAttemptsAnswersTest` | R12-S5 allows no event at all; a limit write of the English item now sends one (A9) | yes |
| `live/api/LiveContentChangedApiTest` | R19-S6 lists set and clear of a limit as silent writes (A8); R19-S12 to S14 are new | no, only the steps of S6 |
| `live/api/HiddenPartLiveStateApiTest` | R7-S18 allows no event at all after a show; now exactly one `content-changed` (A7) | no |

## Risks / Trade-offs

- [Another change MODIFIES R12 or R19 first] -> re-diff both against `main` before the archive.
- [A show of a visible part makes the page refetch for nothing] -> harmless (A5).

## Migration Plan

No migration. Deploy and roll back as usual; events are not stored.
