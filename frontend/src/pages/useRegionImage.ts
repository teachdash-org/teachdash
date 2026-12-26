import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import { cropRegion, type FractionRect } from '../api/imports'
import { createItem, ITEM_LIMIT, listItems, type Item } from '../api/items'
import { toId } from '../api/toId'

export type Place = {
  courseId: string
  lessonId: string
  partId: string
  partTitle: string
}

export type Crop = { page: number; rect: FractionRect }

export type SavedImage = { itemId: string; place: Place }

// The draft flow needs a place for the exercise too.
export type ImageFlow = { kind: 'form'; caption: string } | { kind: 'draft' }

export type ImageOutcome =
  // The image is in the part (form) or the course (draft). `already` when no create of this
  // press or of an unanswered one before it made it known. `absent` when the chosen part, read
  // by this press, no longer holds the image saved there.
  | (SavedImage & {
      kind: 'saved'
      already: boolean
      inChosenPart: boolean
      absent?: boolean
    })
  // An unanswered create turned out to have saved it in another part than the chosen one.
  | (SavedImage & { kind: 'elsewhere' })
  | (SavedImage & { kind: 'captionNotAdded' })
  | { kind: 'full' | 'needsTwo'; place: Place }
  | {
      kind: 'failed'
      step: 'read' | 'crop' | 'create'
      error: unknown
      // The chosen part.
      place: Place
      // An unanswered create may have saved the image all the same.
      mayBeSaved?: boolean
    }
  // The image item may or may not exist.
  | { kind: 'unknown' }
  // Nothing to say: the page was left, or a save is already running.
  | { kind: 'left' }

// What is known about the file of one region of one page.
type Picture = {
  crop: Crop
  mediaId?: string
  // Where an image create without an answer was sent.
  sentTo?: Place
  // By course id.
  saved: Partial<Record<string, SavedImage>>
}

const sameCrop = (a: Crop, b: Crop) =>
  a.page === b.page &&
  a.rect.x === b.rect.x &&
  a.rect.y === b.rect.y &&
  a.rect.width === b.rect.width &&
  a.rect.height === b.rect.height

type ImagePayload = { mediaId?: unknown; caption?: unknown } | null

const holding = (items: Item[], mediaId: string) =>
  items.find(
    (item) =>
      item.type === 'image' &&
      toId((item.payload as ImagePayload)?.mediaId) === mediaId,
  )

const statusOf = (error: unknown) =>
  error instanceof ApiError ? error.status : undefined

const read = (place: Place) =>
  listItems(place.courseId, place.lessonId, place.partId)

// The picture of the selected region and the requests that save it as an image item: one
// chain at a time, each result kept before the next request, so no step is done twice.
export function useRegionImage(importId: string) {
  const [running, setRunning] = useState(false)
  const [saved, setSaved] = useState<Picture['saved']>({})
  const held = useRef<Picture>(undefined)
  const inFlight = useRef(false)
  const mounted = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // The picture belongs to its region: any other one, or none, drops it.
  const keepOnly = useCallback((crop: Crop | null) => {
    if (!held.current || (crop && sameCrop(held.current.crop, crop))) return
    held.current = undefined
    setSaved({})
  }, [])

  function publish() {
    setSaved({ ...held.current?.saved })
  }

  // Works on its own `picture`, so a region dropped meanwhile does not stop it.
  async function chain(
    picture: Picture,
    target: Place,
    flow: ImageFlow,
  ): Promise<ImageOutcome> {
    const left: ImageOutcome = { kind: 'left' }
    let targetItems: Item[] | undefined
    // The place where this press found the image of an unanswered create.
    let found: Place | undefined

    const sentTo = picture.sentTo
    if (sentTo && picture.mediaId) {
      if (!mounted.current) return left
      try {
        const items = await read(sentTo)
        if (sentTo.partId === target.partId) targetItems = items
        const item = holding(items, picture.mediaId)
        picture.sentTo = undefined
        if (item) {
          found = sentTo
          picture.saved[sentTo.courseId] = { itemId: item.id, place: sentTo }
          publish()
        }
      } catch (error) {
        // A part that is gone does not hold the image.
        if (statusOf(error) !== 404 || sentTo.partId === target.partId) {
          if (statusOf(error) === 404) picture.sentTo = undefined
          return {
            kind: 'failed',
            step: 'read',
            error,
            place: target,
            mayBeSaved: picture.sentTo !== undefined,
          }
        }
        picture.sentTo = undefined
      }
      if (flow.kind === 'form' && found && found.partId !== target.partId) {
        return { kind: 'elsewhere', ...picture.saved[found.courseId]! }
      }
    }

    if (!targetItems) {
      if (!mounted.current) return left
      try {
        targetItems = await read(target)
      } catch (error) {
        return { kind: 'failed', step: 'read', error, place: target }
      }
    }
    // The held file is looked for before the places are counted.
    const item = picture.mediaId
      ? holding(targetItems, picture.mediaId)
      : undefined
    if (item) {
      picture.saved[target.courseId] = { itemId: item.id, place: target }
      publish()
      if (flow.kind === 'form') {
        const stored = (item.payload as ImagePayload)?.caption
        const typed = flow.caption.trim() ? flow.caption : undefined
        const image = { itemId: item.id, place: target }
        return typed !== undefined && typed !== stored
          ? { kind: 'captionNotAdded', ...image }
          : {
              kind: 'saved',
              already: !found,
              inChosenPart: true,
              ...image,
            }
      }
    }

    const known =
      flow.kind === 'draft' ? picture.saved[target.courseId] : undefined
    const needed = flow.kind === 'draft' && !known ? 2 : 1
    const free = ITEM_LIMIT - targetItems.length
    if (free < 1) return { kind: 'full', place: target }
    if (free < needed) return { kind: 'needsTwo', place: target }
    if (known) {
      return {
        kind: 'saved',
        already: !found,
        inChosenPart: known.place.partId === target.partId,
        absent: known.place.partId === target.partId && !item,
        ...known,
      }
    }

    let mediaId = picture.mediaId
    if (mediaId === undefined) {
      if (!mounted.current) return left
      try {
        mediaId = await cropRegion(
          importId,
          picture.crop.page,
          picture.crop.rect,
        )
      } catch (error) {
        return { kind: 'failed', step: 'crop', error, place: target }
      }
      picture.mediaId = mediaId
    }

    if (!mounted.current) return left
    const caption =
      flow.kind === 'form' && flow.caption.trim() ? flow.caption : undefined
    picture.sentTo = target
    let itemId: string
    try {
      const created = await createItem(
        target.courseId,
        target.lessonId,
        target.partId,
        'image',
        caption === undefined ? { mediaId } : { mediaId, caption },
      )
      itemId = created.id
    } catch (error) {
      const status = statusOf(error)
      if (status === undefined || status < 400 || status >= 500) {
        return { kind: 'unknown' }
      }
      picture.sentTo = undefined
      const fileGone =
        status === 400 &&
        (error as ApiError).fieldErrors.some(
          ({ field }) => field === 'payload.mediaId',
        )
      if (fileGone) {
        picture.mediaId = undefined
        picture.saved = {}
        publish()
      }
      return { kind: 'failed', step: 'create', error, place: target }
    }
    picture.sentTo = undefined
    picture.saved[target.courseId] = { itemId, place: target }
    publish()
    return {
      kind: 'saved',
      already: false,
      inChosenPart: true,
      itemId,
      place: target,
    }
  }

  // The image is no longer counted as saved where its lesson or part is gone; the cropped
  // file stays. Says whether that took away the one of `courseId`.
  function dropGone(courseId: string, isGone: (place: Place) => boolean) {
    const entry = held.current?.saved[courseId]
    if (!held.current || !entry || !isGone(entry.place)) return false
    delete held.current.saved[courseId]
    publish()
    return true
  }

  async function run(
    crop: Crop,
    target: Place,
    flow: ImageFlow,
  ): Promise<ImageOutcome> {
    if (inFlight.current) return { kind: 'left' }
    inFlight.current = true
    setRunning(true)
    if (!held.current || !sameCrop(held.current.crop, crop)) {
      held.current = { crop, saved: {} }
      setSaved({})
    }
    const outcome = await chain(held.current, target, flow)
    inFlight.current = false
    setRunning(false)
    return mounted.current ? outcome : { kind: 'left' }
  }

  return {
    running,
    // As of now, for a press that may come before the next render.
    busy: () => inFlight.current,
    // Where the image of the held region is saved, by course id.
    saved,
    // The same as of now, for a chain that has just ended.
    savedIn: (courseId: string) => held.current?.saved[courseId],
    dropGone,
    keepOnly,
    run,
  }
}

export type RegionImage = ReturnType<typeof useRegionImage>
