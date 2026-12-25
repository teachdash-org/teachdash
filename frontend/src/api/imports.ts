import {
  browserImageEngine,
  prepareImageWith,
  sniffImageType,
  UnsupportedImageError,
  type ImageEngine,
} from '../media/prepareImage'
import { apiRequest } from './client'
import { uploadMedia, type UploadedMedia } from './media'
import { toId } from './toId'

const IMPORTS = 'teacher/imports'
// The longest side and the JPEG quality of an image sent for import.
const IMPORT_MAX_SIDE = 4000
const IMPORT_JPEG_QUALITY = 0.92
export const PDF_TYPE = 'application/pdf'

export type ImportStatus = 'ready' | 'processing' | 'failed'

export type ImportTypeLimit = {
  contentType: string
  maxBytes: number
}

export type ImportLimits = {
  types: ImportTypeLimit[]
  quotaBytes: number
  usedBytes: number
  maxImports: number
  usedImports: number
  retentionDays: number
}

export type ImportSummary = {
  id: string
  contentType: string
  status: ImportStatus
  // Null while the pages are not counted yet.
  pageCount: number | null
  createdAt: string
  expiresAt: string
}

export type ImportPageInfo = {
  n: number
  // The stored pixels.
  width: number
  height: number
}

export type ImportDetail = {
  id: string
  status: ImportStatus
  pageCount: number | null
  // Empty unless the import is ready.
  pages: ImportPageInfo[]
  createdAt: string
  expiresAt: string
  failureCode?: string
  pagesRendered?: number
}

export type ImportList = { items: ImportSummary[]; total: number }

type Body = Record<string, unknown> | null | undefined

function toLimits(value: unknown): ImportLimits {
  const body = value as Body
  const types = body?.types
  if (
    !Array.isArray(types) ||
    !types.every((type: Body) => {
      return (
        typeof type?.contentType === 'string' && Number.isFinite(type.maxBytes)
      )
    }) ||
    !Number.isFinite(body?.quotaBytes) ||
    !Number.isFinite(body?.usedBytes) ||
    !Number.isFinite(body?.maxImports) ||
    !Number.isFinite(body?.usedImports) ||
    !Number.isFinite(body?.retentionDays)
  ) {
    throw new Error('Response is not import limits')
  }
  return body as ImportLimits
}

// A date the pages can format: `Intl` throws on anything else.
function isDate(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value))
}

function isStatus(value: unknown): value is ImportStatus {
  return value === 'ready' || value === 'processing' || value === 'failed'
}

// What the list and the detail share. An absent `pageCount` reads as null.
function toImport(value: unknown) {
  const body = value as Body
  const id = toId(body?.id)
  const pageCount = body?.pageCount ?? null
  if (
    id === undefined ||
    !isStatus(body?.status) ||
    (pageCount !== null && typeof pageCount !== 'number') ||
    !isDate(body.createdAt) ||
    !isDate(body.expiresAt)
  ) {
    throw new Error('Response is not an import')
  }
  return {
    id,
    status: body.status,
    pageCount: pageCount as number | null,
    createdAt: body.createdAt,
    expiresAt: body.expiresAt,
  }
}

function toSummary(value: unknown): ImportSummary {
  const summary = toImport(value)
  const { contentType } = value as Record<string, unknown>
  if (typeof contentType !== 'string') {
    throw new Error('Response is not an import')
  }
  return { ...summary, contentType }
}

function isPositiveInteger(value: unknown) {
  return Number.isInteger(value) && (value as number) > 0
}

function toPage(value: unknown): ImportPageInfo {
  const page = value as Body
  if (
    !isPositiveInteger(page?.n) ||
    !isPositiveInteger(page?.width) ||
    !isPositiveInteger(page?.height)
  ) {
    throw new Error('Response is not an import')
  }
  const { n, width, height } = page as ImportPageInfo
  return { n, width, height }
}

function toDetail(value: unknown): ImportDetail {
  const detail: ImportDetail = { ...toImport(value), pages: [] }
  const { pages, failureCode, pagesRendered } = value as Record<string, unknown>
  if (detail.status === 'ready') {
    if (!Array.isArray(pages) || pages.length === 0) {
      throw new Error('Response is not an import')
    }
    detail.pages = pages.map(toPage)
  }
  if (typeof failureCode === 'string') {
    detail.failureCode = failureCode
  }
  if (typeof pagesRendered === 'number') {
    detail.pagesRendered = pagesRendered
  }
  return detail
}

export async function getImportLimits(
  signal?: AbortSignal,
): Promise<ImportLimits> {
  const response = await apiRequest(`${IMPORTS}/limits`, { signal })
  return toLimits(await response.json())
}

// `page` is 0-based, newest first. A body that is not `{items, total}`, or one malformed
// item, throws.
export async function listImports({
  page,
  size,
  signal,
}: {
  page: number
  size: number
  signal?: AbortSignal
}): Promise<ImportList> {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  const response = await apiRequest(`${IMPORTS}?${params.toString()}`, {
    signal,
  })
  const body = (await response.json()) as Body
  if (!Array.isArray(body?.items) || typeof body.total !== 'number') {
    throw new Error('Response is not a page')
  }
  return { items: body.items.map(toSummary), total: body.total }
}

export async function getImport(
  id: string,
  signal?: AbortSignal,
): Promise<ImportDetail> {
  const response = await apiRequest(`${IMPORTS}/${encodeURIComponent(id)}`, {
    signal,
  })
  return toDetail(await response.json())
}

export async function deleteImport(id: string): Promise<void> {
  await apiRequest(`${IMPORTS}/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}

// As `uploadMedia`: progress, abort and the same errors.
export function uploadImport(
  file: Blob,
  options?: Parameters<typeof uploadMedia>[2],
): Promise<UploadedMedia> {
  return uploadMedia(`/api/${IMPORTS}`, file, options)
}

export function pageImageUrl(id: string, n: number): string {
  return `/api/${IMPORTS}/${encodeURIComponent(id)}/pages/${n}/image`
}

// A file that is not of a listed type by its first bytes. A JPEG or PNG the browser cannot
// read rejects with `UnsupportedImageError` instead.
export class ImportTypeError extends Error {
  constructor() {
    super('The file type cannot be imported.')
    this.name = 'ImportTypeError'
  }
}

async function isPdf(file: Blob) {
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer())
  // One byte per character, so the positions are the file's.
  return String.fromCharCode(...head).includes('%PDF-')
}

// What is sent for a picked file: a JPEG or PNG re-encoded upright, without Exif and at most
// 4000 px long, or the bytes of a PDF when `types` lists it. Always a plain `Blob` of the
// sniffed type, never the `File`, so its name does not leave the browser.
export async function prepareImportImage(
  file: Blob,
  types: readonly string[],
  engine: ImageEngine = browserImageEngine,
): Promise<Blob> {
  let type: string | undefined
  try {
    type = sniffImageType(new Uint8Array(await file.slice(0, 16).arrayBuffer()))
    if (!type && (await isPdf(file))) type = PDF_TYPE
  } catch (error) {
    throw new UnsupportedImageError(error)
  }
  if (type === 'image/jpeg' || type === 'image/png') {
    return prepareImageWith(file, engine, {
      maxSide: IMPORT_MAX_SIDE,
      quality: IMPORT_JPEG_QUALITY,
    })
  }
  if (type === PDF_TYPE && types.includes(PDF_TYPE)) {
    return file.slice(0, file.size, PDF_TYPE)
  }
  throw new ImportTypeError()
}
