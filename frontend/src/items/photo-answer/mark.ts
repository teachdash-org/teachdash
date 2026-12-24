import { retryable, type ButtonName, type Tile } from './tile'

// The codes of an `errors` object the View reads (design.md decision 5): `REQUIRED`,
// `NOT_ATTACHED` and `TOO_MANY` at index 0, and `INVALID_FORMAT` at any index. Every other code
// at any index is ignored.
export type ErrorsInput =
  Readonly<Record<number, readonly string[]>> | undefined

const AT_ZERO = ['REQUIRED', 'NOT_ATTACHED', 'TOO_MANY'] as const
export type ZeroCode = (typeof AT_ZERO)[number]

export function readErrors(errors: unknown): {
  zero: ZeroCode | undefined
  invalid: number[]
} {
  if (typeof errors !== 'object' || errors === null) {
    return { zero: undefined, invalid: [] }
  }
  const byIndex = errors as Record<string, unknown>
  const codes = (index: string) =>
    Array.isArray(byIndex[index]) ? (byIndex[index] as unknown[]) : []
  return {
    zero: AT_ZERO.find((code) => codes('0').includes(code)),
    invalid: Object.keys(byIndex)
      .filter((index) => /^\d+$/.test(index))
      .filter((index) => codes(index).includes('INVALID_FORMAT'))
      .map(Number)
      .sort((a, b) => a - b),
  }
}

export type MessageKind = 'REQUIRED' | 'BUSY' | 'FAILED' | 'FAILED_FINAL'

// The one control a failed check marks, and the message the View shows for it; `undefined` when
// the list no longer has what the mark names (a mark is never drawn for a state that is gone).
export type Mark = {
  control: 'take' | { key: number; name: ButtonName }
  message?: MessageKind
  // The note the mark's `aria-describedby` points at when it is not the message.
  note?: 'over' | 'tile'
}

export function answerMark({
  zero,
  invalid,
  tiles,
  max,
  pickersOff,
}: {
  zero: ZeroCode | undefined
  invalid: boolean
  tiles: readonly Tile[]
  max: number | undefined
  pickersOff: boolean
}): Mark | undefined {
  if (zero === 'REQUIRED') {
    // With the pickers disabled no control can be marked: the frame shows its generic banner.
    return tiles.length === 0 && !pickersOff
      ? { control: 'take', message: 'REQUIRED' }
      : undefined
  }
  if (zero === 'NOT_ATTACHED') {
    const failed = tiles.filter(
      (tile) => tile.state === 'failed' || tile.state === 'rejected',
    )
    const first = failed[0]
    if (first) {
      const again = first.state === 'failed' && retryable(first.failure!)
      const some = failed.some(
        (tile) => tile.state === 'failed' && retryable(tile.failure!),
      )
      return {
        control: { key: first.key, name: again ? 'retry' : 'remove' },
        message: some ? 'FAILED' : 'FAILED_FINAL',
      }
    }
    const busy = tiles.find(
      (tile) => tile.state === 'preparing' || tile.state === 'uploading',
    )
    return busy
      ? { control: { key: busy.key, name: 'cancel' }, message: 'BUSY' }
      : undefined
  }
  if (zero === 'TOO_MANY') {
    const first = tiles[0]
    return first && max !== undefined && tiles.length > max
      ? { control: { key: first.key, name: 'remove' }, note: 'over' }
      : undefined
  }
  if (invalid) {
    const rejected = tiles.find((tile) => tile.state === 'rejected')
    return rejected
      ? { control: { key: rejected.key, name: 'remove' }, note: 'tile' }
      : undefined
  }
  return undefined
}
