# Spec Delta

## ADDED Requirements

### Requirement: R20 A stream that falls too far behind is closed
An event published to a stream with 64 or more events waiting SHALL close that stream alone, without `ended`, drop that event and the waiting ones, and free its place among the user's 5 (R6) at once. Publishers SHALL NOT wait for it; other streams are unaffected. A new stream starts with the current `state` (R6, R8). For the closed stream only, this overrides every promise of this spec that an event is sent to or received by a stream, such as those of R4, R5, R7, R10 to R12, R14 to R17 and R19.

#### Scenario: live-lesson/R20-S1 One event too many closes that stream alone
- **GIVEN** two open streams of one user on one session, one that receives and one that cannot be written to because its first `state` is still being read, and 64 events published to the session and waiting on the second, which is still open
- **WHEN** one more event is published
- **THEN** while that read is still held, the user's count of open streams has fallen by one and the response of the held stream is complete, with no `ended` and none of the 65 events; the other stream stays open and has received all 65

#### Scenario: live-lesson/R20-S2 A new stream starts from the current state
- **GIVEN** a stream closed because it fell too far behind, and a follow state set after that stream was opened
- **WHEN** the same user opens a new stream and another event is then published
- **THEN** the new stream's first event is `state` with the current `partId` and `itemId`, followed by the new event, and it receives none of the dropped events

#### Scenario: live-lesson/R20-S3 A blocked write does not hold the publisher back
- **GIVEN** an open stream on which the write of an event is blocked, and 64 events published to the session and waiting on it, which is still open
- **WHEN** one more event is published
- **THEN** while the write is still blocked, the publish has returned and the user's count of open streams has fallen by one; once the write finishes, the response of the stream is complete, with no `ended` and none of the 65 events
