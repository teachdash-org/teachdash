## ADDED Requirements

### Requirement: R26 Writing and speaking tasks are drafted as free-text and voice-recording items
The system SHALL have extractors (R7), with no answers and no title, for `free-text`, payload `{prompt}`, and `voice-recording`, payload `{prompt, text, timeLimitSeconds: 120}`, blank `text` left out. Their prompts SHALL ask to copy what is printed for the task, to write no answer, and for `other_type` when it needs a picture or a recording or is another kind of exercise. The layout prompt SHALL keep a task with blanks, choices, pairs or statements to mark in its own type.

#### Scenario: content-import/R26-S1 A teacher reads both types in the list of extractable types
- **GIVEN** a logged-in teacher A
- **WHEN** A reads `GET /api/teacher/imports/extractors`
- **THEN** the answer is 200 and `types` is sorted and holds `free-text` and `voice-recording`

#### Scenario: content-import/R26-S2 A free-text draft in English and Russian holds the prompt only
- **GIVEN** teacher A with an import, an `en` course with target language `en` and a `ru` course, and two provider answers of status `ok` whose `item` has `prompt`, `minLength` 50, `maxLength` 500 and an unknown key, each with `instruction` "Write an email.": the English one with `prompt` "Write an email to your new neighbour Pia.\n\n- Where is the bakery?\n- When does it open?" and `answerSource` "suggested", the Russian one with `prompt` "Напишите письмо другу о вашей ярмарке.\n\n- Где она проходит?\n- Что там продают?" and no `answerSource`
- **WHEN** A extracts `free-text` with each course and posts each answered `payload` as a `free-text` item
- **THEN** each extract is 200 with exactly `type` "free-text", `payload` `{prompt}` with the answered prompt character by character, `answerSource` null and `title` null, with `Cache-Control: no-store`, after one provider request; each item create is 201

#### Scenario: content-import/R26-S3 A voice-recording draft has the passage only when there is one, and always 120 seconds
- **GIVEN** teacher A with an import, an `en` course and a `ru` course, and `ok` answers: (a) English, with `answerSource` "suggested", `instruction` "Read aloud.", `item.prompt` "Read the text aloud.", `item.text` "The old mill stands by the river." and `item.timeLimitSeconds` 600; (b) Russian, `item.prompt` "Прочитайте текст вслух.", `item.text` "Ёлка стоит у окна." and an unknown key; (c) to (f) the `prompt` "Расскажите о вашем дворе." with `text` missing, null, `""` and three spaces, and with `timeLimitSeconds` 5 in (c) and "soon" in (d)
- **WHEN** A extracts `voice-recording` with each answer and posts each answered `payload` as a `voice-recording` item
- **THEN** each extract is 200 with exactly `type`, `payload`, `answerSource` null and `title` null, after one provider request; the `payload` of (a) and (b) is exactly `{prompt, text, timeLimitSeconds: 120}` with the answered strings, and that of (c) to (f) exactly `{prompt, timeLimitSeconds: 120}`; each item create is 201

#### Scenario: content-import/R26-S4 A wrong shape, a cut answer or a text over the limit gives no draft
- **GIVEN** teacher A with an import and a course
- **WHEN** A extracts with these answers, each queued twice: (a) for each of the two types: `item` with no `prompt`; `prompt` null, a number, an array and an object; and the first half of the characters of a valid answer; (b) for `voice-recording`, beside a valid `prompt`: `text` a number, a boolean, an array and an object; (c) for each type a `prompt` `""` and one of three spaces; (d) for each type a `prompt` of 20001 letters "я", and for `voice-recording` a `text` of 20001 letters; (e) for each type a `prompt` of 20000 letters, and for `voice-recording` a `text` of 20000 letters
- **THEN** (a) and (b) are 422 `EXTRACTION_INVALID` with no `errors` after two provider requests each; (c) and (d) are 422 `EXTRACTION_INVALID` with no `errors` after one; (e) are 200 after one with the whole strings in the `payload`; afterwards there is no item and no media file

#### Scenario: content-import/R26-S5 The free-text prompt asks for the whole printed task and refuses what it cannot keep
- **GIVEN** teacher A with an import, an `en` course with target language `ru` and a `ru` course
- **WHEN** A extracts `free-text` with each course, with a valid answer
- **THEN** each user text names the type and the shape `{"prompt": ...}` and asks: to copy everything printed for the task (questions, points, notes, tables, a box of words or phrases, an example answer or model text, a reading passage) as Markdown; to begin with the task line as plain text without the exercise number; to keep an example marked as one; to write no answer and to solve, shorten or sum up nothing; to keep separate printed lines apart; to write a table as a Markdown table with its empty cells empty; to leave out answer space and decoration; and to answer `other_type` for a needed picture (also outside the region, and in doubt), for a recording (also to listen and repeat), for blanks inside sentences, choices, pairs or statements to mark, for a task that only asks to speak, and for a part that cannot be written as Markdown; a task that asks to speak and to write is of this type; no text of the request holds `"instruction"`

#### Scenario: content-import/R26-S6 The voice-recording prompt separates the passage and refuses a writing task
- **GIVEN** teacher A with an import, an `en` course with target language `ru` and a `ru` course
- **WHEN** A extracts `voice-recording` with each course, with a valid answer
- **THEN** each user text names the type and the shape with `prompt` and `text` and asks: that `text` holds only the passage to read aloud and is left out when there is none; that everything else printed for the task, also a passage only to read or talk about, goes into `prompt` and the passage of `text` is not repeated there; the same as R26-S5 asks about the task line, examples, answers, lines, tables, answer space, decoration, pictures, recordings, blanks, choices, pairs, statements and Markdown; and to answer `other_type` when the task asks to write, also beside speaking; no text of the request holds `"instruction"`

#### Scenario: content-import/R26-S7 The layout prompt offers both types without taking blocks of other exercises
- **GIVEN** teacher A with an `en` course and a `ru` course, and a layout answer `{"blocks": []}`
- **WHEN** the page is analysed with each course
- **THEN** each layout request lists `free-text` with "a task or questions the student answers in own writing, with no blanks to fill and nothing to choose" and `voice-recording` with "a task to speak, discuss, describe aloud or read aloud", and the hints of `theory`, `gap-fill`, `gap-fill-word-box`, `dropdown`, `test`, `true-false` and `matching` are as before; it says that the two types are only for a task that fits no other exercise type; that a task with blanks, choices, pairs or statements to mark keeps the type of that exercise, also when it asks to speak or write about it afterwards; that answer lines and empty cells to fill in own words are not blanks; that a task to speak and to write is `free-text`; that the rectangle of such a task includes its questions, notes, tables, word box and example answer, and the passage it asks to read aloud, which is no `theory` block; and that such a task that needs a printed photo, drawing, map, diagram, chart or graph gets the type `unknown` with the picture in its rectangle

#### Scenario: content-import/R26-S8 A drafted page saves both types, and a refused task stays an image
- **GIVEN** teacher A with an `en` course, a lesson and a two-page import with invented content: page 1 is scripted, in an order other than the reading order, to a `theory`, a `free-text`, a `voice-recording` with `text`, and a `free-text` and a `voice-recording` block whose extractions answer `other_type`; page 2 to a Russian `voice-recording` without `text` and a Russian `free-text` block; the `ok` answers of both types hold `answerSource` "suggested" and an `instruction`
- **WHEN** A drafts both pages and the jobs run
- **THEN** each page is a new hidden part with its items in reading order; each `free-text` item has the payload `{prompt}` and each `voice-recording` item `{prompt, text, timeLimitSeconds: 120}` or, on page 2, `{prompt, timeLimitSeconds: 120}`, with no title, `answersSuggested` false and not teacher-only; each block answered `other_type` is an `image` item of its rectangle at its place; page 1 is `done` with `items` `{saved: 3, asImage: 2, failed: 0}` and page 2 with `{saved: 2, asImage: 0, failed: 0}`
