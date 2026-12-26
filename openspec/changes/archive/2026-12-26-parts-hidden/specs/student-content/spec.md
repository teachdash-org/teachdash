## MODIFIED Requirements

### Requirement: R3 A student reads an open lesson
`GET /api/student/courses/{courseId}/lessons/{lessonId}` SHALL return 200 for an open lesson: `{id, title, parts}`, parts `{id, title, items}`, items `{id, type, title, hint, maxAttempts, content}`, in position order, nothing else; no teacher-only item (its part stays) and no hidden part. `content` SHALL be the type's student view, so answers are never sent. The response SHALL be `no-store`. An item that cannot be projected makes it 500 `INTERNAL_ERROR` with no stored value in body or log.

#### Scenario: student-content/R3-S1 An English lesson is returned in position order with the exact properties
- **GIVEN** a logged-in student "Anna Smith" assigned to the course "English B1" (instruction "en", target "en") of teacher A, the lesson "Greetings" open for her, with the parts "Hello" (position 1) and "Goodbye" (position 2) created in the order "Goodbye", "Hello" and then "Hello" moved to position 1, "Hello" holding a theory item "Rule" and a link item without a title, "Goodbye" holding one item, and another lesson "Food" of the course that is closed
- **WHEN** Anna reads "Greetings"
- **THEN** the response is 200 with a `Cache-Control` containing `no-store`; its properties are exactly `id`, `title` and `parts`; the parts are "Hello" then "Goodbye", each with exactly `id`, `title` and `items`; the items of "Hello" are in position order, each with exactly `id`, `type`, `title`, `hint`, `maxAttempts` and `content`, `hint` and `maxAttempts` are null in each, the item title "Rule" is present and the title of the link item is present and null; there is no `position`, `createdAt`, `updatedAt`, `version`, `teacherId`, `courseId` or `payload` anywhere in the body; and nothing about "Food" appears

#### Scenario: student-content/R3-S2 A Russian lesson with Cyrillic content is returned unchanged
- **GIVEN** a logged-in student "Анна Иванова" assigned to the course "Литература 9 класс" (instruction "ru", no target) of teacher A, the lesson "Басни Крылова" open for her, with the part "Ворона и лисица" holding a theory item "Сыр" whose text is Cyrillic
- **WHEN** "Анна Иванова" reads the lesson
- **THEN** the response is 200, and the lesson title, the part title, the item title and the item `content` are returned with the Cyrillic text exactly as stored, readable as UTF-8

#### Scenario: student-content/R3-S3 An empty lesson and an empty part
- **GIVEN** a logged-in student assigned to a course of teacher A, with two lessons open for them: "Empty" with no parts, and "Half" with a part "Nothing here" with no items and a part "Something" with one item
- **WHEN** the student reads "Empty" and then "Half"
- **THEN** both responses are 200; "Empty" has `parts` equal to an empty array; in "Half" the part "Nothing here" has `items` equal to an empty array and "Something" has its one item

#### Scenario: student-content/R3-S4 Every item type returns its student view and no stored answer
- **GIVEN** a logged-in student assigned to a course of teacher A, with a lesson open for them that holds one item of each of the 19 item types (theory, link, video, image, audio, embed, free-text, gap-fill, gap-fill-word-box, dropdown, test, numeric, true-false, matching, sort, reorder, label-pictures, voice-recording, photo-answer), where in each type that has answers the stored answer values are distinctive strings that appear nowhere else, the `audio` item has `scriptHidden` true and a distinctive script string that appears nowhere else, the `label-pictures` item has the mode "pick", three pictures with distinctive labels and one distinctive extra label, the `voice-recording` item has a prompt, a text and a time limit of 90, and the `photo-answer` item has a prompt and `maxPhotos` 3
- **WHEN** the student reads the lesson
- **THEN** the response is 200, the `content` of each item equals that item type's student view of its stored payload (for `image`: exactly `url` "/api/media/{mediaId}", with `caption` and `alt` when stored; for `audio`: exactly `url` "/api/media/{mediaId}", with `script` when stored and not hidden, and never `scriptHidden`; for `label-pictures`: exactly `mode`, `pictures` (each exactly `url` and, when stored, `alt`) and `labels`, with `labels` holding the stored labels and extra labels once each, compared as a multiset without order because the view shuffles them on every call), and none of the distinctive answer strings and not the hidden audio script appears anywhere in the body, no answer key such as `correct` appears, and the labels of the `label-pictures` item appear only in its `labels` array, not next to any picture; for `voice-recording`: exactly `prompt`, `text` and `timeLimitSeconds`, and no media id; for `photo-answer`: exactly `prompt` and `maxPhotos`, and no media id

#### Scenario: student-content/R3-S5 A corrupt stored item makes the whole request fail
- **GIVEN** a logged-in student assigned to a course of teacher A, with a lesson open for them with two parts, a valid item in the first and, in the second, an item whose stored payload its type cannot project, written directly to the database, with a distinctive text in that payload, and the log output being captured
- **WHEN** the student reads the lesson
- **THEN** the response is 500 with code `INTERNAL_ERROR` and a `Cache-Control` containing `no-store`, the body contains no part or item of the lesson and none of the stored payload text, the captured log output contains none of the stored payload text, and the valid item is not returned alone

#### Scenario: student-content/R3-S6 Teacher-only items are left out of the lesson and of both share previews
- **GIVEN** an open English lesson with the parts "Hello" (a visible item between two hidden ones) and "Notes" (only hidden items), a Russian lesson built the same way, each hidden item with a distinctive title and text, and teacher B with a course link and a lesson link to them
- **WHEN** the student reads each lesson and teacher B previews each through both links (content-sharing R4, R5)
- **THEN** every response is 200 and its `lesson` holds "Hello" with only the visible item and "Notes" with `items` `[]`; no hidden id, title or text appears in any body

#### Scenario: student-content/R3-S7 A hidden item is not projected at all
- **GIVEN** an open lesson with a valid item and a hidden item whose stored payload its type cannot project, written directly to the database
- **WHEN** the student reads the lesson
- **THEN** the response is 200 with the valid item only

#### Scenario: student-content/R3-S8 The hint is sent in the lesson and in both share previews
- **GIVEN** an open English lesson and an open Russian lesson, each with an item with a hint (the Russian one in Cyrillic), an item without a hint and a teacher-only item with a distinctive hint, and teacher B with a course link and a lesson link to them
- **WHEN** the student reads each lesson and teacher B previews each through both links (content-sharing R4, R5)
- **THEN** every response is 200, the `hint` of each visible item is exactly the stored text or null, and the distinctive hint of the teacher-only item appears in no body

#### Scenario: student-content/R3-S9 The attempt limit is sent in the lesson and in both share previews
- **GIVEN** an open English lesson and an open Russian lesson, each with an item with `maxAttempts` (2 and 10), an item without a limit and a teacher-only item with a limit, and teacher B with a course link and a lesson link to them
- **WHEN** the student reads each lesson and teacher B previews each through both links
- **THEN** every visible item has `maxAttempts` equal to the stored number or null, and no body holds the teacher-only item

#### Scenario: student-content/R3-S10 A hidden part is left out of the lesson and of both share previews, title included
- **GIVEN** an open English lesson with a visible part "Hello" and a hidden part with a distinctive title and items, an open Russian lesson whose parts are all hidden, and teacher B with a course link and a lesson link to them
- **WHEN** the student reads each lesson and teacher B previews each through both links (content-sharing R4, R5)
- **THEN** every response is 200; the English `lesson` holds only "Hello", the Russian one has `parts` `[]`; no id, title or text of a hidden part or its items appears in any body
