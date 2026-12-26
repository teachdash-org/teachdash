import type { Translation } from '../ui/TranslateProvider'

// web-translate R1: nothing is offered unless the course has a target language, the reader a
// native one, and the two differ (as the backend compares them).
export function translationFor(
  courseLanguage: string | null | undefined,
  nativeLanguage: string | undefined,
  requests: Pick<Translation, 'translate' | 'addToDictionary'>,
): Translation | null {
  if (!courseLanguage || !nativeLanguage) return null
  if (courseLanguage === nativeLanguage) return null
  return { ...requests, courseLanguage, nativeLanguage }
}
