import { useCallback, useEffect, useRef, useState } from 'react'
import { getStudent, type Student } from '../api/teacherStudents'

// The students of the latest add, shown first until the next search or page change
// (web-teacher-students R11). One who is not on the shown page is read by id after every list
// answer and kept beside the page; the list never waits for it.
export function usePinnedStudents(
  // A lookup failed, so the student is no longer pinned. Called while their row is still on the
  // screen. Must keep its identity across renders.
  onLost: (id: string) => void,
) {
  const [pinnedIds, setPinnedIds] = useState<string[]>([])
  // Their data beside the page: a lookup's answer, or the row the last list answer had.
  const [beside, setBeside] = useState<Record<string, Student>>({})
  // The same ids for the calls that come from a request's answer.
  const pinned = useRef<string[]>([])
  // The token of each id's newest lookup; any other answer is outdated.
  const lookups = useRef(new Map<string, number>())
  const sent = useRef(0)
  const mounted = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const setPins = useCallback((ids: string[]) => {
    pinned.current = ids
    setPinnedIds(ids)
  }, [])

  // A new add, or (with no ids) a view change: everything sent before is outdated.
  const pin = useCallback(
    (ids: string[]) => {
      lookups.current.clear()
      setPins(ids)
      setBeside({})
    },
    [setPins],
  )

  const unpin = useCallback(
    (id: string) => {
      lookups.current.delete(id)
      setPins(pinned.current.filter((item) => item !== id))
      setBeside((current) => {
        const rest = { ...current }
        delete rest[id]
        return rest
      })
    },
    [setPins],
  )

  // A corrected address: the kept row takes it, and a lookup sent before is outdated.
  const patch = useCallback((id: string, change: Partial<Student>) => {
    lookups.current.delete(id)
    setBeside((current) =>
      current[id]
        ? { ...current, [id]: { ...current[id], ...change } }
        : current,
    )
  }, [])

  const lookUp = useCallback(
    async (id: string) => {
      const token = ++sent.current
      lookups.current.set(id, token)
      const current = () => mounted.current && lookups.current.get(id) === token
      try {
        const student = await getStudent(id)
        if (current()) {
          setBeside((kept) => ({ ...kept, [id]: student }))
        }
      } catch {
        if (current()) {
          onLost(id)
          unpin(id)
        }
      }
    },
    [onLost, unpin],
  )

  // The newest list answer: a pinned student it lacks is looked up.
  const listed = useCallback(
    (items: Student[]) => {
      for (const id of pinned.current) {
        const row = items.find((item) => item.id === id)
        if (row) {
          lookups.current.delete(id)
          setBeside((kept) => ({ ...kept, [id]: row }))
        } else {
          void lookUp(id)
        }
      }
    },
    [lookUp],
  )

  // The rows to show: the pinned students in the order added, then the page's other rows.
  function arrange(items: Student[]): Student[] {
    return [
      ...pinnedIds.flatMap(
        (id) => items.find((item) => item.id === id) ?? beside[id] ?? [],
      ),
      ...items.filter((item) => !pinnedIds.includes(item.id)),
    ]
  }

  return { pinnedIds, arrange, pin, unpin, patch, listed }
}
