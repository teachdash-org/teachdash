import { isBlank } from '../isBlank'
import { mediaUrl } from '../image/project'

export { mediaUrl }

// The payload of an audio item as the Editor holds it: `{mediaId, script?, scriptHidden?}`. A
// draft has no `mediaId`.
export type AudioPayload = {
  mediaId?: unknown
  script?: unknown
  scriptHidden?: unknown
}

// The content of an audio item for a student (item-audio R1): the url of the file and the
// script, which is left out when it is hidden or blank. `{}` when there is no usable file.
export type AudioContent = { url?: string; script?: string }

const CANONICAL_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

const objectOf = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}

// Total over `null` and unknown shapes, never throwing. The script is passed as typed.
export function project(payload: unknown): AudioContent {
  const { mediaId, script, scriptHidden } = objectOf(payload)
  const content: AudioContent = {}
  if (typeof mediaId === 'string' && CANONICAL_UUID.test(mediaId)) {
    content.url = mediaUrl(mediaId)
    if (
      typeof script === 'string' &&
      !isBlank(script) &&
      scriptHidden !== true
    ) {
      content.script = script
    }
  }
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

// The row's text: the first non-blank line of the script, else "" (the row then shows the
// type's name alone).
export function outlineText(payload: unknown): string {
  const { script } = objectOf(payload)
  if (typeof script !== 'string') return ''
  const line = script.split(/\r\n|\r|\n/).find((each) => !isBlank(each))
  return line === undefined ? '' : cut(line)
}
