# Spec Delta

## MODIFIED Requirements

### Requirement: R16 The homework page in Russian, on phones and by keyboard

The homework page SHALL take every UI text from i18n in `en` and `ru` with correct plural forms, show titles, names and instructions as received, fit 360 and 320 CSS px with long text wrapped and nothing truncated, keep its bar above the tab bar without covering a focused control, and be usable by keyboard.

#### Scenario: web-homework/R16-S1 The page reads in Russian
- **GIVEN** the UI language is `ru`, a `new` homework without a title created on 2026-03-09 from the teacher "Анна Петрова" with one saved, one unanswered and one closed item, then the same homework `on review`, `returned` and `completed`
- **WHEN** the page is shown and the confirmation of the `new` one is opened
- **THEN** the h1 is «Задание от 9 марта 2026 г.», the headings «Вопрос 1», «Ваши ответы», «Когда вы отправите», the buttons «Сохранить», «Отправить: Анна Петрова», «Продолжить» and «Отправить», the bar «Отвечено: 1 из 2» and the states «Есть ответ», «Нет ответа», «Сейчас недоступно»
- **AND** a failed save reads «Не удалось сохранить ответ. Попробуйте ещё раз.»
- **AND** the three other statuses show their Russian status lines and states, and the teacher's texts are unchanged

#### Scenario: web-homework/R16-S2 The counts have Russian plural forms
- **GIVEN** the UI language is `ru` and homework with 1, 2, 5 and 21 unanswered items, each with as many unsaved ones
- **WHEN** the confirmation is opened
- **THEN** the unanswered line reads «Без ответа остался 1 вопрос.», «Без ответа остались 2 вопроса.», «Без ответа осталось 5 вопросов.» and «Без ответа остался 21 вопрос.»
- **AND** the unsaved line reads «1 ответ не сохранён и не будет отправлен.», «2 ответа не сохранены и не будут отправлены.», «5 ответов не сохранены и не будут отправлены.» and «21 ответ не сохранён и не будет отправлен.»

#### Scenario: web-homework/R16-S3 Long text fits a phone screen
- **GIVEN** a homework whose title, teacher name and course title are 200 characters without spaces, with a long instruction
- **WHEN** the page and then the confirmation are shown 360 and 320 CSS px wide in English and Russian
- **THEN** every text wraps and nothing is clipped or truncated, the panel is under the text behind its disclosure, the dialog's buttons are stacked, and neither the page nor the dialog scrolls sideways

#### Scenario: web-homework/R16-S4 The bar stays above the tab bar and never hides focus
- **GIVEN** a `new` homework longer than the window at 360 CSS px, with no live lesson running
- **WHEN** the student scrolls, and moves through every control with Tab and Shift+Tab
- **THEN** while the questions continue below the window, the bar is in view directly above the tab bar with the counts on their own line and a full-width "Send to" button
- **AND** no focused control, whether a field, a button or a link, is covered by the bar or the tab bar

#### Scenario: web-homework/R16-S5 A homework is done and sent by keyboard
- **GIVEN** a `new` homework with a gap-fill item at 360 CSS px
- **WHEN** the student, by keyboard only, types an answer, saves it, opens and closes the "Your answers" disclosure, follows its link, and sends the homework through the confirmation
- **THEN** every step works, each control has a visible focus outline, the disclosure's `aria-expanded` follows, Tab stays inside the open dialog, and after the send the status line has focus

#### Scenario: web-homework/R16-S6 The tab order follows the page
- **GIVEN** a `new` homework with two items, at a wide and at a narrow window
- **WHEN** the student tabs from the h1
- **THEN** focus goes through the items in order, then "Send to", then the panel: its links when wide, its disclosure button when narrow
