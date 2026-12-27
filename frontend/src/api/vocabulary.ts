import { apiRequest } from './client'
import { toId } from './toId'

// The course or lesson an entry came from.
export type VocabularyRef = { id: string; title: string }

// The student's practice of an entry: right answers in a row, and whether it is learned.
export type Practice = { streak: number; learned: boolean }

// A word has a translation in the reader's language; a term, of a course without a target
// language, has a definition in its own (in `translation`).
export type VocabularyKind = 'WORD' | 'TERM'

export type VocabularyEntry = {
  id: string
  text: string
  translation: string
  context: string | null
  // The content language of `text` and `context`, and of a term's `translation`.
  sourceLanguage: string
  // Null when the source is deleted or the course is no longer assigned.
  course: VocabularyRef | null
  lesson: VocabularyRef | null
  addedBy: 'STUDENT' | 'TEACHER'
  // Null when never practised.
  practice: Practice | null
} & (
  | { kind: 'WORD'; translationLanguage: string }
  | { kind: 'TERM'; translationLanguage: null }
)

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

// A word has a translation language and a term has none; anything else is malformed.
function toKind(kind: unknown, translationLanguage: unknown) {
  if (kind === 'WORD' && typeof translationLanguage === 'string') {
    return { kind, translationLanguage } as const
  }
  if (kind === 'TERM' && translationLanguage === null) {
    return { kind, translationLanguage } as const
  }
  throw new Error('Response is not a vocabulary entry')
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
    (item.addedBy !== 'STUDENT' && item.addedBy !== 'TEACHER')
  ) {
    throw new Error('Response is not a vocabulary entry')
  }
  const kind = toKind(item.kind, item.translationLanguage)
  return {
    ...kind,
    id,
    text: item.text,
    translation: item.translation,
    context: item.context,
    sourceLanguage: item.sourceLanguage,
    course: toRef(item.course),
    lesson: toRef(item.lesson),
    addedBy: item.addedBy,
    practice: toPractice(item.practice),
  }
}

// One page of a dictionary in the backend's order: `page` is 0-based, `q` is left out when
// empty. A body that is not `{items, total}`, or one malformed entry, throws: neither an empty
// nor a partial list is ever shown.
async function listEntries(
  base: string,
  {
    page,
    size,
    q,
    kind,
    signal,
  }: {
    kind?: VocabularyKind | 'ALL'
    page: number
    size: number
    q?: string
    signal?: AbortSignal
  },
): Promise<{ items: VocabularyEntry[]; total: number }> {
  const params = new URLSearchParams(kind ? { kind } : undefined)
  params.set('page', String(page))
  params.set('size', String(size))
  if (q) {
    params.set('q', q)
  }
  const response = await apiRequest(`${base}?${params.toString()}`, {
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
  // Where in a lesson the word was met.
  lessonId?: string
  itemId?: string
}

// Adds one entry by hand, the texts as typed. The list is read again after it, so the body
// of the 201 is not needed; a refusal throws the `ApiError` of `apiRequest`.
async function createEntry(
  base: string,
  entry: NewVocabularyEntry,
): Promise<void> {
  await apiRequest(base, { method: 'POST', body: entry })
}

// The fields an edit changed; `{}` when none did.
export type VocabularyChange = Partial<
  Pick<NewVocabularyEntry, 'text' | 'translation' | 'context'>
>

async function updateEntry(
  base: string,
  id: string,
  change: VocabularyChange,
): Promise<VocabularyEntry> {
  const response = await apiRequest(`${base}/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: change,
  })
  return toEntry(await response.json())
}

async function deleteEntry(base: string, id: string): Promise<void> {
  await apiRequest(`${base}/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

// The limits of one import, as the backend counts them (`vocabulary` R10, R11).
export const IMPORT_MAX_LINES = 300
export const IMPORT_MAX_CHARS = 60000

// The size of a pasted text as the backend counts it: the lines with a character that is not
// Unicode White_Space, and all UTF-16 units. Not `trim()`, which differs on U+0085 and U+FEFF.
// A lone CR is not a line break.
export function countImportText(text: string): {
  lines: number
  chars: number
} {
  const lines = text
    .split(/\r?\n/)
    .filter((line) => !/^\p{White_Space}*$/u.test(line)).length
  return { lines, chars: text.length }
}

export type ImportRequest = {
  // Left out when no course is chosen, as for one new entry.
  courseId?: string
  text: string
}

// A line the import did not take: `line` counts from 1, blank lines included.
export type RejectedLine = { line: number; field: string; code: string }

export type ImportReport = {
  added: number
  skipped: number
  rejected: RejectedLine[]
}

function isRejectedLine(value: unknown): value is RejectedLine {
  const item = value as Record<string, unknown> | null
  return (
    typeof item?.line === 'number' &&
    typeof item.field === 'string' &&
    typeof item.code === 'string'
  )
}

// Sends the pasted text unchanged; only the backend reads its lines. Of `added` and `skipped`
// only the number is used. A 200 that is not a report throws, like a failed request.
async function importWords(
  base: string,
  request: ImportRequest,
): Promise<ImportReport> {
  const response = await apiRequest(`${base}/import`, {
    method: 'POST',
    body: request,
  })
  const body = (await response.json()) as Record<string, unknown> | null
  const { added, skipped, rejected } = body ?? {}
  if (
    !Array.isArray(added) ||
    !Array.isArray(skipped) ||
    !Array.isArray(rejected) ||
    !rejected.every(isRejectedLine)
  ) {
    throw new Error('Response is not an import report')
  }
  return { added: added.length, skipped: skipped.length, rejected }
}

// The list and the writes of one dictionary under `base`: the student's own, or a teacher's
// view of a student's.
export function vocabularyApi(base: string) {
  return {
    list: (request: Parameters<typeof listEntries>[1]) =>
      listEntries(base, request),
    create: (entry: NewVocabularyEntry) => createEntry(base, entry),
    update: (id: string, change: VocabularyChange) =>
      updateEntry(base, id, change),
    remove: (id: string) => deleteEntry(base, id),
    importWords: (request: ImportRequest) => importWords(base, request),
  }
}

export type VocabularyApi = ReturnType<typeof vocabularyApi>

export const studentVocabulary = vocabularyApi('student/vocabulary')
export const {
  list: listVocabulary,
  create: createVocabularyEntry,
  update: updateVocabularyEntry,
  remove: deleteVocabularyEntry,
} = studentVocabulary

// The courses the teacher can add an entry for to this student, and the student's native
// language. A malformed body throws.
export async function listStudentVocabularyCourses(studentId: string) {
  const response = await apiRequest(
    `teacher/students/${encodeURIComponent(studentId)}/vocabulary/courses?kind=ALL`,
  )
  const body = (await response.json()) as Record<string, unknown> | null
  if (!Array.isArray(body?.courses)) {
    throw new Error('Response is not a list of courses')
  }
  const { nativeLanguage } = body
  return {
    nativeLanguage:
      typeof nativeLanguage === 'string' ? nativeLanguage : undefined,
    courses: body.courses.map((raw) => {
      const item = raw as Record<string, unknown> | null
      const id = toId(item?.id)
      if (
        id === undefined ||
        typeof item?.title !== 'string' ||
        (item.targetLanguage !== null &&
          typeof item.targetLanguage !== 'string')
      ) {
        throw new Error('Response is not a course')
      }
      return {
        id,
        title: item.title,
        targetLanguage: item.targetLanguage as string | null,
      }
    }),
  }
}

export type PracticeMode = 'CHOOSE' | 'TYPE'

export type LanguagePair = {
  sourceLanguage: string
  translationLanguage: string
}

// The words of one language pair of the dictionary.
export type PracticePair = LanguagePair & { total: number; learned: number }

export type PracticeTask = {
  entryId: string
  // The word in `CHOOSE`, the translation in `TYPE`.
  prompt: string
  // The four translations of a `CHOOSE` task.
  options?: string[]
}

export type PracticeBatch = {
  pairs: PracticePair[]
  // The pair of the tasks, the default one when none was asked for; null with no words.
  languages: LanguagePair | null
  tasks: PracticeTask[]
}

function toLanguages(raw: Record<string, unknown>): LanguagePair {
  const { sourceLanguage, translationLanguage } = raw
  if (
    typeof sourceLanguage !== 'string' ||
    typeof translationLanguage !== 'string'
  ) {
    throw new Error('Response is not a practice batch')
  }
  return { sourceLanguage, translationLanguage }
}

function toPair(raw: unknown): PracticePair {
  const pair = (raw ?? {}) as Record<string, unknown>
  if (typeof pair.total !== 'number' || typeof pair.learned !== 'number') {
    throw new Error('Response is not a practice batch')
  }
  return { ...toLanguages(pair), total: pair.total, learned: pair.learned }
}

function toTask(raw: unknown, mode: PracticeMode): PracticeTask {
  const task = (raw ?? {}) as Record<string, unknown>
  const entryId = toId(task.entryId)
  if (entryId === undefined || typeof task.prompt !== 'string') {
    throw new Error('Response is not a practice batch')
  }
  if (mode === 'TYPE') return { entryId, prompt: task.prompt }
  const { options } = task
  if (
    !Array.isArray(options) ||
    options.length !== 4 ||
    !options.every((option) => typeof option === 'string')
  ) {
    throw new Error('Response is not a practice batch')
  }
  return { entryId, prompt: task.prompt, options: options as string[] }
}

// The next tasks of the trainer, of the asked pair or of the default one. A body that is not a
// batch throws; a refusal throws the `ApiError` of `apiRequest`.
export async function getPracticeBatch({
  mode,
  languages,
}: {
  mode: PracticeMode
  languages?: LanguagePair
}): Promise<PracticeBatch> {
  const params = new URLSearchParams({ mode })
  if (languages) {
    params.set('sourceLanguage', languages.sourceLanguage)
    params.set('translationLanguage', languages.translationLanguage)
  }
  const response = await apiRequest(
    `student/vocabulary/practice?${params.toString()}`,
  )
  const body = (await response.json()) as Record<string, unknown> | null
  if (!Array.isArray(body?.pairs) || !Array.isArray(body.tasks)) {
    throw new Error('Response is not a practice batch')
  }
  const tasks = body.tasks.map((task) => toTask(task, mode))
  return {
    pairs: body.pairs.map(toPair),
    // Tasks need their languages; a batch of no words has none.
    languages:
      tasks.length === 0 && body.sourceLanguage == null
        ? null
        : toLanguages(body),
    tasks,
  }
}

// What the backend says about one answer.
export type PracticeResult = Practice & { correct: boolean; expected: string }

// Stores one answer, as given. A 200 that is not a result throws, like a failed request.
export async function answerPractice(
  entryId: string,
  { mode, answer }: { mode: PracticeMode; answer: string },
): Promise<PracticeResult> {
  const response = await apiRequest(
    `student/vocabulary/${encodeURIComponent(entryId)}/practice`,
    { method: 'POST', body: { mode, answer } },
  )
  const body = (await response.json()) as Record<string, unknown> | null
  const { correct, expected, streak, learned } = body ?? {}
  if (
    typeof correct !== 'boolean' ||
    typeof expected !== 'string' ||
    typeof streak !== 'number' ||
    typeof learned !== 'boolean'
  ) {
    throw new Error('Response is not a practice result')
  }
  return { correct, expected, streak, learned }
}
