import { apiRequest } from './client'
import { toId } from './toId'

// The payload stays untyped until the item editors arrive.
export type Item = {
  id: string
  type: string
  title: string | null
  payload: unknown
  position: number
  version: number
  createdAt: string
  updatedAt: string
  // Hidden from students (items R8).
  teacherOnly: boolean
  // The teacher's hint and limit of attempts (items R12, R13); null is none.
  hint: string | null
  maxAttempts: number | null
}

function toItem(raw: unknown): Item {
  const item = raw as Record<string, unknown> | null
  const id = toId(item?.id)
  if (
    id === undefined ||
    typeof item?.type !== 'string' ||
    typeof item.position !== 'number'
  ) {
    throw new Error('Response is not an item')
  }
  return {
    id,
    type: item.type,
    title: typeof item.title === 'string' ? item.title : null,
    payload: item.payload ?? null,
    position: item.position,
    version: typeof item.version === 'number' ? item.version : 0,
    createdAt: typeof item.createdAt === 'string' ? item.createdAt : '',
    updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : '',
    teacherOnly: item.teacherOnly === true,
    hint: typeof item.hint === 'string' ? item.hint : null,
    maxAttempts:
      typeof item.maxAttempts === 'number' && Number.isInteger(item.maxAttempts)
        ? item.maxAttempts
        : null,
  }
}

function itemsPath(courseId: string, lessonId: string, partId: string) {
  return (
    `teacher/courses/${encodeURIComponent(courseId)}` +
    `/lessons/${encodeURIComponent(lessonId)}` +
    `/parts/${encodeURIComponent(partId)}/items`
  )
}

function itemPath(
  courseId: string,
  lessonId: string,
  partId: string,
  itemId: string,
) {
  return `${itemsPath(courseId, lessonId, partId)}/${encodeURIComponent(itemId)}`
}

// The backend returns the items in position order.
export async function listItems(
  courseId: string,
  lessonId: string,
  partId: string,
  signal?: AbortSignal,
): Promise<Item[]> {
  const response = await apiRequest(itemsPath(courseId, lessonId, partId), {
    signal,
  })
  const body = (await response.json()) as unknown
  if (!Array.isArray(body)) {
    throw new Error('Response is not a list')
  }
  return body.map(toItem)
}

// The most items a part holds (items R1; the backend answers 409 `ITEM_LIMIT_REACHED` past it).
export const ITEM_LIMIT = 50

// A new item has no title unless a draft's first Save gives one; the backend appends it. The
// body carries `title` only when it is not null, so a Theory create stays `{type, payload}`.
export async function createItem(
  courseId: string,
  lessonId: string,
  partId: string,
  type: string,
  payload: unknown,
  title: string | null = null,
): Promise<Item> {
  const response = await apiRequest(itemsPath(courseId, lessonId, partId), {
    method: 'POST',
    body: title === null ? { type, payload } : { type, payload, title },
  })
  return toItem(await response.json())
}

// The backend clamps the position and returns only the moved item.
export async function moveItem(
  courseId: string,
  lessonId: string,
  partId: string,
  itemId: string,
  position: number,
): Promise<Item> {
  const response = await apiRequest(
    `${itemPath(courseId, lessonId, partId, itemId)}/position`,
    { method: 'PATCH', body: { position } },
  )
  return toItem(await response.json())
}

export type PartPlace = {
  courseId: string
  lessonId: string
  partId: string
}

// Moves an item to another part, lesson or course (items R10). No position is sent, so the
// backend appends the item to the target part. Answers the moved item.
export async function moveItemToPart(
  source: PartPlace,
  itemId: string,
  target: PartPlace,
): Promise<Item> {
  const path = itemPath(source.courseId, source.lessonId, source.partId, itemId)
  const response = await apiRequest(`${path}/move`, {
    method: 'POST',
    body: {
      targetCourseId: target.courseId,
      targetLessonId: target.lessonId,
      targetPartId: target.partId,
    },
  })
  return toItem(await response.json())
}

// Saves the title and the whole payload of an item at the version it was read with. The
// title is always sent (the backend clears an omitted one): `null` for an empty field. The
// backend answers the saved item with the next version.
export async function updateItem(
  courseId: string,
  lessonId: string,
  partId: string,
  itemId: string,
  body: { version: number; title: string | null; payload: unknown },
): Promise<Item> {
  const response = await apiRequest(
    itemPath(courseId, lessonId, partId, itemId),
    {
      method: 'PATCH',
      body: {
        version: body.version,
        title: body.title,
        payload: body.payload,
      },
    },
  )
  return toItem(await response.json())
}

export async function deleteItem(
  courseId: string,
  lessonId: string,
  partId: string,
  itemId: string,
): Promise<void> {
  await apiRequest(itemPath(courseId, lessonId, partId, itemId), {
    method: 'DELETE',
  })
}

// Hides an item from students, or shows it again (items R8). No body; a repeat answers 200.
// The answer is the whole item at its unchanged `version`.
export async function setItemTeacherOnly(
  courseId: string,
  lessonId: string,
  partId: string,
  itemId: string,
  teacherOnly: boolean,
): Promise<Item> {
  const response = await apiRequest(
    `${itemPath(courseId, lessonId, partId, itemId)}/teacher-only`,
    { method: teacherOnly ? 'PUT' : 'DELETE' },
  )
  return toItem(await response.json())
}

// Sets the hint of an item, or removes it with `null` (items R13). The answer is the whole
// item at its unchanged `version`.
export async function setItemHint(
  courseId: string,
  lessonId: string,
  partId: string,
  itemId: string,
  text: string | null,
): Promise<Item> {
  const response = await apiRequest(
    `${itemPath(courseId, lessonId, partId, itemId)}/hint`,
    text === null ? { method: 'DELETE' } : { method: 'PUT', body: { text } },
  )
  return toItem(await response.json())
}

// Sets the number of attempts of an item, or removes the limit with `null` (items R12). The
// answer is the whole item at its unchanged `version`.
export async function setItemAttempts(
  courseId: string,
  lessonId: string,
  partId: string,
  itemId: string,
  maxAttempts: number | null,
): Promise<Item> {
  const response = await apiRequest(
    `${itemPath(courseId, lessonId, partId, itemId)}/attempts`,
    maxAttempts === null
      ? { method: 'DELETE' }
      : { method: 'PUT', body: { maxAttempts } },
  )
  return toItem(await response.json())
}
