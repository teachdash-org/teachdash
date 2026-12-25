// The `?q=&page=` of a searched and paged list (web-admin-teachers R6, web-vocabulary R1).

// The backend's `q` limit, in UTF-16 units (`String.length`).
export const MAX_QUERY = 200
// A page number is 1 to 999999 in ASCII digits; anything else reads as page 1.
export const PAGE_PATTERN = /^[1-9][0-9]{0,5}$/

// Trimmed and cut to 200 UTF-16 units, never in the middle of a surrogate pair.
export function readQuery(raw: string | null): string {
  let text = (raw ?? '').trim()
  if (text.length > MAX_QUERY) {
    text = text.slice(0, MAX_QUERY)
    const last = text.charCodeAt(text.length - 1)
    if (last >= 0xd800 && last <= 0xdbff) {
      text = text.slice(0, -1)
    }
    text = text.trimEnd()
  }
  return text
}

export function readPage(raw: string | null): number {
  return raw !== null && PAGE_PATTERN.test(raw) ? Number(raw) : 1
}
