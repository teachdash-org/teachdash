import type { PhotoAnswerContent } from './project'

// The answer of a photo answer item as the answer frame holds it (design.md decision 5):
// `{mediaIds}` once every photo is uploaded (or stored), `{pending: true}` while any photo is
// not, `null` when the list is empty.
export type PhotoAnswer = {
  mediaIds?: string[]
  pending?: true
} | null

// The client check run before a send: `REQUIRED` for no photo, `NOT_ATTACHED` for a pending
// one, `TOO_MANY` for more ids than the item allows, nothing otherwise; total over any value.
export function photoAnswerCheck(
  value: unknown,
  content?: Partial<PhotoAnswerContent> | null,
): Readonly<Record<number, readonly string[]>> | undefined {
  const fields =
    typeof value === 'object' && value !== null
      ? (value as Record<string, unknown>)
      : {}
  const ids = Array.isArray(fields.mediaIds) ? fields.mediaIds : []
  if (ids.length > 0) {
    const max = content?.maxPhotos
    return typeof max === 'number' && ids.length > max
      ? { 0: ['TOO_MANY'] }
      : undefined
  }
  return { 0: [fields.pending === true ? 'NOT_ATTACHED' : 'REQUIRED'] }
}
