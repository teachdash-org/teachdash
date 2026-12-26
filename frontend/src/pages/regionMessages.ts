import { ApiError } from '../api/client'
import type { ImageOutcome, SavedImage } from './useRegionImage'

// A text kept as its key, so that a change of language translates it.
export type Message = { key: string; values?: Record<string, string> }

export const lessonPath = (courseId: string, lessonId: string) =>
  `/teacher/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}`

export const itemPath = ({ place, itemId }: SavedImage) =>
  `${lessonPath(place.courseId, place.lessonId)}?item=${encodeURIComponent(itemId)}`

const inPart = (key: string, partTitle: string): Message => ({
  key,
  values: { part: partTitle },
})

export const alreadySaved = (image: SavedImage) =>
  inPart('imports.region.image.already', image.place.partTitle)

// Why the image was not saved.
export function imageFailure(outcome: ImageOutcome): Message {
  switch (outcome.kind) {
    case 'unknown':
      return { key: 'imports.region.image.maybeSaved' }
    case 'full':
      return inPart('items.moveTo.limit', outcome.place.partTitle)
    case 'needsTwo':
      return inPart('imports.region.image.needsTwo', outcome.place.partTitle)
    case 'failed':
      if (!(outcome.error instanceof ApiError)) break
      if (outcome.error.status === undefined) {
        return { key: 'imports.region.errors.network' }
      }
      if (outcome.error.code === 'ITEM_LIMIT_REACHED') {
        return inPart('items.moveTo.limit', outcome.place.partTitle)
      }
  }
  return { key: 'imports.region.image.errors.generic' }
}
