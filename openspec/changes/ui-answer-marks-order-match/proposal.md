# Proposal

## Why

Part 1 of issue #944 marks right and wrong on the answer itself for six item types. Matching, reorder and sort still draw a list of rows under the button on the student pages: the chips look the same before and after "Check", and the list repeats the whole answer. This is part 2 and closes #944.

## Clarifications

The engineer was not asked: the run is unattended. Decisions 1 to 11, A to D and Q1 were **decided by the main agent on the engineer's delegation**. O1 to O6 were **decided by the orchestrator in an unattended run**.

| # | Decision | By |
|---|---|---|
| 1 | Matching: the left item's button carries the mark; the right item keeps only its pair number | main agent |
| 2 | Matching: "Right answer: x" under a wrong left item; nothing under a correct one; no "Not paired" text | main agent |
| 3 | Reorder: the whole answer box of an exercise is marked, not single units. **Engineer must look** | main agent |
| 4 | Reorder: the icon stands inside the box at its top end; the right order under the box and hint, where the unit message stands; sentences one per line | main agent |
| 5 | Sort: the mark on each placed word; "Right answer: title" under a wrong one; no mark on a column; bank words unmarked | main agent |
| 6 | Look as part 1: status border, subtle fill, small icon in the status colour, padding reduced by one border width; the pair badge stays neutral | main agent |
| 7 | Disabled or locked: a marked button is dimmed whole with its icon; the reorder box border and icon and every right-answer line are not dimmed | main agent |
| 8 | A mark shows only while its unit holds the checked value with no error; a column marked by a 400 hides the marks of its words | main agent |
| 9 | The right answers that are one stored string offer Translate; the sent values inside buttons no longer do; joined words and letters offer none. **Engineer must look** | main agent |
| 10 | Screen reader: hidden result word and right answer by `aria-describedby`; names unchanged; icons `aria-hidden`; no `aria-invalid`, live region or new tab stop | main agent |
| 11 | No new i18n key, token or dependency; the other row keys stay for the teacher | main agent |
| A | The `web-translate` R1 delta is written from the text of main after PR #1188 (merged, so done) | main agent |
| B | Void. It first modified `web-item-label-pictures` R7-S4 and fixed the red e2e line here; #1151 is closed by PR #1211, so this change has no `Closes #1151`. The wording part came back as the second correction below | main agent |
| C | `web-content-items` R7-S8 gets the `checked` parameter and R7 names `marksInView` | main agent |
| D | A stored `null` entry of reorder (API client only) gets no mark | main agent |
| - | Sort marks are a map from word to mark, never by index; a test with a moved word proves it. `AnswerFrame` keeps its public props | main agent |
| Q1 | `answerResultLayout.spec.ts`: the lesson-page half of R5-S9 and the matching half of R6-S2 assert that no list stands there; the results-page half stays whole. No `web-student-content` delta. **Engineer must look**: the browser test of R5-S9 has no type left with rows on the lesson page; a lesson-page row is still checked by `web-item-label-pictures` R7-S4 in `itemLabelPicturesAnswer.spec.ts` | main agent |
| Correction 1 | `web-item-label-pictures` R7-S4 is modified after all: the last AND names rows of another type on a page that still shows them, with the same strength (hand-over comment of #944). **Engineer must look** (approved scenario) | main agent |
| Correction 2 | The containment check of `ResultRows.test.tsx` also catches the shorthand `container:` and `container-name` | main agent |
| O1 | Reorder: moving focus changes no answer. Every press that changes a line (place, take back, "Start again") removes that exercise's mark at once; the same order by text restores it, equal units included | orchestrator |
| O2 | Sort: the map is built from the checked answer word by word. A word shows its mark while it is in its checked column, wherever it stands there. A word that the data repeats gets no mark | orchestrator |
| O3 | Matching: the match is compared by text at the left item's index | orchestrator |
| O4 | No `checked` with `itemChanged`, a partial result or a removed answer; misaligned or malformed data marks nothing and never throws | orchestrator |
| O5 | The frame's live region says the item result once; the marks add none | orchestrator |
| O6 | Teacher pages keep the rows, their keys and unit tests. The student lesson, live and homework pages have no rows for the three types; picture labels keeps its rows | orchestrator |

### Open questions

The artifacts are written with the recommended option. Both are open until the main agent answers.

- **Q-A. The lesson and live pages can hold older content than the marks.** After a send these pages read only the answers again. When the teacher edits the item between the page read and the send, and the send is still accepted (for example matching pairs or sort columns put in another order), the marks of the new content stand on the old content: a wrong judgement on a unit. The rows of today show the same mismatch, and so do the six types of part 1; a page reload corrects it. Options: (a) accept and file a follow-up issue (**recommended**: not introduced here); (b) read the lesson again with the answers after a send (changes the page hooks and the frame's contract); (c) the backend refuses a send with an old item version (backend and API change, its own issue).
- **Q-B. A wrong sort word whose right column has a blank title.** The backend refuses a blank title, so only stubbed or corrupt data has one. Options: (a) the mark with no right-answer line, as part 1 does for an empty accepted list (**recommended**); (b) name it "Column n" when exactly one column is blank; (c) keep the row's empty "Right answer: ".

## Research

Agreed angle: frontend research, two passes (`frontend-researcher-1`, then `-2` after main moved). Conclusion: frontend only; the three Views take the existing `checked` prop and `marksInView` flag and reuse `ui/UnitMark.tsx` and, except sort, `items/resultUnits.ts`; no API, token, key or dependency; the live and homework pages get the marks through the same frame; no earlier answer is drawn anywhere (#1141).

## What Changes

- After a check the left items of matching, the answer box of each reorder exercise and the placed words of sort show right or wrong themselves: colour, icon and a hidden word.
- A wrong unit shows its right answer next to it, when the backend returns it.
- The rows under the button are gone for the student for these three types; the result line stays. The teacher's pages keep them.
- A mark goes when the student changes that unit and returns when they restore it.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-item-matching`, `web-item-reorder`, `web-item-sort`: R6 each.
- `web-content-items`: R7 (`marksInView`, the `checked` prop in R7-S8).
- `web-translate`: R1 (S8, S9 wording, new S27).
- `web-item-label-pictures`: R7 (the last clause of S4).

No ADDED requirement.

## Impact

Frontend only, one PR, `Closes #944`. `items/{matching,reorder,sort}/entry.tsx` and their CSS modules, a word-mark helper for sort, Vitest and e2e tests. No change to the public props of `AnswerFrame`, `LessonItemView`, `StudentLessonParts` or `ViewProps`. No API, backend, migration, token, i18n key or dependency.

## Out of scope

- Picture labels, free text, voice recording, photo answer.
- The teacher's results and homework review pages, and the previews.
- A per-unit mark for reorder, and marks for unplaced sort words (the backend returns none).
- The stale content of Q-A.
