// What the import list and the viewer share.

// The lesson the teacher came from, kept on every link between the import pages.
const KEPT = ['courseId', 'lessonId']

// The search part of a link between the import pages: '' or `?…`.
export function keptSearch(params: URLSearchParams): string {
  const kept = new URLSearchParams()
  for (const name of KEPT) {
    const value = params.get(name)
    if (value !== null) {
      kept.set(name, value)
    }
  }
  const search = kept.toString()
  return search === '' ? '' : `?${search}`
}

// Undefined unless both ids are there and non-empty.
export function lessonPath(params: URLSearchParams): string | undefined {
  const courseId = params.get('courseId')
  const lessonId = params.get('lessonId')
  return courseId && lessonId
    ? `/teacher/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}`
    : undefined
}

// The import list as the lesson page links to it.
export function importsPathFrom(courseId: string, lessonId: string) {
  return `/teacher/imports?${new URLSearchParams({ courseId, lessonId })}`
}

// The upload date and time, to the second: two files of one minute differ.
export function formatImportTime(iso: string, language: string | undefined) {
  return new Intl.DateTimeFormat(language, {
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(new Date(iso))
}
