# Spec Delta

## ADDED Requirements

### Requirement: R4 A matching item may have extra right options
R1's payload SHALL also accept an optional `extraRights`: up to 10 texts, each a right of no left item, counted as a right wherever R1 to R3 say "right" or "rights". Each is not blank, at most 500 UTF-16 units and equal to no right or earlier extra. `null` means none and is not stored; `[]` is stored. The view's `right` is all rights and extras, sorted, then shuffled as in R1 with the seed of the sorted lefts and that list; nothing marks an extra.

#### Scenario: item-matching/R4-S1 Extra rights are added and listed exactly, in English and Russian
- **GIVEN** teacher A with a part in a course "English B1" (instruction "en", target "en") and a part in a course "Литература 9 класс" (instruction "ru", no target)
- **WHEN** teacher A adds to the first an item of the type `matching` with `pairs` `[{"left": "Anna", "right": "chess"}, {"left": "Ben", "right": "swimming"}, {"left": "Clara", "right": "drawing"}]` and `extraRights` `["cycling", "cooking"]`, and another with the same `pairs` and `extraRights` `["Chess", " chess", "chess ", "Anna"]`; adds to the second one with `pairs` `[{"left": "Анна", "right": "шахматы"}, {"left": "Борис", "right": "плавание"}, {"left": "Вера", "right": "рисование"}]` and `extraRights` `["бег", "пение"]`, and one with the pairs `[{"left": "a", "right": "ёж"}, {"left": "b", "right": "ёлка"}]` and `extraRights` `["еж", "Ёж", "елка"]`; and lists the items
- **THEN** the four responses are 201 and each payload, as answered, listed and stored, equals the sent one exactly (the order kept, no trim or case change; an extra may equal a left; only an exact match is a repeat, so "Chess" and "еж" are accepted)

#### Scenario: item-matching/R4-S2 Missing, null and empty extra rights mean none, and an edit adds, replaces and removes them
- **GIVEN** teacher A with a part
- **WHEN** teacher A adds `matching` items with the same valid `pairs` and (a) no `extraRights`, (b) `"extraRights": null`, (c) `"extraRights": []`; then edits item (a) with `extraRights` `["cycling"]`, again with `["пение", "cooking"]`, and again with no `extraRights`
- **THEN** the adds are 201 and the payloads, as answered and stored, have no `extraRights` for (a) and (b) and `"extraRights": []` for (c); the edits are 200 with `version` 2, 3 and 4 and the payload exactly as sent, so the last has no `extraRights`

#### Scenario: item-matching/R4-S3 Ten extra rights of 500 units are accepted, eleven or 501 units are refused
- **GIVEN** teacher A with a part, and `matching` payloads with two valid pairs
- **WHEN** teacher A adds items with `extraRights`: (a) ten distinct texts of 500 UTF-16 units each, among them Cyrillic letters and one of 250 emoji "😀"; (b) eleven distinct short texts; (c) `["cycling", t]` where `t` is 501 letters "a"; (d) `[t]` where `t` is 501 Cyrillic letters "я"; (e) `[t]` where `t` is 251 emoji (502 units)
- **THEN** (a) is 201 with the payload exactly as sent; the others are 400 `VALIDATION_FAILED` with `errors` exactly `payload.extraRights` `TOO_LONG` for (b), `payload.extraRights[1]` `TOO_LONG` for (c) and `payload.extraRights[0]` `TOO_LONG` for (d) and (e), no body holds the sent text, and the part has only item (a)

#### Scenario: item-matching/R4-S4 A null, blank or wrongly typed extra right is refused
- **GIVEN** teacher A with a part, and `matching` payloads with two valid pairs
- **WHEN** teacher A adds items with `extraRights`: (a) `["cycling", null, "", "  ", "\n\t"]`; (b) `"cycling"`; (c) `{}`; (d) `[5]`; (e) `["cycling", true]`; (f) `[["Привет"]]`; (g) `[{}]`; (h) `["a\u0000b"]`; (i) `["y\ud800z"]` (JSON escapes)
- **THEN** all are 400 `VALIDATION_FAILED` with `errors` exactly: for (a) `REQUIRED` at `payload.extraRights[1]` to `[4]`; `payload.extraRights` `INVALID_TYPE` for (b) and (c); `INVALID_TYPE` at `payload.extraRights[0]` for (d), `[1]` for (e), `[0]` for (f) and (g); `payload` `INVALID_FORMAT` for (h) and (i); no body holds a sent value, and the part has no item

#### Scenario: item-matching/R4-S5 An extra right equal to a right or to an earlier extra is refused at the extra
- **GIVEN** teacher A with a part, the English pairs and the Russian pairs of R4-S1, and the pairs `[{"left": "a", "right": "ёж"}, {"left": "b", "right": "ель"}]`
- **WHEN** teacher A adds items with: (a) the English pairs and `extraRights` `["chess"]`; (b) the English pairs and `["cycling", "cycling", "cycling"]`; (c) the Russian pairs and `["бег", "рисование"]`; (d) the "ёж" pairs and `["еж", "ёж"]`
- **THEN** all are 400 `VALIDATION_FAILED` with `INVALID_FORMAT` and `errors` exactly at `payload.extraRights[0]` for (a), `[1]` and `[2]` for (b), `[1]` for (c) and `[1]` for (d) (no error at a pair, nor for "еж"), and the part has no item

#### Scenario: item-matching/R4-S6 Types are checked first, then the counts, then pair and extra errors together
- **GIVEN** teacher A with a part; "blank pair" is `{"left": "", "right": "z"}`, and `t` is 501 letters "a"
- **WHEN** teacher A adds `matching` items with: (a) the pairs `[{"left": "go", "right": "a"}, {"left": "go", "right": "b"}]` and `extraRights` `["a", "", "x", "x"]`; (b) the pairs `[{"left": "c", "right": t}, {"left": "d", "right": "e"}]` and `[t, t]`; (c) 26 valid pairs and 11 distinct extras; (d) a blank pair, a valid pair and 11 extras that are all ""; (e) the one blank pair and `[""]`; (f) 26 valid pairs and `[5]`
- **THEN** all are 400 `VALIDATION_FAILED` with `errors` exactly: (a) `payload.extraRights[0]` `INVALID_FORMAT`, `payload.extraRights[1]` `REQUIRED`, `payload.extraRights[3]` `INVALID_FORMAT`, `payload.pairs[1].left` `INVALID_FORMAT`; (b) `payload.extraRights[0]`, `payload.extraRights[1]` and `payload.pairs[0].right`, all `TOO_LONG` only (a value with its own error is not compared); (c) `payload.extraRights` and `payload.pairs`, both `TOO_LONG`; (d) only `payload.extraRights` `TOO_LONG`; (e) only `payload.pairs` `TOO_SHORT`; (f) only `payload.extraRights[0]` `INVALID_TYPE`

#### Scenario: item-matching/R4-S7 The student view mixes rights and extras so that nothing tells an extra
- **GIVEN** the `matching` type, the English pairs of R4-S1 with `extraRights` `["cycling", "cooking"]` and the Russian pairs with `["бег", "пение"]` (unit level)
- **WHEN** `studentView` is called with each payload, with a copy whose `extraRights` are in the reverse order, with a copy that swaps the first right with the first extra ("chess" with "cycling", "шахматы" with "бег"), and with the pairs alone with `extraRights` missing, `null` and `[]`, and the views are serialised with the application's JSON mapper
- **THEN** each view has exactly the properties `left` and `right`; with extras `left` is in stored order and `right` is `["drawing", "cooking", "chess", "cycling", "swimming"]` (seed `609572112`) and `["шахматы", "бег", "рисование", "пение", "плавание"]` (seed `-1877889697`), also for the reversed and the swapped copies; without extras `right` is `["drawing", "swimming", "chess"]` and `["плавание", "шахматы", "рисование"]`, the order of R1's rule over the rights alone

#### Scenario: item-matching/R4-S8 A null stored extra right fails the student view without echoing values
- **GIVEN** the `matching` type and a stored payload with two complete pairs holding "secret-left" and "secret-right", and `extraRights` `["secret-extra", null]` (unit level)
- **WHEN** `studentView` is called with it
- **THEN** it throws `IllegalStateException`, and the message holds none of "secret-left", "secret-right" and "secret-extra"

#### Scenario: item-matching/R4-S9 An extra right is a valid choice and always wrong, in English and Russian
- **GIVEN** the student "Anna Smith" of teacher A, with an open lesson holding a `matching` item (neither item has an attempt limit) with the English pairs of R4-S1 and `extraRights` `["cycling", "cooking"]`, and in a course "Литература 9 класс" an open item with the pairs `[{"left": "a", "right": "ёж"}, {"left": "b", "right": "ель"}]` and `extraRights` `["еж"]`
- **WHEN** Anna reads the lesson; submits to the English item `["cycling", "swimming", "drawing"]` and reads her answers; submits `["cooking", "cycling", null]`; submits `["cycling", "cycling", "drawing"]` and `["tennis", "swimming", "drawing"]`; and submits `["еж", "ель"]` to the Russian item
- **THEN** the English item's payload in the lesson has exactly `left` and `right`, `right` holding the five values in the order of R4-S7; the first submit is 200 `wrong` with `marks` ["wrong", "correct", "correct"] and `acceptedAnswers` [["chess"], ["swimming"], ["drawing"]]; the second is 200 `wrong`; the next two are 400 `VALIDATION_FAILED` with `errors` exactly `answer[1]` and `answer[0]` `INVALID_FORMAT`, no body holds "tennis"; the Russian submit is 200 `wrong`

#### Scenario: item-matching/R4-S10 The marks of an answer with an extra right come from the item as answered
- **GIVEN** Anna has answered the English item of R4-S9 with `["cycling", "swimming", "drawing"]`
- **WHEN** teacher A edits it so that Anna's right is "cycling" and `extraRights` is `["chess"]`, and then teacher A and Anna read Anna's answers
- **THEN** both entries are `wrong` with `itemChanged` true, the answer as sent, `marks` ["wrong", "correct", "correct"] and `acceptedAnswers` [["chess"], ["swimming"], ["drawing"]], and the teacher's `item` payload has the pairs and `extraRights` `["cycling", "cooking"]` as answered

#### Scenario: item-matching/R4-S11 Another teacher and another teacher's student cannot reach an item with extra rights
- **GIVEN** teacher A with a part, the student "Anna" and an open lesson, and teacher B with the student "Борис"
- **WHEN** teacher A adds a `matching` item with the English pairs of R4-S1 and `extraRights` `["cycling"]` and Anna answers it with "cycling" for the first left; Борис reads A's lesson; teacher B adds such an item to A's part, edits A's item with `extraRights` `["бег"]`, lists the items of A's part and reads Anna's answers; and Борис submits to A's item with A's ids
- **THEN** A's add and Anna's submit succeed (201 and 200); every request of teacher B and of Борис is 404 `NOT_FOUND`; Борис's read of the lesson has no `errors` property, a `Cache-Control` containing `no-store` and no text of a pair or an extra in the body; and A's part has only the one item with its payload and `version` unchanged

## MODIFIED Requirements

### Requirement: R2 A matching payload follows the limits and structure rules
A `matching` payload SHALL follow items R2. `pairs`: missing, `null` or empty is `REQUIRED`, 1 is `TOO_SHORT`, over 25 is `TOO_LONG` (checked first); a `null` pair is `REQUIRED`. `left` and `right`: missing, `null` or blank is `REQUIRED`, over 100 (`left`) or 500 (`right`) UTF-16 code units `TOO_LONG`, a repeat on the same side `INVALID_FORMAT`; a value with its own error is not compared; a left may equal a right. A repeat is an exact match with an earlier value and is reported at the later one.

#### Scenario: item-matching/R2-S1 A payload at every limit is accepted in both languages
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `matching` with: (a) 2 pairs `{"a", "b"}` and `{"c", "d"}`; (b) 25 pairs `{"w1", "t1"}` to `{"w25", "t25"}`; (c) one pair whose left is 100 and whose right is 500 Cyrillic letters "Я" and another pair `{"x", "y"}`; (d) one pair whose left is 50 emoji "😀" (100 UTF-16 code units) and whose right is 250 of them (500 units) and another pair `{"x", "y"}`
- **THEN** all four responses are 201 with the payload exactly as sent, and the stored payloads equal the sent ones

#### Scenario: item-matching/R2-S2 A left, a right or a list of pairs over its limit is too long
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `matching` with: (a) 26 valid pairs `{"w1", "t1"}` to `{"w26", "t26"}`; (b) a first pair with a left of 101 English letters ("a") and a right "t", and a valid second pair; (c) a first pair with a right of 501 Cyrillic letters ("Я") and a valid second pair; (d) a left of 51 emoji "😀" (102 UTF-16 code units) in the first pair; (e) a right of 251 emoji (502 units) in the first pair
- **THEN** all responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.pairs", code: "TOO_LONG"}]` for (a), `[{field: "payload.pairs[0].left", code: "TOO_LONG"}]` for (b) and (d), and `[{field: "payload.pairs[0].right", code: "TOO_LONG"}]` for (c) and (e) (no body contains a `rejectedValue` or the sent text), and the part has no item

#### Scenario: item-matching/R2-S3 Missing, null or empty pairs are required, and one pair is too short
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `matching` with the payloads `{}`, `{"pairs": null}`, `{"pairs": []}` and `{"pairs": [{"left": "a", "right": "b"}]}`
- **THEN** all responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.pairs", code: "REQUIRED"}]` for the first three and `[{field: "payload.pairs", code: "TOO_SHORT"}]` for the last, and the part has no item

#### Scenario: item-matching/R2-S4 A null pair is required at its index
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `matching` with the pairs `[{"left": "a", "right": "b"}, null]` and `[null, null, {"left": "a", "right": "b"}]`
- **THEN** both responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.pairs[1]", code: "REQUIRED"}]` and `[{field: "payload.pairs[0]", code: "REQUIRED"}, {field: "payload.pairs[1]", code: "REQUIRED"}]`, and the part has no item

#### Scenario: item-matching/R2-S5 A missing, null, empty or blank left or right is required
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `matching` with the pairs (each after the valid first pair `{"left": "a", "right": "b"}`): `{"right": "d"}`, `{"left": null, "right": "d"}`, `{"left": "", "right": "d"}`, `{"left": "c", "right": "  "}`, `{"left": "c", "right": "\n\t"}`, `{"left": "c"}` and `{"left": " ", "right": ""}`
- **THEN** all responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.pairs[1].left", code: "REQUIRED"}]` for the first three, `[{field: "payload.pairs[1].right", code: "REQUIRED"}]` for the next three, and `[{field: "payload.pairs[1].left", code: "REQUIRED"}, {field: "payload.pairs[1].right", code: "REQUIRED"}]` for the last, and the part has no item

#### Scenario: item-matching/R2-S6 A repeated left or right is rejected on the later one
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `matching` with the pairs: (a) `[{go, идти}, {walk, ходить}, {go, ехать}]`; (b) `[{go, идти}, {walk, идти}]`; (c) `[{go, идти}, {go, идти}]`; (d) `[{a, x}, {a, y}, {a, z}]` (each pair written as {left, right})
- **THEN** all responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.pairs[2].left", code: "INVALID_FORMAT"}]` for (a), `[{field: "payload.pairs[1].right", code: "INVALID_FORMAT"}]` for (b), `[{field: "payload.pairs[1].left", code: "INVALID_FORMAT"}, {field: "payload.pairs[1].right", code: "INVALID_FORMAT"}]` for (c), and `[{field: "payload.pairs[1].left", code: "INVALID_FORMAT"}, {field: "payload.pairs[2].left", code: "INVALID_FORMAT"}]` for (d), and the part has no item

#### Scenario: item-matching/R2-S7 Only an exact repeat is a duplicate, and a left may equal a right
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds an item of the type `matching` with the pairs `[{"Go", "ёлка"}, {"go", "елка"}, {" go", "Ёлка"}, {"go ", "Ёлка "}]` (each written as {left, right}; different case, a leading space, a trailing space, "ё" against "е")
- **THEN** the response is 201 with all four pairs exactly as sent, and the part has exactly one item

#### Scenario: item-matching/R2-S8 A value with its own error is not compared, the other side of its pair still is
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `matching` with the pairs: (a) `[{"a", "x"}, {"", "y"}, {"", "z"}]`; (b) two pairs whose lefts are the same 101 English letters ("a") and whose rights are "x" and "y"; (c) `[{"go", "a"}, {"go", ""}]` (each written as {left, right})
- **THEN** all responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.pairs[1].left", code: "REQUIRED"}, {field: "payload.pairs[2].left", code: "REQUIRED"}]` for (a), `[{field: "payload.pairs[0].left", code: "TOO_LONG"}, {field: "payload.pairs[1].left", code: "TOO_LONG"}]` for (b) (no `INVALID_FORMAT`), and `[{field: "payload.pairs[1].left", code: "INVALID_FORMAT"}, {field: "payload.pairs[1].right", code: "REQUIRED"}]` for (c), and the part has no item

#### Scenario: item-matching/R2-S9 A value of the wrong JSON type or an unknown property is rejected
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `matching` with the payloads: `{"pairs": "text"}`, `{"pairs": {}}`, `{"pairs": ["text"]}`, `{"pairs": [{"left": 5, "right": "b"}]}`, `{"pairs": [{"left": "a", "right": ["Привет"]}]}`, and with a valid payload plus (a) `"caption": "Intro"` in the payload, (b) `"id": "p-7731"` in the first pair
- **THEN** all responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload.pairs", code: "INVALID_TYPE"}]` for the first two, `[{field: "payload.pairs[0]", code: "INVALID_TYPE"}]`, `[{field: "payload.pairs[0].left", code: "INVALID_TYPE"}]`, `[{field: "payload.pairs[0].right", code: "INVALID_TYPE"}]`, and `[{field: "payload", code: "UNKNOWN_FIELD"}]` for (a) and (b) (the name is not echoed), no body contains "Привет", and the part has no item

#### Scenario: item-matching/R2-S10 The pair count is checked first, the pair rules after, and all pair errors come together
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `matching` with: (a) 26 pairs `{"w1", "t1"}` to `{"w26", "t26"}` where the first pair's left is ""; (b) the single pair `{"left": "", "right": "b"}`; (c) the pairs `[{"go", "a"}, {"go", " "}, null]` (each written as {left, right})
- **THEN** (a) is 400 with `errors` exactly `[{field: "payload.pairs", code: "TOO_LONG"}]`, (b) is 400 with `errors` exactly `[{field: "payload.pairs", code: "TOO_SHORT"}]`, and (c) is 400 with `errors` exactly `[{field: "payload.pairs[1].left", code: "INVALID_FORMAT"}, {field: "payload.pairs[1].right", code: "REQUIRED"}, {field: "payload.pairs[2]", code: "REQUIRED"}]` (sorted by field, indexes as numbers), and the part has no item

#### Scenario: item-matching/R2-S11 A NUL and a lone surrogate in a value are rejected as `payload`
- **GIVEN** a logged-in teacher A with a part
- **WHEN** teacher A adds items of the type `matching` with the pairs `[{"left": "a\u0000b", "right": "x"}, {"left": "c", "right": "y"}]` and `[{"left": "a", "right": "x"}, {"left": "b", "right": "y\ud800z"}]` (JSON escapes: a NUL and a lone high surrogate are characters of the string)
- **THEN** both responses are 400 with code `VALIDATION_FAILED` and `errors` exactly `[{field: "payload", code: "INVALID_FORMAT"}]` (no nested path, not 500), no body contains the rejected value, and the part has no item
