# Proposal

## Why

The dictionary shows terms (#1292, PR 1 `ui-dictionary-terms`), but practice still asks for words only:
a student cannot practise a term, and one with terms only has no "Practise". This is the second and
last PR of #1292.

## Clarifications

Each decision is "decided by the main agent on the engineer's delegation", or "issue".

| # | Decision | By |
|---|----------|----|
| P1 | Arrival: two reads, sent together, for every student: `mode=TYPE` as today (no `kind`) and `mode=TYPE&kind=TERM` (no `groupId`). One load: the start view comes when both have answered, and if either fails or is malformed it is the load error of R6-S11, whose "Try again" sends both. Never "words shown, terms silently missing". The start over of R7-S14 sends both again. This read, and the wait for it, is the only difference for a student of words only. | decided by the main agent on the engineer's delegation |
| P2 | "Words only" on this page = no term group received since the page was opened. For such a student every text, field, request but the read of P1, focus and order is as today. | decided by the main agent on the engineer's delegation |
| P3 | One list of choices: language pairs in the order received, then term groups in the order received. Default: the first. The select shows with 2 or more choices, label "What to practise" when a group is in it, else "Languages". | decided by the main agent on the engineer's delegation |
| P4 | Group option: "{{course}} (4 terms, 1 learned)", Russian plural forms. `course` null is "Other terms"; several such groups are numbered in the order received. Two courses with one title stay two options. A choice is identified by `groupId`, never by title, course id or place. | decided by the main agent on the engineer's delegation |
| P5 | "Start" and "Practise again" for a group send `mode`, `kind=TERM` and its `groupId`; for a pair exactly today's request. An answer with a `groupId` other than the asked one is not a batch (error of R6-S12). An answer renews the numbers of its own kind only. | decided by the main agent on the engineer's delegation |
| P6 | Mode texts by the kind of the choice: "Choose the definition" / "Type the term". The selected mode stays when the choice changes. | decided by the main agent on the engineer's delegation |
| P7 | Fewer than 4 different definitions (409 on "Start", "Practise again" or an answer): as R6-S10, R7-S15, R8-S5, with the hint "There are fewer than 4 different definitions here." All learned: "All terms learned." | decided by the main agent on the engineer's delegation |
| P8 | The chosen group is gone, on "Start" or "Practise again": the start view with the first choice selected and the h1 focused, and, unless the student is one of words only, a neutral line in the status region: "What you chose is no longer in your dictionary. Now selected: {{name}}." (pair or course without numbers). The same line when a chosen pair is gone and the student has or had a group. It goes with the next change of choice or mode and with "Start". An unassigned or deleted course keeps its `groupId`: the choice stays, its name becomes "Other terms". | decided by the main agent on the engineer's delegation |
| P9 | Nothing left (`pairs` and `groups` empty): "No words to practise yet." for P2, "Nothing to practise yet." when a group was received since the page was opened. An empty dictionary opened by address reads as today. | decided by the main agent on the engineer's delegation |
| P10 | `CHOOSE` shows the term and four definitions, `TYPE` the definition and a field for the term. Term texts: "Type the term.", "The previous term was deleted, so it was skipped.", "Missed terms"; the others are reused. The skipped line keeps its kind after the session has gone. | decided by the main agent on the engineer's delegation |
| P11 | A definition is never clamped, cut, parsed or trimmed: card, option, feedback, summary and the sent answer are the received string. A long definition is body text (prompt `--text-base` regular; options regular with the digit at the first line); the term stays `--text-large`. Words do not change. No new token. | decided by the main agent on the engineer's delegation |
| P12 | `lang` of term, definition, field and expected text = `instructionLanguage` of the group's course from `GET /api/student/courses`, sent only when a term group was received, never waited for; course null, unknown or a failed read: no `lang`, nothing shown. | decided by the main agent on the engineer's delegation |
| P13 | The answer goes to the `entryId` of the shown task; the rules of late, failed and repeated answers (R7-S3, S11, S17) hold for terms. #1332 (`requestId`) is not built: one place sends an answer. | decided by the main agent on the engineer's delegation |
| P14 | Dictionary page: "Practise" is the link when the unsearched `total` is above 0 or a search is active; else disabled, for every student. No read decides it: `useKnownWords`, the `kind=WORD` read, `readWords` and the focus handoff go; R12-S17 to S19 are removed and their ids not used again. Hint of an empty dictionary by the offered courses: word, term, or word or term. | decided by the main agent on the engineer's delegation |
| P15 | R12's last sentence goes. R12-S14: the term with a practice has the marker, one with null has none. | decided by the main agent on the engineer's delegation |
| P16 | The tests of R12-S17 to S19 are deleted with their behaviour, and R6-S6 "exactly one request" becomes the two of P1. | decided by the main agent on the engineer's delegation |

Research: one `frontend-researcher` angle (`ui-dictionary-terms`, PR 2 items): a second arrival read
with `kind=TERM`, one select of pairs and groups, long definitions as body text, `lang` from the
course; no backend change. Main was compared at 55f9b1b6f: the practice code is as studied.

## What Changes

- Practice offers each term group beside the language pairs, with "Choose the definition" and
  "Type the term", term texts, and a line when the chosen one is gone.
- "Practise" on the dictionary page works for any entry; the `kind=WORD` read and its rules go.

## What must never happen

- A student of words only sees or sends anything different in practice, but the second arrival read (R13-S1).
- Terms of two courses, or terms and words, in one batch, task or wrong option (R13-S3, R13-S4; the backend's part is `vocabulary` R13).
- An answer counted for another entry or group than the one shown, or a failed or late one shown as counted (R13-S7, R13-S8).
- A definition or term cut or changed (R13-S9, R13-S10).
- A group that disappears ends in an error, an endless load or a wrong group (R13-S11, R13-S12, R13-S14).
- A student with terms only sees "No words to practise yet." or has no "Practise" (R13-S2, R13-S13, R13-S16).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-vocabulary`: adds R13; MODIFIES R6, R7, R8; replaces R12 by the same requirement without its
  transitional rule (REMOVED and ADDED, since `openspec` refuses a MODIFIED block that drops a
  scenario). R9 and every other requirement need no change.

## Impact

`frontend/src` only: `api/vocabulary.ts`, the practice pages and `ui/Practice*`, the dictionary
page's header, `en.json`, `ru.json`. No backend, migration, dependency or token.

## Out of scope

#1332 (`requestId`), the term list in a lesson (#1291), new practice modes, any backend change, the
new look of #1286.
