# Proposal

## Clarifications

The run is unattended and the gates and questions of #965 are delegated to the main agent.

1. Which name does the text use for the lesson's per-item button: the issue's "Start again: <title>" or the current one? The current name, "Answer again". "Start again" stays the item's own clear button. (engineer must look; decided by the main agent on the engineer's delegation)
2. Which scenarios change? Six, in six capabilities: web-item-word-box R5-S4, web-item-sort R5-S3, web-item-reorder R5-S2, web-item-matching R5-S2, web-item-label-pictures R5-S2 ("before a right result" includes a wrong one, where "Answer again" follows "Check") and web-item-photo-answer R2-S12 ("a stored photo" is a state of an answered item). Numeric, test and true-false are not touched, since they have no such walk; matching, label-pictures and photo-answer are added, though the issue does not name them. (engineer must look; decided by the main agent on the engineer's delegation)
3. How is the button written? One clause in five scenarios, "when the item shows one" plus a reference to web-student-content R4-S15, so it is true before an answer, after a wrong one and after a right one, and the frame's rule stays in one place. web-item-photo-answer R2-S12 has its own wording, because its result block holds the "Sent photos" links, between "Send" and "Answer again"; it is the only item type here whose result block has tab stops. (decided by the main agent on the engineer's delegation)
4. Which item scenarios with such a walk stay as they are? Only web-item-free-text R5-S10, since its GIVEN is an unanswered item. (decided by the main agent on the engineer's delegation)
5. Do tests or production code change? No, neither; scenario IDs and titles stay. (decided by the main agent on the engineer's delegation)

### Research

One angle, the walks in the specs against the code and tests (one researcher; the branch base is `main` at e0a723aef):

- The per-item button is named "Answer again: <title>" ("Answer again" with no title) since commit 7dac16970; the issue's "Start again: <title>" is its old name.
- web-student-content R4-S15 gives the frame's order: inputs, then "Check", then "Answer again" when the item shows one; a right answer has no submit button (R4-S21). R8-S1 says when the button is shown. "Send" in the item specs means "Check" for an auto-checked type.
- The student walks of the item specs that miss "Answer again" in an answered state are the six scenarios of answer 2. Of the item specs with such a walk only web-item-free-text R5-S10 stays: its GIVEN is an unanswered item.
- The word-box end-to-end test walks before the send and after a right answer; the sort, reorder and matching tests walk only an unanswered item. The label-pictures end-to-end test walks an unanswered item, after a right answer, and after a right answer then edited, up to "Check". The photo-answer end-to-end test seeds no answer.

## Why

Since #483 an answered item shows the frame's "Answer again" button after "Send". The word-box walk in web-item-word-box R5-S4 therefore stops one stop earlier than its own end-to-end test, and the sort, reorder, matching, label-pictures and photo-answer walks are incomplete for an answered item (#965).

## What Changes

- In word-box R5-S4, sort R5-S3, reorder R5-S2 and matching R5-S2, `then "Send"` becomes `then "Send" and, when the item shows one, the frame's "Answer again" (web-student-content R4-S15, which also gives the order after a right answer, with no "Send")`.
- In photo-answer R2-S12, `then the frame's "Send"` becomes `then the frame's "Send" (none after a right answer, web-student-content R4-S21), then the links of "Sent photos" when the item shows them (R4-S1), then the frame's "Answer again" when the item shows one (web-student-content R8-S1)`. Its wording differs from the others because its result block holds links, the only item type here whose result block has tab stops.
- In label-pictures R5-S2, before a right result, `and then "Check"` becomes `and then "Check" and, when the item shows one, the frame's "Answer again" (web-student-content R4-S15)`; the after-right half stays.
- The rest of each requirement stays as it is.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-item-word-box`: R5, scenario R5-S4.
- `web-item-sort`: R5, scenario R5-S3.
- `web-item-reorder`: R5, scenario R5-S2.
- `web-item-matching`: R5, scenario R5-S2.
- `web-item-label-pictures`: R5, scenario R5-S2.
- `web-item-photo-answer`: R2, scenario R2-S12.

## Impact

Product spec text only. No production code, no test, nothing under `frontend/src` or `backend`, no API, dependency or migration.

Out of scope: any change of behaviour; web-student-content; the numeric, test, true-false and free-text specs.
