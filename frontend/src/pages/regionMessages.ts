import { ApiError } from '../api/client'
import { formatBytes } from '../media/formatBytes'
import type { ImageFlow, ImageOutcome, SavedImage } from './useRegionImage'

// A text kept as its key, so that a change of language translates it.
export type Message = {
  key: string
  values?: Record<string, string>
  // Formatted when the text is shown, so that the unit follows the language.
  limitBytes?: number
  // Said by `closedFailure` alone.
  mayBeSaved?: boolean
  // The form says it elsewhere than in its alert; only `closedFailure` words it.
  quiet?: boolean
}

export const messageValues = (
  { values, limitBytes }: Message,
  language = 'en',
) =>
  limitBytes === undefined
    ? values
    : { ...values, limit: formatBytes(limitBytes, language) }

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

const GENERIC: Message = { key: 'imports.region.image.errors.generic' }

export const apiErrorOf = (outcome: ImageOutcome) =>
  outcome.kind === 'failed' && outcome.error instanceof ApiError
    ? outcome.error
    : undefined

export const isNotReady = (error: ApiError) =>
  error.status === 409 && error.code === 'IMPORT_NOT_READY'

// The lesson, part or course of the chosen place is gone: the lists say it.
export const isTargetGone = (outcome: ImageOutcome) =>
  outcome.kind === 'failed' &&
  outcome.step !== 'crop' &&
  apiErrorOf(outcome)?.status === 404

function cropFailure(error: ApiError, flow: ImageFlow['kind']): Message {
  if (error.status === 409 && error.code === 'MEDIA_QUOTA_EXCEEDED') {
    return error.limitBytes === undefined
      ? { key: 'media.upload.errorQuotaUnknown' }
      : {
          key: 'imports.region.image.errors.quota',
          limitBytes: error.limitBytes,
        }
  }
  if (error.status === 429) return { key: 'imports.region.image.errors.busy' }
  if (error.status === 422 && error.code === 'PAGE_UNREADABLE') {
    return {
      key:
        flow === 'form'
          ? 'imports.region.image.errors.unreadable'
          : 'imports.region.image.errors.draftUnreadable',
    }
  }
  if (isNotReady(error)) return { key: 'imports.region.errors.notReady' }
  // The form reads the import and shows what it finds.
  if (error.status === 404 && flow === 'draft') {
    return { key: 'imports.region.image.errors.gone' }
  }
  return GENERIC
}

// Their steps stay possible after the form is gone.
const KEPT_WHEN_CLOSED = [
  'imports.region.image.errors.quota',
  'media.upload.errorQuotaUnknown',
  'imports.region.image.errors.unreadable',
]

// Under a form that is gone, no text may name a step that is no longer possible.
export const closedFailure = (message: Message): Message => {
  if (KEPT_WHEN_CLOSED.includes(message.key)) return message
  return {
    key:
      message.key === 'imports.region.image.maybeSaved' || message.mayBeSaved
        ? 'imports.region.image.closedMaybeSaved'
        : 'imports.region.image.closedFailed',
  }
}

// Why the image was not saved.
export const imageFailure = (
  outcome: ImageOutcome,
  flow: ImageFlow['kind'],
): Message => ({
  ...failureText(outcome, flow),
  mayBeSaved: outcome.kind === 'failed' && outcome.mayBeSaved,
})

function failureText(outcome: ImageOutcome, flow: ImageFlow['kind']): Message {
  switch (outcome.kind) {
    case 'unknown':
      return { key: 'imports.region.image.maybeSaved' }
    case 'full':
      return inPart('items.moveTo.limit', outcome.place.partTitle)
    case 'needsTwo':
      return inPart('imports.region.image.needsTwo', outcome.place.partTitle)
    case 'failed': {
      const error = apiErrorOf(outcome)
      if (!error) break
      if (error.status === undefined) {
        return { key: 'imports.region.errors.network' }
      }
      if (outcome.step === 'crop') return cropFailure(error, flow)
      if (error.code === 'ITEM_LIMIT_REACHED') {
        return inPart('items.moveTo.limit', outcome.place.partTitle)
      }
    }
  }
  return GENERIC
}
