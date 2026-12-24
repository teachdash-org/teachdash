## ADDED Requirements

### Requirement: R4 A body over the limit is refused after the not-found checks
Eight writes (verdict PUT, comment PUT, homework create, PATCH, item state PUT, return, complete, wordlist add) SHALL refuse a body over 64 KiB with 413 `FILE_TOO_LARGE`, `limitBytes` and no `errors`. Order: 403, 401, the 404 of the path ids, 413, 400, 409. No database lock or transaction is held while the body arrives. The answer submit (`answers` R2) and the live draft (`live-lesson` R13) keep their own order.

#### Scenario: api-errors/R4-S1 A homework create of 65537 bytes is not found unless the student is the teacher's own and assigned
- **GIVEN** a logged-in teacher A with the courses "English B1" (instruction "en", target "en"), where "Anna Smith" is assigned, and "Литература 9 класс" (instruction "ru"), where "Анна Иванова" is assigned, each with a lesson open for that student holding a gap-fill item; a student of A assigned to neither course; teacher B with a course and an assigned student; and a client with no session
- **WHEN** teacher A sends `POST .../homework` with a valid body padded with spaces to 65537 bytes, and the unpadded body, for an unknown course, B's course with B's student, the unassigned student and the malformed ids "abc" as course and as student; sends the 65537 bytes for each own course and assigned student, then the body padded to exactly 65536 bytes; and the student "Anna Smith", the client and teacher A without the CSRF header send the 65537 bytes for "Anna Smith"
- **THEN** every response for a target that is not the teacher's own assigned student is 404 `NOT_FOUND` with no `errors`, the large body's equal to the small body's; the 65537 bytes for an own assigned student are 413 `FILE_TOO_LARGE` with `limitBytes` 65536 and no `errors` and create nothing; the 65536 bytes are 201; the student gets 403 `FORBIDDEN`, the client 401 `UNAUTHENTICATED` and the call without the header 403 `CSRF_INVALID`

#### Scenario: api-errors/R4-S2 An over-limit write to a missing target is 404, and on an own target 413 comes before every 409
- **GIVEN** teacher A with the students "Анна Иванова" and "Boris Black" assigned to a course, homework of both with status `new` and `on review` holding items of an open lesson, an item that is in none of them, and an answer of Anna to a gap-fill item
- **WHEN** teacher A sends 65537-byte bodies (PATCH, item state PUT, return, complete) for an unknown homework id and for Boris's homework under Anna's path; the item state PUT for an own homework with an item not in it; then on Anna's own homework the PATCH to the `on review` one and the item state PUT, return and complete to the `new` one; and a 65537-byte verdict PUT on the gap-fill answer
- **THEN** every response for an unknown or another student's homework and for the item not in the homework is 404 `NOT_FOUND` with no `errors`; every response on an own target is 413 `FILE_TOO_LARGE` with `limitBytes` 65536 and no `errors`, not 409 `HOMEWORK_LOCKED`, `HOMEWORK_NOT_ON_REVIEW` or `ANSWER_AUTO_CHECKED`; no homework, item state or answer has changed

#### Scenario: api-errors/R4-S3 An over-limit wordlist add is 404 for a hidden item, else 413, and its words stay out of the log
- **GIVEN** a student assigned to the courses "English B1" (instruction "en", target "en") and "Русский язык A1" (instruction "en", target "ru"), with an open lesson in each holding a wordlist item, a closed lesson with a wordlist item and a theory item in an open lesson; the student's native language is "en", so an add in "English B1" is 409 `TRANSLATION_NOT_APPLICABLE`; the log output is captured
- **WHEN** the student posts a 65537-byte body holding the text "секретноеслово" to the item of the closed lesson, to an unknown item id, to the theory item and to each open wordlist item
- **THEN** the first three are 404 `NOT_FOUND` with no `errors`, the two open wordlists answer 413 `FILE_TOO_LARGE` with `limitBytes` 65536 and no `errors`, no entry is added and the log does not contain "секретноеслово"

#### Scenario: api-errors/R4-S4 A body that is still arriving holds no lock
- **GIVEN** teacher A with a student assigned to a course, a `new` homework of the student, and an answer of the student to a voice-recording item
- **WHEN** teacher A sends the headers and a part of a 65537-byte homework PATCH and, while the server waits for the rest, deletes that homework, then sends the rest; and then does the same with a 65537-byte comment PUT on the answer, unassigning the student from the course while it is pending
- **THEN** the delete and the unassign answer 204 while the body is still unsent, and each held request then answers 404 `NOT_FOUND` with no `errors`
