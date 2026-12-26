// The number of each item students see: its place among them in its part, from 1. A hidden
// item takes none. The counters of the teacher's live page and the names of following use it
// alike (web-live-lesson R7, R10, R11).
export function itemPlaces(
  items: readonly { id: string; teacherOnly?: boolean }[],
): ReadonlyMap<string, number> {
  return new Map(
    items
      .filter((item) => !item.teacherOnly)
      .map((item, index) => [item.id, index + 1]),
  )
}
