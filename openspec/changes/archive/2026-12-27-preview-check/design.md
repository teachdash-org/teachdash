# Design

## Context

The student's submit is `AnswerController.submit` and `AnswerService.submit` in `answers`. Its pure part (parse, validation, check, units) lives in `ItemType`, `UnitMerge` and `AnswerUnit`; its other part (locks, homework lock, writes, events) is what a check must not do. See proposal.md "Clarifications" for the decisions D1 to D9. Paths below are under `backend/src/main/java/com/teachdash/`.

## Goals / Non-Goals

**Goals:** one read-only endpoint that gives what a first submit would give.

**Non-Goals:** no change to the submit, to the reads of answers or to any item type; no lock, row, event, notification or rate limit.

## Decisions

### New files only

| File | Content |
|---|---|
| `answers/api/AnswerCheckController.java` | `@PostMapping` of the path; reads `RequestBodyText.read(request)`; the teacher id is `principal.getName()`; returns `ResponseEntity` with `CacheControl.noStore()`, so the header is exactly `no-store` and Spring Security's default is not written |
| `answers/api/dto/AnswerCheckResponse.java` | `{result, marks, acceptedAnswers, units}` with a nested unit record `{key, mark, attemptsMax, acceptedAnswers}` |
| `answers/domain/AnswerCheckService.java` | the calls below, and its own result record |
| `answers/persistence/AnswerCheckRepository.java` | the teacher-scoped select |

No existing production file changes (D1). `/api/teacher/**` already requires a teacher and a CSRF token (`common/SecurityConfig`), a malformed path id is already 404, `ApiException.conflict("ITEM_NOT_CHECKABLE")` already exists as a factory, and `RequestBodyText` already holds the 64 KiB limit.

The response has its own record and not `AnswerUnit`, because `AnswerUnit` also carries `attempts` and `finished`.

### The select

One statement without a lock, joining `items`, `parts`, `lessons` and filtering on the item id, the lesson id, `lessons.course_id` and `lessons.teacher_id` (constitution section 8), as `ItemRepository.findByPart` scopes by teacher. It returns `type`, `payload` and `max_attempts`. It does not filter `teacher_only` or `hidden`. That one row is "the current item": an edit that commits during the request does not mix two payloads.

The service is `@Transactional(readOnly = true)`. It must not call `findItemInLesson` or `findVisibleItemInLesson` of `AnswerRepository`: both lock `for key share`, which PostgreSQL refuses in a read-only transaction (500), and the second hides teacher-only items. The course languages come from the existing `AnswerRepository.findCourseLanguages`.

### The calls, in order

1. The select; no row is `ApiException.notFound()`.
2. `ItemTypeRegistry.find(type).filter(ItemType::answerable)`, else 404.
3. `body.text()` (413), then `AnswerService.parse` (package-visible, already used by `AnswerVerdictService`; 400 `MALFORMED_REQUEST`).
4. `type.linksFiles()` (photo and voice): 409 `ITEM_NOT_CHECKABLE`.
5. `AnswerNormaliser.forLanguages` when `type.comparesText()`; `payload` by `mapper.convertValue`; an `AnswerContext` with a null student id and null answer files (only the types of step 4 use them).
6. `type.validateAnswer`; errors are `ApiException.fields` (400). The value used from here on is `validation.value()`.
7. When `!type.autoChecked(payload)`: `result` is `type.check(...)`, the three other properties null. Stop.
8. `sent = type.units(payload, value, context)`, `none = type.units(payload, null, context)`.
9. `merge = UnitMerge.of(type, sent, none, new LinkedHashMap<>(), maxAttempts, false)`; `merge.usedOnceErrors(type)` not empty is 400.
10. `result`: null when `merge.checked()` is empty, else `correct` if `merge.allRight()` and `wrong` otherwise.
11. `marks = type.marks(payload, value, context)` as codes, `acceptedAnswers = type.acceptedAnswers(payload, value)`.
12. `units = AnswerUnit.of(sent, merge.state(), false, maxAttempts, false, true)` mapped to the four fields. The state is the merge's map, never null (null means a row from before unit state). `teacher = true` gives the accepted answers of every unit; `redo = false` since no homework applies.

Steps 9, 10 and 12 also give the all-empty case of D2 with no branch of its own.

The marks of the teacher's read (`AnswerReadService`) are those of the unit state, with an empty unit `wrong`. For a first submit they equal `type.marks`, so step 11 does not repeat that code; R30-S4 and R30-S17 hold the two together.

One picture of a `label-pictures` item is one unit and one element of `marks`, with or without a `caption`: the caption is shown text and is never compared (`item-label-pictures` R5). In the mode `type` the accepted answers of a picture are its label and then its `otherAnswers` (`LabelPicturesItemType.acceptedAnswers`). R30-S4 has both.

### Alternatives

- **Extract a shared "evaluate" method from `AnswerService`.** No repeated orchestration, but it edits the lines PR #1336, now merged, rewrote (`submit`, `storeByUnit`). Rejected for now (D1); it stays possible later.
- **Give 409 before the body is read.** Simpler, but it breaks the "413, 400, 409" order of the API, and an oversized body to a photo item would get 409 (D5).
- **Run the submit in a rolled-back transaction.** It takes the submit's locks, needs a student and publishes events. Rejected.

## Data, deployment and observability

- Flyway migrations: none. Dependencies: none. Configuration: none.
- The service logs nothing of the answer or the payload (constitution section 5), and `RequestBodyText` has no `toString` (R30-S16).
- The check works for any supported language through the course's normalisation (constitution section 9). Nothing new is reached by the browser (section 10).

## Risks / Trade-offs

- [A rule later added to the submit inside `AnswerService.storeByUnit`, not in `UnitMerge` or an `ItemType`, is missed by the check] → R30-S4 compares a first submit and the check for every automatically checked type, and R30-S17 for all-right answers and a partly placed sort, where `result` does not follow from `marks`; a new type or unit rule belongs in that test.
- [About 15 lines of orchestration are repeated] → accepted for D1.
- [PR #1336 changed `ItemType`, `AnswerRepository` and `AnswerService`, merged as 4afd1b496] → this change edits none of them; it only calls `parse`, `findCourseLanguages` and other methods whose signatures that PR kept. The only shared file is the `answers` spec, where both add requirements. The submit now also trims the unfinished answer (`answers` R2, R25), which the check does not.
