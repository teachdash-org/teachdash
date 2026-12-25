import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import { listItems, type Item } from '../api/items'
import type { Part } from '../api/parts'

// Where a `?item` id stands among the parts of the lesson (the editor pane reads it):
// found in a loaded part; unresolved while a part is loading (EP3); unknown once every part
// answered (EP4, the id is dropped); kept while a part failed and none is loading (EP5).
export type Resolution =
  | { kind: 'found'; partId: string; item: Item; index: number; count: number }
  | { kind: 'loading' }
  | { kind: 'unknown' }
  | { kind: 'failed' }

// How an items request answered: the list, a failure, a 404 (the part may be gone), or
// dropped for a newer request or an unmount.
export type ItemsAnswer = 'loaded' | 'failed' | 'notFound' | 'stale'

export type PartItems =
  | { status: 'loading' }
  | { status: 'failed'; retrying?: boolean }
  | {
      status: 'ready'
      items: Item[]
      // A notice above the rows: the reload after a move failed (M2, "Try again" keeps the
      // rows) or the item was gone (M3).
      notice?: 'reloadFailed' | 'gone'
      retrying?: boolean
    }

// The items of every part of the lesson. Each part has its own request, state and sequence
// number: a part's answer never touches another part's state, a newer request of the same
// part drops an older answer, and no answer lands after unmount. A 401 is handled by the API
// client (the session-ended flow), so a failure here only marks the part as failed.
//
// `partBusy` tells whether a part action holds the page; the hook's own guard (`hold`) is the
// one in-flight guard of every item request of any part, and it excludes part actions in the
// other direction through `busy`. `partNotFound` hears of a first load answered 404: the
// part may be gone (R1-S38).
export function useItems(
  courseId: string,
  lessonId: string,
  parts: Part[] | undefined,
  partBusy: () => boolean,
  partNotFound?: (partId: string) => void,
) {
  const [state, setState] = useState<Readonly<Record<string, PartItems>>>({})
  const mounted = useRef(false)
  // Parts whose items were requested or placed (a part created later is placed empty).
  const known = useRef(new Set<string>())
  const seq = useRef(new Map<string, number>())
  const held = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // `keep`: the part shows rows, so a failure keeps them under the notice "reloadFailed".
  // `notice`: what stays above the rows when the answer is good (the gone item, M3).
  // Resolves how the request answered; 'stale' when a newer request or an unmount drops it.
  async function request(
    partId: string,
    keep = false,
    notice?: 'gone',
  ): Promise<ItemsAnswer> {
    const mine = (seq.current.get(partId) ?? 0) + 1
    seq.current.set(partId, mine)
    let list: Item[] | undefined
    let notFound = false
    try {
      list = await listItems(courseId, lessonId, partId)
    } catch (failure) {
      list = undefined
      notFound = failure instanceof ApiError && failure.status === 404
    }
    if (!mounted.current || seq.current.get(partId) !== mine) return 'stale'
    setState((current) => {
      const entry = current[partId]
      if (list) {
        return {
          ...current,
          [partId]: { status: 'ready', items: list, notice },
        }
      }
      return {
        ...current,
        [partId]:
          keep && entry?.status === 'ready'
            ? { status: 'ready', items: entry.items, notice: 'reloadFailed' }
            : { status: 'failed' },
      }
    })
    return list ? 'loaded' : notFound ? 'notFound' : 'failed'
  }

  // Every part that has no state yet loads once, all in parallel.
  useEffect(() => {
    if (parts === undefined) return
    const fresh = parts.filter((part) => !known.current.has(part.id))
    if (fresh.length === 0) return
    for (const part of fresh) known.current.add(part.id)
    setState((current) => ({
      ...current,
      ...Object.fromEntries(
        fresh.map((part) => [part.id, { status: 'loading' } as PartItems]),
      ),
    }))
    for (const part of fresh) {
      void request(part.id).then((answer) => {
        if (answer === 'notFound') partNotFound?.(part.id)
      })
    }
    // The requests read the course and lesson of this mount; the page is keyed by them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parts])

  // The one in-flight guard: the release function, or undefined when an item request or a
  // part action already holds the page.
  function hold(): (() => void) | undefined {
    if (held.current || partBusy()) return undefined
    held.current = true
    return () => {
      held.current = false
    }
  }

  // "Try again" of a failed part. Resolves true when the items came back. On a 404 the part
  // may be gone: `whenNotFound` runs under the guard before it is released (R1-S38).
  async function retry(
    partId: string,
    whenNotFound?: () => Promise<unknown>,
  ): Promise<boolean> {
    const release = hold()
    if (!release) return false
    // The failure and its button stay on screen while the request runs; a part that shows
    // rows (a failed reload after a move) keeps them.
    const shown = state[partId]
    const keep = shown?.status === 'ready'
    setState((current) => {
      const entry = current[partId]
      return {
        ...current,
        [partId]:
          entry?.status === 'ready'
            ? { ...entry, retrying: true }
            : { status: 'failed', retrying: true },
      }
    })
    try {
      const answer = await request(partId, keep)
      if (answer === 'notFound' && whenNotFound) await whenNotFound()
      return answer === 'loaded'
    } finally {
      release()
    }
  }

  // A part created after the page loaded has no items: it is ready and empty, with no request.
  function placeEmpty(partId: string) {
    known.current.add(partId)
    seq.current.set(partId, (seq.current.get(partId) ?? 0) + 1)
    setState((current) => ({
      ...current,
      [partId]: { status: 'ready', items: [] },
    }))
  }

  // A created item is the last of its part (the backend appends it): it is placed by its
  // position without a reload, and never twice. The notice of a gone item leaves (R1-S44);
  // that of a failed reload stays (R2-S28).
  function append(partId: string, item: Item) {
    setState((current) => {
      const entry = current[partId]
      if (entry?.status !== 'ready') return current
      if (entry.items.some((other) => other.id === item.id)) return current
      return {
        ...current,
        [partId]: {
          ...entry,
          items: [...entry.items, item],
          notice: entry.notice === 'gone' ? undefined : entry.notice,
        },
      }
    })
  }

  // A saved item takes the place of the row with its id (its title, payload and version),
  // with no list request (M20). A part that is not ready or no longer holds the item is left
  // as it is, and a notice above the rows stays.
  function replaceItem(partId: string, item: Item) {
    setState((current) => {
      const entry = current[partId]
      if (entry?.status !== 'ready') return current
      if (!entry.items.some((other) => other.id === item.id)) return current
      return {
        ...current,
        [partId]: {
          ...entry,
          items: entry.items.map((other) =>
            other.id === item.id ? item : other,
          ),
        },
      }
    })
  }

  // The list of a part again after a move: the rows stay on screen meanwhile; a failure
  // keeps them under the notice with "Try again" (R3-S12). `gone` leaves the notice of the
  // gone item above the rows once the list is back (R3-S13). A 404 ('notFound') tells the
  // caller that the part itself may be gone (R3-S28).
  function reload(partId: string, gone = false): Promise<ItemsAnswer> {
    return request(partId, true, gone ? 'gone' : undefined)
  }

  // The list of a part requested again for the page to look at: after a Save of one of its
  // items answered 409 (design.md decision 5, M14) and after a failed call of the checkbox
  // "Hidden from students". The answer is placed only when `accept(list)` says so as it
  // arrives (the page keeps the rows of an item it still shows as missing); 'gone' places it
  // under the notice of the gone item (R3-S13). A failure leaves the rows as they are, with
  // no notice unless `keep` asks for "reloadFailed" (R3-S12). Resolves the list, or how the
  // request failed ('stale' when a newer request or an unmount drops it).
  async function relist(
    partId: string,
    accept: (list: Item[]) => boolean | 'gone',
    keep = false,
  ): Promise<Item[] | Exclude<ItemsAnswer, 'loaded'>> {
    const mine = (seq.current.get(partId) ?? 0) + 1
    seq.current.set(partId, mine)
    let list: Item[] | undefined
    let notFound = false
    try {
      list = await listItems(courseId, lessonId, partId)
    } catch (failure) {
      notFound = failure instanceof ApiError && failure.status === 404
    }
    if (!mounted.current || seq.current.get(partId) !== mine) return 'stale'
    if (list === undefined) {
      if (keep) {
        setState((current) => {
          const entry = current[partId]
          return entry?.status === 'ready'
            ? {
                ...current,
                [partId]: { ...entry, notice: 'reloadFailed' },
              }
            : current
        })
      }
      return notFound ? 'notFound' : 'failed'
    }
    const taken = accept(list)
    if (taken) {
      const placed = list
      const notice = taken === 'gone' ? 'gone' : undefined
      setState((current) =>
        current[partId]?.status === 'ready'
          ? { ...current, [partId]: { status: 'ready', items: placed, notice } }
          : current,
      )
    }
    return list
  }

  // An item leaves the rows at once (the list follows). `gone`: the backend no longer had
  // it, so the notice of R3-S13 stays above the rows; a delete that answered 204 shows none.
  function remove(partId: string, itemId: string, gone = true) {
    setState((current) => {
      const entry = current[partId]
      if (entry?.status !== 'ready') return current
      return {
        ...current,
        [partId]: {
          ...entry,
          items: entry.items.filter((other) => other.id !== itemId),
          notice: gone ? 'gone' : entry.notice,
        },
      }
    })
  }

  // An item moved to another part of the lesson leaves one list and is last in the other in one
  // update, so it is never in no part (the selection would be dropped). Both parts are ready.
  function transfer(fromId: string, toId: string, item: Item) {
    setState((current) => {
      const from = current[fromId]
      const to = current[toId]
      if (from?.status !== 'ready' || to?.status !== 'ready') return current
      const others = (list: Item[]) =>
        list.filter((other) => other.id !== item.id)
      return {
        ...current,
        [fromId]: { ...from, items: others(from.items) },
        [toId]: { ...to, items: [...others(to.items), item] },
      }
    })
  }

  function of(partId: string): PartItems | undefined {
    return state[partId]
  }

  // The part that holds the item, among the parts whose items have loaded.
  function partOfItem(itemId: string): string | undefined {
    return Object.entries(state).find(
      ([, entry]) =>
        entry.status === 'ready' &&
        entry.items.some((item) => item.id === itemId),
    )?.[0]
  }

  // Resolves an id against the parts shown, never against a part that has left the list.
  // The parts must have loaded: until then nothing has answered and the id stays unresolved.
  function resolve(itemId: string): Resolution {
    if (parts === undefined) return { kind: 'loading' }
    let loading = false
    let failed = false
    for (const part of parts) {
      const entry = state[part.id]
      if (entry === undefined || entry.status === 'loading') loading = true
      else if (entry.status === 'failed') failed = true
      else {
        const index = entry.items.findIndex((item) => item.id === itemId)
        if (index >= 0) {
          return {
            kind: 'found',
            partId: part.id,
            item: entry.items[index],
            index,
            count: entry.items.length,
          }
        }
      }
    }
    if (loading) return { kind: 'loading' }
    return failed ? { kind: 'failed' } : { kind: 'unknown' }
  }

  return {
    of,
    resolve,
    retry,
    placeEmpty,
    append,
    replaceItem,
    reload,
    relist,
    remove,
    transfer,
    partOfItem,
    hold,
    busy: () => held.current,
  }
}
