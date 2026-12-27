import { listMyCourses } from './studentCourses'
import { listVocabulary } from './vocabulary'

// Whether a student's navigation shows "Dictionary" (web-client R36): a course with a target
// language, else at least one saved word. A read that fails shows it, so that a student with
// words never loses the way to them.
export async function readDictionaryEntry(
  signal: AbortSignal,
): Promise<boolean> {
  try {
    const courses = await listMyCourses(signal)
    if (courses.some((course) => course.targetLanguage !== null)) return true
    const { total } = await listVocabulary({ page: 0, size: 1, signal })
    return total > 0
  } catch {
    return true
  }
}
