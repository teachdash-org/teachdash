import type { SentAnswer, StoredAnswer } from '../api/studentLessons'
import { createReadOrder } from './readOrder'

// How the request of a send ended; neither: the lesson is gone.
export type SendOutcome = {
  // The `PUT` answered 200.
  sent?: SentAnswer
  // The `PUT` failed: why, the number of the refusal and the save known then.
  failure?: {
    cause: unknown
    at: number
    submittedAt?: string | null
  }
}

export type SendEnd = SendOutcome & {
  value: unknown
  // The number of the send's start.
  at: number
  // `dropped` as the send started.
  dropped: number
}

// What a page holds about the stored answer of one item.
export type ItemRecord = {
  // From the newest applied read.
  answer?: StoredAnswer
  // A `PUT` 200 that no applied read covers.
  sent?: {
    submittedAt: string
    result: string
    value: unknown
  }
  // The number of what is held: a read's start, or a write's answer.
  at: number
  // Grows when a read brings a save that is not this page's.
  external: number
  // Grows when a read lacks a held answer.
  dropped: number
  // The values the server held before: gone, or replaced by another save. Files that only they
  // name are deleted there. It only grows.
  droppedAnswers: unknown[]
  // What the live page's announcement knows of the answer. An own read leaves it.
  told?: {
    submittedAt: string | null
    checkedAt: string | null
    commentedAt: string | null
  }
  // The own `DELETE` is not answered.
  removing?: boolean
  // A 204 whose frame was gone: the frame that took its place did not see the removal. It
  // holds no longer than the read that drops the removed answer.
  unseenRemoval?: boolean
  // From the start of a send to its end: no second one starts beside it.
  sending?: {
    value: unknown
    // The number of the send's start; it names the send.
    at: number
    // `dropped` and `sent` as the send started; a read that clears `sent` clears `earlier`.
    dropped: number
    earlier?: ItemRecord['sent']
  }
  // How the last send ended, until a frame has shown it.
  ended?: SendEnd
}

const empty: ItemRecord = {
  at: 0,
  external: 0,
  dropped: 0,
  droppedAnswers: [],
}

// The record as an applied read leaves it: the read's entry, or none, is all that is held.
function afterRead(
  record: ItemRecord,
  entry: StoredAnswer | undefined,
  start: number,
): ItemRecord {
  const gone = !entry && (record.answer || record.sent)
  const external =
    entry &&
    entry.submittedAt !== record.answer?.submittedAt &&
    entry.submittedAt !== record.sent?.submittedAt
  const lost = [record.answer?.answer, record.sent?.value]
  return {
    ...record,
    answer: entry,
    sent: undefined,
    unseenRemoval: record.unseenRemoval && !!record.answer && !entry,
    sending: record.sending && { ...record.sending, earlier: undefined },
    at: start,
    external: record.external + (external ? 1 : 0),
    dropped: record.dropped + (gone ? 1 : 0),
    droppedAnswers:
      gone || external
        ? [
            ...record.droppedAnswers,
            ...lost.filter((value) => value !== undefined),
          ]
        : record.droppedAnswers,
  }
}

export type AnswerStore = ReturnType<typeof createAnswerStore>

// The answers of one page, one record per item. An older read is never applied to an item, and
// a failed request is not told to the store at all. A new lesson or session takes a new store,
// so what still runs for the one before writes where nothing reads.
// `onWrite` renders the page after a change of a record. `order` is the page's own, when it
// numbers its requests itself.
export function createAnswerStore(
  onWrite: () => void = () => {},
  order = createReadOrder(),
) {
  const records = new Map<string, ItemRecord>()

  // An item never seen is as new as the newest whole read.
  const newer = (itemId: string, start: number) =>
    start > (records.get(itemId)?.at ?? order.newestRead())

  const change = (itemId: string, changes: Partial<ItemRecord>) => {
    records.set(itemId, {
      ...(records.get(itemId) ?? { ...empty, at: order.newestRead() }),
      ...changes,
    })
    onWrite()
  }

  return {
    // The number of a request as it starts.
    next: order.next,
    get: (itemId: string) => records.get(itemId),
    // The records as they are now; a later write does not change the copy.
    records: (): ReadonlyMap<string, ItemRecord> => new Map(records),
    // The read's own objects: a frame takes another object for another read.
    answers() {
      const answers = new Map<string, StoredAnswer>()
      for (const [itemId, record] of records) {
        if (record.answer) answers.set(itemId, record.answer)
      }
      return answers
    },
    // A load or a page read, which holds every item of the lesson. `taken`: it is the newest
    // whole read so far. `refused`: an item holds something newer.
    applyRead(list: readonly StoredAnswer[], start: number) {
      const entries = new Map(list.map((entry) => [entry.itemId, entry]))
      let refused = false
      for (const itemId of new Set([...records.keys(), ...entries.keys()])) {
        if (!newer(itemId, start)) {
          refused = true
          continue
        }
        const entry = entries.get(itemId)
        records.set(itemId, {
          ...afterRead(records.get(itemId) ?? empty, entry, start),
          told: entry && {
            submittedAt: entry.submittedAt,
            checkedAt: entry.checkedAt,
            commentedAt: entry.commentedAt,
          },
        })
      }
      const taken = order.take(start)
      onWrite()
      return { taken, refused }
    },
    // The read a frame makes for its own item. `false`: the item holds something newer.
    applyOwn(itemId: string, entry: StoredAnswer | undefined, start: number) {
      if (!newer(itemId, start)) return false
      records.set(itemId, afterRead(records.get(itemId) ?? empty, entry, start))
      onWrite()
      return true
    },
    // A `PUT` 200 of the send that started at `start`.
    saved(
      itemId: string,
      { submittedAt, result }: Pick<SentAnswer, 'submittedAt' | 'result'>,
      value: unknown,
      start: number,
    ) {
      // It stored nothing.
      if (submittedAt === null) return
      const record = records.get(itemId) ?? empty
      const held = record.answer?.submittedAt
      // Only a read sent after this send speaks for it: an unchanged answer sent again keeps
      // its `submittedAt`.
      const covered =
        record.at > start &&
        !!held &&
        Date.parse(held) >= Date.parse(submittedAt)
      // What was sent goes in too when a read covers it: that read may hold a later save of
      // another device, which has replaced it.
      const replaced = covered
        ? [...record.droppedAnswers, value]
        : record.droppedAnswers
      change(itemId, {
        at: order.next(),
        droppedAnswers: replaced,
        sent: covered ? undefined : { submittedAt, result, value },
        unseenRemoval: false,
        // A covering read has told more than the `PUT` knows.
        told: covered
          ? record.told
          : { submittedAt, checkedAt: null, commentedAt: null },
      })
    },
    // The number of the send, or none while another one of the item is pending.
    startSend(itemId: string, value: unknown) {
      const record = records.get(itemId)
      if (record?.sending) return undefined
      const at = order.next()
      change(itemId, {
        sending: {
          value,
          at,
          dropped: record?.dropped ?? 0,
          earlier: record?.sent,
        },
      })
      return at
    },
    // The `PUT` 200 and the end of the send `at`. A store that does not hold that send, as the
    // one of another session, is not written.
    sendSaved(itemId: string, at: number, sent: SentAnswer) {
      const sending = records.get(itemId)?.sending
      if (sending?.at !== at) return
      this.saved(itemId, sent, sending.value, at)
    },
    endSend(itemId: string, at: number, outcome: SendOutcome) {
      const sending = records.get(itemId)?.sending
      if (sending?.at !== at) return
      const { value, dropped } = sending
      change(itemId, {
        sending: undefined,
        ended: { ...outcome, value, at, dropped },
      })
    },
    // A frame has shown the end of the send `at`; the end of a newer one stays.
    endShown(itemId: string, at: number) {
      if (records.get(itemId)?.ended?.at !== at) return
      change(itemId, { ended: undefined })
    },
    // The own `DELETE` starts, then answers 204 or fails.
    removeStarted(itemId: string) {
      change(itemId, { removing: true })
    },
    removed(itemId: string) {
      change(itemId, {
        at: order.next(),
        answer: undefined,
        sent: undefined,
        told: undefined,
        removing: false,
      })
    },
    removeFailed(itemId: string) {
      change(itemId, { removing: false })
    },
    // A 204 whose frame is gone: the frame that took its place is told nothing (web-student-
    // content R8-S1), and the read that lacks the answer is not the teacher's reset.
    removedUnseen(itemId: string) {
      change(itemId, {
        at: order.next(),
        removing: false,
        told: undefined,
        unseenRemoval: true,
      })
    },
  }
}
