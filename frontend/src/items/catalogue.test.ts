import i18next from 'i18next'
import { expect, test } from 'vitest'
import '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { icons } from '../ui/icons'
import { CATALOGUE, CATALOGUE_GROUPS, catalogueRow } from './catalogue'

// The catalogue of the 20 item types (web-content-items R12): codes, groups, strings, icons.

const CODES = [
  'theory',
  'image',
  'audio',
  'video',
  'link',
  'embed',
  'wordlist',
  'gap-fill',
  'dropdown',
  'gap-fill-word-box',
  'test',
  'true-false',
  'numeric',
  'free-text',
  'matching',
  'reorder',
  'sort',
  'label-pictures',
  'voice-recording',
  'photo-answer',
]

// Full / short / description of each code, copied by hand from R12-S3 and R12-S4.
const TEXTS = {
  en: {
    theory: ['Theory', 'Theory', 'Explanation or text to read.'],
    image: ['Image', 'Image', 'A picture with a caption.'],
    audio: [
      'Audio',
      'Audio',
      'A recording to listen to, with an optional script.',
    ],
    video: ['Video', 'Video', 'A YouTube video.'],
    link: ['Link', 'Link', 'A link to a page on another site.'],
    embed: [
      'Embed',
      'Embed',
      'A Wordwall game or a LearningApps app inside the lesson.',
    ],
    wordlist: [
      'Word list',
      'Vocab',
      'Words with translations the student can add to the dictionary.',
    ],
    'gap-fill': ['Gap fill', 'Gaps', 'The student types the missing words.'],
    dropdown: [
      'List choice',
      'List',
      'The student picks the word for each gap from a list.',
    ],
    'gap-fill-word-box': [
      'Gap fill with a word box',
      'Words',
      'The student fills the gaps from a box of words.',
    ],
    test: [
      'Multiple choice',
      'Test',
      'Questions with one or more right options.',
    ],
    'true-false': [
      'True or false',
      'T / F',
      'Statements the student marks true or false.',
    ],
    numeric: [
      'Number answer',
      'Value',
      'A question with a number as the answer.',
    ],
    'free-text': [
      'Written answer',
      'Text',
      'The student writes an answer, the teacher reads it.',
    ],
    matching: [
      'Matching',
      'Match',
      'The student matches left and right items.',
    ],
    reorder: [
      'Ordering',
      'Order',
      'The student puts words, sentences or letters in order.',
    ],
    sort: [
      'Sorting into columns',
      'Sort',
      'The student sorts words into columns.',
    ],
    'label-pictures': [
      'Picture labels',
      'Labels',
      'The student gives each picture its label.',
    ],
    'voice-recording': [
      'Voice recording',
      'Voice',
      'The student records the answer by voice.',
    ],
    'photo-answer': [
      'Photo answer',
      'Photo',
      'The student sends photos of written work.',
    ],
  },
  ru: {
    theory: ['Теория', 'Теория', 'Объяснение или текст для чтения.'],
    image: ['Изображение', 'Картинка', 'Картинка с подписью.'],
    audio: [
      'Аудио',
      'Аудио',
      'Запись для прослушивания, при желании с текстом.',
    ],
    video: ['Видео', 'Видео', 'Видео с YouTube.'],
    link: ['Ссылка', 'Ссылка', 'Ссылка на страницу другого сайта.'],
    embed: [
      'Вставка',
      'Вставка',
      'Игра Wordwall или приложение LearningApps внутри урока.',
    ],
    wordlist: [
      'Список слов',
      'Лексика',
      'Слова с переводом, которые ученик может добавить в словарь.',
    ],
    'gap-fill': ['Пропуски', 'Пропуски', 'Ученик вписывает пропущенные слова.'],
    dropdown: [
      'Выбор из списка',
      'Выбор',
      'Ученик выбирает слово для каждого пропуска из списка.',
    ],
    'gap-fill-word-box': [
      'Пропуски со списком слов',
      'Слова',
      'Ученик заполняет пропуски словами из набора.',
    ],
    test: [
      'Тест с вариантами',
      'Тест',
      'Вопросы с одним или несколькими верными вариантами.',
    ],
    'true-false': [
      'Верно или неверно',
      'Верно?',
      'Утверждения, которые ученик отмечает верными или неверными.',
    ],
    numeric: ['Числовой ответ', 'Число', 'Вопрос, ответ на который число.'],
    'free-text': [
      'Письменный ответ',
      'Текст',
      'Ученик пишет ответ, учитель читает его.',
    ],
    matching: [
      'Соответствие',
      'Пары',
      'Ученик соотносит элементы левой и правой колонок.',
    ],
    reorder: [
      'Расстановка по порядку',
      'Порядок',
      'Ученик расставляет слова, предложения или буквы по порядку.',
    ],
    sort: [
      'Сортировка по столбцам',
      'Группы',
      'Ученик раскладывает слова по столбцам.',
    ],
    'label-pictures': [
      'Подписи к картинкам',
      'Подписи',
      'Ученик подписывает каждую картинку.',
    ],
    'voice-recording': [
      'Запись голоса',
      'Голос',
      'Ученик записывает ответ голосом.',
    ],
    'photo-answer': [
      'Ответ фотографией',
      'Фото',
      'Ученик присылает фотографии письменной работы.',
    ],
  },
} as const

const camel = (code: string) =>
  code.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())

test('[web-content-items/R12-S1] The catalogue lists the 19 codes in order with their groups', () => {
  // given the catalogue, when its codes are read in order
  // then they are the 20 codes of the picker's order, each in its group
  expect(CATALOGUE.map((row) => row.code)).toEqual(CODES)
  expect(CATALOGUE.map((row) => `${row.group}:${row.code}`)).toEqual([
    ...['theory', 'image', 'audio', 'video', 'link', 'embed', 'wordlist'].map(
      (code) => `material:${code}`,
    ),
    ...['gap-fill', 'dropdown', 'gap-fill-word-box'].map(
      (code) => `gaps:${code}`,
    ),
    ...['test', 'true-false', 'numeric', 'free-text'].map(
      (code) => `questions:${code}`,
    ),
    ...['matching', 'reorder', 'sort', 'label-pictures'].map(
      (code) => `orderMatch:${code}`,
    ),
    ...['voice-recording', 'photo-answer'].map((code) => `recorded:${code}`),
  ])

  // and the five groups are in that order, each with a label key in en and ru
  expect(CATALOGUE_GROUPS.map((group) => group.id)).toEqual([
    'material',
    'gaps',
    'questions',
    'orderMatch',
    'recorded',
  ])
  for (const group of CATALOGUE_GROUPS) {
    expect(group.label).toBe(`items.groups.${group.id}`)
    expect(i18next.exists(group.label, { lng: 'en' })).toBe(true)
    expect(i18next.exists(group.label, { lng: 'ru' })).toBe(true)
  }
  // and no code appears twice, and the lookup finds each
  expect(new Set(CODES).size).toBe(CODES.length)
  for (const code of CODES) expect(catalogueRow(code)?.code).toBe(code)
  expect(catalogueRow('unregistered-type')).toBeUndefined()
})

test('[web-content-items/R12-S2] Every code has all its parts in both languages and the keys exist', () => {
  for (const row of CATALOGUE) {
    // given a code, when it is read in each language
    // then its three keys exist in en.json and ru.json with a non-empty text
    for (const [lang, bundle] of [
      ['en', en],
      ['ru', ru],
    ] as const) {
      for (const key of Object.values(row.names)) {
        const text = i18next.t(key, { lng: lang })
        expect(i18next.exists(key, { lng: lang }), `${lang} ${key}`).toBe(true)
        expect(text.trim(), `${lang} ${key}`).not.toBe('')
        expect(bundle.items.types).toHaveProperty(key.split('.')[2])
        // the leaf is in this language's own bundle, not reached through the en fallback
        const leaf = (
          bundle.items.types as Record<string, Record<string, string>>
        )[key.split('.')[2]][key.split('.')[3]]
        expect(leaf?.trim(), `${lang} bundle ${key}`).toBeTruthy()
      }
      // and every description ends in a full stop
      expect(i18next.t(row.names.description, { lng: lang })).toMatch(/\.$/)
    }
    // and the group's label key exists in both, and the icon exists in the icon set
    const group = CATALOGUE_GROUPS.find((entry) => entry.id === row.group)
    expect(group).toBeDefined()
    expect(row.icon in icons).toBe(true)
    // and the keys are items.types.<code in camelCase>.* (Theory and Gap fill included)
    expect(row.names).toEqual({
      short: `items.types.${camel(row.code)}.short`,
      full: `items.types.${camel(row.code)}.full`,
      description: `items.types.${camel(row.code)}.description`,
    })
  }
  // and the 20 icons are 20 different icons
  expect(new Set(CATALOGUE.map((row) => row.icon)).size).toBe(20)
  // and the group keys are the five of the spec
  expect(Object.keys(en.items.groups)).toEqual([
    'material',
    'gaps',
    'questions',
    'orderMatch',
    'recorded',
  ])
  expect(Object.keys(ru.items.groups)).toEqual(Object.keys(en.items.groups))
})

test.each(['en', 'ru'] as const)(
  '[web-content-items/R12-S3] The names are those of the table, UI language %s',
  (lang) => {
    // given the UI language, when the full and short names of the catalogue are read
    // then they are the names of the table, with "Value" and «Картинка» as the two short ones
    const names = CATALOGUE.map((row) => [
      row.code,
      i18next.t(row.names.full, { lng: lang }),
      i18next.t(row.names.short, { lng: lang }),
    ])
    expect(names).toEqual(
      CODES.map((code) => [
        code,
        TEXTS[lang][code as keyof (typeof TEXTS)[typeof lang]][0],
        TEXTS[lang][code as keyof (typeof TEXTS)[typeof lang]][1],
      ]),
    )
    expect(i18next.t('items.types.numeric.short', { lng: 'en' })).toBe('Value')
    expect(i18next.t('items.types.image.short', { lng: 'ru' })).toBe('Картинка')
    // and a full name is never shortened
    expect(i18next.t('items.types.numeric.full', { lng: 'en' })).toBe(
      'Number answer',
    )
    expect(i18next.t('items.types.image.full', { lng: 'ru' })).toBe(
      'Изображение',
    )
  },
)

test.each(['en', 'ru'] as const)(
  '[web-content-items/R12-S4] The descriptions are one sentence each, with a final full stop, UI language %s',
  (lang) => {
    // given the UI language, when the descriptions of the catalogue are read
    for (const row of CATALOGUE) {
      const text = i18next.t(row.names.description, { lng: lang })
      // then each is the text of the table, one sentence ending in a full stop
      expect(text).toBe(
        TEXTS[lang][row.code as keyof (typeof TEXTS)[typeof lang]][2],
      )
      expect(text.endsWith('.')).toBe(true)
      expect(text.slice(0, -1)).not.toMatch(/[.!?]/)
    }
  },
)
