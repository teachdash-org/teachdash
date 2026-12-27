# Find time zones by abbreviation and pick with Enter

## Why

An admin typed "CET" in the time zone search and got no match, and Enter did nothing (#1277). People write time zones by abbreviation, and a search field is expected to answer Enter.

## Clarifications

Unattended run. E1 to E6 are the engineer's written decisions in #1277. D1 to D17 are each **decided by the main agent on the engineer's delegation**. The sources are `.agents/reports/ui-timezone-search/clarify.md`, `table.md` and `frontend-researcher-1.md`.

### Written decisions of the engineer (#1277)

- **E1** A fixed table in the client from abbreviation to IANA ids: CET, CEST, EET, EEST, WET, WEST, GMT, BST, MSK, EST, EDT, CST, CDT, MST, MDT, PST, PDT and «МСК». No library, no backend change. Found all year (CET also in summer).
- **E2** An abbreviation matches only as the whole search text, case-insensitively, and is added to today's matches.
- **E3** Enter never submits. No match: nothing. Exactly one match: picks it. Several: the focus moves to the list.
- **E4** "Matches" does not count the chosen zone that stays in the list without matching.
- **E5** CST and BST: North America and the United Kingdom only.
- **E6** MODIFIED `web-client` R2 only, no new requirement; one shared control `frontend/src/ui/TimeZoneSelect.tsx` with `frontend/src/zoneText.ts`. Out of scope: search by country, a new look. Strings in en and ru, 360 CSS px, keyboard.
- Standing answers: no edit under `.agents/design/`, no new dependency, no new or changed token, radius or shadow; locale keys go next to the change's own section.

### Decisions

- **D1 Table membership. Engineer must look.** One list per family: CET=CEST, EET=EEST, WET=WEST, MSK=«МСК», EST=EDT, CST=CDT, MST=MDT, PST=PDT; GMT shares the list of BST (D3). A list holds every `Area/City` id of the areas Africa, America, Asia, Atlantic, Arctic and Europe, old names included, that IANA tzdata 2026f gives one of the family's abbreviations at some time in 2025 or 2027. The lists are in `design.md`.
  - Options: 2027 only (loses Vancouver under PST, Edmonton under MST, Winnipeg under CST, which browsers still name Pacific, Mountain and Central Time); 2025 only (misses the laws of 2026); both years (chosen).
  - Reason: a search that finds one zone too many costs less than one that misses it. Links of other areas, such as "US/Pacific" and "Canada/Eastern", are left out because browsers do not offer them.
  - Checked: tzdata 2026f from data.iana.org was compiled with `zic` and every id sampled twice a month in 2025 and 2027; Node 25 accepts all ids of the table.
  - Undo: edit the lists.
- **D2 Manila and Havana. Engineer must look.** Both stay: PST finds "Asia/Manila" (Philippine Standard Time), CST finds "America/Havana".
  - Option: Pacific America only for PST.
  - Reason: E5 names only CST and BST, and Cuba is in North America; CST leaves out the Asian zones (Shanghai, Taipei, Macau).
  - Undo: remove one id.
- **D3 GMT. Engineer must look.** "GMT" already finds every zone that has an offset (it is part of "GMT+3"), and E2 forbids removing matches, so its table entry changes nothing visible. The entry stays, with the list of BST.
  - Option: leave it out of the code.
  - Reason: E1 lists it.
  - Undo: remove the entry.
- **D4 What Enter announces.** After Enter picks, `onChange` runs as if picked in the select, and the status region reads "Selected: {{zone}}" (ru «Выбран часовой пояс: {{zone}}»), `{{zone}}` being the option label, new key `timeZone.picked`. The visible count line is unchanged. Any change of the search text or of the chosen zone replaces it with the count of the search, or empties it.
  - Options: no announcement; focus to the select.
  - Reason: WCAG 4.1.3; nothing else would be announced.
  - Undo: remove the key and the state.
- **D5 Focus after a pick.** The focus and the search text stay in the search input.
  - Option: focus to the select.
  - Reason: R2-S15 and the "Accessibility" rule of `design-code.md`.
  - Undo: one line.
- **D6 Empty search.** With an empty or spaces-only search Enter does nothing, although "every zone matches".
  - Option: treat it as several matches.
  - Reason: nobody searched.
  - Undo: one condition.
- **D7 The only match is already chosen.** No `onChange`, the same "Selected" announcement.
  - Option: call `onChange` with the same value.
  - Reason: a native select fires no change for the same value.
  - Undo: one condition.
- **D8 Timing.** An Enter keydown in the search always has its default prevented; a key that ends an input method composition also never acts. A keydown that is not a repeat arms the action, or disarms it when it ends a composition (D16); the release of Enter in the same input acts on the search as it is then, and losing focus disarms.
  - Option: act on keydown and block Enter in the select (at the time it needed a prop on the shared `Select`).
  - Reason: at the time of the probe (Chromium and WebKit) a held Enter that moved the focus on keydown repeated in the select and submitted the form, so `/join` would create the account with the old zone. The shared `Select` now stops that submit too (D14), and acting on release still keeps the repeats of a held key out of the select and does not rest on another component's handler (D15).
  - Undo: move the call.
- **D9 Enter pressed in the select. Engineer must look. Superseded** by #1121 (PR #1356, merged into `main` while this change was in review): the shared `Select` prevents the Enter `keypress`, so a second Enter in the list submits nothing, on any form (D14). Known price, by that change's own comment: Chromium on Linux and Windows no longer opens the list on Enter; Space does, and the arrow keys still change the value.
  - Earlier choice (history): leave that Enter alone, as E3 says "as today" and Enter in a closed select submitted the form as in any native select. Option then: prevent Enter in this select.
- **D10 No visible hint** that Enter works.
  - Option: a hint under the search.
  - Reason: E6 rules out a new look, and the search works without knowing it.
  - Undo: add a string.
- **D11 Changed test. Engineer must look.** The e2e helper of R2-S11 (`frontend/e2e/timeZone.spec.ts`) asserts that the zone stays with "tokyo" typed. That assertion becomes "Asia/Tokyo is chosen"; every other assertion stays.
  - Option: type a text without a match and keep the assertion (loses the check of the new behaviour).
  - Reason: E3 changes exactly this; it is no weakening, the engineer's written decision changed the behaviour.
  - Undo: revert the assertion together with E3.
- **D12 BST and the Crown dependencies.** The list of BST (and of GMT, D3) holds "Europe/London" and its old name "Europe/Belfast" only; Guernsey, the Isle of Man and Jersey are left out although they use BST.
  - Option: keep the three.
  - Reason: E5 says "the United Kingdom only", and they are not part of it. They are still found by name, id and offset, and "BST" then has one match, which Enter picks.
  - Undo: add three ids.
- **D13 One slice.** Tasks 1.1 to 1.7 and the final shot are done by one `frontend-implementer`, with no slice review.
  - Option: a separate run for the shot.
  - Reason: a separate run is a second full context for one crop, and `openspec/workflow.md` and `.agents/orchestrator.md` name only the reviews of the whole PR for a frontend change.
  - Undo: ask for a `reviewer` on the slice.
- **D14 The behaviour of `main` for Enter in the select. Engineer must look.** Take it: the last clause of R2-S19 is "an Enter pressed afterwards in the select does not submit the form", and a test asserts it.
  - Options: opt this one select out of the rule (contradicts #1121, "All forms, not only the answer: one rule, one place"); leave the clause out (loses a check).
  - Reason: it follows the engineer's written decisions in #1121 and E3, and the clause gets stricter, not weaker.
  - Undo: none on its own, it follows #1121.
- **D15 Enter still acts on release** (D8, with its reason corrected).
  - Option: act on the press now.
  - Reason: `Select` stops the submit by itself, but acting on the press would send the repeats of a held key to the select, and the safety of this control would rest on another component's handler; it would change approved, tested behaviour for no gain.
  - Undo: move the call.
- **D16 A stale arm** (finding F2 of the first code review). Two more R2-S20 runs (a press with no release and then a composing Enter; a press and release and then a bare release), and each press that is not a repeat sets the armed state. No spec change: R2-S20 already says it.
  - Option: none other was weighed; the reviewer's fix is taken as written.
  - Reason: without it a release with no press of its own could act on an earlier one.
  - Undo: revert the line and the tests.
- **D17 No e2e step for Enter in the select.**
  - Option: keep the step with a note that it cannot fail on Linux.
  - Reason: Chromium on Linux never submits from a select, and #1121 decided the same (`select-enter` D12); a test that cannot fail proves nothing. The proof is the Vitest `keypress` assertion with its break, and the live check on macOS.
  - Undo: add the step.

## Research

One angle, run by the main agent (unattended run). `frontend-researcher-1`: it can be built from existing components and tokens with one new i18n key; a held Enter that moves the focus on keydown submitted the form at that time (before #1121, D15), so the action runs on release; no visible hint. The abbreviation lists were then generated from tzdata 2026f and replace the researcher's shorter ones (D1). Not checked by anyone: Firefox, phone keyboards, screen readers, arrow keys on Windows and Linux.

## What Changes

- The time zone search also finds zones by CET, CEST, EET, EEST, WET, WEST, GMT, BST, MSK, «МСК», EST, EDT, CST, CDT, MST, MDT, PST and PDT, typed as the whole search text.
- Enter in the search picks the only match and announces it, or moves the focus to the select when there are several. It still never submits.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-client`: R2 covers the abbreviations (R2-S9, R2-S17) and Enter (R2-S11, R2-S18 to R2-S20). Its sentence on the message of `TARGET_ACCOUNT_DEACTIVATED` leaves the requirement text, to keep it under 500 characters; R2-S4 and R2-S5 state it and are unchanged.

## Impact

Frontend only: `zoneText.ts`, a new `zoneAbbreviations.ts`, `ui/TimeZoneSelect.tsx`, `en.json`, `ru.json`, their tests and `e2e/timeZone.spec.ts`. All five time zone forms get the behaviour through the shared control. No backend, API, migration or dependency change.

## Out of scope

- Search by country or city aliases.
- A new look, or a visible hint about Enter.
- A change of the shared `Select` or of Enter in the select: #1121 decides it (D9, D14).
- Changing which zones are offered or how they are named.
