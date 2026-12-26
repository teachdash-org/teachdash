import { apiRequest } from './client'
import { toId } from './toId'

export const MAX_DRAFT_PAGES = 40

const DRAFT_STATUSES = [
  'queued',
  'running',
  'done',
  'failed',
  'cancelled',
] as const
const PAGE_STATUSES = ['pending', 'running', 'done', 'failed'] as const

export type PageDraftStatus = (typeof DRAFT_STATUSES)[number]
export type DraftedPageStatus = (typeof PAGE_STATUSES)[number]

export type PageDraftSummary = {
  draftId: string
  courseId: string
  lessonId: string
  status: PageDraftStatus
  createdAt: string
}

export type PageDraftList = {
  // Newest first.
  drafts: PageDraftSummary[]
  // The pages that cannot be drafted again.
  draftedPages: number[]
}

export type DraftedPage = {
  n: number
  status: DraftedPageStatus
  partId: string | null
  // `saved` leaves out the images, `failed` counts the blocks not saved.
  items: { saved: number; asImage: number; failed: number }
  imageItemIds: string[]
  failureCode: string | null
}

export type PageDraft = {
  status: PageDraftStatus
  pages: DraftedPage[]
}

type Body = Record<string, unknown> | null | undefined

function invalid() {
  return new Error('Response is not a page draft')
}

function isPageNumber(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) > 0
}

function isCount(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0
}

function toOneOf<T extends string>(values: readonly T[], value: unknown): T {
  if (!values.includes(value as T)) throw invalid()
  return value as T
}

function requireId(value: unknown): string {
  const id = toId(value)
  if (id === undefined) throw invalid()
  return id
}

function toSummary(value: unknown): PageDraftSummary {
  const body = value as Body
  if (typeof body?.createdAt !== 'string') throw invalid()
  return {
    draftId: requireId(body.draftId),
    courseId: requireId(body.courseId),
    lessonId: requireId(body.lessonId),
    status: toOneOf(DRAFT_STATUSES, body.status),
    createdAt: body.createdAt,
  }
}

function toCounts(value: unknown): DraftedPage['items'] {
  const items = value as Body
  if (
    !isCount(items?.saved) ||
    !isCount(items.asImage) ||
    !isCount(items.failed)
  ) {
    throw invalid()
  }
  return { saved: items.saved, asImage: items.asImage, failed: items.failed }
}

function toDraftedPage(value: unknown): DraftedPage {
  const page = value as Body
  const failureCode = page?.failureCode ?? null
  if (
    !isPageNumber(page?.n) ||
    !Array.isArray(page.imageItemIds) ||
    (failureCode !== null && typeof failureCode !== 'string')
  ) {
    throw invalid()
  }
  return {
    n: page.n,
    status: toOneOf(PAGE_STATUSES, page.status),
    partId: page.partId == null ? null : requireId(page.partId),
    items: toCounts(page.items),
    imageItemIds: page.imageItemIds.map(requireId),
    failureCode,
  }
}

const draftPath = (importId: string) =>
  `teacher/imports/${encodeURIComponent(importId)}`

const oneDraftPath = (importId: string, draftId: string) =>
  `${draftPath(importId)}/drafts/${encodeURIComponent(draftId)}`

// Answers the id of the new draft.
export async function startPageDraft(
  importId: string,
  request: { courseId: string; lessonId: string; pages: number[] },
): Promise<string> {
  const response = await apiRequest(`${draftPath(importId)}/draft`, {
    method: 'POST',
    body: request,
  })
  return requireId(((await response.json()) as Body)?.draftId)
}

export async function listPageDrafts(
  importId: string,
  signal?: AbortSignal,
): Promise<PageDraftList> {
  const response = await apiRequest(`${draftPath(importId)}/drafts`, {
    signal,
  })
  const body = (await response.json()) as Body
  if (
    !Array.isArray(body?.drafts) ||
    !Array.isArray(body.draftedPages) ||
    !body.draftedPages.every(isPageNumber)
  ) {
    throw invalid()
  }
  return {
    drafts: body.drafts.map(toSummary),
    draftedPages: body.draftedPages,
  }
}

export async function getPageDraft(
  importId: string,
  draftId: string,
  signal?: AbortSignal,
): Promise<PageDraft> {
  const response = await apiRequest(oneDraftPath(importId, draftId), {
    signal,
  })
  const body = (await response.json()) as Body
  if (!Array.isArray(body?.pages)) throw invalid()
  return {
    status: toOneOf(DRAFT_STATUSES, body.status),
    pages: body.pages.map(toDraftedPage),
  }
}

// Also answers 204 for a draft that has ended.
export async function cancelPageDraft(
  importId: string,
  draftId: string,
): Promise<void> {
  await apiRequest(oneDraftPath(importId, draftId), { method: 'DELETE' })
}
