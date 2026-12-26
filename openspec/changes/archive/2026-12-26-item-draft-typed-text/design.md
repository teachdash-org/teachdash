# Design

## Context

`update()` in `frontend/src/pages/useItemDraft.ts` serves `setTitle`, `setPayload`, `discard` and `saved`. It resolves the stored draft against `latestItem`, the listed item as last rendered. The caller queues the list change (`items.append` or `items.replaceItem`) and `adopt` or `saved` in one batch after the answer. Until that batch renders, `latestItem` and the editor's handlers are the old ones.

- First Save: `resolve(adopted, new)` sees another id and returns a blank draft `new`; the change replaces the adopted draft, and the next render drops it (R16-S14).
- Later Save: `resolve(answered, listed version 3)` rebuilds a clean answered draft from the old listed item, so the base falls back to version 3 (R8-S40).

## Decisions

The draft state gets `adoptedFrom?: string`; `adopt` returns it as `itemId` (the id it replaced). `update()` gets two conditions:

```ts
setStored((previous) => {
  // Made before `adopt` or `saved` rendered: `previous` is newer than the listed item.
  if (previous?.adoptedFrom === itemId) return change(previous)
  const listed = latestItem.current
  const state =
    previous && previous.itemId === listed?.id && listed.version < previous.base.version
      ? previous
      : resolve(previous, listed)
  return state && state.itemId === itemId ? change(state) : previous
})
```

- Keeps `adoptedFrom`: `setTitle`, `setPayload`, `discard` (they spread `state`). So a second key press in the same window is applied too.
- Drops it: `saved` and `rebase` build a new object, `fromItem` has none, and another selection drops the whole stored draft during render. A new draft `new` therefore never meets an older `adoptedFrom`.
- A version only grows, so `listed.version < base.version` means the list on the screen is behind the stored draft. A change made elsewhere has a higher version and still conflicts.
- The condition also covers `rebase` after a 409 (`listAfterConflict` in `LessonPage.tsx`). When the listed item equals the typed draft, the rebased draft is clean, and today a change typed before the list renders drops the base to the old version, so the next Save gets a second 409. The base now stays (test T7).
- The updater stays pure: it reads `previous` and the ref and returns a value, with no write to the ref or to other state. React StrictMode calls it twice and gets the same result.
- `LessonPage.tsx` does not change. `adopt` and `rebase` do not go through `resolve`.

## Alternatives rejected

- Write the resolved draft back during render, as `useItemSettings` does, and drop `latestItem`: touches every path of the hook and still needs the adoption link.
- `flushSync` around `adopt` in `LessonPage.tsx`: a stale setter still meets the old id, and the issue's unit test still fails.
- Return `previous` when the ids differ: drops the key press, which the issue rules out.

## Known limit

Decision 6: every draft has the id `new`. At hook level `adoptedFrom` widens what a late call can do: a `new` setter of an earlier draft, called after a later draft was adopted, now writes into the adopted item while it stays selected (before, it changed nothing). No path from the page reaches this: the editor's late callbacks are stopped by its mounted guard and call the latest draft through a ref (`ui/EditorPane.tsx`, `latest` and `onChange`).

## Page test

Besides the hook tests, two tests in `LessonPage.test.tsx` try the real order of events, for R16-S14 and R8-S40 (tasks.md 1.1).

## UI design

UI design: none, only the hook's state logic changes (no markup, style, copy or focus change). No screenshots: no pixel changes.

## Migrations and dependencies

None.
