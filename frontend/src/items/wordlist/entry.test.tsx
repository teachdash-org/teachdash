import i18next from 'i18next'
import { afterEach, expect, test } from 'vitest'
import '../../i18n'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { catalogueRow, CATALOGUE } from '../catalogue'
import { ITEM_TYPES, entryFor } from '../registry'
import { wordlistEntry } from './entry'

afterEach(async () => {
  await i18next.changeLanguage('en')
})

test.each([
  {
    ui: 'en',
    texts: en,
    names: [
      'Vocab',
      'Word list',
      'Words with translations the student can add to the dictionary.',
    ],
  },
  {
    ui: 'ru',
    texts: ru,
    names: [
      'Лексика',
      'Список слов',
      'Слова с переводом, которые ученик может добавить в словарь.',
    ],
  },
])(
  '[web-item-wordlist/R1-S1] The registry entry and the catalogue row of the type, UI language $ui',
  async ({ ui, texts, names }) => {
    // given the application's registry
    await i18next.changeLanguage(ui)

    // when the entry of the code wordlist is read
    const entry = entryFor('wordlist')!

    // then it is the twentieth and last entry, with the catalogue's names and icon
    expect(entry).toBe(wordlistEntry)
    expect(ITEM_TYPES).toHaveLength(20)
    expect(ITEM_TYPES.at(-1)).toBe(wordlistEntry)
    expect(entry.names).toEqual({
      short: 'items.types.wordlist.short',
      full: 'items.types.wordlist.full',
      description: 'items.types.wordlist.description',
    })
    expect(
      [entry.names.short, entry.names.full, entry.names.description].map(
        (key) => i18next.t(key),
      ),
    ).toEqual(names)
    expect(Object.values(texts.items.types.wordlist)).toEqual(names)
    expect(entry.icon).toBe('book')
    expect(catalogueRow('wordlist')?.group).toBe('material')
    const codes = CATALOGUE.map((row) => row.code)
    expect(codes.indexOf('wordlist')).toBe(codes.indexOf('embed') + 1)

    // and no payload to create with, a new empty draft on each call, not answerable
    expect(entry.initialPayload('en')).toBeNull()
    const draft = { translationLanguage: '', words: [EMPTY] }
    expect(entry.draftPayload?.('en')).toEqual(draft)
    expect(entry.draftPayload?.('en')).not.toBe(entry.draftPayload?.('en'))
    expect(entry.answerBody).toBeUndefined()
    expect(entry.AnswerResult).toBeUndefined()

    // and the outline text is the first row
    const text = (payload: unknown) => entry.outlineText(payload)
    const of = (word: string, translation: string) =>
      text({
        words: [
          { word, translation },
          { word: 'dog', translation: 'собака' },
        ],
      })
    expect(of('apple', 'яблоко')).toBe('apple - яблоко')
    expect(of('apple', '  ')).toBe('apple')
    expect(of('', 'яблоко')).toBe('яблоко')
    expect(of('', '')).toBe('')
    for (const bad of [null, {}, { words: 'x' }, { words: [null, 3] }, 7]) {
      expect(text(bad)).toBe('')
    }
  },
)

const EMPTY = { word: '', translation: '' }
