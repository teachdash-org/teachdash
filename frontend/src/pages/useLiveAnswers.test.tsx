import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import type { ReRead } from '../ui/useRowReview'
import { nothingCounted } from './liveAnswerCounts'
import {
  useLiveAnswers,
  type LiveAnswersOptions,
  type SessionCheck,
} from './useLiveAnswers'

// The store's own cases (design "The answers store" and "New answers and the announcement");
// the scenarios of the page are in LiveTeacherAnswers.test.tsx.

type Read = {
  student: string
  signal: AbortSignal
  answer: (...items: ReturnType<typeof item>[]) => Promise<void>
  status: (code: number) => Promise<void>
}

// The reads of the answers as they are sent; the test answers each, also after an abort.
let reads: Read[] = []

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const flush = () => act(() => vi.advanceTimersByTimeAsync(0))
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

beforeEach(() => {
  vi.useFakeTimers()
  reads = []
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init: RequestInit) => {
      return new Promise<Response>((resolve) => {
        const send = async (response: Response) => {
          resolve(response)
          await flush()
        }
        reads.push({
          student: url.split('/students/')[1].split('/')[0],
          signal: init.signal!,
          answer: (...items) => send(json(items)),
          status: (code) => send(json({ status: code, code: 'X' }, code)),
        })
      })
    }),
  )
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const item = (itemId: string, minute = 0) => ({
  itemId,
  result: 'unchecked',
  answer: 'text',
  submittedAt: `2026-12-26T10:0${minute}:00Z`,
  item: { type: 'free-text', title: null, payload: {} },
})

type Check = {
  signal: AbortSignal
  resolve: (value: SessionCheck) => Promise<void>
  reject: () => Promise<void>
}

function setup(initial: Partial<LiveAnswersOptions> = {}) {
  const checks: Check[] = []
  const onNewAnswers = vi.fn()
  let options: LiveAnswersOptions = {
    courseId: 'c1',
    lessonId: 'l1',
    studentIds: ['a', 'b'],
    enabled: true,
    ended: false,
    checkSession: (signal) =>
      new Promise<SessionCheck>((resolve, reject) => {
        checks.push({
          signal,
          resolve: async (value) => {
            resolve(value)
            await flush()
          },
          reject: async () => {
            reject(new Error('no session'))
            await flush()
          },
        })
      }),
    onNewAnswers,
    ...initial,
  }
  // What the latest render saw; `result.current` follows only after its layout effects.
  let rendered: ReturnType<typeof useLiveAnswers>['entries'] = new Map()
  const view = renderHook(() => {
    const result = useLiveAnswers(options)
    rendered = result.entries
    return result
  })
  const store = () => view.result.current
  return {
    checks,
    onNewAnswers,
    store,
    entry: (id: string) => store().entries.get(id),
    rendered: (id: string) => rendered.get(id),
    unmount: view.unmount,
    async change(patch: Partial<LiveAnswersOptions>) {
      options = { ...options, ...patch }
      view.rerender()
      await flush()
    },
    async run(action: () => void) {
      act(action)
      await flush()
    },
    // What a `reread` has resolved with, once it has.
    reread(id: string) {
      const outcome: { value?: ReRead } = {}
      act(() => {
        void store()
          .reread(id)
          .then((value) => {
            outcome.value = value
          })
      })
      return outcome
    },
  }
}

// Started, with every first read answered by no answer.
async function loaded(initial: Partial<LiveAnswersOptions> = {}) {
  const all = setup(initial)
  await all.run(() => all.store().start())
  for (const read of [...reads]) await read.answer()
  reads = []
  return all
}

const students = () => reads.map((read) => read.student)

test('No read before the start, none while not enabled, then one per listed student', async () => {
  const { store, run, change, entry } = setup({ enabled: false })
  await flush()
  expect(reads).toHaveLength(0)
  await run(() => store().start())
  expect(reads).toHaveLength(0)
  await change({ enabled: true })
  expect(students()).toEqual(['a', 'b'])
  expect(entry('a')).toBeUndefined()
  await reads[0].answer(item('i1'))
  expect(entry('a')).toMatchObject({ failed: false, retrying: false })
  expect(entry('a')?.answers?.map((each) => each.itemId)).toEqual(['i1'])
})

test('A start before the reads are enabled, and no start at all', async () => {
  const { change } = setup()
  await change({ studentIds: ['a', 'b', 'c'] })
  expect(reads).toHaveLength(0)
})

test('A student who leaves is dropped and read anew on return', async () => {
  const { change, entry } = await loaded()
  await change({ studentIds: ['a'] })
  expect(entry('b')).toBeUndefined()
  expect(reads).toHaveLength(0)
  await change({ studentIds: ['a', 'b'] })
  expect(students()).toEqual(['b'])
  expect(entry('b')?.answers).toBeUndefined()
})

test('An event of a student who is not listed, or before the first read, sends nothing', async () => {
  const early = setup()
  await early.run(() => early.store().saved('a', 'i1'))
  expect(reads).toHaveLength(0)
  await early.run(() => early.store().start())
  await early.run(() => early.store().saved('z', 'i1'))
  expect(students()).toEqual(['a', 'b'])
})

test('Events during a read give exactly one more read after it', async () => {
  const { store, run } = await loaded()
  await run(() => store().saved('b', 'i1'))
  for (let n = 0; n < 5; n += 1) await run(() => store().saved('b', 'i1'))
  expect(students()).toEqual(['b'])
  await reads[0].answer()
  expect(students()).toEqual(['b', 'b'])
  await reads[1].answer()
  expect(reads).toHaveLength(2)
})

test('Four reads at once, then first in first out; a reread goes to the head', async () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g']
  const { store, run, reread } = setup({ studentIds: ids })
  await run(() => store().start())
  expect(students()).toEqual(['a', 'b', 'c', 'd'])
  reread('g')
  await reads[0].answer()
  expect(students().slice(4)).toEqual(['g'])
  await reads[1].answer()
  expect(students().slice(5)).toEqual(['e'])
})

test('A reread of a student whose read is running goes to the head of the queue after it', async () => {
  const ids = ['a', 'b', 'c', 'd', 'e']
  const { store, run, reread } = setup({ studentIds: ids })
  await run(() => store().start())
  reread('a')
  expect(reads).toHaveLength(4)
  await reads[0].answer()
  expect(students().slice(4)).toEqual(['a'])
})

test('A read fails 20 s after its start, and its late answer is dropped', async () => {
  const ids = ['a', 'b', 'c', 'd', 'e']
  const { store, run, entry } = setup({ studentIds: ids })
  await run(() => store().start())
  await wait(15_000)
  // `e` starts now: its 20 s run from here, not from its place in the queue.
  await reads[0].answer()
  await wait(4_999)
  expect(reads[1].signal.aborted).toBe(false)
  await wait(1)
  expect(reads[1].signal.aborted).toBe(true)
  expect(entry('b')).toMatchObject({ failed: true })
  expect(reads[4].signal.aborted).toBe(false)
  await run(() => store().saved('b', 'i1'))
  await reads[5].answer(item('i1', 2))
  expect(entry('b')).toMatchObject({ failed: false })
  await reads[1].answer()
  expect(entry('b')?.answers).toHaveLength(1)
})

test('A failed read keeps the last answers, and a later read clears it', async () => {
  const { store, run, entry, reread } = setup()
  await run(() => store().start())
  await reads[0].answer(item('i1'))
  await reads[1].answer()
  const first = reread('a')
  await flush()
  await reads[2].status(500)
  expect(first.value).toBe('failed')
  expect(entry('a')).toMatchObject({ failed: true })
  expect(entry('a')?.answers).toHaveLength(1)
  expect(entry('b')).toMatchObject({ failed: false })
  await run(() => store().saved('a', 'i1'))
  await reads[3].answer()
  expect(entry('a')).toMatchObject({ failed: false, answers: [] })
})

test('A restore reads every listed student again, and one read each with the start it follows', async () => {
  const all = setup()
  await all.run(() => {
    all.store().start()
    all.store().restore()
  })
  expect(students()).toEqual(['a', 'b'])
  for (const read of [...reads]) await read.answer()
  await flush()
  expect(reads).toHaveLength(2)
  await all.run(() => all.store().restore())
  expect(students().slice(2)).toEqual(['a', 'b'])
})

test('A reread resolves at the end of a read that started after the call', async () => {
  const { store, run, reread } = await loaded()
  await run(() => store().saved('a', 'i1'))
  const outcome = reread('a')
  await reads[0].answer()
  expect(outcome.value).toBeUndefined()
  expect(students()).toEqual(['a', 'a'])
  await reads[1].answer()
  expect(outcome.value).toBe('ok')
})

test('A retry is pending until its read ends, and a second one sends nothing', async () => {
  const { store, run, entry } = setup({ studentIds: ['a'] })
  await run(() => store().start())
  await reads[0].status(500)
  await run(() => void store().retry('a'))
  expect(entry('a')).toMatchObject({ failed: true, retrying: true })
  await run(() => void store().retry('a'))
  await reads[1].status(500)
  expect(reads).toHaveLength(2)
  expect(entry('a')).toMatchObject({ failed: true, retrying: false })
  await run(() => void store().retry('a'))
  await reads[2].answer()
  expect(entry('a')).toMatchObject({ failed: false, retrying: false })
})

test('A named item is reported when its entry is new or sent anew, and not otherwise', async () => {
  const { store, run, onNewAnswers } = setup({ studentIds: ['a'] })
  await run(() => store().start())
  await reads[0].answer(item('same'), item('gone'), item('anew'))
  await run(() => {
    store().saved('a', 'same')
  })
  // Without a name nothing is reported.
  await reads[1].answer(item('same'), item('gone'), item('anew', 1))
  expect(onNewAnswers).not.toHaveBeenCalled()
  await run(() => {
    store().saved('a', 'gone')
  })
  await reads[2].answer(item('same'), item('anew', 1))
  expect(onNewAnswers).not.toHaveBeenCalled()
  await run(() => {
    store().saved('a', 'anew')
  })
  await reads[3].answer(item('same'), item('anew', 2))
  expect(onNewAnswers.mock.calls).toEqual([['a', ['anew']]])
  await run(() => {
    store().saved('a', 'gone')
  })
  await reads[4].answer(item('same'), item('anew', 2), item('gone', 3))
  expect(onNewAnswers.mock.calls[1]).toEqual(['a', ['gone']])
})

test('Several new answers of one applied read are reported together', async () => {
  const { store, run, onNewAnswers } = await loaded()
  await run(() => store().saved('a', 'i1'))
  await run(() => store().saved('a', 'i2'))
  await run(() => store().saved('a', 'i3'))
  await reads[0].answer()
  await reads[1].answer(item('i2'), item('i3'))
  expect(onNewAnswers.mock.calls).toEqual([['a', ['i2', 'i3']]])
})

test('The first load says nothing when no event came', async () => {
  const { store, run, onNewAnswers } = setup({ studentIds: ['a'] })
  await run(() => store().start())
  await reads[0].answer(item('i1'))
  expect(onNewAnswers).not.toHaveBeenCalled()
})

test.each([
  { first: [item('i1')], when: 'the first read holds it already' },
  { first: [], when: 'only the further read holds it' },
])(
  'An event during the first read is reported once: $when',
  async ({ first }) => {
    const { store, run, onNewAnswers } = setup({ studentIds: ['a'] })
    await run(() => store().start())
    await run(() => store().saved('a', 'i1'))
    await reads[0].answer(...first)
    await run(() => store().saved('a', 'i1'))
    await reads[1].answer(item('i1'))
    await reads[2]?.answer(item('i1'))
    expect(onNewAnswers.mock.calls).toEqual([['a', ['i1']]])
  },
)

test('An event while the first read waits its turn is reported by that read', async () => {
  const ids = ['a', 'b', 'c', 'd', 'e']
  const { store, run, onNewAnswers } = setup({ studentIds: ids })
  await run(() => store().start())
  await run(() => store().saved('e', 'i1'))
  await reads[0].answer()
  await reads[4].answer(item('i1'))
  expect(onNewAnswers.mock.calls).toEqual([['e', ['i1']]])
})

test('A read that already holds the answer of an event during it reports it once, and a newer one again', async () => {
  const { store, run, onNewAnswers } = await loaded({ studentIds: ['a'] })
  await run(() => store().saved('a', 'i1'))
  await run(() => store().saved('a', 'i1'))
  await reads[0].answer(item('i1'))
  await reads[1].answer(item('i1'))
  expect(onNewAnswers.mock.calls).toEqual([['a', ['i1']]])
  await run(() => store().saved('a', 'i1'))
  await run(() => store().saved('a', 'i1'))
  await reads[2].answer(item('i1', 1))
  await reads[3].answer(item('i1', 2))
  expect(onNewAnswers).toHaveBeenCalledTimes(3)
})

test('A name the read does not show is dropped with the read that started after its event', async () => {
  const { store, run, onNewAnswers, reread } = await loaded({
    studentIds: ['a'],
  })
  await run(() => store().saved('a', 'i1'))
  await reads[0].answer()
  reread('a')
  await flush()
  await reads[1].answer(item('i1'))
  expect(onNewAnswers).not.toHaveBeenCalled()
})

test.each(['failed read', 'retry', 'restore'])(
  'Names are dropped by a %s',
  async (cause) => {
    const { store, run, onNewAnswers, reread } = await loaded({
      studentIds: ['a'],
    })
    // The read running at the event is older than it: the name waits for the next one.
    reread('a')
    await flush()
    await run(() => store().saved('a', 'i1'))
    if (cause === 'retry') await run(() => void store().retry('a'))
    if (cause === 'restore') await run(() => store().restore())
    if (cause === 'failed read') await reads[0].status(500)
    else await reads[0].answer()
    await reads[1].answer(item('i1'))
    expect(onNewAnswers).not.toHaveBeenCalled()
  },
)

test('The watcher of a student is told before each read of theirs changes the page', async () => {
  const { store, run, rendered } = await loaded()
  const seen: unknown[] = []
  const beforeApply = vi.fn(() => seen.push(rendered('a')))
  let unwatch = () => {}
  act(() => {
    unwatch = store().watch('a', beforeApply)
  })
  await run(() => store().saved('b', 'i1'))
  await reads[0].answer(item('i1'))
  expect(beforeApply).not.toHaveBeenCalled()
  await run(() => store().saved('a', 'i1'))
  await reads[1].answer(item('i1'))
  expect(beforeApply).toHaveBeenLastCalledWith([
    expect.objectContaining({ itemId: 'i1' }),
  ])
  expect(seen[0]).toMatchObject({ answers: [] })
  await run(() => store().saved('a', 'i1'))
  await reads[2].status(500)
  expect(beforeApply).toHaveBeenLastCalledWith()
  act(() => unwatch())
  await run(() => store().saved('a', 'i1'))
  await reads[3].answer()
  expect(beforeApply).toHaveBeenCalledTimes(2)
})

test('The end aborts and drops the reads nobody waits for, and no event or restore reads', async () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f']
  const { store, run, change, reread, entry } = setup({ studentIds: ids })
  await run(() => store().start())
  const waiting = reread('f')
  await change({ ended: true })
  expect(reads.slice(0, 4).map((read) => read.signal.aborted)).toEqual([
    true,
    true,
    true,
    true,
  ])
  expect(students().slice(4)).toEqual(['f'])
  await reads[0].answer(item('i1'))
  expect(entry('a')?.answers).toBeUndefined()
  await run(() => store().saved('a', 'i1'))
  await run(() => store().restore())
  await change({ studentIds: [...ids, 'g'] })
  await reads[4].answer()
  expect(reads).toHaveLength(5)
  expect(waiting.value).toBe('ok')
})

test('A reread and a retry still read their student after the end', async () => {
  const { store, run, change, reread } = setup({ studentIds: ['a', 'b'] })
  await run(() => store().start())
  await reads[0].status(500)
  // `b` has a read running that a row action waits for: the next one is waited for too.
  const early = reread('b')
  await change({ ended: true })
  expect(reads[1].signal.aborted).toBe(true)
  expect(students().slice(2)).toEqual(['b'])
  const later = reread('b')
  await change({})
  expect(reads[2].signal.aborted).toBe(false)
  await reads[2].answer()
  await reads[3].answer()
  expect([early.value, later.value]).toEqual(['ok', 'ok'])
  await run(() => void store().retry('a'))
  expect(students().slice(4)).toEqual(['a'])
})

test('Unmount aborts the running reads and sends no waiting one', async () => {
  const ids = ['a', 'b', 'c', 'd', 'e']
  const { store, run, unmount } = setup({ studentIds: ids })
  await run(() => store().start())
  unmount()
  await flush()
  expect(reads.every((read) => read.signal.aborted)).toBe(true)
  await reads[0].answer()
  await wait(30_000)
  expect(reads).toHaveLength(4)
})

test('One session check serves the 404s that arrive while it runs, and a later 404 asks again', async () => {
  const { store, run, checks, entry, reread } = await loaded()
  const a = reread('a')
  const b = reread('b')
  await flush()
  await reads[0].status(404)
  await reads[1].status(404)
  expect(checks).toHaveLength(1)
  expect([a.value, b.value]).toEqual([undefined, undefined])
  await checks[0].resolve(['a', 'b'])
  expect([a.value, b.value]).toEqual(['failed', 'failed'])
  expect(entry('a')).toMatchObject({ failed: true })
  expect(entry('b')).toMatchObject({ failed: true })
  await run(() => void store().retry('a'))
  await reads[2].status(404)
  expect(checks).toHaveLength(2)
})

test('A session check frees the place of its read, and keeps its student to one read', async () => {
  const ids = ['a', 'b', 'c', 'd', 'e']
  const { store, run, checks } = setup({ studentIds: ids })
  await run(() => store().start())
  await reads[0].status(404)
  expect(students().slice(4)).toEqual(['e'])
  await run(() => store().saved('a', 'i1'))
  await reads[1].answer()
  expect(reads).toHaveLength(5)
  await checks[0].resolve(ids)
  expect(students().slice(5)).toEqual(['a'])
})

test('A failed session check is an ordinary failed read', async () => {
  const { checks, entry, reread } = await loaded()
  const outcome = reread('a')
  await flush()
  await reads[0].status(404)
  await checks[0].reject()
  expect(outcome.value).toBe('failed')
  expect(entry('a')).toMatchObject({ failed: true })
})

test('A session check with no answer in 20 s is aborted and counts as failed', async () => {
  const { checks, entry, reread } = await loaded()
  const outcome = reread('a')
  await flush()
  await reads[0].status(404)
  await wait(20_000)
  expect(checks[0].signal.aborted).toBe(true)
  expect(outcome.value).toBe('failed')
  expect(entry('a')).toMatchObject({ failed: true })
})

test('A check that no longer lists the student resolves a waiting reread as ok, with no error', async () => {
  const { checks, entry, reread, change } = await loaded()
  const outcome = reread('b')
  await flush()
  await reads[0].status(404)
  await checks[0].resolve(['a'])
  expect(outcome.value).toBe('ok')
  expect(entry('b')).toMatchObject({ failed: false })
  await change({ studentIds: ['a'] })
  expect(entry('b')).toBeUndefined()
})

test('A student dropped while their session check runs leaves no reread waiting', async () => {
  const { checks, reread, change } = await loaded()
  const outcome = reread('b')
  await flush()
  await reads[0].status(404)
  await change({ studentIds: ['a'] })
  expect(outcome.value).toBe('ok')
  await checks[0].resolve(['a'])
  expect(reads).toHaveLength(1)
})

test('A check that finds the session ended resolves ok and stops every other read', async () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
  const { store, run, checks, entry, reread } = setup({ studentIds: ids })
  await run(() => store().start())
  const outcome = reread('a')
  await reads[0].status(404)
  await reads[4].status(404)
  const sent = reads.length
  await checks[0].resolve('ended')
  await reads[sent - 1].answer()
  expect(entry('a')?.failed ?? false).toBe(false)
  // The read the row waits for is the one more: its 404 asks no session.
  expect(reads[sent].student).toBe('a')
  expect(reads[1].signal.aborted).toBe(true)
  await reads[sent].status(404)
  expect(outcome.value).toBe('ok')
  expect(checks).toHaveLength(1)
  expect(reads).toHaveLength(sent + 1)
})

test('A 404 after the end makes no session check and resolves ok', async () => {
  const { change, checks, reread, entry } = await loaded()
  await change({ ended: true })
  const outcome = reread('a')
  await flush()
  await reads[0].status(404)
  expect(outcome.value).toBe('ok')
  expect(checks).toHaveLength(0)
  expect(entry('a')).toMatchObject({ failed: false })
})

test('A watched student who has left stays, is read by a reread alone and goes with the panel', async () => {
  const { store, run, change, checks, entry, reread } = await loaded()
  let unwatch = () => {}
  act(() => {
    unwatch = store().watch('b', () => {})
  })
  await change({ studentIds: ['a'] })
  await run(() => store().saved('b', 'i1'))
  await run(() => store().restore())
  expect(students()).toEqual(['a'])
  expect(entry('b')?.answers).toEqual([])
  const saved = reread('b')
  await flush()
  await reads[1].answer(item('i1'))
  expect(saved.value).toBe('ok')
  expect(entry('b')?.answers).toHaveLength(1)
  const gone = reread('b')
  await flush()
  await reads[2].status(404)
  expect(gone.value).toBe('ok')
  expect(checks).toHaveLength(0)
  expect(entry('b')).toMatchObject({ failed: false })
  await run(() => unwatch())
  expect(entry('b')).toBeUndefined()
  const late = reread('b')
  await flush()
  expect(late.value).toBe('ok')
  expect(reads).toHaveLength(3)
})

test('A leave drops the read that waits its turn, also of a watched student', async () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f']
  const { store, run, change } = setup({ studentIds: ids })
  await run(() => store().start())
  act(() => {
    store().watch('e', () => {})
  })
  await change({ studentIds: ['a', 'b', 'c', 'd'] })
  await reads[0].answer()
  await reads[1].answer()
  expect(reads).toHaveLength(4)
})

test('A leave aborts the running read of a student with no panel and resolves its reread', async () => {
  const { change, entry, reread } = await loaded()
  const outcome = reread('b')
  await flush()
  await change({ studentIds: ['a'] })
  expect(reads[0].signal.aborted).toBe(true)
  expect(outcome.value).toBe('ok')
  await reads[0].answer(item('i1'))
  expect(entry('b')).toBeUndefined()
})

test('[web-content-structure/R31-S6] With nothing counted an event or a reconnect reads nothing until something counts again', async () => {
  const { store, run, change } = await loaded()
  // 'b' has left while their panel is open: kept, but not listed.
  act(() => {
    store().watch('b', () => undefined)
  })
  await change({ studentIds: ['a'] })
  await change({ enabled: false, nothingCounted: true })

  await run(() => store().saved('a', 'i1'))
  await run(() => store().restore())
  expect(reads).toHaveLength(0)

  // Something counts again, with a reconnect at the same time: each listed student once.
  act(() => {
    store().restore()
  })
  await change({ enabled: true, nothingCounted: false })
  expect(students()).toEqual(['a'])
  await reads[0].answer()
  await change({})
  expect(students()).toEqual(['a'])
  await run(() => store().saved('a', 'i1'))
  expect(students()).toEqual(['a', 'a'])
})

test('[web-content-structure/R31-S6] What counts again is read once for every listed student', async () => {
  const { store, run, change } = await loaded()
  await change({ enabled: false, nothingCounted: true })
  await run(() => store().saved('a', 'i1'))

  await change({ enabled: true, nothingCounted: false })

  expect(students()).toEqual(['a', 'b'])
  for (const read of [...reads]) await read.answer()
  await change({})
  expect(students()).toEqual(['a', 'b'])
})

test('[web-content-structure/R31-S6] While the items of a part load an event and a reconnect still read', async () => {
  const { store, run, change } = await loaded()
  // A part whose items still load: nothing is numbered yet.
  const loading = [
    {
      part: { id: 'p1', title: '', position: 1, createdAt: '', updatedAt: '' },
      items: { status: 'loading' as const },
    },
  ]
  await change({
    enabled: false,
    nothingCounted: nothingCounted(loading, new Map()),
  })

  await run(() => store().saved('a', 'i1'))
  expect(students()).toEqual(['a'])
  await run(() => store().restore())
  expect(students()).toEqual(['a', 'b'])
})
