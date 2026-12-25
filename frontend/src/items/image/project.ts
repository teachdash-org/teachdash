import { isBlank } from '../isBlank'

// The payload of an image item as the Editor holds it: `{mediaId, caption?, alt?}`. A draft has
// no `mediaId`.
export type ImagePayload = {
  mediaId?: unknown
  caption?: unknown
  alt?: unknown
}

// The content of an image item for a student (item-image R1): the url of the file and the two
// texts, each only when it is not blank. `{}` when there is no usable image.
export type ImageContent = { url?: string; caption?: string; alt?: string }

// A canonical lowercase UUID: the only form of a media id the views trust.
export const CANONICAL_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export const mediaUrl = (mediaId: string) => `/api/media/${mediaId}`

const objectOf = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}

// Total over `null` and unknown shapes, never throwing. Strings are passed as typed.
export function project(payload: unknown): ImageContent {
  const { mediaId, caption, alt } = objectOf(payload)
  const content: ImageContent = {}
  if (typeof mediaId === 'string' && CANONICAL_UUID.test(mediaId)) {
    content.url = mediaUrl(mediaId)
  }
  if (typeof caption === 'string' && !isBlank(caption)) {
    content.caption = caption
  }
  if (typeof alt === 'string' && !isBlank(alt)) content.alt = alt
  return content
}

// `text` cut of the whitespace `isBlank` knows at both ends, never by `trim()`, which differs
// at U+00A0 and a few more.
function cut(text: string): string {
  let start = 0
  let end = text.length
  while (start < end && isBlank(text[start])) start += 1
  while (end > start && isBlank(text[end - 1])) end -= 1
  return text.slice(start, end)
}

function firstLineOf(value: unknown): string {
  if (typeof value !== 'string') return ''
  const line = value.split(/\r\n|\r|\n/).find((each) => !isBlank(each))
  return line === undefined ? '' : cut(line)
}

// The row's text: the first non-blank line of the caption, else of the alt text, else "" (the
// row then shows the type's name alone).
export function outlineText(payload: unknown): string {
  const { caption, alt } = objectOf(payload)
  return firstLineOf(caption) || firstLineOf(alt)
}
