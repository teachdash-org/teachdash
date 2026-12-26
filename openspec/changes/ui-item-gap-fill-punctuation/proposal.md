# Ignore punctuation in the gap-fill editor

## Clarifications

Unattended run. The sources are `.agents/reports/ui-item-gap-fill-punctuation/clarify.md` (G1 to G6, D1 to D14) and `frontend-researcher-1.md`.

### Given by the issue (#1074) and the main agent

- **G1.** ADDED `web-content-items` R30 (the switch "Ignore punctuation" in the gap-fill editor; kept on save and in the preview) and R31 (Russian, phones, keyboard). Two requirements, no other new numbers.
- **G2.** No change in the student view.
- **G3.** Strings in `en` and `ru`, next to the gap-fill section; neutral tone.
- **G4.** Backend #1069 is merged: `item-gap-fill` R3, a payload-level optional boolean `ignorePunctuation` (`null` = absent), omitted by `studentView`.
- **G5.** The editor on `main` sends `{segments}` only, so a text edit drops a flag set through the API. This change keeps the flag through edits.
- **G6.** The open PR #1302 MODIFIES `web-content-items` R8, R25, R32 and R33: this change does not modify them. A behaviour of R8 that the switch needs is stated in R30.

### Decided by the main agent on the engineer's delegation

- **D1 The control** (decided by the main agent on the engineer's delegation). The native checkbox `ui/Choice`, no switch component (design rule C7). **Engineer must look:** the issue says "switch".
- **D2 Place** (decided by the main agent on the engineer's delegation). Under the text area with its hint and error list, above the footer with "Save".
- **D3 Hint** (decided by the main agent on the engineer's delegation). The checkbox has a hint, with the `en` and `ru` texts of the research (design.md "UI design", copy).
- **D4 Label** (decided by the main agent on the engineer's delegation). "Ignore punctuation" / «Не учитывать знаки препинания».
- **D5 Hint look** (decided by the main agent on the engineer's delegation). The shared `ChoiceHint`, indented to the label text.
- **D6 Value rule** (decided by the main agent on the engineer's delegation). A text edit copies the property exactly as the payload has it (absent, `null`, `false`, `true`). Tick emits `true`. Untick emits the last non-true form the editor saw, else no property. Known gap, logged and accepted (design.md "Risks").
- **D7 R11** (decided by the main agent on the engineer's delegation). MODIFIED `web-content-items` R11: only S5 changes, to the new Tab order; the rest is copied word for word, scenario IDs kept. Checked 2026-12-27: no open PR modifies R11. R30 names the place of the checkbox.
- **D8 R9** (decided by the main agent on the engineer's delegation). R30 says "besides R9's text area". R9 is not modified: there is still one text area.
- **D9 Existing test** (decided by the main agent on the engineer's delegation). `frontend/src/items/gapFill/View.test.tsx` R11-S5 gains `'checkbox'` in the expected order, and its title and comment name the checkbox; no assertion is dropped. **Engineer must look:** a changed existing test. A fresh `reviewer` checks the test diff in the code phase.
- **D10 Import region draft** (decided by the main agent on the engineer's delegation). R30 covers the import region draft too (the same Editor).
- **D11 The rest** (decided by the main agent on the engineer's delegation). It follows the research: no message of its own for a 400 at `payload.ignorePunctuation` (the banner of R7-S13), no marker in the preview, no new token, radius, shadow or dependency.
- **D12 States without a shot** (decided by the main agent on the engineer's delegation). "While saving" and "Gone item" get a `no shot: <reason>` line each: the checkbox has no look of its own in those states.
- **D13 What a toggle emits** (decided by the main agent on the engineer's delegation). Following from D6: the payload's own segments, not a new parse, so stored edge spaces stay and toggling back returns to "Saved" (R30-S5).
- **D14 Spec-critic round 1** (decided by the main agent on the engineer's delegation). F1 to F7 accepted as written: U+00A0 after every one-letter word of the `ru` hint (F1); the component test compares with plain spaces and `copyRules.test.ts` (web-client R15) covers the raw `ru.json` (F2); R30 states both exceptions to R9, which is not modified: what a toggle emits, and the checkbox between the text field and the footer (F3); only the hint must wrap at 360 CSS px (F4); the `en` hint says "signs and separators in numbers", the `ru` hint keeps «знаки» (F5); a toggle around a Save is R30-S12 (F6); each live-check item has its route, account and state (F7).
- **D15 Code review round 1** (decided by the main agent on the engineer's delegation). `code-gate-reviewer-1` F1 to F3 accepted as written: the browser test of R31-S3 skips `phone-safari`, where Tab moves no focus, and its 360 px run stays in `phone-chrome` (F1); a `null` payload, which only corrupt data gives, opens in the editor as before this change (F2); R30-S5 gets one more test run, an item stored with `null` whose Save answer has no property, then ticked and unticked: "Saved" (F3). The spec does not change: R30's "the last other value seen" and R30-S5 cover that run.

## Research

One angle, run by the main agent with no engineer to agree it (unattended run). `frontend-researcher-1` (`.agents/reports/ui-item-gap-fill-punctuation/frontend-researcher-1.md`), the UI of the flag: use the native `Choice` checkbox with a short hint inside the gap-fill `Editor`, under the text area and above the footer; emit the flag without normalising it; the Tab order of R11-S5 changes and one existing Vitest test gains one entry; the student view and the preview carry no flag, so "kept in the preview" means that toggling keeps the typed gap answers.

## Why

The backend can ignore punctuation in a gap-fill item (#1069), but a teacher cannot set it in the UI, and editing the text of an item flagged through the API silently drops the flag (#1074).

## What Changes

- The gap-fill editor gets the checkbox "Ignore punctuation" with a hint, under the text area: in a saved item, a new draft and an import region draft.
- The flag is saved with the item and is kept through text edits.
- The preview and the student view do not change; toggling keeps the typed preview answers.
- Two new strings in `en` and `ru`.
- The Tab order of the gap-fill editor gains the checkbox between the text area and "Save".

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-content-items`: ADDED R30 (the checkbox) and R31 (Russian, phones, keyboard); MODIFIED R11 (only S5, the Tab order).

## Impact

Frontend only: no backend, API, migration or dependency change.

- Changed: `frontend/src/items/gapFill/Editor.tsx` (and a new `Editor.module.css`), the `en` and `ru` bundles, the tests of `items/gapFill/`, `pages/ImportRegionDraft.test.tsx`, `frontend/e2e/itemGapFill.spec.ts`.

## Out of scope

- Any change in the student view, the preview or the backend.
- A switch component, a marker of the flag in the preview or the outline row, an own message for a 400 at `payload.ignorePunctuation`.
- The same flag for other item types.
- A change of `web-content-items` R8, R9, R25, R32 or R33.
