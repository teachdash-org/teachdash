# Design

## Context

The type lives in `items/domain/labelpictures`: the records `LabelPicture` and `StudentPicture`, and `LabelPicturesItemType` (`studentView`, `extraChecks`, `mark`, `acceptedAnswers`, `requireComplete`). No other code reads a label or assumes one answer or unique labels. See proposal.md for the decisions D1-D13.

## Goals / Non-Goals

**Goals:** the two optional properties, checked by the existing limit-then-structure order, and marking against several answers.

**Non-Goals:** any change to units, attempts, merging or the answers endpoints; anything in `frontend/`.

## Decisions

- **Records.** `LabelPicture` gets `caption` (`@NotBlankIfPresent @Size(max = 300)`) and `otherAnswers` (`@Size(max = 4) List<@NotBlank @Size(max = 100) String>`); `StudentPicture` gets `caption`, omitted when `null`. Both keep their present constructors as additional ones, so approved tests compile unchanged. The implementation verifies that Jackson still binds the canonical constructor (D13).
- **Limits and structure.** Limits are bean constraints, so they come before `extraChecks` with no extra code. In `extraChecks` the label-repeat rule applies outside `type` only; the `mediaId` rule stays. A non-empty `otherAnswers` outside `type` reports the list and skips its entries; in `type` each entry is compared exactly with the own label and the earlier entries.
- **Marking.** `mark` compares the given text with the label and each further answer by the existing `AnswerText.sameNormalised`; `acceptedAnswers` returns the same list in the same order (D8), read in `type` only. `unitOptions` is unchanged.
- **Corrupt data.** `requireComplete` also refuses a `null` entry of `otherAnswers` in a `type` payload (D12), with the same fixed message; `pick` and `drag` do not read the list.
- **A repeat only after normalisation is accepted** (D6): `extraChecks` has no course languages, and a refusal can be added or removed later without a data change.

## Risks / Trade-offs

- [Editing a caption or a further answer changes the payload, so attempt counts restart (answers R31) and an old wrong answer stays wrong until a resubmit] → Accepted: the same as any content edit.
- [Before #1073 the present editor drops the new properties on a form change] → Only an API client can create them (proposal.md, Out of scope).
- [A caption may give the answer away] → The teacher's choice (D3).

## Migration Plan

No Flyway migration and no new dependency. A missing property binds to `null` and is not stored; old payloads and answer snapshots read unchanged. The previous version does not know the new properties, so a rollback would not serve them; accepted before production.
