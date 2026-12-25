import { apiRequest } from './client'
import { toId } from './toId'

// The course or lesson an entry came from.
export type VocabularyRef = { id: string; title: string }

// The student's practice of an entry: right answers in a row, and whether it is learned.
export type Practice = { streak: number; learned: boolean }

export type VocabularyEntry = {
  id: string
  text: string
  translation: string
  context: string | null
  // The content languages of `text` and `context`, and of `translation`.
  sourceLanguage: string
  translationLanguage: string
  // Null when the source is deleted or the course is no longer assigned.
  course: VocabularyRef | null
  lesson: VocabularyRef | null
  addedBy: 'STUDENT' | 'TEACHER'
  // Null when never practised.
  practice: Practice | null
}

function toRef(value: unknown): VocabularyRef | null {
  if (value === null) return null
  const ref = value as Record<string, unknown> | undefined
  const id = toId(ref?.id)
  if (id === undefined || typeof ref?.title !== 'string') {
    throw new Error('Response is not a vocabulary entry')
  }
  return { id, title: ref.title }
}

// Absent reads as null: the answer to a `PATCH` carries no `practice`.
function toPractice(value: unknown): Practice | null {
  if (value === undefined || value === null) return null
  const practice = value as Record<string, unknown>
  if (
    typeof practice.streak !== 'number' ||
    typeof practice.learned !== 'boolean'
  ) {
    throw new Error('Response is not a vocabulary entry')
  }
  return value as Practice
}

function toEntry(raw: unknown): VocabularyEntry {
  const item = raw as Record<string, unknown> | null
  const id = toId(item?.id)
  if (
    id === undefined ||
    typeof item?.text !== 'string' ||
    typeof item.translation !== 'string' ||
    (item.context !== null && typeof item.context !== 'string') ||
    typeof item.sourceLanguage !== 'string' ||
    typeof item.translationLanguage !== 'string' ||
    (item.addedBy !== 'STUDENT' && item.addedBy !== 'TEACHER')
  ) {
    throw new Error('Response is not a vocabulary entry')
  }
  return {
    id,
    text: item.text,
    translation: item.translation,
    context: item.context,
    sourceLanguage: item.sourceLanguage,
    translationLanguage: item.translationLanguage,
    course: toRef(item.course),
    lesson: toRef(item.lesson),
    addedBy: item.addedBy,
    practice: toPractice(item.practice),
  }
}

// One page of the student's dictionary in the backend's order: `page` is 0-based, `q` is left
// out when empty. A body that is not `{items, total}`, or one malformed entry, throws: neither
// an empty nor a partial list is ever shown.
export async function listVocabulary({
  page,
  size,
  q,
  signal,
}: {
  page: number
  size: number
  q?: string
  signal?: AbortSignal
}): Promise<{ items: VocabularyEntry[]; total: number }> {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  if (q) {
    params.set('q', q)
  }
  const response = await apiRequest(`student/vocabulary?${params.toString()}`, {
    signal,
  })
  const body = (await response.json()) as {
    items?: unknown
    total?: unknown
  } | null
  if (!Array.isArray(body?.items) || typeof body.total !== 'number') {
    throw new Error('Response is not a page')
  }
  return { items: body.items.map(toEntry), total: body.total }
}

export type NewVocabularyEntry = {
  // Left out when no course is chosen: the backend then answers `REQUIRED` for it.
  courseId?: string
  text: string
  translation: string
  context: string
}

// Adds one entry by hand, the texts as typed. The list is read again after it, so the body
// of the 201 is not needed; a refusal throws the `ApiError` of `apiRequest`.
export async function createVocabularyEntry(
  entry: NewVocabularyEntry,
): Promise<void> {
  await apiRequest('student/vocabulary', { method: 'POST', body: entry })
}

// The fields an edit changed; `{}` when none did.
export type VocabularyChange = Partial<
  Pick<NewVocabularyEntry, 'text' | 'translation' | 'context'>
>

export async function updateVocabularyEntry(
  id: string,
  change: VocabularyChange,
): Promise<VocabularyEntry> {
  const response = await apiRequest(
    `student/vocabulary/${encodeURIComponent(id)}`,
    { method: 'PATCH', body: change },
  )
  return toEntry(await response.json())
}

export async function deleteVocabularyEntry(id: string): Promise<void> {
  await apiRequest(`student/vocabulary/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}
