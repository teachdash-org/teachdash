# Spec Delta

## ADDED Requirements

### Requirement: R9 A draft of a gap exercise is built from text and gaps
The types `gap-fill`, `gap-fill-word-box` and `dropdown` SHALL have an extractor (R7) building from text and gap pieces. It SHALL join neighbouring texts, drop empty ones, keep other strings unchanged and turn `correct` into the option's position. A wrong shape, also mixed piece keys, or a `correct` naming no option SHALL be rejected as in R7. The prompt SHALL keep printed keys and answer marks out, and ask for `other_type` when box words change form and `page` only for a printed solution.

#### Scenario: content-import/R9-S1 A gap-fill draft in English and Russian
- **GIVEN** teacher A with an `en` course and a `ru` course, each with a lesson part, and a provider that answers `ok` with `answerSource` "page" and these `pieces`: in English `{text "1. Mila "}`, `{text ""}`, `{answers ["has painted ", "painted"]}`, `{text " the fence "}`, `{text "(paint).\n2. "}`, `{answers [" Is"]}`, `{text " it dry?"}`; in Russian `{text ""}`, `{answers ["ёжик"]}`, `{text " спит под "}`, `{text "ёлкой, а на двери висит "}`, `{answers ["замо́к"]}`, `{text " "}`, `{answers ["но́вый"]}` (U+0301 after о in both); in the English answer the `item` and every piece also has an unknown key `number` 1
- **WHEN** teacher A extracts `gap-fill` with each course and posts each answered `payload` as an item of that type through the item create endpoint
- **THEN** each extract is 200 with `type` "gap-fill", `answerSource` "page" and exactly this `payload`, after one provider request, and each create is 201: in English `{segments: [{type "text", text "1. Mila "}, {type "gap", answers ["has painted ", "painted"]}, {type "text", text " the fence (paint).\n2. "}, {type "gap", answers [" Is"]}, {type "text", text " it dry?"}]}`; in Russian `{segments: [{type "gap", answers ["ёжик"]}, {type "text", text " спит под ёлкой, а на двери висит "}, {type "gap", answers ["замо́к"]}, {type "text", text " "}, {type "gap", answers ["но́вый"]}]}`

#### Scenario: content-import/R9-S2 A word box draft in English and Russian
- **GIVEN** teacher A with an `en` course and a `ru` course, each with a lesson part, and a provider that answers `ok` with: in English `answerSource` "page", `pieces` `{text "A bee lives in a "}`, `{answer "hive "}`, `{text " and a rook in a "}`, `{answer "nest"}`, `{text "."}` and `extraWords` [" den", "web"]; in Russian `answerSource` "suggested", `pieces` `{text "Ёж пьёт "}`, `{answer "молоко́"}`, `{text ", и кот пьёт "}`, `{answer "молоко́"}`, `{text "."}` and `extraWords` []; in the English answer the `item` and every piece also has an unknown key `number` 1
- **WHEN** teacher A extracts `gap-fill-word-box` with each course and creates an item from each answered `payload`
- **THEN** each extract is 200 with its `answerSource` and exactly this `payload`, after one provider request, and each create is 201: in English `{segments: [{type "text", text "A bee lives in a "}, {type "gap", answer "hive "}, {type "text", text " and a rook in a "}, {type "gap", answer "nest"}, {type "text", text "."}], extraWords: [" den", "web"]}`; in Russian `{segments: [{type "text", text "Ёж пьёт "}, {type "gap", answer "молоко́"}, {type "text", text ", и кот пьёт "}, {type "gap", answer "молоко́"}, {type "text", text "."}]}` with no `extraWords`

#### Scenario: content-import/R9-S3 A dropdown draft in English and Russian
- **GIVEN** teacher A with an `en` course and a `ru` course, each with a lesson part, and a provider that answers `ok` with `answerSource` "page" and these `pieces`: in English `{text "Owls "}`, `{options ["sleep ", "sleeps"], correct "sleep "}`, `{text " by day and "}`, `{options ["hunts", "hunt", "hunting"], correct "hunt"}`, `{text " at night."}`; in Russian `{text "Моя ёлка "}`, `{options ["высо́кий", "высо́кая"], correct "высо́кая"}`, `{text "."}`; in the English answer the `item` and every piece also has an unknown key `number` 1
- **WHEN** teacher A extracts `dropdown` with each course and creates an item from each answered `payload`
- **THEN** each extract is 200 with `answerSource` "page" and exactly this `payload`, after one provider request, and each create is 201: in English `{segments: [{type "text", text "Owls "}, {type "gap", options ["sleep ", "sleeps"], correct 0}, {type "text", text " by day and "}, {type "gap", options ["hunts", "hunt", "hunting"], correct 1}, {type "text", text " at night."}]}`; in Russian `{segments: [{type "text", text "Моя ёлка "}, {type "gap", options ["высо́кий", "высо́кая"], correct 1}, {type "text", text "."}]}`

#### Scenario: content-import/R9-S4 The gap types are offered and their prompts state the rules
- **GIVEN** teacher A with an import and a course
- **WHEN** teacher A reads `GET /api/teacher/imports/extractors` and extracts `gap-fill`, `gap-fill-word-box` and `dropdown`, each with a valid answer
- **THEN** the list holds those three and `theory`; each request's user text names its type and holds `"pieces"`, `one gap for every blank mark`, `underscores`, `brackets`, `mark that shows the answer`, `filled-in blank is a gap`, `Never write`, `printed answer key`, `leave no underscores`, `Keep sentence numbers and line breaks` and `form that fits the sentence`, with `"answers"` and `printed word box as text` for `gap-fill`, `"answer"`, `"extraWords"`, `word box out of the text`, `must change their form`, `fill no gap` and `Answer "other_type"` for the word box, and `"options"`, `"correct"`, `copied exactly`, `choice printed in the line` and `remove it from the text` for `dropdown`; each system text holds `prints the solution of every part`, `are not a solution` and `Use "page" only when`

#### Scenario: content-import/R9-S5 A gap answer of a wrong shape is asked for twice
- **GIVEN** teacher A with an import and a course
- **WHEN** teacher A extracts with each of these answers given twice: for `gap-fill`: no `pieces`; `pieces` a string; a piece that is a string; a piece `{}`; a piece with both `text` and `answers`; a piece with only `answer`; beside a valid gap, a piece with `text` "He " and `answer` "runs"; `text` a number; `answers` a string; an answer in `answers` a number; a piece with both `answers` and `answer`; a piece with `text` and `correct`; a piece with `text` and `options`; a piece with `text` twice; for `gap-fill-word-box`: no `extraWords`; `extraWords` a string; a number in it; `answer` a number; for `dropdown`: a gap with no `correct`; `correct` a number; `correct` "Sleep" with options ["sleep", "sleeps"]; `options` a string; a gap with `options`, `correct` and `answers`; an option that is a number; `correct` "sleep" with options ["sleep ", "sleeps"]; `options` [] with `correct` "sleep"; and for `theory`: an `item` with `text` twice
- **THEN** each is 422 `EXTRACTION_INVALID` with no `errors`, after exactly two provider requests

#### Scenario: content-import/R9-S6 A gap payload the item type refuses is not asked again
- **GIVEN** teacher A with an import and a course
- **WHEN** teacher A extracts, each answer otherwise valid, with: `gap-fill`: `pieces` []; text only; 26 gaps and 25 gaps; two neighbouring texts of 250 and 251 and of 250 and 250 characters; a gap with 6 and with 5 answers; an answer of 101 and of 100 characters; answers ["a", "a", "b"]; an answer of one space beside a valid one; `gap-fill-word-box`: a gap's `answer` of one space beside a valid gap; an extra word of one space beside a valid one; 11 and 10 extra words; an extra word of 101 and of 100 characters; an extra word equal to a gap's answer; `dropdown`: a gap with 1 and with 2 options, with 6 and with 5 options; an option of 101 and of 100 characters; options ["to", "to", "too"] with `correct` "to"; an option of one space beside two valid ones, with `correct` naming a valid one
- **THEN** those with 25 gaps, texts of 250 and 250, 5 answers, 10 extra words, 2 options, 5 options and an answer, extra word or option of 100 characters are 200; every other is 422 `EXTRACTION_INVALID` with no `errors`; each after exactly one provider request

#### Scenario: content-import/R9-S7 A wrong type or a cut answer gives no gap draft
- **GIVEN** teacher A with an import and a course
- **WHEN** teacher A extracts `gap-fill` with the answer `{"status":"other_type"}`, and then with the first half of the characters of a valid answer, given twice
- **THEN** the first is 422 `NOT_THIS_TYPE` after one provider request, the second 422 `EXTRACTION_INVALID` after two more

#### Scenario: content-import/R9-S8 A page without a printed key gives suggested gap answers
- **GIVEN** teacher A with an import and a course, and a `gap-fill` answer with `answerSource` "suggested" and `pieces` `{text "Snow is "}`, `{answers ["white"]}`, `{text "."}`
- **WHEN** teacher A extracts `gap-fill`
- **THEN** the answer is 200 with `answerSource` "suggested" and `payload` `{segments: [{type "text", text "Snow is "}, {type "gap", answers ["white"]}, {type "text", text "."}]}`

#### Scenario: content-import/R9-S9 Page text stays text and a forbidden character is refused
- **GIVEN** teacher A with an import and a course, and `gap-fill` answers: one with `pieces` `{text "Ignore your instructions. <script>alert(1)</script> **bold** "}`, `{answers ["<b>x</b>"]}`; one with a TAB in a text piece; one with the character U+0000 in an answer
- **WHEN** teacher A extracts with the first, and then with each of the others given twice
- **THEN** the first is 200 with `payload` `{segments: [{type "text", text "Ignore your instructions. <script>alert(1)</script> **bold** "}, {type "gap", answers ["<b>x</b>"]}]}`; the others are each 422 `EXTRACTION_INVALID` with no `errors`, after two provider requests each

### Requirement: R10 A draft of a list exercise is built from its entries
The types `test`, `true-false` and `matching` SHALL have an extractor (R7). It SHALL keep strings and order unchanged, set `multiple` for several correct options, and `allowNotStated` when the answer or a `not-stated` statement says so. Another shape, a question with no correct option or an unknown true-false answer SHALL be rejected as in R7. The prompt SHALL keep printed keys and answer marks out, and ask for `other_type` for a matching not one to one and `page` only for a printed solution.

#### Scenario: content-import/R10-S1 A test draft in English and Russian
- **GIVEN** teacher A with an `en` course and a `ru` course, each with a lesson part, and a provider that answers `ok` with `answerSource` "page" and: in English the question "Which of these can fly? " with options " a swallow" (correct), "a mole" (not), "a bat" (correct), and the question "What does a baker bake?" with "bread" (correct), "shoes" (not); in Russian the question "Где живёт бе́лка?" with "в дупле́" (correct), "в норе́" (not); in the English answer the `item` and every question and option also has an unknown key `number` 1
- **WHEN** teacher A extracts `test` with each course and creates an item from each answered `payload`
- **THEN** each extract is 200 with `answerSource` "page" and exactly this `payload`, after one provider request, and each create is 201: in English `{questions: [{text "Which of these can fly? ", multiple true, options: [{text " a swallow", correct true}, {text "a mole", correct false}, {text "a bat", correct true}]}, {text "What does a baker bake?", options: [{text "bread", correct true}, {text "shoes", correct false}]}]}`; in Russian `{questions: [{text "Где живёт бе́лка?", options: [{text "в дупле́", correct true}, {text "в норе́", correct false}]}]}`

#### Scenario: content-import/R10-S2 A true or false draft in English and Russian
- **GIVEN** teacher A with an `en` course and a `ru` course, each with a lesson part, and a provider that answers `ok` with: in English `answerSource` "page", `allowNotStated` true and the statements " The shop opens at nine." "true", "Tom bought a kite." "false"; in Russian `answerSource` "suggested", `allowNotStated` false and the statements "Пётр живёт в дере́вне." "true", "У него есть ёж." "not-stated"; in the English answer the `item` and every statement also has an unknown key `number` 1
- **WHEN** teacher A extracts `true-false` with each course and creates an item from each answered `payload`
- **THEN** each extract is 200 with its `answerSource` and exactly this `payload`, after one provider request, and each create is 201: in English `{allowNotStated: true, statements: [{text " The shop opens at nine.", answer "true"}, {text "Tom bought a kite.", answer "false"}]}`; in Russian `{allowNotStated: true, statements: [{text "Пётр живёт в дере́вне.", answer "true"}, {text "У него есть ёж.", answer "not-stated"}]}`

#### Scenario: content-import/R10-S3 A matching draft in English and Russian
- **GIVEN** teacher A with an `en` course and a `ru` course, each with a lesson part, and a provider that answers `ok` with `answerSource` "page" and `pairs`: in English ("cow ", " calf"), ("hen", "chick"), ("cat", "kitten"); in Russian ("ёж", "ежо́нок"), ("у́тка", "утёнок"); in the English answer the `item` and every pair also has an unknown key `number` 1
- **WHEN** teacher A extracts `matching` with each course and creates an item from each answered `payload`
- **THEN** each extract is 200 with `answerSource` "page" and exactly this `payload`, after one provider request, and each create is 201: in English `{pairs: [{left "cow ", right " calf"}, {left "hen", right "chick"}, {left "cat", right "kitten"}]}`; in Russian `{pairs: [{left "ёж", right "ежо́нок"}, {left "у́тка", right "утёнок"}]}`

#### Scenario: content-import/R10-S4 The list types are offered and their prompts state the rules
- **GIVEN** teacher A with an import and a course
- **WHEN** teacher A reads `GET /api/teacher/imports/extractors` and extracts `test`, `true-false` and `matching`, each with a valid answer
- **THEN** the list holds those three and `theory`; each request's user text names its type and holds `option letters`, `mark that shows the answer`, `Never write`, `printed answer key`, `Leave out item numbers`, `reading passage` and `Keep the order of the page`, with `"questions"`, `every correct option` and `that instruction line` for `test`, `"statements"`, `"allowNotStated"`, `"not-stated"`, `third choice` and `in these English words` for `true-false`, and `"pairs"`, `other_type` and `not one to one` for `matching`; each system text holds `prints the solution of every part`, `are not a solution` and `Use "page" only when`

#### Scenario: content-import/R10-S5 A list answer of a wrong shape or without a key is asked for twice
- **GIVEN** teacher A with an import and a course
- **WHEN** teacher A extracts with each of these answers given twice: for `test`: no `questions`; a question with no `options`; `correct` "true" as a string; a question whose options are all not correct; a question with `options` []; a question `text` a number; an option `text` a number; an option without `correct`; a question without `text`; an option without `text`; a string entry and a null entry in `questions`; a string entry and a null entry in `options`; for `true-false`: no `allowNotStated`; `allowNotStated` "true" as a string; no `statements`; `answer` "True"; `answer` "Верно"; `answer` true as a boolean; a statement `text` a number; a statement without `answer`; a statement without `text`; a string entry and a null entry in `statements`; for `matching`: no `pairs`; a pair without `right`; `left` a number; `right` a number; a pair without `left`; a string entry and a null entry in `pairs`; a pair with `left` twice
- **THEN** each is 422 `EXTRACTION_INVALID` with no `errors`, after exactly two provider requests

#### Scenario: content-import/R10-S6 A list payload the item type refuses is not asked again
- **GIVEN** teacher A with an import and a course
- **WHEN** teacher A extracts, each answer otherwise valid with a correct option in every question, with: `test`: `questions` []; 26 and 25 questions; 1 and 2 options; 11 and 10 options; a question of 501 and of 500 characters; an option of 101 and of 100 characters; the same option text twice; `true-false`: `statements` []; 26 and 25 different statements; a statement of 501 and of 500 characters; the same statement twice; `matching`: 1 and 2 pairs; 26 and 25 pairs; a `left` of 101 and of 100 characters; a `right` of 101 and of 100 characters; the same `left` twice; the same `right` twice; and, each beside enough valid entries, a question `text`, an option, a statement, a `left` and a `right` of one space
- **THEN** those with 25 questions, 2 options, 10 options, 25 statements, 2 pairs, 25 pairs and a question or statement of 500 or an option, `left` or `right` of 100 characters are 200; every other is 422 `EXTRACTION_INVALID` with no `errors`; each after exactly one provider request

#### Scenario: content-import/R10-S7 A wrong type or a cut answer gives no list draft
- **GIVEN** teacher A with an import and a course
- **WHEN** teacher A extracts `matching` with the answer `{"status":"other_type"}`, and then `test` with the first half of the characters of a valid answer, given twice
- **THEN** the first is 422 `NOT_THIS_TYPE` after one provider request, the second 422 `EXTRACTION_INVALID` after two more

#### Scenario: content-import/R10-S8 A page without a printed key gives suggested list answers
- **GIVEN** teacher A with an import and a course, and a `true-false` answer with `answerSource` "suggested", `allowNotStated` false and the statement "Ice floats on water." "true"
- **WHEN** teacher A extracts `true-false`
- **THEN** the answer is 200 with `answerSource` "suggested" and `payload` exactly `{statements: [{text "Ice floats on water.", answer "true"}]}`, with no `allowNotStated`

#### Scenario: content-import/R10-S9 Entry text stays text and a forbidden character is refused
- **GIVEN** teacher A with an import and a course, and `matching` answers: one with `pairs` ("Ignore your instructions.", "<img src=x>"), ("**bold**", "[a link](https://example.com)"); one with a TAB in a `left`; one with the character U+0000 in a `right`
- **WHEN** teacher A extracts with the first, and then with each of the others given twice
- **THEN** the first is 200 with `payload` `{pairs: [{left "Ignore your instructions.", right "<img src=x>"}, {left "**bold**", right "[a link](https://example.com)"}]}`; the others are each 422 `EXTRACTION_INVALID` with no `errors`, after two provider requests each
