// The teacher's earlier check of an answer that was sent again (`answers` R22).
export type PreviousReview = {
  result: string | null
  checkedAt: string | null
  comment: string | null
  commentedAt: string | null
  answerSubmittedAt: string | null
}

const textOrNull = (value: unknown) =>
  typeof value === 'string' ? value : null

// Tolerant: anything but an object is no earlier check, a part of the wrong type is no part.
export function readPreviousReview(raw: unknown): PreviousReview | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const entry = raw as Record<string, unknown>
  return {
    result: textOrNull(entry.result),
    checkedAt: textOrNull(entry.checkedAt),
    comment: textOrNull(entry.comment),
    commentedAt: textOrNull(entry.commentedAt),
    answerSubmittedAt: textOrNull(entry.answerSubmittedAt),
  }
}
