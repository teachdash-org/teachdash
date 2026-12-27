## Why

After #1229 (issue #1230) drafted pages are added hidden from students. The teacher cannot see that
a part is hidden, cannot show it, and the import texts and the student preview still behave as if
students saw it.

## Clarifications

The engineer's decisions are the "Decisions" and "Added after the team test call of 2026-12-26"
sections of issue #1230: the mark is the icon and text used for hidden items ("Hidden from
students" / «Скрыто от учеников»), never colour alone; no confirmation for show or hide; a success
is announced; "Show all hidden parts" only with a hidden part; the 409 `ITEM_IN_HOMEWORK` text;
items of a hidden part are treated as teacher-only items (not selectable for homework, not focusable,
no follow); 409 `PART_HIDDEN` shows "This part is hidden from students."; the import notice and
`checkItems` texts; the preview leaves hidden parts out with "Hidden parts are not shown here.";
`en` and `ru`; a failed request keeps the state; a 404 reloads the outline; 360 CSS px; focus stays
on the pressed control and goes to the lesson heading after "Show all"; a hidden part shows its
actions all the time, "Rename" included; the pages can be renamed before they are shown.

Every decision below was taken by the main agent on the engineer's delegation (unattended run).
**E** = the engineer must look.

| ID | Decision | Reason | Undo |
|----|----------|--------|------|
| D1 | Open PRs: #1317 and #1321 are merged, #1326 is open: minimal edits, no key reordering; the text of #1321 is used as it is (D24). | #1326 modifies `web-live-lesson` R2 (D20); no other open PR touches the requirements of this change. | Rework at the merge if one of them changes these requirements. |
| D2 | #1239 (mark "Check answers" in the same outline rows) follows: leave room, build nothing for it. | It is its own issue. | Nothing to undo. |
| D3 | The recommendations of the frontend research (Q1, Q4-Q7, Q9-Q14, O1-O3): neutral badge in the identity line of the part head; muted line under the part name in the tree and drawer; muted word button last on the action line; `ariaDisabled` with an unchanged label while a show or hide runs; success of show and hide through the hidden status; "Show all hidden parts" as a secondary button in its own row above the list, then focus on the `h1` and a success banner; the `h2` is described by the mark; no badge on items of a hidden part; the preview line under the notice; the copy table of `design.md`; `hidden` read as `=== true`; `web-import` R9 and `web-content-structure` R20 are modified too; after every failure of show, hide or show all other than a 404 and the ended session the parts are read again. | As the research report gives them: design sources, existing patterns, and the server may have applied a call that was not answered. | Change the component, place or text named; each is local to the web client. |
| D4 **E** | The mark is a text badge without an icon, the same as the mark of a hidden item today. | The issue asks for "the icon and the text used for hidden items"; that mark has no icon, and `eye` already means "Preview as student". | Add an icon to both marks. |
| D5 **E** | The Russian mark is the issue's «Скрыто от учеников» (the item mark says «Скрыт от учеников»). | A written decision of the issue. | Change `parts.hidden.mark`. |
| D6 | 409 and other failures of show or hide are a `role="alert"` banner in the part. A 404 does not take the "part gone" path of delete, which drops typed text in a saved item: the parts are read again and an open edit or draft keeps its text. | The error stands next to its source; no typed text is lost. | Move the banner; the 404 path must keep the typed text. |
| D7 **E** | The Russian text of the 409 stays word for word: «Задание из этой части есть в незавершённой домашней работе.» Other wording to offer: «Элемент из этой части входит в незавершённое домашнее задание.», which fits the other texts of the app. | A written decision of the issue. | Change `parts.visibility.inHomework`. |
| D8 | The delete dialog that counts students of a hidden part is not changed ("Not filed"). | Outside the scope. | File an issue. |
| D9 | Live page: a hidden part keeps its heading with the mark, has no items, no "Nothing in this part yet" and no follow buttons; its items do not count. The panel of a participant's answers keeps the hidden parts. | Treated as teacher-only items; without the parts their answers would be listed ungrouped. | Leave the part out of the live page instead. |
| D10 | After `PART_HIDDEN` or `ITEM_TEACHER_ONLY` on the live page the parts are read again and only `hidden` is merged; when the part is now hidden, "This part is hidden from students." is shown at part level and focus goes to the part heading; else the teacher-only item keeps its message of today. A failed read keeps the page and shows the message of a failed press. | The page reads its parts only once; the pressed button leaves with the part's controls. | Show the message only, without the read. |
| D11 **E** | `web-live-lesson` R10 is modified by one clause, and a fourth ADDED requirement `web-content-structure` R31 covers items of a hidden part. The issue lists neither. | Without the clause "each part SHALL offer" is false. The limit of 4 ADDED requirements is reached. | Fold R31 into R28 and drop the clause. |
| D12 | A move of an item of an unfinished homework into a hidden part (409 `ITEM_IN_HOMEWORK`) has its own message, "An item in a homework that is not finished cannot be moved into a hidden part.", with a new Russian text in the words of the app. | Today it shows a generic error. | Remove the message. |
| D13 | The checkbox and badge of an item in the editor stay as they are. | The mark of the part says the rest. | Add a hint in the editor. |
| D14 | An answer to show, hide or show all never replaces the parts list or a part: only `hidden` and `updatedAt` are merged by id. A scenario fails when this is broken. | No newer rename, move, add or delete is undone. | None wanted: data rule. |
| D15 | No show, hide, show all or 404 of a deleted part drops typed text, an open draft or an unsaved title (a lesson that is gone gives the not-found state). A scenario fails when this is broken. | Data rule. | None wanted: data rule. |
| D16 | The import notice is true for a page added to an existing lesson and to a new one. The preview uses the `hidden` of its load: a part shown in another tab is there after a reload. | The preview reads once. | Add live updates to the preview. |
| D17 | Homework dialog: after 409 `ITEM_TEACHER_ONLY` or 404 the parts are read again; the dialog stays open and keeps what was typed. | The page must show why the item was refused. | Drop the parts read. |
| D18 | Size: about 520 production lines, below 800: one PR, no split. | Estimate per file in `design.md`. | Split by the task groups. |
| D19 | A follow answered 409 `PART_HIDDEN` while the parts read says "not hidden" shows the existing "The change could not be sent. Try again." | The part was shown again in between; a new press works. | Give it its own message. |
| D20 **E** | The live page keeps the headings of hidden parts. `web-live-lesson` R2 ("the lesson as its preview shows it") is not modified while #1326, which modifies it, is open; R10 states the difference itself. #1326 is looked at before the code gate request, at the archive and before the merge. | Two changes cannot modify one requirement. | Leave hidden parts out of the live page. |
| D21 | The panel of a participant's answers gives no number to an answer of a hidden part and does not count it; the part heading still groups it. | Treated as a teacher-only item, and the panel's summary agrees with the row. | Number and count them. |
| D22 | "Show all hidden parts" stays above the list; the pressed part button is held in its place by the scroll compensation of the head buttons when that row appears or leaves and when a new label wraps the action line. | The parts would jump under the pointer. | Put the button where it moves no part. |
| D23 | After the 409 `ITEM_IN_HOMEWORK` of a move the parts are read again and only `hidden` and `updatedAt` are merged. | The page shows why the move was refused. | Drop the parts read. |
| D24 | `origin/main` is not merged (no conflict). The text of #1321 is in the spec; a unit test takes it from the app's own `refusalReason`, not from the key that only main has. | The run forbids a merge without a conflict; the test holds on the branch and on the merged tree. | Merge `main` and use the key. |
| D25 | "Show all" shows what is hidden on the server at that moment, also a page that a running draft added after this page was read (`parts` R7); the message names no number. Nothing is added for a page added after the answer: it starts hidden. | That is what the endpoint does. | Read the parts before the call and show only those. |
| D26 | The move dialog says that a chosen part is hidden: the text of the mark is the hint of the "Part" select, also when the part was chosen by itself. No new string, component or layout. | A visible item could leave the students' view unnoticed, and a native select cannot hold a badge. | Drop the hint. |
| D27 **E** | A lesson whose only answerable items are in hidden parts has no "Answers" button and reads no answers. With a visible answerable item too, the panel still lists the answer of a hidden item, without a number (R31-S5, first run). `web-live-lesson` R7 is not modified; the answers stay stored and show again when the part is shown. | `web-live-lesson` R7 and R7-S6 already say this for hidden items. | MODIFY R7. |
| D28 | When the last counted part becomes hidden while a participant's panel is open, the panel stays open with the answers it has, shows no summary, and no further answers are read while nothing counts (when something counts again, every listed student is read once, D35). The row loses its "Answers" button; closing the panel puts the focus where the page already puts it when the opener is gone, or else on the participants heading (R31-S6, third run: the "Students" heading). | A summary of "0 of 0" is a count, which `web-live-lesson` R7 does not allow. | Close the panel. |
| D29 | The pressed show or hide button is held in its place at the press too, not only when the answer is applied. | A status banner above the list leaves at the press and moved the button; Safari gives a clicked button no focus, so the existing hold did not cover it. | Drop the hold at the press and the press count. |
| D30 | After a refused homework or move the parts are read again and only `hidden` and `updatedAt` are merged by id, not the whole list. | The same data rule as D14: no newer change of the list is undone. | Read the whole list with `reloadParts`. |
| D31 **E** | The four buttons of a part head's second line (Rename, Up, Down, show or hide) get the compact side padding `--space-inline`, and from 64rem the row starts and ends further out to match. R9-S2 and R9-S16 allow a wrap where the language or the font needs it. No token is added or changed; below 64rem the tap target is as before. In Russian the head stays one row taller at 1280. | With the old padding the new button took a third line in English at 1280, and a part's name stood nearer to the part above than to its rows. | Restore the old padding and row start. |
| D32 | The "Part" select of the move dialog reserves its hint line only when the lesson has a hidden part. | Choosing a hidden part moved the dialog's buttons; a lesson with no hidden part gets no empty line. | Drop `reserveHint`. |
| D33 | Two tests for the re-read of the parts after a refusal: a newer read of the list wins, and a failed read says nothing. | Stated behaviour had no test. | Nothing to undo. |
| D34 | After a refused "Focus" the alert, the focus and the end of the write come as soon as the parts read says "hidden"; a state read that answers later is applied, and neither removes nor repeats the alert. | Until then the pressed button was gone, nothing was said and every follow press was ignored. | Wait for both reads. |
| D35 | When something counts again after nothing counted, the answers of every listed student are read once. | An event of the time between was lost until the student's next answer. | Read only on the next event. |

Research angles: `frontend-researcher-1` (design of the mark, the actions, the preview and the
import texts: no new token, component or icon is needed; `web-import` R9 and
`web-content-structure` R20 also become false) and `researcher-1` (where a hidden part is ignored
today and how no data is lost: merge by id, never the delete's "part gone" path, keep the hidden
parts in the live answers panel).

## What Changes

- The web client reads `hidden` of a part and marks a hidden part on its head and in the lesson
  tree and drawer; a hidden part always shows its actions.
- Each part head gets "Show to students" / "Hide from students"; the lesson gets "Show all hidden
  parts".
- Where the teacher picks items or follows, items of a hidden part are treated as teacher-only:
  select mode, homework dialog, move dialog message and hint, live page, its counters, participant
  panel and follow controls.
- The student preview leaves hidden parts out and says so.
- The import dialog and the draft result say that added pages are hidden.
- All new strings in `en` and `ru`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-content-structure`: ADDED R28 (mark, show or hide one part), R29 (show all), R30 (Russian,
  phones, keyboard), R31 (items of a hidden part); MODIFIED R9, R10 and R20 (actions of a part and the
  tab order).
- `web-import`: MODIFIED R8, R9, R10 (what the dialog and the draft result say).
- `web-content-items`: MODIFIED R22 (the preview leaves hidden parts out).
- `web-live-lesson`: MODIFIED R10 (follow controls only on parts that are not hidden;
  a hidden part keeps its heading, unlike in the preview).

## Impact

Frontend only (`frontend/src`, `frontend/e2e`), one layer. No backend, API, migration, dependency
or deployment change: it uses the endpoints of `parts` R6 and R7 and `live-lesson` R7. All under the
teacher's own data; authorization stays on the backend (constitution section 8).

## Out of scope

- The student pages (the backend leaves hidden parts out).
- The delete dialog's student count for a hidden part (D8).
- The mark "Check answers" of #1239 (D2).
- A change of `web-live-lesson` R2 while #1326 is open (D20).
- Live updates of a part's visibility from other tabs; the lesson and live pages learn it when
  they read the parts again.
- An icon on the mark (D4) and a hint in the item editor (D13).
