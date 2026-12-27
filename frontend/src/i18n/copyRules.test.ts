import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { leaves } from './bundleTools'
import en from './en.json'
import ru from './ru.json'

const NBSP = ' '
const CYRILLIC_ALLOW = new Set([
  'app.name',
  'uiLanguage.name.en',
  // The name of the file format.
  'imports.list.pdf',
])
const DENY = [/учетн/iu, /пожалуйста/iu, /преподавател/iu]
// `\b` is ASCII-only, so the whole word is found with Unicode lookarounds.
const WHOLE_WORD_YESHCHO = /(?<!\p{L})еще(?!\p{L})/iu

function problemsOf(bundle: Array<[string, string]>) {
  const problems: string[] = []
  for (const [key, text] of bundle) {
    if (text.includes('...')) problems.push(`${key}: three dots`)
    for (const rule of DENY) {
      if (rule.test(text)) problems.push(`${key}: deny-listed ${rule.source}`)
    }
    if (WHOLE_WORD_YESHCHO.test(text)) problems.push(`${key}: whole word еще`)
    if (!CYRILLIC_ALLOW.has(key) && !/\p{Script=Cyrillic}/u.test(text)) {
      problems.push(`${key}: no Cyrillic letter`)
    }
  }
  return problems
}

// A one-letter Cyrillic word followed by a plain space could end a line.
const ONE_LETTER = /(?<![\p{L}\p{N}_-])\p{Script=Cyrillic} /u
// Input the teacher types with plain spaces: the one text the rule leaves alone.
const TYPED_EXAMPLE = {
  key: 'items.reorder.mode.hint.letters',
  text: '«ст о л»',
}

function oneLetterProblems(bundle: Array<[string, string]>) {
  return bundle
    .filter(([key, text]) =>
      ONE_LETTER.test(
        key === TYPED_EXAMPLE.key ? text.replace(TYPED_EXAMPLE.text, '') : text,
      ),
    )
    .map(([key]) => key)
}

// The file as it ships: the Vitest transform in vite.config.ts changes the import.
const rawRuLeaves = leaves(
  JSON.parse(readFileSync(`${import.meta.dirname}/ru.json`, 'utf8')),
)

const ruLeaves = leaves(ru)
const enLeaves = leaves(en)
const ruValue = (key: string) => ruLeaves.find(([k]) => k === key)?.[1]

test('[web-client/R15-S5] The Russian copy follows the typographic rules', () => {
  // no three dots, no deny-listed form, Cyrillic everywhere but the allow-list
  expect(problemsOf(ruLeaves)).toEqual([])
  // no three dots in en either
  expect(enLeaves.filter(([, text]) => text.includes('...'))).toEqual([])

  // a number and its unit are joined by U+00A0, asserted by character code
  const unit = /(\d+)(.)(символов|байт|дней)/u
  const withUnit = ruLeaves.filter(([, text]) => unit.test(text))
  expect(withUnit.map(([key]) => key).sort()).toEqual([
    'issuedLink.note',
    'items.answering.hintHelp',
    'items.answering.tooLong',
    'items.editor.titleErrors.TOO_LONG',
    'items.numeric.unitErrors.tooLong',
    'items.theory.errors.TOO_LONG',
    'lessonResults.review.tooLong',
    'mailedLink.text',
    'password.tooLong',
    'password.tooShort',
    'vocabulary.import.reasons.longDefinition',
    'vocabulary.import.reasons.longTerm',
    'vocabulary.import.reasons.longTranslation',
    'vocabulary.import.reasons.longWord',
  ])
  for (const [key, text] of withUnit) {
    expect(text.match(unit)![2].charCodeAt(0), key).toBe(0xa0)
  }
  expect(ruValue('password.tooShort')).toContain(`8${NBSP}символов`)
  expect(ruValue('password.tooLong')).toContain(`72${NBSP}байт`)
  expect(ruValue('issuedLink.note')).toContain(`7${NBSP}дней`)

  // the same text in both languages where it is a name
  expect(ruValue('app.name')).toBe(en.app.name)
  expect(ru.uiLanguage.name.en).toBe(en.uiLanguage.name.en)
  expect(ru.uiLanguage.name.ru).toBe(en.uiLanguage.name.ru)

  // admin row buttons stay short enough to wrap, not truncate
  for (const [key, text] of ruLeaves.filter(([k]) =>
    k.startsWith('adminTeachers.actions.'),
  )) {
    expect(text.length, key).toBeLessThanOrEqual(24)
  }

  // no one-letter word is followed by a plain space, apart from the typed example
  expect(oneLetterProblems(rawRuLeaves)).toEqual([])
  const rawValue = (key: string) => rawRuLeaves.find(([k]) => k === key)?.[1]
  expect(rawValue(TYPED_EXAMPLE.key)).toContain(TYPED_EXAMPLE.text)
  // the shipped file holds U+00A0 where the other unit tests read a space
  expect(rawValue('login.linkHint')).toMatch(/\p{Script=Cyrillic}\u00a0/u)
  expect(rawValue('login.linkHint')).not.toBe(ruValue('login.linkHint'))
  expect(rawValue('login.linkHint')?.replaceAll(NBSP, ' ')).toBe(
    ruValue('login.linkHint')?.replaceAll(NBSP, ' '),
  )
})

test('[web-client/R15-S5] The one-letter word check on a synthetic bundle', () => {
  expect(
    oneLetterProblems([
      ['start', 'В списке'],
      ['middle', 'список и поиск'],
      ['quoted', '«в ряд»'],
      ['pair', `и${NBSP}в доме`],
      ['elsewhere', `${TYPED_EXAMPLE.text}`],
      [TYPED_EXAMPLE.key, `и дом: ${TYPED_EXAMPLE.text}`],
    ]),
  ).toEqual([
    'start',
    'middle',
    'quoted',
    'pair',
    'elsewhere',
    TYPED_EXAMPLE.key,
  ])
  expect(
    oneLetterProblems([
      ['joined', `в${NBSP}списке и${NBSP}в${NBSP}поиске`],
      ['longer', 'во дворе'],
      ['hyphen', 'по-о дороге'],
      ['latin', 'a b'],
      [TYPED_EXAMPLE.key, `даёт: ${TYPED_EXAMPLE.text} и${NBSP}всё`],
    ]),
  ).toEqual([])
})

test('[web-client/R15-S5] The whole-word check on a synthetic bundle', () => {
  const failing = problemsOf([
    ['a', 'Еще раз'],
    ['b', 'Учетная запись'],
  ])
  expect(failing.some((p) => p.startsWith('a:'))).toBe(true)
  expect(failing.some((p) => p.startsWith('b:'))).toBe(true)
  expect(
    problemsOf([
      ['c', 'ещё'],
      ['d', 'вещество'],
    ]),
  ).toEqual([])
  expect(problemsOf([['f', 'Latin only']])).toEqual(['f: no Cyrillic letter'])
})

test('[web-item-free-text/R5-S11] The free-text error counter joins a number and its noun by U+00A0 in every plural form', () => {
  // the Russian plural forms of the counter without a maximum, each with the no-break space
  const forms = ruLeaves.filter(([key]) =>
    key.startsWith('items.freeText.counter.shortNoMax_'),
  )
  expect(forms.map(([key]) => key.split('_')[1]).sort()).toEqual([
    'few',
    'many',
    'one',
    'other',
  ])
  for (const [key, text] of forms) {
    expect(text, key).toMatch(/^\{\{count, number\}\}\u00a0символ(а|ов)?, /u)
  }
  // the English forms too
  const english = enLeaves.filter(([key]) =>
    key.startsWith('items.freeText.counter.shortNoMax_'),
  )
  expect(english.map(([key]) => key.split('_')[1]).sort()).toEqual([
    'one',
    'other',
  ])
  for (const [key, text] of english) {
    expect(text, key).toMatch(/^\{\{count, number\}\}\u00a0characters?, /u)
  }
})
