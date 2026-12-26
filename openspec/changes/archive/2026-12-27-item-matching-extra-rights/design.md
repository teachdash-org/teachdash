# Design

## Context

`MatchingPayload` is `{pairs}`. `MatchingItemType` has one `MAX_VALUE_LENGTH` (100) for both sides, shuffles the sorted rights with a seed from the sorted lefts and sorted rights, and accepts in an answer only the texts of the pairs' rights, each once. `WordBoxPayload.extraWords` with `WordBoxItemType.checkExtraWords` is the precedent. Decisions are numbered in proposal.md, "Clarifications".

## Goals / Non-Goals

**Goals:** optional extra rights that the student cannot tell from rights; rights up to 500; items without extras behave as before.

**Non-Goals:** UI (#1072), import of extras (#1233), a changed live draft limit, translation changes.

## Decisions

### Files

- `backend/src/main/java/com/teachdash/items/domain/matching/MatchingPayload.java`: add `@Size(max = 10) List<String> extraRights`, and a one-argument constructor (D13). The implementer proves that JSON binding still uses the two-component constructor: R4-S1 (the extras are stored) fails if it does not.
- `.../matching/MatchingItemType.java`: separate limits for a left (100) and a right (500); `extraChecks` walks the extras after the pairs and reuses the set of seen rights, so an entry with its own error is not compared (D3); `studentView` adds the extras to the list of rights before sorting, seeding and shuffling, and throws for a null extra; `validateAnswer` accepts the extras as choosable texts, each once. `check`, `marks` and `acceptedAnswers` do not change: an extra equals no pair's right, so it is wrong.
- `ItemPayloadValidator` needs no change: it already drops `null` from the stored JSON, keeps `[]`, runs the annotation limits before `extraChecks` and maps types and forbidden characters (D2, D3).
- `frontend/e2e/itemMatching.spec.ts`, case "a right of 101 Cyrillic letters": 501 letters and the same number in its name; assertions stay (D5, D6). E2e runs only on `main`; agents do not run it.

No Flyway migration (D12), no new dependency. No new query: teacher scoping is that of the existing item, answer and student endpoints (constitution §8), tested by R4-S11. No new logging; errors and exception messages hold no stored or sent values (constitution §5).

### Seed (D4)

`right` = sort(rights + extras), shuffled with the seed of join(sort(lefts) + sort(rights + extras)).

- R4 reads R1's "right" and "rights" as rights and extras, so this is R1's formula.
- Without extras it is the formula of R1 character for character, so every existing item keeps its order (R1-S8 and R1-S9 stay unchanged; R4-S7).
- With extras both the list and the seed depend only on the lefts and on the set of all right options. Swapping a right with an extra, or reordering the extras, changes neither, so the view cannot tell them apart (R4-S7).

Not taken: appending extras after the shuffled rights, or seeding them apart; both would mark them.

### What stays visible

The student sees how many extras there are (`right` is longer than `left`), and after the accepted answers are released, which options were extra. Both are inherent to the feature.

### Translation, drafts, import

- Translation reads the strings of the student view, so extras translate as any right, with the same limits (D10). No code change.
- A live draft over 8192 bytes gets 413, as for other long answers today; no client on `main` sends drafts (D9).
- Import: the item type's validation now accepts an imported right of up to 500 and refuses 501 (content-import R10-S6). Prompt, shape and `MatchingExtractor` stay (D11).

### Interplay with #1305 (D1)

Draft PR #1305 (answer-unit-check) modifies item-matching R3 and the "used once" rule in the code. Whichever merges second adjusts three things: `validateAnswer` without "used once" still allows the extras; its D3 `n` for the attempts maximum becomes pairs + extras; the wording of answers R31-S6 ("the number of pairs gives the limit") is changed. It also adds tests to `MatchingAnswerTest`, so the merge may conflict there.

### What later issues take over

- #1072 (web): the editor for extra rights; keeping `extraRights` when pairs are changed (D8); the client limit, hint and messages for a right of 500 (D7), with web-item-matching R1 and R2 updated; live drafts, if the web client starts sending them (D9); the extras in the editor's "How students see it" box and the lesson preview page (web-item-matching R4), since `project` in `frontend/src/items/matching/entry.tsx` builds `right` from the pairs only, so an item with extras made through the API shows fewer options there than a student gets.
- #1233 (import): extra rights in the import prompt, shape and extractor (D11).

## Risks / Trade-offs

- [Until #1072 an edit of any pair in today's editor drops the extras with a 200] -> accepted (D8): no UI creates extras before #1072.
- [Until #1072 the editor says 100 for a right] -> accepted (D7). Its own repeat check still skips texts over 100, so two equal rights of 101 to 500 characters are refused by the backend (`INVALID_FORMAT`, shown under the input), not by the client.
- [The one-layer rule is bent for one e2e number] -> accepted (D6); the alternative is a red `main`.
