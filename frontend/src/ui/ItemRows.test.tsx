import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import i18next from 'i18next'
import { useState } from 'react'
import { afterEach, beforeAll, beforeEach, expect, test } from 'vitest'
import '../i18n'
import type { Item } from '../api/items'
import en from '../i18n/en.json'
import {
  ItemTypesContext,
  type AnyItemTypeEntry,
  type ItemTypeEntry,
} from '../items/registry'
import { theoryEntry } from '../items/theory/entry'
import { setWide } from '../test-viewport'
import { EditorPane } from './EditorPane'
import { ItemRows, ItemsBody } from './ItemRows'

// A test entry `stub`: the Theory type icon, the short name "Stub" and an outline text that
// counts the gaps of its payload.
type StubPayload = { gaps: string[] }
const stubEntry: ItemTypeEntry<StubPayload> = {
  code: 'stub',
  names: {
    short: 'test.stub.short',
    full: 'test.stub.full',
    description: 'test.stub.description',
  },
  icon: 'tTheory',
  initialPayload: () => ({ gaps: [] }),
  outlineText: (payload) => `${payload.gaps.length} gaps`,
  Editor: () => null,
  project: (payload) => payload,
  View: () => null,
}
const registry: readonly AnyItemTypeEntry[] = [stubEntry, theoryEntry]

beforeAll(() => {
  i18next.addResources('en', 'translation', {
    'test.stub.short': 'Stub',
    'test.stub.full': 'Stub exercise',
    'test.stub.description': 'A test type.',
  })
})

beforeEach(async () => {
  await i18next.changeLanguage('en')
  setWide(true)
})

afterEach(() => {
  cleanup()
})

function item(id: string, type: string, payload: unknown): Item {
  return {
    id,
    type,
    title: null,
    payload,
    position: 1,
    version: 1,
    teacherOnly: false,
    hint: null,
    maxAttempts: null,
    createdAt: '',
    updatedAt: '',
  }
}

const stubItem = item('s1', 'stub', { gaps: ['a', 'b', 'c'] })
const theoryItem = item('t1', 'theory', {
  text: '\n\nFirst line\nSecond line',
})

// The rows of a part and the editor pane of the chosen item, as the lesson page shows them.
function Harness() {
  const [chosen, setChosen] = useState<Item>()
  return (
    <>
      <ItemRows
        title="Vocabulary"
        items={[stubItem, theoryItem]}
        onChoose={(choice) => setChosen(choice)}
      />
      <EditorPane
        view={
          chosen
            ? {
                kind: 'item',
                item: chosen,
                partTitle: 'Vocabulary',
                position: 1,
                total: 2,
                lang: 'en',
                draft: {
                  title: '',
                  payload: chosen.payload,
                  unsaved: false,
                  setTitle: () => undefined,
                  setPayload: () => undefined,
                },
                settings: {
                  maxAttempts: null,
                  hint: '',
                  storedMaxAttempts: null,
                  onMaxAttempts: () => undefined,
                  onHint: () => undefined,
                  saving: false,
                  errors: {},
                  limitRef: { current: null },
                  hintRef: { current: null },
                },
              }
            : { kind: 'prompt' }
        }
      />
    </>
  )
}

function iconOf(row: HTMLElement) {
  return row.querySelector('[aria-hidden="true"]')!.innerHTML
}

test('[web-content-items/R7-S2] A row takes its icon, short name and outline text from the entry', () => {
  // given a part with an untitled `stub` item and a theory item, under a test registry
  render(
    <ItemTypesContext value={registry}>
      <Harness />
    </ItemTypesContext>,
  )

  // when the rows are shown
  const stubRow = screen.getByRole('button', { name: 'Stub, 3 gaps' })
  const theoryRow = screen.getByRole('button', {
    name: `${en.items.types.theory.short}, First line`,
  })

  // then the `stub` row shows the entry's icon (the Theory type icon), "Stub" and "3 gaps"
  expect(stubRow.textContent).toBe('Stub3 gaps')
  expect(iconOf(stubRow)).toContain('<svg')
  expect(iconOf(stubRow)).toBe(iconOf(theoryRow))
  // and the theory row shows the Theory icon, "Theory" and "First line"
  expect(theoryRow.textContent).toBe(`${en.items.types.theory.short}First line`)

  // and when the `stub` item is chosen, the editor heading is the entry's full name
  fireEvent.click(stubRow)
  expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(
    'Stub exercise',
  )
})

test('A type with no entry keeps the "Other" fallback under a test registry', () => {
  render(
    <ItemTypesContext value={registry}>
      <ItemRows
        title="Vocabulary"
        items={[
          item('o1', 'unregistered-type', { text: 'Fill in\nmore' }),
          item('o2', 'unregistered-type', { gaps: [] }),
        ]}
      />
    </ItemTypesContext>,
  )
  const withText = screen.getByRole('button', {
    name: `${en.items.types.other.short}, Fill in`,
  })
  const without = screen.getByRole('button', {
    name: en.items.types.other.short,
  })
  expect(iconOf(withText)).toBe('')
  expect(iconOf(without)).toBe('')
})

test('[web-content-items/R14-S3] The slot is rendered after the selected row only, in its list item', () => {
  // given two rows with the second selected and a slot
  render(
    <ItemTypesContext value={registry}>
      <ItemRows
        title="Vocabulary"
        items={[stubItem, theoryItem]}
        selectedId="t1"
        afterSelected={<a href="#x">Slot</a>}
      />
    </ItemTypesContext>,
  )

  // then the slot follows the selected row's button in its list item and the other item holds
  // only its button
  const [first, second] = screen.getAllByRole('listitem')
  expect(second.children).toHaveLength(2)
  expect(second.firstElementChild!.tagName).toBe('BUTTON')
  expect(second.lastElementChild!.textContent).toBe('Slot')
  expect(first.children).toHaveLength(1)
})

test('[web-content-items/R14-S6] Below 64rem the slot is not rendered', () => {
  // given the same rows at a narrow width, where no row is selected
  setWide(false)
  render(
    <ItemTypesContext value={registry}>
      <ItemRows
        title="Vocabulary"
        items={[stubItem, theoryItem]}
        selectedId="t1"
        afterSelected={<a href="#x">Slot</a>}
      />
    </ItemTypesContext>,
  )

  // then no slot is shown
  expect(screen.queryByText('Slot')).toBeNull()
})

test("A draft is the last row, takes the empty text's place and carries the slot while selected", () => {
  // given a part with no saved item and a selected draft of the `stub` type, with a slot
  render(
    <ItemTypesContext value={registry}>
      <ItemRows
        title="Vocabulary"
        items={[]}
        afterSelected={<a href="#x">Slot</a>}
        draft={{ type: 'stub', selected: true }}
      />
    </ItemTypesContext>,
  )

  // then its row reads the short name and "Not saved yet", is current and has the slot after
  // its button in its list item
  const draft = screen.getByRole('button', { name: 'Stub, Not saved yet' })
  expect(draft.textContent).toBe('StubNot saved yet')
  expect(draft.getAttribute('aria-current')).toBe('true')
  expect(draft.nextElementSibling!.textContent).toBe('Slot')

  // and below 64rem no row is selected and no slot is shown
  cleanup()
  setWide(false)
  render(
    <ItemTypesContext value={registry}>
      <ItemRows
        title="Vocabulary"
        items={[stubItem]}
        afterSelected={<a href="#x">Slot</a>}
        draft={{ type: 'stub', selected: true }}
      />
    </ItemTypesContext>,
  )
  const rows = screen.getAllByRole('button')
  expect(rows).toHaveLength(2)
  expect(rows[1].getAttribute('aria-current')).toBeNull()
  expect(screen.queryByText('Slot')).toBeNull()
})

// Select mode (web-homework R1): the rows are labels of checkboxes.
function SelectHarness({ items }: { items: Item[] }) {
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set())
  return (
    <ItemsBody
      title="Vocabulary"
      items={items}
      select={{
        checked,
        onToggle: (id, next) =>
          setChecked((current) => {
            const ids = new Set(current)
            if (next) ids.add(id)
            else ids.delete(id)
            return ids
          }),
      }}
    />
  )
}

const box = (name: string) =>
  screen.getByRole<HTMLInputElement>('checkbox', { name })

test('In select mode a row is a label of a checkbox, ticked by its text and filled', () => {
  render(
    <ItemTypesContext value={registry}>
      <SelectHarness items={[stubItem]} />
    </ItemTypesContext>,
  )
  const input = box('Stub, 3 gaps')
  // the row is the label and there is no row button
  expect(input.closest('label')?.getAttribute('data-item-id')).toBe('s1')
  expect(screen.queryByRole('button')).toBeNull()
  const row = input.closest('label')!
  expect(row.className).not.toContain('checked')

  fireEvent.click(screen.getByText('3 gaps'))
  expect(input.checked).toBe(true)
  expect(row.className).toContain('checked')

  fireEvent.click(input)
  expect(input.checked).toBe(false)
  expect(row.className).not.toContain('checked')
})

test('Only the rows of the display-only types are disabled, each with its reason', () => {
  const material = [
    'theory',
    'image',
    'audio',
    'video',
    'link',
    'embed',
    'wordlist',
  ]
  const others = ['photo-answer', 'voice-recording', 'gap-fill', 'no-such-type']
  render(
    <SelectHarness
      items={[...material, ...others].map((type) => item(type, type, {}))}
    />,
  )
  const rows = screen.getAllByRole('listitem')
  expect(rows).toHaveLength(11)
  rows.forEach((row, index) => {
    const input = row.querySelector('input')!
    const describedBy = input.getAttribute('aria-describedby')
    if (index < material.length) {
      expect(input.disabled).toBe(true)
      expect(document.getElementById(describedBy!)?.textContent).toBe(
        en.homeworkSelect.notAnswerable,
      )
      fireEvent.click(row.querySelector('label')!)
      expect(input.checked).toBe(false)
    } else {
      expect(input.disabled).toBe(false)
      expect(describedBy).toBeNull()
      expect(row.textContent).not.toContain(en.homeworkSelect.notAnswerable)
    }
  })
})

test('An empty part in select mode says no items yet, without the button', () => {
  render(<SelectHarness items={[]} />)
  expect(screen.getByText(en.homeworkSelect.noItems)).toBeTruthy()
  expect(screen.queryByText(en.items.empty)).toBeNull()
})

test('A hidden item row ends with a text-only badge and its name says it', () => {
  render(
    <ItemTypesContext value={registry}>
      <ItemRows
        title="Vocabulary"
        items={[
          { ...stubItem, teacherOnly: true },
          theoryItem,
          { ...item('o1', 'no-such-type', {}), teacherOnly: true },
        ]}
      />
    </ItemTypesContext>,
  )
  const [hidden, visible, bare] = screen.getAllByRole('button')
  expect(hidden.getAttribute('aria-label')).toBe(
    'Stub, 3 gaps, Hidden from students',
  )
  const badge = within(hidden).getByText(en.items.hidden.label)
  expect(hidden.lastElementChild!.contains(badge)).toBe(true)
  expect(hidden.lastElementChild!.querySelector('svg')).toBeNull()
  expect(visible.getAttribute('aria-label')).toBe('Theory, First line')
  expect(within(visible).queryByText(en.items.hidden.label)).toBeNull()
  expect(bare.getAttribute('aria-label')).toBe('Other, Hidden from students')
})
