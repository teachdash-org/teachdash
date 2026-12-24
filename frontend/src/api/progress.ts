import { apiRequest } from './client'

export type ProgressCounts = {
  answerable: number
  correct: number
  wrong: number
  unchecked: number
  unanswered: number
}

export type TeacherProgressLesson = ProgressCounts & {
  lessonId: string
  title: string
  position: number
  open: boolean
}

export type TeacherProgress = {
  lessons: TeacherProgressLesson[]
  total: ProgressCounts
}

// A closed lesson has no count properties in the student's answer.
export type StudentProgressLesson = Partial<ProgressCounts> & {
  lessonId: string
  title: string
  position: number
  open: boolean
}

export type StudentProgress = {
  lessons: StudentProgressLesson[]
  total: ProgressCounts
}

const countKeys = [
  'answerable',
  'correct',
  'wrong',
  'unchecked',
  'unanswered',
] as const

function isCount(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0
}

function readCounts(raw: Record<string, unknown>): ProgressCounts {
  const counts = {} as ProgressCounts
  for (const key of countKeys) {
    if (!isCount(raw[key])) throw new Error('Response is not progress')
    counts[key] = raw[key]
  }
  return counts
}

function readPartialCounts(
  raw: Record<string, unknown>,
): Partial<ProgressCounts> {
  const counts: Partial<ProgressCounts> = {}
  for (const key of countKeys) {
    if (isCount(raw[key])) counts[key] = raw[key]
  }
  return counts
}

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Response is not progress')
  }
  return value as Record<string, unknown>
}

function readLesson(raw: unknown) {
  const item = asRecord(raw)
  if (
    (typeof item.lessonId !== 'string' && typeof item.lessonId !== 'number') ||
    typeof item.title !== 'string' ||
    typeof item.position !== 'number' ||
    typeof item.open !== 'boolean'
  ) {
    throw new Error('Response is not progress')
  }
  return {
    item,
    lesson: {
      lessonId: String(item.lessonId),
      title: item.title,
      position: item.position,
      open: item.open,
    },
  }
}

function readBody(body: unknown) {
  const record = asRecord(body)
  if (!Array.isArray(record.lessons)) {
    throw new Error('Response is not progress')
  }
  return { lessons: record.lessons as unknown[], total: asRecord(record.total) }
}

function coursePath(courseId: string) {
  return `courses/${encodeURIComponent(courseId)}`
}

export async function getStudentProgressForTeacher(
  courseId: string,
  studentId: string,
  signal?: AbortSignal,
): Promise<TeacherProgress> {
  const response = await apiRequest(
    `teacher/${coursePath(courseId)}/students/${encodeURIComponent(studentId)}/progress`,
    { signal },
  )
  const { lessons, total } = readBody(await response.json())
  return {
    lessons: lessons.map((raw) => {
      const { item, lesson } = readLesson(raw)
      return { ...lesson, ...readCounts(item) }
    }),
    total: readCounts(total),
  }
}

export async function getMyProgress(
  courseId: string,
  signal?: AbortSignal,
): Promise<StudentProgress> {
  const response = await apiRequest(
    `student/${coursePath(courseId)}/progress`,
    { signal },
  )
  const { lessons, total } = readBody(await response.json())
  return {
    lessons: lessons.map((raw) => {
      const { item, lesson } = readLesson(raw)
      return { ...lesson, ...readPartialCounts(item) }
    }),
    total: readCounts(total),
  }
}
