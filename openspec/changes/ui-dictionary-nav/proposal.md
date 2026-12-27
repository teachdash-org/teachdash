# Proposal

## Clarifications

The issue is #1278. D1 is the issue's own decision; D2-D19 were each "decided by the main agent on the engineer's delegation".

- **D1** (issue). The Dictionary entry is shown when a course has a target language, else when the dictionary holds at least one word (read only then, page 0 size 1), else hidden. Not known yet: not shown. A failed read shows it. No backend change.
- **D2.** "While the session lasts" means in memory in `App`, keyed by session epoch and user id. A reload, a logout or another account starts anew: a student never inherits the answer of another.
- **D3.** The rule is written so that #1292 changes two short expressions ("has a course or saved entries").
- **D4.** A course assigned or a first word saved during the session: no live update (issue: "on the next load of the page").
- **D5.** `/student/vocabulary` by address without the entry: the page opens, no navigation item is current, the entry stays hidden.
- **D6.** Phone: when the answer arrives and "Teachers" moves under "More" while it has the focus, the focus goes to "More", never to the body.
- **D7.** Phone: slot 3 shows "Teachers", then "More", on a full load of a language student. Accepted: no cache, no placeholder.
- **D8.** The check never ends a session by itself in a new way: a 401 behaves as in every other read. In the unit tests the check module is mocked in `test-setup.ts`, like the live-session read.
- **D9.** The issue names `web-vocabulary` R2; the entry is only assumed in R6-S5. The spec follows the text on main.
- **D10.** The sentence for `design-code.md` (Rail section) goes to "Decisions to check"; the file is not edited.
- **D11.** Every e2e spec that opens the dictionary through the navigation as a student gets a course with a target language or goes by address; none relies on the failed-read path. `rail.spec.ts` R36-S34 changes.
- **D12.** Overlaps: #1354 (`ui-timezone-search`) changes only `web-client` R2. No open PR touches R36, R47 or `Rail.tsx`. #511, #515 and #517 have no PR. R36 on main ends at S34: new scenarios start at S35.
- **D13.** One capability delta: `web-client` MODIFIED R36. R36 gets the rule and one sentence: unless they say otherwise, the requirements and scenarios of every capability assume a student's Dictionary entry shown and do not count the navigation's reads. So R47, `web-homework` R12, `web-student-content` R1-S1 and R3, and `web-vocabulary` R1-S2 and R6-S5 stay as they are. No ADDED requirement.
- **D14.** R36-S34 (real backend) gets a GIVEN: the student has a course with a target language.
- **D15.** No tests gate (frontend only). Gates: spec, code, archived.
- **D16.** "Not removed again" holds for page changes, crossing 64rem, and a visit to a public page such as `/join` and back, with no second read once shown. A "hidden" answer may be read again when the signed-in frame mounts again; no scenario promises either way.
- **D17.** A teacher and an admin send neither read. The reads start only on a signed-in page, never on a public one.
- **D18.** All 7 findings of critic round 1 are fixed as proposed; the first account's late answer after Log out and the next sign-in matters most and can turn red by a named break.
- **D19.** D13's sentence covers the requirements and scenarios of every capability and says the navigation's reads are not counted in them; no MODIFIED `web-homework` R12.

## Why

A student with no language course sees "Dictionary" in the navigation, although the product is for any subject (#1278).

## What Changes

- The student's Dictionary entry in the rail and the phone tab bar shows only with a course that has a target language, or at least one saved word.
- Without the entry the phone bar has Home, Homework, Teachers, Profile and no "More".

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-client`: R36 (the rule of the student's Dictionary entry).

## Impact

Frontend only: a new read module and hook, `App`, `AppFrame`, `Rail`, `test-setup.ts`, e2e specs. No backend change, no dependency, no token, no new string. A language student's full page load sends one more courses read; a student without a language course also one dictionary read.

## Out of scope

Renaming the dictionary; terms in courses without a target language (#1290, #1292); live update of the entry (D4); caching the answer across reloads.

## Research

One `frontend-researcher` angle (the entry's state, the rule, edges, tests that break): keep "shown" in state above the routes keyed by session epoch and user id, filter the link in `Rail`, mock the read in Vitest and hand the phone focus to "More".
