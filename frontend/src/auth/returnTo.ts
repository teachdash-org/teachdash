// The page a login goes back to after it was started there (web-auth R15, R16). It is
// kept in the tab's `sessionStorage` only, with the link token, which never goes into the
// URL of the login page. No function here throws or logs: a failing storage leaves the
// login as it is without a return.

const KEY = 'returnTo'

const ALLOWED_PATHS = ['/join'] as const

export function saveReturnTo(
  path: (typeof ALLOWED_PATHS)[number],
  token: string,
): void {
  try {
    // Removed first: a failed write leaves no older token behind.
    sessionStorage.removeItem(KEY)
    sessionStorage.setItem(KEY, JSON.stringify({ path, token }))
  } catch {
    // Blocked or full storage.
  }
}

// Reads and removes the value. Returns the target of an allowed one, built from the
// allow-list entry, with the token in the fragment.
export function takeReturnTo(): string | undefined {
  try {
    const raw = sessionStorage.getItem(KEY)
    sessionStorage.removeItem(KEY)
    const value = JSON.parse(raw ?? 'null') as {
      path?: unknown
      token?: unknown
    } | null
    const path = ALLOWED_PATHS.find((allowed) => allowed === value?.path)
    const token = value?.token
    if (path === undefined || typeof token !== 'string' || token === '') {
      return undefined
    }
    return `${path}#${new URLSearchParams({ token }).toString()}`
  } catch {
    return undefined
  }
}

export function clearReturnTo(): void {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    // Blocked storage.
  }
}
