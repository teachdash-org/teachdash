## MODIFIED Requirements

### Requirement: R7 A signed-in teacher copies a shared lesson into an own course
`POST /api/teacher/share/copy` with `{token, lessonId, targetCourseId}` SHALL deep-copy the lesson of a valid link (linked, or of the linked course) with its parts and items to the end of the caller's own course of the same language pair, and return 201, the lesson-create body. Content, parts' `hidden`, `teacherOnly`, `hint` and `maxAttempts` are kept, ids new. Each library file of the lesson is copied once, bytes included, into a new caller file, counted in quota. No student data is copied.

#### Scenario: content-sharing/R7-S1 Teacher B copies an English lesson with image and audio, the bytes are copied
- **GIVEN** teacher A with the lesson "Greetings" in the course "English B1" (instruction "en", target "en") with the part "Hello" holding a gap-fill item with the stored answer "ZXQ-answer" and an image item with a title and the image file P (PNG, 300 bytes), the part "Listen" holding an audio item with the audio file S (MP3, 500 bytes) and a hidden script, with a lesson link, and a logged-in teacher B with the course "My English" (instruction "en", target "en") holding one lesson and a library of 1000 bytes
- **WHEN** teacher B copies "Greetings" into "My English" with the lesson link
- **THEN** the response is 201 with a new `id`, the title "Greetings", `position` 2 and exactly the lesson-create properties; the copy has the parts "Hello" and "Listen" and the items in order with the same type, title, payload (including "ZXQ-answer" and the script) and version 1, all ids new, owned by teacher B; the image and audio items refer to two new files owned by teacher B with the same kind, content type, size and SHA-256 as P and S, and new storage keys; the bytes of the new files equal the bytes of P and S; the media ids in the image payload and in the audio payload, and the `item_media` rows of the copy, are the new ids; teacher A's lesson, files and rows are unchanged; and teacher B's `usedBytes` is 1800

#### Scenario: content-sharing/R7-S2 A Russian lesson is copied through a course link, text verbatim
- **GIVEN** teacher A "Ольга Петрова" with the course "Литература 9 класс" (instruction "ru", no target) with the lessons "Сказуемое" and "Басни Крылова: «Ворона и лисица»?" (a part "Разминка" with a free-text item whose payload has Russian text and a picture item with a Russian title and the file P), and a course link; and teacher B with the course "Мой русский" (instruction "ru", no target) with two lessons
- **WHEN** teacher B copies "Басни Крылова: «Ворона и лисица»?" into "Мой русский" with the course link
- **THEN** the response is 201 with exactly that title and `position` 3, and the copy has the part "Разминка", the Russian item title and payload byte for byte, and its picture item refers to a new file of teacher B with the bytes of P; the lessons of "Мой русский" are at positions 1, 2, 3 without gaps, and "Сказуемое" was not copied

#### Scenario: content-sharing/R7-S3 A file used by several items is copied once, and every media id of the payload is rewritten
- **GIVEN** teacher A with a lesson link to a lesson whose image item uses the image file P (200 bytes), whose label-pictures item has three labelled pictures, two with the file Q (100 bytes) and one with P, and whose audio item uses the audio file S (50 bytes), and a logged-in teacher B with an empty library and a course of the same language pair
- **WHEN** teacher B copies the lesson into that course
- **THEN** the response is 201, exactly three new files exist for teacher B (copies of P, Q and S, `usedBytes` 350), the media ids in the payloads of the image, label-pictures and audio items of the copy are the ids of those three files only (the three pictures of the label-pictures item point to the copies of Q, Q and P), none is an id of teacher A, and the `item_media` rows of the copy items point to those three files

#### Scenario: content-sharing/R7-S4 No student data is copied or readable through the link
- **GIVEN** teacher A with the course "English B1" assigned to the students "Анна Иванова" and "Borys" with the lesson "Greetings" open for both, stored answers and results of both, an answer file of "Borys" in A's library, a lesson link, and a logged-in teacher B with a course of the same language pair
- **WHEN** teacher B copies "Greetings" and reads the copy
- **THEN** the response is 201, its body and the read of the copy contain no student name, id, email, answer, result or assignment, the copy has no `lesson_access` row, no answer and no answer file, teacher B's library holds no file with a student, A's answers, results, access rows and answer file are unchanged, and no new file of teacher B has the SHA-256 of the answer file

#### Scenario: content-sharing/R7-S5 The copy and its files survive every change of the original and of the link
- **GIVEN** teacher A with a lesson "Greetings" with an image item (file P, created longer ago than the cleanup grace) and a lesson link, teacher B's copy of it in the course "My English" with a student Mila of teacher B assigned and the copy open for her, and the copy's file P' owned by teacher B
- **WHEN** teacher A renames "Greetings", edits its item, regenerates then disables the link, deletes the lesson, the clock passes the grace period and media cleanup runs, and then Mila requests `GET /api/media/{P'}`
- **THEN** the copy keeps its title, parts, items and payload, file P' is still stored and linked, Mila's request is 200 with the bytes of P, and teacher A's file P is removed by the cleanup while P' stays

#### Scenario: content-sharing/R7-S6 A lesson with no media needs no quota room
- **GIVEN** a lesson link to a lesson with one part and a free-text item and no media, and a logged-in teacher B whose library already holds the whole quota (5000 bytes in the test profile) and a course of the same language pair
- **WHEN** teacher B copies the lesson
- **THEN** the response is 201 with the part and the item, no file is stored, and `usedBytes` is still 5000

#### Scenario: content-sharing/R7-S7 Reaching the quota exactly is accepted
- **GIVEN** a lesson link to a lesson with the image file P of 100 bytes, and a logged-in teacher B whose library holds 4900 bytes (the quota is 5000 in the test profile)
- **WHEN** teacher B copies the lesson
- **THEN** the response is 201, the new file is stored, and `usedBytes` is exactly 5000

#### Scenario: content-sharing/R7-S8 The owner copies their own shared lesson
- **GIVEN** teacher A with the lesson "Басни Крылова" in the course "Литература 9 класс" with an image item (file P, 100 bytes), a lesson link, and a library of 100 bytes
- **WHEN** teacher A copies the lesson into the same course with the link
- **THEN** the response is 201 with the title "Басни Крылова" and `position` 2, the copy refers to a new file of teacher A with the bytes of P (not the file P), and `usedBytes` is 200

#### Scenario: content-sharing/R7-S9 Changes and deletion of the copy do not touch the original
- **GIVEN** teacher A with a lesson "Greetings" with an image item (file P) and a lesson link, and teacher B's copy of it in the course "My English" with the copy's file P'
- **WHEN** teacher B renames the copy, edits its item and then deletes the copy, and then teacher A previews the link
- **THEN** teacher A's lesson keeps its title, parts, item and payload, file P is still stored, linked and readable by teacher A, the link still works (the preview is 200), and no row or file of teacher A changed

#### Scenario: content-sharing/R7-S10 A share copy carries the hidden items, still hidden
- **GIVEN** teacher A with a Russian course holding a lesson with a visible item and a hidden `image` item, a lesson link and a course link, and teacher B
- **WHEN** teacher B copies the lesson through the lesson link and the whole course through the course link (R9), and reads the copies
- **THEN** both copies hold the hidden item at the same position with `teacherOnly` true and its own copied file, which teacher B reads

#### Scenario: content-sharing/R7-S11 A share copy keeps the hints
- **GIVEN** teacher A with a Russian course holding a lesson with an item with a Cyrillic hint and an item without one, a lesson link and a course link, and teacher B
- **WHEN** teacher B copies the lesson through the lesson link and the whole course through the course link (R9), and lists the items of the copies
- **THEN** both copies have the same `hint` values, null included, at the same positions as the original

#### Scenario: content-sharing/R7-S12 A share copy keeps the attempt limits
- **GIVEN** teacher A with a Russian course holding a lesson with an item with `maxAttempts` 3 and an item without a limit, a lesson link and a course link, and teacher B
- **WHEN** teacher B copies the lesson through each link (`content-sharing` R7) and copies the course through the course link (R9)
- **THEN** every copy has the same `maxAttempts` values, null included, at the same positions as the original

#### Scenario: content-sharing/R7-S13 A share copy carries the hidden parts, still hidden
- **GIVEN** teacher A with a Russian course holding a lesson with a visible part and a hidden part with an `image` item, a lesson link and a course link, and teacher B with a student
- **WHEN** teacher B copies the lesson through the lesson link and the whole course through the course link (R9), reads the copies, and opens one copied lesson for the student, who reads it
- **THEN** both copies hold the hidden part at the same position with `hidden` true and its item with its own copied file, which teacher B reads; the student reads neither the part nor the file
