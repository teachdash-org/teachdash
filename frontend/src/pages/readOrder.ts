// The order of a page's requests: which outcome is still new enough to change the page.
export function createReadOrder() {
  let last = 0
  // The start of the newest applied read, and when the last read was applied.
  let held = 0
  let appliedAt = 0
  const next = () => ++last
  return {
    // The number of a request as it starts, or of a write as it answers.
    next,
    // Whether the read that started at `start` is applied: not when a newer one is held.
    take(start: number) {
      if (start < held) return false
      held = start
      appliedAt = next()
      return true
    },
    // Whether a read was applied since the request started, also one that started before it.
    appliedSince: (start: number) => appliedAt > start,
    // The start of the newest applied read, 0 before the first.
    newestRead: () => held,
  }
}
