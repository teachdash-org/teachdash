import { listMyCourses } from './studentCourses'
import { listVocabulary } from './vocabulary'

// Whether a student's navigation shows "Dictionary" (web-client R36): a course, else at least
// one saved entry, word or term. A read that fails shows it, so that a student with entries
// never loses the way to them.
export async function readDictionaryEntry(
  signal: AbortSignal,
): Promise<boolean> {
  try {
    const courses = await listMyCourses(signal)
    if (courses.length > 0) return true
    const { total } = await listVocabulary({
      kind: 'ALL',
      page: 0,
      size: 1,
      signal,
    })
    return total > 0
  } catch {
    return true
  }
}
