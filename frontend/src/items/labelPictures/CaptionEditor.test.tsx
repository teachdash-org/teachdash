import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { expect, test, vi } from 'vitest'
import {
  addAnswer,
  altInput,
  answerInput,
  answerValues,
  bundle,
  discard,
  captionInput,
  copy,
  describedText,
  footer,
  group,
  inRow,
  labelInput,
  modeGroup,
  openStored,
  patchBody,
  picture,
  radio,
  row,
  save,
  setUpEditorTests,
  statuses,
  type,
  upload,
  writes,
} from './editorTestSupport'

// The captions and further answers of a picture labels item in the Editor
// (web-item-label-pictures R8). The images are not resized in jsdom.
vi.mock('../../media/prepareImage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../media/prepareImage')>()),
  prepareImage: async (file: File) => file,
}))

setUpEditorTests()

const two = 'What did she do?\nLook at the picture.'
const groupHint = () =>
  document.getElementById(group().getAttribute('aria-describedby')!)!
    .textContent
const textboxes = (number: number) =>
  within(row(number))
    .getAllByRole('textbox')
    .map((input) => (input as HTMLInputElement).labels![0].textContent)
const inOrder = (elements: Element[]) =>
  elements
    .slice(1)
    .every(
      (element, at) =>
        elements[at].compareDocumentPosition(element) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    )

test.each(['en', 'ru'])(
  '[web-item-label-pictures/R8-S1] The caption and the further answers of a row, in each mode, %s course',
  async (course) => {
    await openStored(
      {
        mode: 'type',
        pictures: [
          picture('A', {
            caption: two,
            otherAnswers: ['sprinted', 'jogged'],
          }),
          picture('B'),
        ],
      },
      { course },
    )
    expect(groupHint()).toBe(copy().hintType)
    const caption = captionInput(1)
    expect(caption.tagName).toBe('TEXTAREA')
    expect(caption.rows).toBe(2)
    expect(caption.value).toBe(two)
    await waitFor(() => expect(captionInput(1).lang).toBe(course))
    expect(describedText(caption)).toBe(copy().captionHint)
    expect(captionInput(2).value).toBe('')
    expect(captionInput(2).lang).toBe(course)
    const answers = [answerInput(1, 1), answerInput(1, 2)]
    expect(answers.map((input) => input.value)).toEqual(['sprinted', 'jogged'])
    expect(answers.map((input) => input.lang)).toEqual([course, course])
    expect(answerValues(2)).toEqual([])
    const counter = (count: number) =>
      i18next.t('items.labelPictures.answers.counter', { count, max: 4 })
    expect(row(1).textContent).toContain(counter(2))
    expect(row(2).textContent).not.toContain('accepted answers:')
    expect(addAnswer(2).textContent).toBe(copy().answers.add)
    const removeName = (answer: string) =>
      `${copy().answers.remove}: ${answer}, picture 1`
    expect(
      inOrder([
        labelInput(1),
        answers[0],
        inRow(1, removeName('sprinted')),
        answers[1],
        inRow(1, removeName('jogged')),
        addAnswer(1),
        within(row(1)).getByText(counter(2)),
        captionInput(1),
        altInput(1),
        inRow(1, copy().replace),
      ]),
    ).toBe(true)
    expect(
      inOrder([
        labelInput(2),
        addAnswer(2),
        captionInput(2),
        altInput(2),
        inRow(2, copy().replace),
      ]),
    ).toBe(true)

    for (const mode of ['pick', 'drag'] as const) {
      cleanup()
      await openStored(
        {
          mode,
          pictures: [picture('A', { caption: two }), picture('B')],
        },
        { course },
      )
      expect(groupHint()).toBe(copy().hint)
      await waitFor(() => expect(captionInput(1).lang).toBe(course))
      expect(captionInput(1).value).toBe(two)
      for (const number of [1, 2]) {
        expect(textboxes(number)).toEqual([
          copy().pictureLabel,
          copy().caption,
          copy().alt,
        ])
        expect(
          within(row(number)).queryByRole('button', {
            name: /accepted answer/,
          }),
        ).toBeNull()
        expect(row(number).textContent).not.toContain('accepted answers:')
      }
    }
  },
)

test('[web-item-label-pictures/R8-S2] Captions and further answers stay with their pictures through other edits', async () => {
  const first = picture('A', { caption: two, otherAnswers: ['sprinted'] })
  const second = picture('B', { caption: 'Where is the bus?' })
  const third = picture('C')
  await openStored({ mode: 'type', pictures: [first, second, third] })
  expect(footer()).toContain(bundle().items.editor.note.saved)
  expect(writes()).toEqual([])

  type(labelInput(3), 'C changed')
  fireEvent.click(
    inRow(
      1,
      `${bundle().items.move.down}: ${i18next.t('items.labelPictures.rowName', { number: 1 })}`,
    ),
  )
  fireEvent.click(inRow(2, copy().replace))
  await upload(2, 'F9')
  await save()

  await waitFor(() => expect(writes()).toHaveLength(1))
  expect(patchBody()).toStrictEqual({
    mode: 'type',
    pictures: [
      second,
      { ...first, mediaId: 'F9' },
      { ...third, label: 'C changed' },
    ],
  })
})

test('[web-item-label-pictures/R8-S3] The payload sends captions and answers as typed and omits empty ones', async () => {
  await openStored({
    mode: 'type',
    pictures: [
      picture('A'),
      picture('B'),
      picture('C', { caption: 'Stored caption' }),
      picture('D', { otherAnswers: ['one'] }),
    ],
  })
  const typed = '  Who <b>runs</b>? $x^2$  \nSecond line'
  type(captionInput(1), typed)
  fireEvent.click(addAnswer(1))
  type(answerInput(1, 1), '  Sprinted  ')
  type(captionInput(2), '   ')
  type(captionInput(3), '')
  fireEvent.click(inRow(4, `${copy().answers.remove}: one, picture 4`))
  await save()

  await waitFor(() => expect(writes()).toHaveLength(1))
  expect(patchBody()).toStrictEqual({
    mode: 'type',
    pictures: [
      { ...picture('A'), caption: typed, otherAnswers: ['  Sprinted  '] },
      picture('B'),
      picture('C'),
      picture('D'),
    ],
  })
  expect(captionInput(1).value).toBe(typed)
  expect(captionInput(2).value).toBe('   ')
  expect(answerInput(1, 1).value).toBe('  Sprinted  ')

  cleanup()
  await openStored({
    mode: 'type',
    pictures: [picture('A', { otherAnswers: [] }), picture('B')],
  })
  expect(footer()).toContain(bundle().items.editor.note.saved)
  type(labelInput(2), 'B changed')
  await save()
  await waitFor(() => expect(writes()).toHaveLength(2))
  expect(patchBody().pictures[0]).toStrictEqual(picture('A'))
})

test.each(['discard', 'load'])(
  '[web-item-label-pictures/R8-S12] Discard and "Load saved version" set captions and further answers back, by %s',
  async (run) => {
    const stored = {
      mode: 'type' as const,
      pictures: [
        picture('A', { caption: 'Mine', otherAnswers: ['one', 'two'] }),
        picture('B', { caption: 'Second' }),
      ],
    }
    const theirs = {
      mode: 'type' as const,
      pictures: [
        picture('A', { caption: 'Theirs', otherAnswers: ['three'] }),
        picture('B', { otherAnswers: ['four'] }),
      ],
    }
    await openStored(stored, run === 'load' ? { theirs } : {})
    type(captionInput(1), 'Changed')
    fireEvent.click(addAnswer(2))
    type(answerInput(2, 1), 'added')
    fireEvent.click(inRow(1, `${copy().answers.remove}: one, picture 1`))

    if (run === 'discard') {
      await discard()
    } else {
      await save()
      const load = await screen.findByRole('button', {
        name: bundle().items.editor.conflict.load,
      })
      // a press is ignored while the list, asked for after the conflict, has not answered
      const confirm = await waitFor(() => {
        fireEvent.click(load)
        return screen.getByRole('button', {
          name: bundle().items.discard.confirm,
        })
      })
      fireEvent.click(confirm)
    }

    const server = run === 'load' ? theirs : stored
    await waitFor(() =>
      expect(captionInput(1).value).toBe(server.pictures[0].caption),
    )
    expect(captionInput(2).value).toBe(server.pictures[1].caption ?? '')
    expect(answerValues(1)).toEqual(server.pictures[0].otherAnswers)
    expect(answerValues(2)).toEqual(server.pictures[1].otherAnswers ?? [])
    expect(footer()).toContain(bundle().items.editor.note.saved)
  },
)

test('[web-item-label-pictures/R9-S1] The new strings in Russian', async () => {
  await openStored(
    {
      mode: 'type',
      pictures: [
        picture('A', { caption: 'A runner', otherAnswers: ['sprinted'] }),
        picture('B'),
        // a third picture: with two, "Remove picture" is disabled (R1-S11)
        picture('C'),
      ],
    },
    { ui: 'ru', course: 'en' },
  )
  // the no-break spaces of the group hint and of the server errors, against literals
  expect(copy().hintType).toBe('Добавьте от 2 до 12\u00a0картинок.')
  expect(copy().errors.caption.TOO_LONG).toBe(
    'Текст под картинкой длиннее {{max}}\u00a0символов. Сократите его.',
  )
  expect(copy().errors.answer.TOO_LONG).toBe(
    'Ответ длиннее {{max}}\u00a0символов. Сократите его.',
  )
  expect(copy().errors.answers.tooMany).toBe(
    'Других допустимых ответов может быть не больше\u00a0{{max}}.',
  )
  expect(captionInput(1).labels![0].textContent).toBe(
    'Текст под картинкой (необязательно)',
  )
  expect(describedText(captionInput(1))).toBe(
    'Ученики видят его под картинкой.',
  )
  const add = inRow(2, 'Добавить допустимый ответ: картинка 2')
  expect(add.textContent).toBe('Добавить допустимый ответ')
  fireEvent.click(add)
  expect(row(2).textContent).toContain('Другие допустимые ответы: 1 из\u00a04')
  const answer = within(row(2)).getByRole('textbox', {
    name: 'Другой допустимый ответ 1',
  }) as HTMLInputElement
  expect(answer.lang).toBe('en')
  expect(answerInput(1, 1).lang).toBe('en')
  expect(captionInput(1).lang).toBe('en')
  // the remove button's name starts with its visible text, and its tooltip is that text alone
  expect(
    inRow(2, 'Удалить ответ: Другой допустимый ответ 1, картинка 2'),
  ).toBeTruthy()
  expect(row(2).textContent).toContain('Удалить ответ')
  // the unit tests read a plain space after a one-letter word; the shipped U+00A0 is checked on
  // the raw file (vite.config.ts, web-client R15-S5)
  expect(describedText(modeGroup())).toBe(
    'Другие допустимые ответы есть только в режиме ввода: в остальных режимах они удаляются.',
  )

  await save()
  expect(writes()).toEqual([])
  expect(describedText(answer)).toBe('Введите ответ или удалите строку.')

  fireEvent.click(radio('pick'))
  expect(statuses()).toEqual([
    'Другие допустимые ответы убраны: они есть только в режиме ввода. Вернитесь к нему, чтобы восстановить их.',
  ])
  fireEvent.click(radio('type'))
  fireEvent.click(inRow(1, 'Удалить картинку 1'))
  expect(describedText(screen.getByRole('dialog'))).toBe(
    'Картинка 1 и все её тексты удаляются из редактора. Задание изменится, когда вы сохраните.',
  )
})

// The text of the dialog "Remove picture n?", which is then closed.
function removeText(number: number) {
  fireEvent.click(
    inRow(number, i18next.t('items.labelPictures.removeFor', { number })),
  )
  const dialog = screen.getByRole('dialog')
  const text = describedText(dialog)
  fireEvent.click(
    within(dialog).getByRole('button', { name: copy().removeDialog.cancel }),
  )
  return text
}
const removal = (key: 'body' | 'bodyTexts', number: number) =>
  i18next.t(`items.labelPictures.removeDialog.${key}`, { number })

test.each(['en', 'ru'])(
  '[web-item-label-pictures/R8-S11] "Remove picture" says when more texts go with it, UI language %s',
  async (ui) => {
    await openStored(
      {
        mode: 'type',
        pictures: [
          picture('A', { caption: 'Where is the bus?' }),
          picture('B', { otherAnswers: ['sprinted'] }),
          picture('C'),
        ],
      },
      { ui },
    )
    expect(removeText(1)).toBe(removal('bodyTexts', 1))
    expect(removeText(2)).toBe(removal('bodyTexts', 2))
    expect(removeText(3)).toBe(removal('body', 3))

    type(captionInput(3), '   ')
    fireEvent.click(addAnswer(3))
    type(answerInput(3, 1), '  ')
    expect(removeText(3)).toBe(removal('body', 3))

    fireEvent.click(radio('pick'))
    expect(removeText(2)).toBe(removal('bodyTexts', 2))
    expect(removeText(3)).toBe(removal('body', 3))
  },
)
