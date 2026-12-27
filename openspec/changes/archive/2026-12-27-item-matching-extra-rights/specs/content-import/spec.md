# Spec Delta

## MODIFIED Requirements

### Requirement: R10 A draft of a list exercise is built from its entries
`test`, `true-false` and `matching` SHALL have an extractor (R7). It SHALL keep strings and order, set `multiple` for several correct options, and `allowNotStated` when the answer or a `not-stated` statement says so. Another shape, no correct option or an unknown true-false answer SHALL be rejected (R7). The prompt SHALL keep out printed keys and answer marks, name the limits, ask for `other_type` for a matching not one to one or an exercise too large, and `page` only for a printed solution.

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
- **THEN** the list holds those three and `theory`; each request's user text names its type and holds `Only accepted answers and extra words may be left out for a limit`, `Never leave out or shorten a sentence, gap, option, question, statement or pair`, `when the exercise has more`, `option letters`, `mark that shows the answer`, `Never write`, `printed answer key`, `Leave out item numbers`, `reading passage` and `Keep the order of the page`, with `"questions"`, `every correct option`, `that instruction line`, `1 to 25 questions` and `2 to 10 options` for `test`, `"statements"`, `"allowNotStated"`, `"not-stated"`, `third choice`, `in these English words` and `1 to 25 statements` for `true-false`, and `"pairs"`, `Answer "other_type" when the pairs are not one to one` and `2 to 25 pairs` for `matching`; each system text holds `prints the solution of every part`, `are not a solution` and `Use "page" only when`

#### Scenario: content-import/R10-S5 A list answer of a wrong shape or without a key is asked for twice
- **GIVEN** teacher A with an import and a course
- **WHEN** teacher A extracts with each of these answers given twice: for `test`: no `questions`; a question with no `options`; `correct` "true" as a string; a question whose options are all not correct; a question with `options` []; a question `text` a number; an option `text` a number; an option without `correct`; a question without `text`; an option without `text`; a string entry and a null entry in `questions`; a string entry and a null entry in `options`; for `true-false`: no `allowNotStated`; `allowNotStated` "true" as a string; no `statements`; `answer` "True"; `answer` "Верно"; `answer` true as a boolean; a statement `text` a number; a statement without `answer`; a statement without `text`; a string entry and a null entry in `statements`; for `matching`: no `pairs`; a pair without `right`; `left` a number; `right` a number; a pair without `left`; a string entry and a null entry in `pairs`; a pair with `left` twice
- **THEN** each is 422 `EXTRACTION_INVALID` with no `errors`, after exactly two provider requests

#### Scenario: content-import/R10-S6 A list payload the item type refuses is not asked again
- **GIVEN** teacher A with an import and a course
- **WHEN** teacher A extracts, each answer otherwise valid with a correct option in every question, with: `test`: `questions` []; 26 and 25 questions; 1 and 2 options; 11 and 10 options; a question of 501 and of 500 characters; an option of 101 and of 100 characters; the same option text twice; `true-false`: `statements` []; 26 and 25 different statements; a statement of 501 and of 500 characters; the same statement twice; `matching`: 1 and 2 pairs; 26 and 25 pairs; a `left` of 101 and of 100 characters; a `right` of 501 and of 500 characters; the same `left` twice; the same `right` twice; and, each beside enough valid entries, a question `text`, an option, a statement, a `left` and a `right` of one space
- **THEN** those with 25 questions, 2 options, 10 options, 25 statements, 2 pairs, 25 pairs, a `right` of 500, a question or statement of 500 or an option or `left` of 100 characters are 200; every other is 422 `EXTRACTION_INVALID` with no `errors`; each after exactly one provider request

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
