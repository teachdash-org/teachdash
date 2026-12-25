import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { PartHead, PartList } from './PartOutline'
import { useRevealedParts } from './useRevealedParts'

// jsdom's `:focus-visible` is not reliable (a repeated match of the selector can answer
// false) and cannot tell a key from a mouse, so the tests say which one moved the focus.
let keyboard = true
beforeEach(() => {
  keyboard = true
  const matches = Element.prototype.matches
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (
    this: Element,
    selector: string,
  ) {
    return selector === ':focus-visible'
      ? keyboard
      : matches.call(this, selector)
  })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

// A part holds items, none, a pending request or a failed one: the last three always show
// their actions.
type Kind = 'items' | 'empty' | 'loading' | 'failed'

function Harness({
  wide = true,
  selected,
  kinds,
  locked = false,
}: {
  wide?: boolean
  selected?: string
  kinds: Kind[]
  // The page ignores presses on "Rename" and "Delete", as while a move runs.
  locked?: boolean
}) {
  const reveal = useRevealedParts({
    wide,
    selectedPartId: selected,
    selectedItemId: selected && `${selected}-item`,
  })
  const takeAction = (id: string) => {
    if (!locked) reveal.markAction(id)
  }
  return (
    <>
      <button>before</button>
      <PartList label="Parts" {...reveal.listProps}>
        {kinds.map((kind, index) => {
          const id = `p${index + 1}`
          return (
            <PartHead
              key={id}
              partId={id}
              title={`Part ${index + 1}`}
              revealed={reveal.isRevealed(id, kind !== 'items')}
              deleteAction={
                <button onClick={() => takeAction(id)}>Delete {id}</button>
              }
              actions={
                <>
                  <button onClick={() => takeAction(id)}>Rename {id}</button>
                  <button>Up {id}</button>
                  <button>Down {id}</button>
                </>
              }
              body={
                <>
                  <button>Row {id}</button>
                  <button>Add item {id}</button>
                </>
              }
            />
          )
        })}
      </PartList>
      <button>after</button>
      {kinds.map((_, index) => (
        <button
          key={index}
          onClick={() => reveal.markAction(`p${index + 1}`)}
        >{`act p${index + 1}`}</button>
      ))}
    </>
  )
}

const items3: Kind[] = ['items', 'items', 'items']

const button = (name: string) => screen.getByRole('button', { name })
const shown = (id: string) =>
  screen.queryByRole('button', { name: `Delete ${id}` })
const visibleHeads = () =>
  ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']
    .filter((id) => shown(id) !== null)
    .join(' ')

function focusKey(name: string) {
  act(() => button(name).focus())
}

// jsdom's default is not a primary press.
const press = (target: Element, init: PointerEventInit = {}) =>
  fireEvent.pointerDown(target, {
    isPrimary: true,
    button: 0,
    pointerId: 1,
    ...init,
  })

test('[web-content-structure/R9-S16] A revealed head shows the name line and the second line in the tab order', () => {
  // given the part of the selected item at 80rem and wider
  render(<Harness selected="p1" kinds={items3} />)

  // then both lines are rendered, Delete first, then Rename, Up and Down
  const first = screen.getAllByRole('listitem')[0]
  expect(
    within(first)
      .getAllByRole('button')
      .map((control) => control.textContent),
  ).toEqual([
    'Delete p1',
    'Rename p1',
    'Up p1',
    'Down p1',
    'Row p1',
    'Add item p1',
  ])
  expect(
    within(first).getByRole('heading', { level: 2 }).getAttribute('tabindex'),
  ).toBe('-1')
})

test('[web-content-structure/R9-S17] A head that is not revealed keeps both lines, hidden, with no button in the accessibility tree', () => {
  render(<Harness selected="p1" kinds={items3} />)

  // then the other heads show their name only: no role query finds their buttons
  for (const id of ['p2', 'p3']) {
    const part = screen.getAllByRole('listitem')[Number(id[1]) - 1]
    expect(screen.queryByRole('button', { name: `Rename ${id}` })).toBeNull()
    expect(screen.queryByRole('button', { name: `Up ${id}` })).toBeNull()
    expect(screen.queryByRole('button', { name: `Down ${id}` })).toBeNull()
    expect(shown(id)).toBeNull()
    // both lines are there and marked hidden, which the stylesheet keys on
    for (const name of [`Delete ${id}`, `Rename ${id}`]) {
      const hidden = within(part).getByRole('button', { name, hidden: true })
      expect(hidden.closest('[aria-hidden="true"]')).not.toBeNull()
    }
    expect(within(part).getByRole('heading', { level: 2 })).toBeTruthy()
  }
})

test('[web-content-structure/R9-S18] An empty part always shows its actions and does not count for the limit', () => {
  // given an empty part among parts that show nothing, and one source naming a part
  render(
    <Harness
      selected="p1"
      kinds={['items', 'items', 'empty', 'items', 'items']}
    />,
  )
  expect(visibleHeads()).toBe('p1 p3')

  // when the other sources name two more parts, the empty part is still there
  fireEvent.click(button('act p2'))
  focusKey('Row p4')
  expect(visibleHeads()).toBe('p1 p2 p3 p4')
})

test('[web-content-structure/R9-S19] A part whose items are loading shows its actions', () => {
  render(<Harness kinds={['loading', 'items']} />)
  expect(visibleHeads()).toBe('p1')
})

test('[web-content-structure/R9-S20] A part whose items failed shows its actions', () => {
  render(<Harness kinds={['failed', 'items']} />)
  expect(visibleHeads()).toBe('p1')
})

test('[web-content-structure/R9-S21] Below 64rem every head shows its actions whatever the sources are', () => {
  // given three parts with items, none selected, narrow
  const { rerender } = render(<Harness wide={false} kinds={items3} />)
  expect(visibleHeads()).toBe('p1 p2 p3')

  // when focus enters a part and an action is marked
  focusKey('Row p2')
  fireEvent.click(button('act p3'))
  expect(visibleHeads()).toBe('p1 p2 p3')

  // and a selected part is no source here: from 64rem it would be the only head
  rerender(<Harness wide={false} selected="p1" kinds={items3} />)
  expect(visibleHeads()).toBe('p1 p2 p3')
})

test('[web-content-structure/R9-S22] The part holding the selected item shows its actions, and the next selection moves them', () => {
  // given three parts with items and no selection
  const { rerender } = render(<Harness kinds={items3} />)
  expect(visibleHeads()).toBe('')

  // when an item of the second part is selected, and then one of the third
  rerender(<Harness selected="p2" kinds={items3} />)
  expect(visibleHeads()).toBe('p2')
  rerender(<Harness selected="p3" kinds={items3} />)
  expect(visibleHeads()).toBe('p3')

  // and the selection clears: with no other source the part is hidden again
  rerender(<Harness kinds={items3} />)
  expect(visibleHeads()).toBe('')
})

test('[web-content-structure/R9-S22] A selected item does not reveal a head below 64rem or after the width narrows', () => {
  const { rerender } = render(<Harness selected="p2" kinds={items3} />)
  expect(visibleHeads()).toBe('p2')
  rerender(<Harness wide={false} selected="p2" kinds={items3} />)
  expect(visibleHeads()).toBe('p1 p2 p3')
})

test('[web-content-structure/R9-S23] Keyboard focus in a part shows its actions until focus leaves it', () => {
  // given three parts with items, hidden, and focus before them
  render(<Harness kinds={items3} />)
  focusKey('before')
  expect(visibleHeads()).toBe('')

  // when focus enters the second part's first row by keyboard
  focusKey('Row p2')
  expect(visibleHeads()).toBe('p2')

  // then the head's buttons are reachable (Shift+Tab from the row reaches "Down")
  focusKey('Down p2')
  expect(visibleHeads()).toBe('p2')
  focusKey('Delete p2')
  expect(visibleHeads()).toBe('p2')
  expect(document.activeElement).toBe(button('Delete p2'))

  // and moving focus to another part moves the head with it, out of every part hides it
  focusKey('Row p3')
  expect(visibleHeads()).toBe('p3')
  focusKey('after')
  expect(visibleHeads()).toBe('')
})

test('[web-content-structure/R9-S24] The part of an added item shows its actions', () => {
  // given three parts with items, hidden; the page marks the part of an added item
  render(<Harness kinds={items3} />)
  fireEvent.click(button('act p1'))

  // then the head of that part is shown and the others stay hidden
  expect(visibleHeads()).toBe('p1')
})

test('[web-content-structure/R9-S25] The part of a moved or deleted item stays shown after the selection clears', () => {
  // given the first part's item selected, then moved: the part is also the last action
  const { rerender } = render(<Harness selected="p1" kinds={items3} />)
  fireEvent.click(button('act p1'))
  rerender(<Harness selected="p1" kinds={items3} />)
  expect(visibleHeads()).toBe('p1')

  // when the item is deleted and nothing is selected afterwards
  rerender(<Harness kinds={items3} />)

  // then the part stays as the part of the last action
  expect(visibleHeads()).toBe('p1')
})

test('[web-content-structure/R9-S26] A renamed or moved part stays shown when focus moves away', () => {
  // given a head revealed by keyboard focus
  render(<Harness kinds={items3} />)
  focusKey('Row p2')
  expect(visibleHeads()).toBe('p2')

  // when the part is renamed or moved (marked as the part of the last action)
  fireEvent.click(button('act p2'))
  focusKey('after')

  // then the head stays shown
  expect(visibleHeads()).toBe('p2')
})

test('[web-content-structure/R9-S27] The next action in another part replaces the part of the last action', () => {
  // given the first part shown as the part of the last action
  render(<Harness kinds={items3} />)
  fireEvent.click(button('act p1'))
  expect(visibleHeads()).toBe('p1')

  // when the second part takes the next action
  fireEvent.click(button('act p2'))

  // then the second head is shown and the first is hidden again
  expect(visibleHeads()).toBe('p2')
})

test('[web-content-structure/R9-S28] A focus that the browser does not show as keyboard focus never adds an action line', () => {
  // given three hidden parts and a browser that matches :focus-visible only for keys
  render(<Harness kinds={items3} />)
  keyboard = false

  // when a mouse down focuses a row, and the name heading is focused the same way
  focusKey('Row p2')
  expect(visibleHeads()).toBe('')
  act(() => screen.getByRole('heading', { name: 'Part 3' }).focus())
  expect(visibleHeads()).toBe('')
})

test('[web-content-structure/R9-S28] A mouse focus in another part drops the head that keyboard focus held', () => {
  // given keyboard focus in the first part
  render(<Harness kinds={items3} />)
  focusKey('Row p1')
  expect(visibleHeads()).toBe('p1')

  // when a mouse down focuses a row of the second part
  keyboard = false
  focusKey('Row p2')

  // then neither part is revealed by focus
  expect(visibleHeads()).toBe('')
})

test('[web-content-structure/R9-S29] At most three parts show their actions, and an empty part is no fourth', () => {
  // given five parts with items and an empty sixth: S names the first, F the second, A the third
  render(
    <Harness
      selected="p1"
      kinds={['items', 'items', 'items', 'items', 'items', 'empty']}
    />,
  )
  focusKey('Row p2')
  fireEvent.click(button('act p3'))

  // then the first three show their actions, the fourth and fifth do not, the empty sixth does
  expect(visibleHeads()).toBe('p1 p2 p3 p6')
})

test('[web-content-structure/R9-S29] When the three sources name two parts only two show', () => {
  render(<Harness selected="p1" kinds={['items', 'items', 'items']} />)
  focusKey('Row p1')
  fireEvent.click(button('act p3'))

  expect(visibleHeads()).toBe('p1 p3')
})

test('[web-content-structure/R9-S40] A pointer press on a head revealed only by keyboard focus keeps the head, also where the pressed button takes no focus', () => {
  for (const takesFocus of [true, false]) {
    // given the head of the second part revealed only by keyboard focus on its row
    keyboard = true
    render(<Harness kinds={items3} />)
    focusKey('Row p2')
    expect(visibleHeads()).toBe('p2')

    // when the pointer is pressed on that head's "Rename": Chromium and Firefox focus the
    // button with no ring, Safari focuses nothing, so focus leaves the parts
    keyboard = false
    const rename = button('Rename p2')
    press(rename)
    if (takesFocus) act(() => rename.focus())
    else act(() => button('Row p2').blur())

    // then the head stays rendered under the pressed button
    expect(rename.isConnected).toBe(true)
    expect(visibleHeads()).toBe('p2')

    // and it is held as the part of the last action once focus is elsewhere
    fireEvent.click(rename)
    act(() => button('after').focus())
    expect(visibleHeads()).toBe('p2')
    cleanup()
  }
})

test('[web-content-structure/R9-S41] A pointer press on a keyboard-revealed head keeps the head of the last action until the click lands, and an ignored press marks nothing', () => {
  for (const takesFocus of [true, false]) {
    // given the first part as the part of the last action and the head of the second part
    // revealed only by keyboard focus on its row
    keyboard = true
    render(<Harness locked kinds={items3} />)
    fireEvent.click(button('act p1'))
    focusKey('Row p2')
    expect(visibleHeads()).toBe('p1 p2')

    // when the pointer is pressed on the second head's "Rename" (Chromium and Firefox focus
    // the button with no ring, Safari focuses nothing)
    keyboard = false
    const rename = button('Rename p2')
    press(rename)
    if (takesFocus) act(() => rename.focus())
    else act(() => button('Row p2').blur())

    // then no head goes while the button is down, so nothing moves under the pointer
    expect(rename.isConnected).toBe(true)
    expect(visibleHeads()).toBe('p1 p2')

    // and a click that the page ignores (no action marks the part) leaves the first part
    // as the part of the last action; the pressed button keeps its head while it has focus
    fireEvent.click(rename)
    expect(visibleHeads()).toBe(takesFocus ? 'p1 p2' : 'p1')
    act(() => button('after').focus())
    expect(visibleHeads()).toBe('p1')
    cleanup()
  }
})

test('[web-content-structure/R9-S41] Once the click on a keyboard-revealed head has landed its part is the part of the last action and the other head goes', () => {
  // given the first part as the part of the last action and the head of the second part
  // revealed only by keyboard focus
  keyboard = true
  render(<Harness kinds={items3} />)
  fireEvent.click(button('act p1'))
  focusKey('Row p2')

  // when the pointer presses the second head's "Rename" and the click's action marks it
  keyboard = false
  const rename = button('Rename p2')
  press(rename)
  act(() => rename.focus())
  expect(visibleHeads()).toBe('p1 p2')
  fireEvent.click(button('act p2'))

  // then the second part is the part of the last action and the first head is hidden
  expect(visibleHeads()).toBe('p2')
  act(() => button('after').focus())
  expect(visibleHeads()).toBe('p2')
})

test('[web-content-structure/R9-S40] A head shown because its part is loading stays when the items arrive during a press on it', () => {
  // given a loading part, with no focus or selection in it
  const { rerender } = render(<Harness kinds={['items', 'loading']} />)
  expect(visibleHeads()).toBe('p2')

  // when its "Delete" is pressed and the items answer before the release
  keyboard = false
  const pressed = button('Delete p2')
  press(pressed)
  rerender(<Harness kinds={['items', 'items']} />)

  // then the head stays shown, and the click lands on it
  expect(shown('p2')).toBe(pressed)
  fireEvent.pointerUp(pressed, { pointerId: 1 })
  fireEvent.click(pressed)
  expect(visibleHeads()).toBe('p2')
})

test('[web-content-structure/R9-S47] An ignored press keeps the head of a focused action button, not of a button that took no focus', () => {
  for (const takesFocus of [true, false]) {
    // given the head of the third part shown only by keyboard focus on its row
    keyboard = true
    render(<Harness locked kinds={items3} />)
    focusKey('Row p3')

    // when "Rename" is clicked with a pointer and the page ignores it
    keyboard = false
    const rename = button('Rename p3')
    press(rename)
    if (takesFocus) act(() => rename.focus())
    else act(() => button('Row p3').blur())
    fireEvent.click(rename)

    // then the head stays where the button has focus, without a ring
    expect(visibleHeads()).toBe(takesFocus ? 'p3' : '')
    if (takesFocus) expect(document.activeElement).toBe(rename)

    // and it goes once focus leaves: the ignored press marked no last action
    act(() => button('after').focus())
    expect(visibleHeads()).toBe('')
    cleanup()
  }
})

test('[web-content-structure/R9-S47] The window losing focus keeps the head of a focused action button', () => {
  // given the head of the third part shown only by keyboard focus, on "Rename"
  render(<Harness kinds={items3} />)
  focusKey('Row p3')
  focusKey('Rename p3')

  // when the window loses focus: a blur with no new target, the button stays active
  fireEvent.focusOut(button('Rename p3'))

  // then the head stays
  expect(document.activeElement).toBe(button('Rename p3'))
  expect(visibleHeads()).toBe('p3')
})

// A mouse press on a row of the third part while the second part's head is shown only by
// keyboard focus; `moves` says whether the browser takes focus off the second part's row.
function pressBelowFocus(moves: boolean, init: PointerEventInit = {}) {
  keyboard = true
  render(<Harness kinds={items3} />)
  focusKey('Row p2')
  keyboard = false
  const row = button('Row p3')
  press(row, init)
  if (moves) act(() => row.focus())
  // where focus stays, its row keeps the ring
  else keyboard = true
  return row
}

test('[web-content-structure/R9-S48] A cancelled press holds nothing', () => {
  for (const moves of [true, false]) {
    const row = pressBelowFocus(moves)
    expect(visibleHeads()).toBe('p2')

    // another pointer's cancel is not this press
    fireEvent.pointerCancel(row, { pointerId: 2 })
    expect(visibleHeads()).toBe('p2')
    fireEvent.pointerCancel(row, { pointerId: 1 })

    expect(visibleHeads()).toBe(moves ? '' : 'p2')
    cleanup()
  }
})

test('[web-content-structure/R9-S48] A press that opens the context menu holds nothing', () => {
  for (const moves of [true, false]) {
    const row = pressBelowFocus(moves)
    expect(visibleHeads()).toBe('p2')

    fireEvent.contextMenu(row)

    expect(visibleHeads()).toBe(moves ? '' : 'p2')
    cleanup()
  }
})

test('[web-content-structure/R9-S48] A right button, a middle button or a second finger holds nothing', () => {
  for (const init of [{ button: 2 }, { button: 1 }, { isPrimary: false }]) {
    for (const moves of [true, false]) {
      pressBelowFocus(moves, init)

      // already while the button is down
      expect(visibleHeads()).toBe(moves ? '' : 'p2')
      cleanup()
    }
  }
})

test('[web-content-structure/R9-S48] A release that brings no click holds nothing after 500 ms', () => {
  vi.useFakeTimers()
  for (const moves of [true, false]) {
    const row = pressBelowFocus(moves)
    fireEvent.pointerUp(row, { pointerId: 1 })

    act(() => vi.advanceTimersByTime(499))
    expect(visibleHeads()).toBe('p2')
    act(() => vi.advanceTimersByTime(1))

    expect(visibleHeads()).toBe(moves ? '' : 'p2')
    cleanup()
  }
})

test('[web-content-structure/R9-S48] Unmounting during a press removes its window listeners and its timer', () => {
  vi.useFakeTimers()
  const added = vi.spyOn(window, 'addEventListener')
  const removed = vi.spyOn(window, 'removeEventListener')
  const { unmount } = render(<Harness kinds={items3} />)
  added.mockClear()
  press(button('Row p3'))
  fireEvent.pointerUp(button('Row p3'), { pointerId: 1 })
  const listeners = added.mock.calls.map(([type, listener]) => [type, listener])
  expect(listeners.map(([type]) => type).sort()).toEqual([
    'click',
    'contextmenu',
    'pointercancel',
    'pointerup',
  ])
  expect(vi.getTimerCount()).toBe(1)

  unmount()

  for (const [type, listener] of listeners) {
    expect(removed).toHaveBeenCalledWith(type, listener)
  }
  // nothing is left to update state later
  expect(vi.getTimerCount()).toBe(0)
})

test('An action marked while a head button has focus scrolls the window by what the button moved', () => {
  // given focus on a head button that the next render will move up by 20px
  const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {})
  render(<Harness kinds={items3} />)
  focusKey('Row p1')
  focusKey('Delete p1')
  const pressed = button('Delete p1')
  vi.spyOn(pressed, 'getBoundingClientRect')
    .mockReturnValueOnce({ top: 100 } as DOMRect)
    .mockReturnValue({ top: 80 } as DOMRect)

  // when another part becomes the part of the last action
  fireEvent.click(button('act p2'))

  // then the window follows the button
  expect(scrollBy).toHaveBeenCalledExactlyOnceWith({
    top: -20,
    behavior: 'instant',
  })
})
