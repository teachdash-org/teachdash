import type { TFunction } from 'i18next'
import { ApiError, errorMessage } from '../api/client'

// The reason of each refusal of the homework requests the dialog names (web-homework R3).
const REASONS: Record<string, string> = {
  LESSON_NOT_OPEN: 'lessonNotOpen',
  ITEM_NOT_ANSWERABLE: 'notAnswerable',
  ITEM_IN_HOMEWORK: 'inHomework',
  HOMEWORK_LIMIT_REACHED: 'homeworkLimit',
  HOMEWORK_ITEM_LIMIT_REACHED: 'itemLimit',
  HOMEWORK_LOCKED: 'locked',
  ITEM_TEACHER_ONLY: 'hidden',
}

// No status or a 5xx: whether the request was carried out is not known.
export function noAnswer(failure: unknown): boolean {
  return (
    failure instanceof ApiError &&
    (failure.status === undefined || failure.status >= 500)
  )
}

// Why an answered request was refused: the homework's own texts for a 404 and a 409, else the
// client's usual message.
export function refusalReason(failure: unknown, t: TFunction): string {
  if (failure instanceof ApiError && failure.status === 404) {
    return t('homeworkDialog.error.gone')
  }
  if (failure instanceof ApiError && failure.status === 409 && failure.code) {
    const key = REASONS[failure.code]
    return key
      ? t(`homeworkDialog.error.${key}`)
      : t('homeworkDialog.error.other', { code: failure.code })
  }
  return errorMessage(failure, t)
}

// The place, among the items sent, of the one a 409 of the POST names (`itemIds[i]`).
export function refusedIndex(failure: unknown): number | undefined {
  if (!(failure instanceof ApiError) || failure.status !== 409) return undefined
  const match = /^itemIds\[(\d+)\]$/.exec(failure.fieldErrors[0]?.field ?? '')
  return match ? Number(match[1]) : undefined
}
