import { ApiError } from '../api/client'
import type { Course } from '../api/courses'
import type { ImportStatus } from '../api/imports'

// The failures with a text of their own under `imports.region.errors`.
const OWN_TEXT = [
  'NOTHING_RECOGNISED',
  'NOT_THIS_TYPE',
  'EXTRACTION_INVALID',
  'PAGE_UNREADABLE',
  'LLM_UNAVAILABLE',
  'LLM_LIMIT_REACHED',
  'LLM_BUDGET_EXHAUSTED',
  'RATE_LIMITED',
  'LLM_TIMEOUT',
] as const

// What went wrong, kept as a code so that a change of language translates it. `region` is a
// region the server refused, told by the image; `courseGone` names the course.
export type ExtractionFailure =
  | {
      code:
        | (typeof OWN_TEXT)[number]
        | 'generic'
        | 'network'
        | 'UNKNOWN_TYPE'
        | 'notReady'
        | 'region'
    }
  | { code: 'courseGone'; course: string }

// The failures that another attempt at a draft, or a crop, could get past: the region can
// be saved as an image instead.
const IMAGE_INSTEAD: readonly ExtractionFailure['code'][] = [
  'NOTHING_RECOGNISED',
  'NOT_THIS_TYPE',
  'EXTRACTION_INVALID',
  'LLM_UNAVAILABLE',
  'LLM_LIMIT_REACHED',
  'LLM_BUDGET_EXHAUSTED',
  'RATE_LIMITED',
  'LLM_TIMEOUT',
  'generic',
  'network',
  'UNKNOWN_TYPE',
]

export const offersImage = (failure: ExtractionFailure) =>
  IMAGE_INSTEAD.includes(failure.code)

// What is read again to say why a request was refused. Each read shows what it found and
// drops an answer of an aborted request.
export type Rereads = {
  readImport: (signal: AbortSignal) => Promise<ImportStatus | 'gone'>
  readTypes: (signal: AbortSignal) => Promise<void>
  readCourses: (signal: AbortSignal) => Promise<Course[]>
}

function ownFailure(error: unknown): ExtractionFailure {
  if (!(error instanceof ApiError)) return { code: 'generic' }
  if (error.status === undefined) return { code: 'network' }
  return { code: OWN_TEXT.find((code) => code === error.code) ?? 'generic' }
}

// Null when the viewer's own state says it: the file is gone or not ready.
export async function explainFailure(
  error: unknown,
  course: { id: string; title: string },
  { readImport, readTypes, readCourses }: Rereads,
  signal: AbortSignal,
): Promise<ExtractionFailure | null> {
  if (!(error instanceof ApiError)) return ownFailure(error)
  const refused = (start: string) =>
    error.status === 400 &&
    error.fieldErrors.some(({ field }) => field.startsWith(start))
  try {
    if (refused('rect.')) return { code: 'region' }
    if (refused('type')) {
      await readTypes(signal)
      return { code: 'UNKNOWN_TYPE' }
    }
    if (error.status === 404) {
      if ((await readImport(signal)) !== 'ready') return null
      const courses = await readCourses(signal)
      return courses.some(({ id }) => id === course.id)
        ? { code: 'generic' }
        : { code: 'courseGone', course: course.title }
    }
    if (error.status === 409 && error.code === 'IMPORT_NOT_READY') {
      return (await readImport(signal)) === 'ready'
        ? { code: 'notReady' }
        : null
    }
  } catch (readError) {
    const { code } = ownFailure(readError)
    return { code: code === 'network' ? 'network' : 'generic' }
  }
  return ownFailure(error)
}
