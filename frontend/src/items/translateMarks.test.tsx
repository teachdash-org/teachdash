import { cleanup, render } from '@testing-library/react'
import type { ComponentType, ReactNode } from 'react'
import { afterEach, expect, test } from 'vitest'
import '../i18n'
import { LessonItemView } from '../ui/LessonItemView'
import { TranslateMarkContext } from '../ui/translateContext'
import { audioEntry } from './audio/entry'
import { dropdownEntry } from './dropdown/entry'
import { embedEntry } from './embed/entry'
import { freeTextEntry } from './free-text/entry'
import { gapFillEntry } from './gapFill/entry'
import { imageEntry } from './image/entry'
import { labelPicturesEntry } from './labelPictures/entry'
import { linkEntry } from './link/entry'
import { matchingEntry } from './matching/entry'
import { numericEntry } from './numeric/entry'
import { photoAnswerEntry } from './photo-answer/entry'
import type { AnyItemTypeEntry } from './registry'
import { reorderEntry } from './reorder/entry'
import { sortEntry } from './sort/entry'
import { testEntry } from './test/entry'
import { theoryEntry } from './theory/entry'
import { trueFalseEntry } from './true-false/entry'
import { videoEntry } from './video/entry'
import { voiceRecordingEntry } from './voice-recording/entry'
import { wordBoxEntry } from './wordBox/entry'
import { wordlistEntry } from './wordlist/entry'

// Which elements of each item type are marked as holding one stored string, so that a selection
// in them can be offered for translation (web-translate R1, the marking half; the button and
// the request are the provider's).

afterEach(cleanup)

// What a translate provider does for the marks, without a button.
const offered = (node: ReactNode) => (
  <TranslateMarkContext value={() => null}>{node}</TranslateMarkContext>
)

const marksOf = (container: HTMLElement) =>
  Array.from(
    container.querySelectorAll('[data-translate]'),
    // the renderer ends a paragraph with a line break
    (element) => element.textContent!.replace(/\n$/, ''),
  )

type AnyComponent = ComponentType<Record<string, unknown>>

const view = (
  entry: unknown,
  content: unknown,
  props: Record<string, unknown> = {},
) => {
  const View = (entry as AnyItemTypeEntry).View as unknown as AnyComponent
  return <View content={content} lang="en" {...props} />
}

const result = (
  entry: unknown,
  content: unknown,
  answer: unknown,
  marks: unknown,
  acceptedAnswers: unknown,
) => {
  const Result = (entry as AnyItemTypeEntry)
    .AnswerResult as unknown as AnyComponent
  return (
    <Result
      content={content}
      answer={answer}
      marks={marks}
      acceptedAnswers={acceptedAnswers}
      lang="en"
    />
  )
}

const marked = (node: ReactNode) => marksOf(render(offered(node)).container)

const IMAGE = '/api/media/00000000-0000-0000-0000-000000000001'

const gaps = {
  segments: [
    { type: 'text', text: 'I like ' },
    { type: 'gap', options: ['green', 'red'] },
    { type: 'text', text: ' apples every day.' },
  ],
  wordBox: ['green', 'red'],
}
const testContent = {
  questions: [
    {
      text: 'Which is a fruit?',
      multiple: false,
      options: [{ text: 'An apple' }, { text: 'A dog' }],
    },
  ],
}
const trueFalse = {
  allowNotStated: true,
  statements: [{ text: 'Apples grow on trees.' }],
}
const numeric = {
  questions: [{ text: 'How fast is the train?', unit: 'km/h' }],
}
const reorder = (mode: string, units: string[]) => ({
  mode,
  entries: [{ units, hint: 'Start with the subject.' }],
})
const matching = { left: ['cat', 'dog'], right: ['meows', 'barks'] }
const sort = { titles: ['Animals', ''], words: ['cat', 'pear'] }
const pictures = (mode: string) => ({
  mode,
  pictures: [{ url: IMAGE }],
  labels: ['a red bus', 'a tram'],
})

test.each([
  {
    name: 'theory',
    node: view(theoryEntry, { text: 'Green apples.\n\nThey are sweet.' }),
    texts: ['Green apples.\nThey are sweet.'],
  },
  {
    name: 'free text',
    node: view(freeTextEntry, { prompt: 'Describe your day.' }),
    texts: ['Describe your day.'],
  },
  {
    name: 'photo answer',
    node: view(photoAnswerEntry, { prompt: 'Draw a house.' }),
    texts: ['Draw a house.'],
  },
  {
    name: 'photo answer on the student page',
    node: view(
      photoAnswerEntry,
      { prompt: 'Draw a house.', maxPhotos: 1 },
      { onAnswer: () => {} },
    ),
    texts: ['Draw a house.'],
  },
  {
    name: 'voice recording',
    node: view(voiceRecordingEntry, {
      prompt: 'Read aloud.',
      text: 'The sun rises.',
    }),
    texts: ['Read aloud.', 'The sun rises.'],
  },
  {
    name: 'audio',
    node: view(audioEntry, { url: IMAGE, script: 'Good morning.' }),
    texts: ['Good morning.'],
  },
  {
    name: 'video',
    node: view(videoEntry, { videoId: 'dQw4w9WgXcQ', title: 'A short film' }),
    texts: ['A short film'],
  },
  {
    name: 'embed',
    node: view(embedEntry, {
      provider: 'wordwall',
      embedId: '0123456789abcdef0123456789abcdef',
      title: 'Find the pair',
    }),
    texts: ['Find the pair'],
  },
  {
    name: 'link with a title that is a link',
    node: view(linkEntry, {
      url: 'https://example.com/a',
      title: 'Grammar page',
      note: 'Read the first part.',
    }),
    texts: ['Read the first part.'],
  },
  {
    name: 'link with a title that is not a link',
    node: view(linkEntry, { title: 'Grammar page', note: 'Read it.' }),
    texts: ['Grammar page', 'Read it.'],
  },
  {
    name: 'image',
    node: view(imageEntry, { url: IMAGE, alt: 'A bus', caption: 'Our bus.' }),
    texts: ['Our bus.'],
  },
  {
    name: 'word list',
    node: view(wordlistEntry, {
      translationLanguage: 'ru',
      words: [{ word: 'apple', translation: 'яблоко' }],
    }),
    texts: ['apple'],
  },
])(
  '[web-translate/R1-S5] Titles and prose of an item are marked: $name',
  ({ node, texts }) => {
    expect(marked(node)).toEqual(texts)
  },
)

test('[web-translate/R1-S5] The title of an item is marked', () => {
  const { container } = render(
    offered(
      <LessonItemView
        itemId="i1"
        type="theory"
        title="Fruit words"
        lang="en"
        source={{ content: { text: '' } }}
      />,
    ),
  )

  expect(marksOf(container)).toEqual(['Fruit words'])
  expect(container.querySelector('h3')!.hasAttribute('data-translate')).toBe(
    true,
  )
})

test.each([
  { name: 'gap fill', entry: gapFillEntry, props: {} },
  { name: 'dropdown', entry: dropdownEntry, props: {} },
  { name: 'word box', entry: wordBoxEntry, props: {} },
  {
    name: 'gap fill on the student page',
    entry: gapFillEntry,
    props: { answer: [''], onAnswer: () => {} },
  },
  {
    name: 'dropdown on the student page',
    entry: dropdownEntry,
    props: { answer: [null], onAnswer: () => {} },
  },
  {
    name: 'word box on the student page',
    entry: wordBoxEntry,
    props: { answer: [null], onAnswer: () => {} },
  },
])(
  '[web-translate/R1-S6] Each text segment is marked on its own: $name',
  ({ entry, props }) => {
    expect(marked(view(entry, gaps, props))).toEqual([
      'I like ',
      ' apples every day.',
    ])
  },
)

test.each([
  {
    name: 'test',
    node: view(testEntry, testContent),
    texts: ['Which is a fruit?', 'An apple', 'A dog'],
  },
  {
    name: 'true or false',
    node: view(trueFalseEntry, trueFalse),
    texts: ['Apples grow on trees.'],
  },
  {
    name: 'numeric',
    node: view(numericEntry, numeric),
    texts: ['How fast is the train?'],
  },
  {
    name: 'reorder',
    node: view(reorderEntry, reorder('words', ['I', 'like'])),
    texts: ['Start with the subject.'],
  },
  {
    name: 'sort, without the untitled column name',
    node: view(sortEntry, sort),
    texts: ['Animals'],
  },
])(
  '[web-translate/R1-S7] Questions, statements, options, hints and column titles are marked: $name',
  ({ node, texts }) => {
    expect(marked(node)).toEqual(texts)
  },
)

test.each([
  {
    name: 'matching',
    node: result(
      matchingEntry,
      matching,
      ['barks', 'meows'],
      ['wrong', 'wrong'],
      [['meows'], ['barks']],
    ),
    texts: ['cat', 'barks', 'meows', 'dog', 'meows', 'barks'],
  },
  {
    name: 'sort',
    node: result(
      sortEntry,
      sort,
      [['pear'], []],
      ['wrong'],
      [['Fruit of a tree']],
    ),
    texts: ['pear', 'Animals', 'Fruit of a tree'],
  },
  {
    name: 'sort, a word put into the untitled column',
    node: result(sortEntry, sort, [[], ['cat']], ['wrong'], [['Animals']]),
    texts: ['cat', 'Animals'],
  },
  {
    name: 'reorder of sentences',
    node: result(
      reorderEntry,
      reorder('sentences', ['It rains.', 'Stay in.']),
      [['Stay in.', 'It rains.']],
      ['wrong'],
      [['It rains.', 'Stay in.']],
    ),
    texts: ['Stay in.', 'It rains.', 'It rains.', 'Stay in.'],
  },
  {
    name: 'reorder of words',
    node: result(
      reorderEntry,
      reorder('words', ['I', 'like']),
      [['like', 'I']],
      ['wrong'],
      [['I', 'like']],
    ),
    texts: [],
  },
  {
    name: 'reorder of letters',
    node: result(
      reorderEntry,
      reorder('letters', ['o', 'n']),
      [['n', 'o']],
      ['wrong'],
      [['o', 'n']],
    ),
    texts: [],
  },
  {
    name: 'picture labels, drag',
    node: result(
      labelPicturesEntry,
      pictures('drag'),
      ['a tram'],
      ['wrong'],
      [['a red bus']],
    ),
    texts: ['a tram', 'a red bus'],
  },
  {
    name: 'picture labels, pick',
    node: result(
      labelPicturesEntry,
      pictures('pick'),
      ['a tram'],
      ['wrong'],
      [['a red bus']],
    ),
    texts: ['a tram', 'a red bus'],
  },
  {
    name: 'picture labels, type',
    node: result(
      labelPicturesEntry,
      pictures('type'),
      ['a tram'],
      ['wrong'],
      [['a red bus']],
    ),
    texts: [],
  },
])(
  '[web-translate/R1-S8] Result rows mark the stored strings only: $name',
  ({ node, texts }) => {
    expect(marked(node)).toEqual(texts)
  },
)

test.each([
  {
    name: 'matching chips',
    node: view(matchingEntry, matching),
    shows: 'meows',
  },
  {
    name: 'a checked gap with its right answer',
    node: view(
      gapFillEntry,
      { segments: [{ type: 'gap' }] },
      {
        answer: ['grene'],
        onAnswer: () => {},
        checked: {
          answer: ['grene'],
          marks: ['wrong'],
          acceptedAnswers: [['green']],
        },
      },
    ),
    shows: 'green',
  },
  {
    name: 'gap result rows',
    node: result(gapFillEntry, gaps, ['grene'], ['wrong'], [['green']]),
    shows: 'grene',
  },
  {
    name: 'dropdown result rows',
    node: result(dropdownEntry, gaps, [1], ['wrong'], [['green']]),
    shows: 'red',
  },
  {
    name: 'word box result rows',
    node: result(wordBoxEntry, gaps, ['red'], ['wrong'], [['green']]),
    shows: 'red',
  },
  {
    name: 'joined test result rows',
    node: result(testEntry, testContent, [[1]], ['wrong'], [['An apple']]),
    shows: 'A dog',
  },
  {
    name: 'a sent free text',
    node: result(freeTextEntry, {}, 'My typed answer', null, null),
    shows: 'My typed answer',
  },
  {
    name: 'an empty theory text',
    node: view(theoryEntry, { text: '' }),
    shows: 'The text appears here',
  },
])(
  '[web-translate/R1-S9] Other text is not marked: $name',
  ({ node, shows }) => {
    const { container } = render(offered(node))

    expect(container.textContent).toContain(shows)
    expect(marksOf(container)).toEqual([])
  },
)

test('[web-translate/R1-S9] With no translate provider nothing is marked', () => {
  const { container } = render(view(testEntry, testContent))

  expect(container.textContent).toContain('Which is a fruit?')
  expect(container.querySelectorAll('[data-translate]')).toHaveLength(0)
})
