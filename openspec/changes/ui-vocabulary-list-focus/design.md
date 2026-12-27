# Design

## Context

See proposal.md "Why". `pages/useVocabularyList.ts` already has the rescue: `holdRowFocus` notes the focused element of `listArea` before a read replaces the rows, and a layout effect calls `focusHome()` when that element is gone. `holdRowFocus` does it only when `options` is set, which is the import list. The student page and the teacher page share `VocabularyScreen.tsx`, which passes no `options`.

## Goals / Non-Goals

**Goals:** one rule in the hook for every caller of it on `main` today; the Students page of PR #1324 keeps its own rule.

**Non-Goals:** no change of `VocabularyScreen.tsx`, `Dialog` or the pager rules; see proposal.md "Out of scope".

## Decisions

### Hold the row for every caller (D1, D2, D3, D4)

In `holdRowFocus` drop the `optionsRef.current &&` part, so it holds `listArea.current?.contains(active) ? active : null`, and correct the two comments of the hook that speak of the held row. If #1324 is already on the base, do not drop it: write the form of "Overlap with PR #1324" below. `focusHome()` then targets the search field for the dictionary and `options.focusTarget()` for the import list, as before.

- It runs wherever rows are replaced: an answered load, the past-the-end replace and a failed view change. So a failed view change goes to the search field, not to "Try again" (D2; a gone pager still prefers "Try again").
- A failed re-read of the same view keeps the rows but removes "Clear search", so the layout effect also depends on `loadError` (D16).
- `listArea` holds the rows, "Clear search" and the empty texts, not the search field, the pagers, the header or the dialogs. A focus moved anywhere else is not held, so it is never taken away (D4).
- A row that stays keeps its DOM node, so nothing moves.
- Plain `focus()`, without `preventScroll`: the focused field is scrolled into view (D3).
- A delete keeps its own rule (next row, previous row, "Add word", search field): it moves the focus when the row is dropped, before the re-read.

Rejected: holding the row only after a dialog closed. It is more code and leaves the Tab and Back cases on `<body>`, against R3.

### The retry hand-over

No code change: `focusRetry` already does it. It gets a test and an AND line in R1-S18.

### Overlap with PR #1324 (D8)

The open draft PR #1324 (`ui-teacher-students-search`) changes the same lines of `holdRowFocus` (there `optionsRef.current?.focusTarget &&`). It makes `options.focusTarget` optional and has the Students page call the hook with `options` but without `focusTarget`, and it keeps the held-row focus off there on purpose (because of R3-S14 and R3-S20 of `web-teacher-students`). Either way the condition is the same: hold the row when there are no `options` or when `options.focusTarget` is given:

```ts
heldRow.current =
  (!optionsRef.current || optionsRef.current.focusTarget) &&
  listArea.current?.contains(active)
    ? active
    : null
```

The Students page keeps its own rule.

- #1324 merges after this edit: git reports a conflict there, and this form resolves it.
- #1324 is already on the base when task 1.3 is written: there is no conflict and no `optionsRef.current &&`. Write this form in place of `optionsRef.current?.focusTarget &&`; dropping that part would turn the held row on for the Students page.
- Otherwise every caller with `options` on the base passes `focusTarget`, so task 1.3 only drops the part.

No Flyway migration, no new dependency.

## Risks / Trade-offs

- [On a phone, the focus on the search field may open the keyboard after "Cancel"; not confirmed] → live-check item; the dialog's fallback already focuses this field.
- [A keyboard user far down the list is scrolled up to the field] → accepted (D3): the focused control stays in view.

## UI design

UI design: none, nothing visible changes (D6).

### Live-check items

- `/student/vocabulary`, student, 360 px on a real phone: type a search, press Edit then Cancel before the answer (throttled network) with a row that will not match; see whether the keyboard opens and the scroll is acceptable. Not a shot: behaviour, not look.

### Shot list

- no shot: no visible change; covered by the R3-S18 Vitest and e2e tests and the live check.
