import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../../App'
import { onCaughtError } from '../../caughtError'
import { setUiLanguage } from '../../i18n'
import en from '../../i18n/en.json'
import ru from '../../i18n/ru.json'
import { setWide } from '../../test-viewport'
import { ITEM_TYPES, ItemTypesContext } from '../registry'
import { sortEntry } from './entry'

// The student's lesson page with the sort entry (web-item-sort R4-S5), over a registry that holds
// the entry (it is registered in group 5). The widths of the item column, the stacked and the two
// across columns and the wrap rule are computed layout, which is in `e2e/itemSort.spec.ts`.

const fetchMock = vi.fn()
const registry = [
  ...ITEM_TYPES.filter((type) => type.code !== sortEntry.code),
  sortEntry,
]

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
})

afterEach(async () => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  await setUiLanguage('en')
})

const LESSON = 'student/courses/11/lessons/5'

function backend(target: string, content: unknown) {
  const all: Record<string, () => Response> = {
    me: () =>
      Response.json({
        id: '1',
        name: 'Sam Student',
        email: 's@example.com',
        role: 'STUDENT',
        timeZone: 'UTC',
        nativeLanguage: 'en',
      }),
    languages: () => Response.json([{ code: 'en', content: false }]),
    'student/courses': () =>
      Response.json([
        {
          id: '11',
          title: 'English B1',
          instructionLanguage: 'ru',
          targetLanguage: target,
        },
      ]),
    [LESSON]: () =>
      Response.json({
        id: '5',
        title: 'Greetings',
        parts: [
          {
            id: 'p1',
            title: 'Warm-up',
            items: [
              {
                id: 'i1',
                type: 'theory',
                title: 'Hello',
                content: { text: 'Say hello.' },
              },
              { id: 'i2', type: 'sort', title: null, content },
              {
                id: 'i4',
                type: 'unregistered-type',
                title: 'Odd',
                content: {},
              },
            ],
          },
        ],
      }),
    [`${LESSON}/answers`]: () => Response.json([]),
  }
  fetchMock.mockImplementation((url: string) => {
    const handler = all[url.replace('/api/', '').split('?')[0]]
    return Promise.resolve(
      handler
        ? handler()
        : new Response(
            JSON.stringify({ status: 401, code: 'UNAUTHENTICATED' }),
            {
              status: 401,
              headers: { 'Content-Type': 'application/problem+json' },
            },
          ),
    )
  })
}

test.each([
  {
    ui: 'en',
    target: 'en',
    bundle: en,
    // the words already shuffled, as the backend gives them
    content: {
      titles: ['Animals', 'Fruit'],
      words: ['pear', 'cat', 'apple', 'dog'],
    },
    bank: 'Words to sort',
    start: 'Start again',
    here: 'Put here',
    counts: ['1\u00a0word', '0\u00a0words'],
  },
  {
    ui: 'ru',
    target: 'ru',
    bundle: ru,
    content: {
      titles: ['Животные', 'Фрукты'],
      words: ['груша', 'кот', 'яблоко', 'пёс'],
    },
    bank: 'Слова для сортировки',
    start: 'Начать заново',
    here: 'Положить сюда',
    counts: ['1\u00a0слово', '0\u00a0слов'],
  },
])(
  '[web-item-sort/R4-S5] A student sees the answer form with the View and Send, UI language $ui',
  async ({ ui, target, bundle, content, bank, start, here, counts }) => {
    // given a student's lesson page with a sort item, a theory and an unregistered item
    await setUiLanguage(ui)
    backend(target, content)
    setWide(true)

    // when the page is shown and the student picks, places and takes back words
    render(
      <ItemTypesContext value={registry}>
        <MemoryRouter initialEntries={['/student/courses/11/lessons/5']}>
          <App />
        </MemoryRouter>
      </ItemTypesContext>,
      { onCaughtError },
    )
    await screen.findByText(bundle.items.sort.view.hint)
    const requests = fetchMock.mock.calls.length
    const list = screen.getByRole('list', { name: bank })
    const texts = () =>
      within(screen.getByRole('list', { name: bank }))
        .getAllByRole('button')
        .map((button) => button.textContent)
    const [pear, cat, apple] = content.words
    const groups = screen.getAllByRole('group')
    fireEvent.click(within(list).getByRole('button', { name: cat }))
    fireEvent.click(
      within(groups[0]).getByRole('button', {
        name: `${here}: ${content.titles[0]}`,
      }),
    )
    fireEvent.click(
      within(screen.getByRole('list', { name: bank })).getByRole('button', {
        name: apple,
      }),
    )
    fireEvent.click(
      within(groups[1]).getByRole('button', {
        name: `${here}: ${content.titles[1]}`,
      }),
    )
    fireEvent.click(within(groups[1]).getByRole('button', { name: apple }))

    // then the item shows its words in exactly the order received, never reshuffled, the columns
    // in the order of the titles
    expect(texts()).toEqual([pear, apple, content.words[3]])
    expect(
      groups.map((group) => within(group).getByRole('heading').textContent),
    ).toEqual(content.titles)

    // and the placement is shown in its column, and the View is one form with the instruction
    // line, the columns with their count, "Start again" and one "Check" button
    expect(
      within(groups[0])
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([cat])
    const form = list.closest('form')!
    expect(within(form).getByText(bundle.items.sort.view.hint)).toBeTruthy()
    expect(within(form).getAllByRole('group')).toEqual(groups)
    expect(
      groups.map((group) => group.querySelector('p')!.textContent),
    ).toEqual(counts)
    expect(within(form).getByRole('button', { name: start })).toBeTruthy()
    expect(document.querySelectorAll('form')).toHaveLength(1)
    expect(
      within(form).getAllByRole('button', { name: bundle.studentLesson.check }),
    ).toHaveLength(1)

    // and no request is sent for the placements
    expect(fetchMock.mock.calls).toHaveLength(requests)
    expect(
      fetchMock.mock.calls.filter(
        (call) => (call[1] as RequestInit | undefined)?.method === 'PUT',
      ),
    ).toEqual([])

    // and the line "cannot be shown yet" is gone for the type, the unregistered item keeps its
    // muted line and the theory item is shown as usual
    expect(screen.getAllByText(bundle.studentLesson.unsupported)).toHaveLength(
      1,
    )
    expect(screen.getByText('Say hello.')).toBeTruthy()
  },
)
