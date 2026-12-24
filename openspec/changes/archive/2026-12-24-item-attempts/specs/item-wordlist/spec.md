## MODIFIED Requirements

### Requirement: R2 A student reads a wordlist item as stored, in order, with nothing hidden
The student view of a `wordlist` item SHALL be the allowlist `{translationLanguage, words: [{word, translation}]}` in stored order, nothing hidden or shuffled, delivered as `content` in the student lesson read (student-content R3, unchanged). Corrupt data throws `IllegalStateException`, no stored value in its message.

#### Scenario: item-wordlist/R2-S1 An English lesson shows the wordlist exactly as stored
- **GIVEN** a logged-in student "Anna Smith" (native language "ru") assigned to the course "English B1" (instruction "en", target "en") of teacher A, with the lesson "Fruit" open for her holding a theory item and a `wordlist` item "Fruit words" with the payload `{"translationLanguage": "ru", "words": [{"word": "pear", "translation": "груша"}, {"word": "apple", "translation": "яблоко"}, {"word": "pear", "translation": "бергамот"}]}`
- **WHEN** Anna reads the lesson (`GET /api/student/courses/{courseId}/lessons/{lessonId}`)
- **THEN** the response is 200 with `no-store`; the `wordlist` item has exactly the properties `id`, `type`, `title`, `hint`, `maxAttempts` and `content`, with `hint` and `maxAttempts` null and `content` exactly `{"translationLanguage": "ru", "words": [...]}` holding the three rows in the stored order (not sorted, not shuffled, the repeated "pear" kept), each row with exactly `word` and `translation`

#### Scenario: item-wordlist/R2-S2 A Russian lesson shows Cyrillic words unchanged
- **GIVEN** a logged-in student "Анна Иванова" (native language "en") assigned to the course "Русский язык" (instruction "ru", target "ru") of teacher A, with a lesson open for her holding a `wordlist` item with the payload `{"translationLanguage": "en", "words": [{"word": "Ёлка", "translation": "fir tree"}, {"word": "Щётка", "translation": "brush"}]}`
- **WHEN** "Анна Иванова" reads the lesson
- **THEN** the response is 200 and the `content` equals the stored payload character by character (the "Ё" and the "щ" unchanged), readable as UTF-8, with the rows in the stored order

#### Scenario: item-wordlist/R2-S3 The view is an allowlist and the serialised keys are exactly the allowed ones
- **GIVEN** the `wordlist` type and the payloads (unit level) `{translationLanguage: "ru", words: [("apple", "яблоко"), ("pear", "груша")]}` and `{translationLanguage: "en", words: [("Ёлка", "fir tree")]}`
- **WHEN** `studentView` is called with each payload and each view is serialised to JSON with the application's JSON mapper
- **THEN** each view is an instance of the allowlist record whose record components are exactly `[translationLanguage, words]` (a field added to the payload and not to the view is not in it), its row records have exactly `[word, translation]`, the JSON objects have exactly the keys `translationLanguage` and `words` (each row exactly `word` and `translation`), and the values and the order equal the stored ones

#### Scenario: item-wordlist/R2-S4 The student view of corrupt data throws without echoing stored values
- **GIVEN** the `wordlist` type and payload records built directly (not validated, unit level): (a) a `null` payload; (b) a payload with a `null` `translationLanguage` and a row ("Secret-word-777", "Secret-tr-888"); (c) a payload with the `translationLanguage` "ru" and `null` `words`; (d) a payload with a row whose `word` is `null` and whose translation is "Secret-tr-999"
- **WHEN** `studentView` is called with each payload
- **THEN** each call throws `IllegalStateException` (not a `NullPointerException`) and returns no view, and no message contains a stored value, such as "777", "888" or "999"
