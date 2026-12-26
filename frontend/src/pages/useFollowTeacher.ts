import { useEffect, useLayoutEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { StudentLessonView } from '../api/studentLessons'
import { itemPlaces } from './itemPlaces'

// The pause between clearing the region and saying the same text again.
const REPEAT_MS = 100

// Where the teacher is, as the stream says it.
type Place = { partId: string | null; itemId: string | null }

export type Target = { kind: 'part' | 'item'; id: string; name: string }

// The anchor of a part's heading or of an item's block.
export function anchorOf(kind: Target['kind'], id: string) {
  return `follow-${kind}-${id}`
}

const same = (a: Place | null, b: Place | null) =>
  a?.partId === b?.partId && a?.itemId === b?.itemId

type Follow = {
  sessionId: string | undefined
  following: boolean
  // The last state applied to the page, and the last one applied while following.
  applied: Place | null
  followed: Place | null
  // The anchor the newest applied state moves the page to.
  move: { anchor: string } | null
  // What the region holds, and a repeat of it that waits for the region to be cleared.
  said: string
  queued: string
}

const initial = (sessionId: string | undefined): Follow => ({
  sessionId,
  following: true,
  applied: null,
  followed: null,
  move: null,
  said: '',
  queued: '',
})

// Always instant, which also covers reduced motion (web-live-lesson R12-S9).
function moveTo(anchor: string, focus: boolean) {
  const element = document.getElementById(anchor)
  element?.scrollIntoView?.({ block: 'start', behavior: 'instant' })
  if (focus) element?.focus({ preventScroll: true })
}

// The student's side of following (web-live-lesson R11, R12): the teacher's place held until
// the lesson is shown, applied once, and what the page does with it.
export function useFollowTeacher({
  sessionId,
  parts,
  ended,
}: {
  sessionId: string | undefined
  // The parts of the shown lesson; null while no lesson is shown.
  parts: StudentLessonView['parts'] | null
  ended: boolean
}) {
  const { t } = useTranslation()
  // The newest state of the stream, with the session it names.
  const [latest, setLatest] = useState<(Place & { sessionId: string }) | null>(
    null,
  )
  const [follow, setFollow] = useState(() => initial(sessionId))

  function targetOf(place: Place | null): Target | null {
    if (!parts || !place) return null
    for (const part of parts) {
      const item = part.items.find((each) => each.id === place.itemId)
      if (!item) continue
      const number = itemPlaces(part.items).get(item.id)
      const name =
        item.title ||
        `${part.title}, ${t('live.follow.itemNumber', { number })}`
      return { kind: 'item', id: item.id, name }
    }
    const part = parts.find((each) => each.id === place.partId)
    return part ? { kind: 'part', id: part.id, name: part.title } : null
  }

  if (follow.sessionId !== sessionId) {
    setFollow(initial(sessionId))
  } else if (
    parts &&
    !ended &&
    latest &&
    latest.sessionId === sessionId &&
    !same(follow.applied, latest)
  ) {
    const { partId, itemId } = latest
    const applied = { partId, itemId }
    const target = follow.following ? targetOf(applied) : null
    const text = target ? t('live.follow.moved', { place: target.name }) : ''
    const repeat = text !== '' && text === follow.said
    setFollow({
      ...follow,
      applied,
      followed: follow.following ? applied : follow.followed,
      move: target ? { anchor: anchorOf(target.kind, target.id) } : null,
      said: repeat ? '' : text,
      queued: repeat ? text : '',
    })
  }

  // After the highlight and its badge are in the page.
  const { move, queued } = follow
  useLayoutEffect(() => {
    if (move) moveTo(move.anchor, false)
  }, [move])

  useEffect(() => {
    if (!queued) return
    const timer = setTimeout(
      () => setFollow((now) => ({ ...now, said: now.queued, queued: '' })),
      REPEAT_MS,
    )
    return () => clearTimeout(timer)
  }, [queued])

  const target = ended ? null : targetOf(follow.applied)

  // A tick and a press of "Go" move to the place the page already highlights.
  function catchUp(following: boolean, focus: boolean) {
    setFollow((now) => ({
      ...now,
      following,
      followed: now.applied,
      move: null,
    }))
    if (target) moveTo(anchorOf(target.kind, target.id), focus)
  }

  return {
    // The highlighted block.
    target,
    announcement: ended ? '' : follow.said,
    following: follow.following,
    // "Go to the teacher's place" is offered.
    away:
      !follow.following &&
      target !== null &&
      !same(follow.applied, follow.followed),
    setFollowing(following: boolean) {
      if (following) catchUp(true, false)
      else setFollow((now) => ({ ...now, following, move: null }))
    },
    goToTeacher: () => catchUp(follow.following, true),
    stateArrived({ sessionId, partId, itemId }: Place & { sessionId: string }) {
      setLatest({ sessionId, partId, itemId })
    },
    stateChanged({ partId, itemId }: Place) {
      setLatest((now) => now && { ...now, partId, itemId })
    },
  }
}
