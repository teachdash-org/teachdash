import { apiRequest, MODEL_TIMEOUT_MS } from './client'

// What the translate endpoints take: the selected words and the text around them.
export type TranslateRequest = { selection: string; context: string }

// The answer is read by the caller: a 200 without a translation is a failure to it.
async function translate(
  path: string,
  body: TranslateRequest,
  signal: AbortSignal,
): Promise<unknown> {
  const response = await apiRequest(path, {
    method: 'POST',
    body,
    signal,
    timeoutMs: MODEL_TIMEOUT_MS,
  })
  return response.json()
}

const segment = encodeURIComponent

export function translateStudentItem(
  courseId: string,
  lessonId: string,
  itemId: string,
  body: TranslateRequest,
  signal: AbortSignal,
) {
  return translate(
    `student/courses/${segment(courseId)}/lessons/${segment(lessonId)}/items/${segment(itemId)}/translate`,
    body,
    signal,
  )
}

export function translatePreviewItem(
  courseId: string,
  lessonId: string,
  partId: string,
  itemId: string,
  body: TranslateRequest,
  signal: AbortSignal,
) {
  return translate(
    `teacher/courses/${segment(courseId)}/lessons/${segment(lessonId)}/parts/${segment(partId)}/items/${segment(itemId)}/translate`,
    body,
    signal,
  )
}
