# Proposal

## Clarifications

The run is unattended and the gates and questions of #965 are delegated to the main agent.

1. Which name does the text use for the lesson's per-item button: the issue's "Start again: <title>" or the current one? The current name, "Answer again". "Start again" stays the item's own clear button. (engineer must look; decided by the main agent on the engineer's delegation)
2. Which scenarios change? Four: web-item-word-box R5-S4, web-item-sort R5-S3, web-item-reorder R5-S2 and web-item-matching R5-S2. Numeric, test and true-false are not touched, since they have no such walk; matching is added, though the issue does not name it. (engineer must look; decided by the main agent on the engineer's delegation)
3. How is the button written? One clause in all four, "when the item shows one" plus a reference to web-student-content R4-S15, so it is true before an answer, after a wrong one and after a right one, and the frame's rule stays in one place. (decided by the main agent on the engineer's delegation)
4. Do web-item-free-text R5-S10 and web-item-photo-answer R2-S12 change? No, they stay as they are. (decided by the main agent on the engineer's delegation)
5. Do tests or production code change? No, neither; scenario IDs and titles stay. (decided by the main agent on the engineer's delegation)

### Research

One angle, the walks in the specs against the code and tests (one researcher, `main` at 9ddcf2fdb):

- The per-item button is named "Answer again: <title>" ("Answer again" with no title) since commit 7dac16970; the issue's "Start again: <title>" is its old name.
- web-student-content R4-S15 gives the frame's order: inputs, then "Check", then "Answer again" when the item shows one; a right answer has no submit button (R4-S21). R8-S1 says when the button is shown. "Send" in the item specs means "Check" for an auto-checked type.
- The student walks that end at "Send" with no state limit are the four scenarios of answer 2. web-item-label-pictures R5-S2 is already right; web-item-free-text R5-S10 and web-item-photo-answer R2-S12 describe unanswered states only and are true.
- The word-box end-to-end test walks before the send and after a right answer; the sort, reorder and matching tests walk only an unanswered item.

## Why

Since #483 an answered item shows the frame's "Answer again" button after "Send". The word-box walk in web-item-word-box R5-S4 therefore stops one stop earlier than its own end-to-end test, and the sort, reorder and matching walks are incomplete for an answered item (#965).

## What Changes

- In each of the four scenarios, `then "Send"` becomes `then "Send" and, when the item shows one, the frame's "Answer again" (web-student-content R4-S15, which also gives the order after a right answer, with no "Send")`. The rest of each requirement stays as it is.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-item-word-box`: R5, scenario R5-S4.
- `web-item-sort`: R5, scenario R5-S3.
- `web-item-reorder`: R5, scenario R5-S2.
- `web-item-matching`: R5, scenario R5-S2.

## Impact

Product spec text only. No production code, no test, nothing under `frontend/src` or `backend`, no API, dependency or migration.

Out of scope: any change of behaviour; web-student-content; the numeric, test, true-false, free-text, photo-answer and label-pictures specs.
