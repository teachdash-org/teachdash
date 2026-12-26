import type { DraftedPage, PageDraft, PageDraftStatus } from '../api/pageDrafts'
import type { DraftPageState } from '../ui/PageDraftPanel'

export const isDraftActive = (status: PageDraftStatus) =>
  status === 'queued' || status === 'running'

// The failures the region mode already has a text for.
const REGION_CODES = [
  'LLM_LIMIT_REACHED',
  'LLM_BUDGET_EXHAUSTED',
  'LLM_UNAVAILABLE',
  'PAGE_UNREADABLE',
] as const

const DRAFT_CODES = [
  'LESSON_FULL',
  'LIBRARY_FULL',
  'LLM_TIMEOUT',
  'LLM_PROVIDER_ERROR',
  'LAYOUT_INVALID',
  'LESSON_DELETED',
  'TEACHER_INACTIVE',
  'IMPORT_DRAFT_FAILED',
] as const

export function failureKey(code: string) {
  const region = REGION_CODES.find((known) => known === code)
  if (region) return `imports.region.errors.${region}` as const
  const own = DRAFT_CODES.find((known) => known === code)
  return `imports.pages.failure.${own ?? 'IMPORT_DRAFT_FAILED'}` as const
}

// The code a failed draft stopped with: that of its last page.
export function stopCode({ status, pages }: PageDraft) {
  if (status !== 'failed') return undefined
  return pages.at(-1)?.failureCode ?? 'IMPORT_DRAFT_FAILED'
}

export function rowState(draft: PageDraft, page: DraftedPage): DraftPageState {
  if (page.status === 'running') return 'running'
  // A page with a part has something added, also when it then failed.
  if (page.status === 'done' || page.partId !== null) return 'done'
  if (page.status === 'pending') {
    return isDraftActive(draft.status) ? 'pending' : 'notAdded'
  }
  return page.failureCode === stopCode(draft) ? 'notAdded' : 'failed'
}

// The failure text of a row. The code the draft stopped with is said once, not per page.
export function rowFailure(draft: PageDraft, page: DraftedPage) {
  const state = rowState(draft, page)
  if (!page.failureCode || (state !== 'failed' && state !== 'done')) {
    return undefined
  }
  return failureKey(page.failureCode)
}

export const finishedPages = ({ pages }: PageDraft) =>
  pages.filter((page) => page.status === 'done' || page.status === 'failed')
    .length

// Whether a page cannot be drafted again.
export const isClaimed = (draft: PageDraft, page: DraftedPage) =>
  rowState(draft, page) !== 'failed' && rowState(draft, page) !== 'notAdded'

export const runningPage = (draft: PageDraft) =>
  draft.pages.find((page) => page.status === 'running')?.n

// Whether there is still something to read.
export const isFollowed = (draft: PageDraft) =>
  isDraftActive(draft.status) ||
  (draft.status === 'cancelled' && runningPage(draft) !== undefined)
