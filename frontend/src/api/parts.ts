import { apiRequest } from './client'
import { toId } from './toId'

export type Part = {
  id: string
  title: string
  position: number
  createdAt: string
  updatedAt: string
}

function toPart(raw: unknown): Part {
  const item = raw as Record<string, unknown> | null
  const id = toId(item?.id)
  if (
    id === undefined ||
    typeof item?.title !== 'string' ||
    typeof item.position !== 'number'
  ) {
    throw new Error('Response is not a part')
  }
  return {
    id,
    title: item.title,
    position: item.position,
    createdAt: typeof item.createdAt === 'string' ? item.createdAt : '',
    updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : '',
  }
}

function partsPath(courseId: string, lessonId: string) {
  return `teacher/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}/parts`
}

function partPath(courseId: string, lessonId: string, partId: string) {
  return `${partsPath(courseId, lessonId)}/${encodeURIComponent(partId)}`
}

// The backend returns the parts in position order.
export async function listParts(
  courseId: string,
  lessonId: string,
  signal?: AbortSignal,
): Promise<Part[]> {
  const response = await apiRequest(partsPath(courseId, lessonId), { signal })
  const body = (await response.json()) as unknown
  if (!Array.isArray(body)) {
    throw new Error('Response is not a list')
  }
  return body.map(toPart)
}

export async function createPart(
  courseId: string,
  lessonId: string,
  title: string,
): Promise<Part> {
  const response = await apiRequest(partsPath(courseId, lessonId), {
    method: 'POST',
    body: { title },
  })
  return toPart(await response.json())
}

export async function renamePart(
  courseId: string,
  lessonId: string,
  partId: string,
  title: string,
): Promise<Part> {
  const response = await apiRequest(partPath(courseId, lessonId, partId), {
    method: 'PATCH',
    body: { title },
  })
  return toPart(await response.json())
}

// The backend clamps the position and returns only the moved part.
export async function movePart(
  courseId: string,
  lessonId: string,
  partId: string,
  position: number,
): Promise<Part> {
  const response = await apiRequest(
    `${partPath(courseId, lessonId, partId)}/position`,
    { method: 'PATCH', body: { position } },
  )
  return toPart(await response.json())
}

export async function deletePart(
  courseId: string,
  lessonId: string,
  partId: string,
): Promise<void> {
  await apiRequest(partPath(courseId, lessonId, partId), { method: 'DELETE' })
}
