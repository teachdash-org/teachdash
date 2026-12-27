import { isBlank } from '../isBlank'
import { shuffledRights } from '../matching/shuffle'

export type LabelPicturesMode = 'type' | 'pick' | 'drag'

export type LabelPicturesPayload = {
  mode?: unknown
  pictures?: unknown
  extraLabels?: unknown
}

// The content of a picture labels item for a student: the pictures that have a file, in the
// stored order, with no label next to any of them, and outside the type mode the shuffled list
// of labels (web-item-label-pictures R3).
export type LabelPicturesContent = {
  mode: LabelPicturesMode
  pictures: { url: string; alt?: string; caption?: string }[]
  labels?: string[]
}

export const mediaUrl = (mediaId: string) => `/api/media/${mediaId}`

export const objectOf = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : {}

export const textOf = (value: unknown) =>
  typeof value === 'string' ? value : ''

export const modeOf = (value: unknown): LabelPicturesMode =>
  value === 'pick' || value === 'drag' ? value : 'type'

const isUsable = (text: string) => !isBlank(text)

// All labels and extra labels, equal texts kept, in an order made from the texts alone, rotated
// by one place when it equals the stored one, so a student never gets the stored arrangement.
// Not the backend's generator.
function shuffledLabels(stored: string[]): string[] {
  const labels = shuffledRights([], stored)
  return labels.every((label, at) => label === stored[at])
    ? [...labels.slice(1), ...labels.slice(0, 1)]
    : labels
}

// Total over `null` and unknown data.
export function project(
  payload: LabelPicturesPayload | null,
): LabelPicturesContent {
  const fields = objectOf(payload)
  const mode = modeOf(fields.mode)
  const list = Array.isArray(fields.pictures) ? fields.pictures : []
  const content = {
    mode,
    pictures: list.flatMap((picture) => {
      // only the named fields go on: the accepted answers never reach a student
      const { mediaId, alt, caption } = objectOf(picture)
      if (textOf(mediaId) === '') return []
      return [
        {
          url: mediaUrl(textOf(mediaId)),
          ...(isBlank(textOf(alt)) ? {} : { alt: textOf(alt) }),
          ...(isBlank(textOf(caption)) ? {} : { caption: textOf(caption) }),
        },
      ]
    }),
  }
  if (mode === 'type') return content
  const extra = Array.isArray(fields.extraLabels) ? fields.extraLabels : []
  const stored = [
    ...list.map((picture) => textOf(objectOf(picture).label)),
    ...extra.map(textOf),
  ].filter(isUsable)
  return { ...content, labels: shuffledLabels(stored) }
}
