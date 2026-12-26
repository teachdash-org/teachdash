# Proposal

## Why

A matching item has as many right options as left items, so the last pair is found by elimination, and 100 characters are too few for a right text such as a definition. Issue #1067 adds extra right options and raises the right limit to 500.

## Clarifications

Unattended run: every question and gate is delegated to the main agent.

Engineer's decisions (issue #1067, "Decisions"):

- E1: At most 10 extra rights; right texts and extra rights at most 500 characters (UTF-16 units, as today); lefts stay at 100.
- E2: An extra right equal to a right or to another extra is refused. The student view shuffles rights and extras together and does not show which are extra.
- E3: A right used by several left items stays refused.
- E4: Teacher scoping at every level; the change tests another teacher's access at each level it touches.
- E5: Scenarios cover `en` and `ru` content.
- E6: Only R4 is new. Unused numbers stay unused.

Each of D1-D15 was decided by the main agent on the engineer's delegation. LOOK means "Engineer must look".

- D1 (LOOK, changed after spec-critic round 1, F1): Item-matching R3 is not modified, although the issue lists it as modified. R4 (added) defines an extra right as "a right that belongs to no left item". An extra counts as a right wherever R1 to R3 say "right" or "rights", and `extraRights` extends the payload of R1. It can be chosen once like any right and is always wrong. R2 is modified; R1 and R3 stay unmodified. Reason: draft PR #1305 of another engineer modifies R3. Not taken: wait for #1305 and modify R3. Whichever merges second adjusts (design.md, "Interplay with #1305").
- D2: `extraRights` is optional. `null` is accepted and dropped from the stored payload, `[]` is stored as `[]` (as `extraWords`).
- D3: Errors: not a list is `payload.extraRights` `INVALID_TYPE`; a wrong element type `payload.extraRights[i]` `INVALID_TYPE`; over 10 `payload.extraRights` `TOO_LONG`; a null or blank entry `[i]` `REQUIRED`; over 500 `[i]` `TOO_LONG`; equal to a right or an earlier extra `INVALID_FORMAT` at the extra; NUL or lone surrogate `payload` `INVALID_FORMAT`. Order: types, then the count limits (a count error hides all pair and entry errors; 26 pairs and 11 extras give both count errors), then pair and entry errors together. A value with its own error is not compared.
- D4: The student view keeps the keys `left` and `right`. `right` is one list of rights and extras, sorted, then shuffled; the seed is from the sorted lefts plus all of those sorted together. An item without extras keeps today's order, and swapping a right with an extra gives the same view. A corrupt stored extra (null) throws `IllegalStateException` without a stored value.
- D5 (LOOK, changed after spec-critic round 1, F3): Existing tests and scenarios that refuse a right of 101 keep every assertion and fill in 501 instead: item-matching R2-S2 (c: 501, e: 251 emoji), content-import R10-S6, web-item-matching R2-S6 (third filling 501 letters; only numbers change). No assertion or filling is dropped. The accepted side (500) is in item-matching R2-S1. Content-import R10-S6 refuses a `right` of 501 and accepts one of 500, and its THEN names "a `right` of 500" among the 200 cases; this adds a check and weakens none. Not taken: drop the third filling of the e2e test.
- D6 (LOOK, changed after spec-critic round 1, F2): The change touches one frontend-capability scenario (web-item-matching R2-S6), the web-item-matching R2 requirement text (the two limits, and a new clause: until #1072 the check before Save does not compare rights over 100; to keep the text short, "the check's errors" became "its errors" and "built once and kept with its row" was dropped, a rule that R2-S8 still states) and `frontend/e2e/itemMatching.spec.ts`, only the number, to keep `main` green; nothing under `frontend/src`. The one-layer rule is knowingly bent for this number.
- D7 (LOOK): Until #1072 the editor still says "longer than 100 characters" for a right over 500 and its hint says 100.
- D8 (LOOK): Until #1072 any change of the pairs in the editor sends `{pairs}` only and drops `extraRights`. Accepted: no UI creates extras before #1072.
- D9: Live drafts keep the 8192-byte limit: a very long matching answer gets 413 there, as gap-fill and free text already do; no client on `main` sends drafts. The submit limit of 64 KiB is enough.
- D10: Translation: no change. Extras translate as any right, with no sign that they are extra; the limits of selection and context stay (a context over 120 words gets `TOO_LONG`; the web client cuts a window).
- D11: Import: prompt, shape and `MatchingExtractor` stay (#1233); an imported right of 101 to 500 characters is now accepted (content-import R10-S6 accepts 500).
- D12: No migration.
- D13: `MatchingPayload` keeps a one-argument constructor, so tests that only construct it are not edited. JSON binding must still use the two-component one; the implementer proves it.
- D14: PR #1294 (import-extract-limits), which also modified content-import R10, is merged: R10 is copied from the current `main`. No other open PR modifies R10.
- D15 (LOOK, tests phase): The changed existing tests (item-matching R2-S1 and R2-S2, content-import R10-S6; D5) are a later task group, after the code: the first tests gate holds only the new tests of R4, and the changed tests go through the tests gate again (`openspec/workflow.md` step 8). Reason: the red proof of the first tests gate counts only new tests. The new numbers, the assertions and the proof that each changed test can fail stay. Not taken: a second test for the same scenario (constitution §2: one test per scenario).

Research angles: one, the readers of matching outside `items/domain/matching`. Conclusion: the only break outside the backend is the e2e case of web-item-matching R2-S6 (D5, D6); translation, live drafts, import and the editor need no change in this issue (D7-D11).

## What Changes

- The `matching` payload gets an optional `extraRights`: up to 10 right options that belong to no left item (new requirement item-matching R4). It extends the payload of R1, and an extra counts as a right wherever R1 to R3 say "right" or "rights".
- The limit of a right goes from 100 to 500 UTF-16 code units (item-matching R2); a left stays at 100.
- The student view's `right` holds rights and extras shuffled together. An item without extras keeps its order.
- A student may choose an extra right; it is always wrong.
- The numbers in content-import R10-S6 and web-item-matching R2-S6 follow the new limit; R10-S6 also accepts a right of 500.
- Web-item-matching R2 says that until #1072 the check before Save does not compare rights over 100.

## Out of scope

- The editor and student UI for extra rights and the 500 limit, and the extras in the editor's "How students see it" box and the lesson preview page (#1072).
- The import prompt, shape and extractor for extra rights (#1233).
- The live draft limit (D9), translation (D10), any migration (D12).
- A right used by several left items (E3).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `item-matching`: R4 added (extra right options); R2 modified (right up to 500).
- `content-import`: R10, the right limit in R10-S6.
- `web-item-matching`: R2, the right limit (requirement text and R2-S6) and the clause on the check until #1072.

## Impact

- Backend `items/domain/matching`: `MatchingPayload`, `MatchingItemType`; their tests and `ImportExtractListTypesTest`.
- API: a new optional payload property; no new endpoint. No migration, no dependency.
- `frontend/e2e/itemMatching.spec.ts`: one number. Nothing under `frontend/src`.
- Other work: #1305 (draft) modifies item-matching R3 and the same code; #1072 and #1233 follow (design.md).
