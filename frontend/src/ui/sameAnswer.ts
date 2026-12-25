import type { AnyItemTypeEntry } from '../items/registry'

// Whether two answers of an item send the same body. A value with an upload in progress
// equals nothing. Nothing is trimmed: the client cannot copy the backend's normalisation.
export function sameAnswer(
  entry: Pick<AnyItemTypeEntry, 'answerBody'>,
  a: unknown,
  b: unknown,
): boolean {
  if (isPending(a) || isPending(b)) return false
  const body = (value: unknown) =>
    JSON.stringify(
      entry.answerBody
        ? entry.answerBody(value ?? null)
        : { answer: value ?? null },
    )
  return body(a) === body(b)
}

function isPending(value: unknown): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    'pending' in value &&
    value.pending === true
  )
}
