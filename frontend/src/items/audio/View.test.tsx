import { cleanup, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { afterEach, beforeEach, expect, test } from 'vitest'
import '../../i18n'
import en from '../../i18n/en.json'
import type { AudioContent } from './project'
import { AudioView } from './View'

// The View of an audio item (web-item-audio R3). jsdom plays no media and applies no CSS-module
// rule: the tests read attributes, the DOM, the text and the `<details>` state. The sizes and the
// focus ring are browser tests.

beforeEach(async () => {
  await i18next.changeLanguage('en')
})

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
})

const F1 = '2f6c1c1e-6b0e-4a3b-9d8e-0a1b2c3d4e5f'
const URL1 = `/api/media/${F1}`

const view = (content: unknown, lang = 'en') => (
  <div lang={lang} data-testid="root">
    <AudioView content={content as AudioContent} lang={lang} />
  </div>
)
const audio = () => document.querySelector('audio')!

test.each([
  {
    ui: 'en',
    lang: 'en',
    script: '**Clerk:** Good morning.\n\n**Tom:** Two tickets.',
    name: 'Audio',
    summary: 'Show transcript',
  },
  {
    ui: 'ru',
    lang: 'ru',
    script: 'Ёлка у дома.',
    name: 'Аудио',
    summary: 'Показать расшифровку',
  },
  {
    // a Russian course seen by a teacher whose UI is English: each text in its own language
    ui: 'en',
    lang: 'ru',
    script: 'Ёлка у дома.',
    name: 'Audio',
    summary: 'Show transcript',
  },
])(
  '[web-item-audio/R3-S1] The View shows the player and a closed transcript, UI $ui, content $lang',
  async ({ ui, lang, script, name, summary }) => {
    // given the content, when the View is rendered
    await i18next.changeLanguage(ui)
    render(view({ url: URL1, script }, lang))

    // then one native player on the file, named, in the UI language, with the plain controls
    const players = document.querySelectorAll('audio')
    expect(players).toHaveLength(1)
    const player = audio()
    expect(player.getAttribute('src')).toBe(URL1)
    expect(player.hasAttribute('controls')).toBe(true)
    expect(player.getAttribute('preload')).toBe('metadata')
    expect(player.getAttribute('aria-label')).toBe(name)
    expect(player.getAttribute('lang')).toBe(ui)
    expect(screen.getByTestId('root').getAttribute('lang')).toBe(lang)
    for (const attribute of ['autoplay', 'loop', 'controlslist']) {
      expect(player.hasAttribute(attribute)).toBe(false)
    }
    expect(player.autoplay).toBe(false)
    expect(player.loop).toBe(false)

    // and after it one closed `<details>` whose summary is in the UI language
    const details = document.querySelectorAll('details')
    expect(details).toHaveLength(1)
    expect(player.compareDocumentPosition(details[0])).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
    expect(details[0].open).toBe(false)
    const head = details[0].querySelector('summary')!
    expect(head.textContent).toBe(summary)
    expect(head.getAttribute('lang')).toBe(ui)
    expect(head.hasAttribute('role')).toBe(false)
    expect(head.hasAttribute('aria-expanded')).toBe(false)

    // and the script is rendered by `Content` in the content language, inside the details
    const text = details[0].querySelector('[lang]:not(summary)')!
    expect(text.getAttribute('lang')).toBe(lang)
    expect(
      [...text.querySelectorAll('p')].map((each) => each.textContent),
    ).toEqual(script.replace(/\*\*/g, '').split('\n\n'))
    if (lang === 'en') {
      expect(
        [...details[0].querySelectorAll('strong')].map(
          (each) => each.textContent,
        ),
      ).toEqual(['Clerk:', 'Tom:'])
    }

    // and the file name and the URL are in no text node, and there is no button of its own
    expect(document.body.textContent).not.toContain(F1)
    expect(document.body.textContent).not.toContain('/api/media')
    expect(document.querySelector('button')).toBeNull()
    expect(document.querySelector('a')).toBeNull()
  },
)

test.each([{ url: URL1 }, { url: URL1, script: '' }])(
  '[web-item-audio/R3-S2] No script shows the player only, $script',
  (content) => {
    // given a content with no script or an empty one, when it is shown
    render(view(content))

    // then the player is there and no details, no summary and no empty line
    expect(audio().getAttribute('src')).toBe(URL1)
    expect(document.querySelector('details')).toBeNull()
    expect(document.querySelector('summary')).toBeNull()
    expect(screen.queryByText(en.items.audio.previewEmpty)).toBeNull()
    expect(screen.getByTestId('root').children).toHaveLength(1)
    expect(screen.getByTestId('root').firstElementChild?.children).toHaveLength(
      1,
    )
  },
)

test.each([null, undefined, 'text', 42, [], {}, { url: 5 }, { url: null }])(
  'a content with no usable url shows the muted line only: %j',
  (content) => {
    render(view(content))
    expect(document.querySelector('audio')).toBeNull()
    expect(screen.getByText(en.items.audio.previewEmpty).tagName).toBe('P')
  },
)
