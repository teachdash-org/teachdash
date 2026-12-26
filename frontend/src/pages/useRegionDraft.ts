import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import type { ExtractedDraft } from '../api/imports'
import { createItem } from '../api/items'
import type { EditorCheck } from '../items/registry'
import type { SaveErrors } from '../ui/EditorPane'
import { useDraftPlace } from './useDraftPlace'
import { normaliseTitle } from './useItemDraft'
import { saveErrorsFor, withUnshownBanner } from './saveErrors'

// The course of a draft, as it was when the draft was asked for.
export type DraftCourse = {
  id: string
  title: string
  // The content language of the course.
  lang: string
}

export type RegionDraft = {
  // Tells one draft from the next.
  number: number
  course: DraftCourse
  type: string
  title: string
  payload: unknown
  // The model proposed the answers.
  suggested: boolean
}

export type Missing = { lesson?: boolean; part?: boolean }

export const lessonPath = (courseId: string, lessonId: string) =>
  `/teacher/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}`

// The unsaved draft of a region, its lesson and part, and the Save that creates the item.
export function useRegionDraft({
  address,
  onCourseGone,
  onSaved,
}: {
  address: { lessonId: string | null; partId: string | null }
  onCourseGone: (courseId: string) => void
  onSaved: () => void
}) {
  const [draft, setDraft] = useState<RegionDraft>()
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<SaveErrors>()
  const [missing, setMissing] = useState<Missing>({})
  // The lesson of a request whose outcome is unknown, and of the item just saved.
  const [maybeAt, setMaybeAt] = useState<string>()
  const [saved, setSaved] = useState<string>()
  // Counts the failed saves that have to put focus back.
  const [failure, setFailure] = useState<{
    form: HTMLFormElement
    pressedFrom: Element | null
  }>()
  const place = useDraftPlace(address, onCourseGone)
  const lessonSelect = useRef<HTMLSelectElement>(null)
  const partSelect = useRef<HTMLSelectElement>(null)
  const drafts = useRef(0)
  // Set before the first `await`, so a double press sends one request.
  const inFlight = useRef(false)
  const mounted = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // The effects of the form, which focus an invalid field, have run before this one.
  useEffect(() => {
    if (!failure) return
    const { form, pressedFrom } = failure
    const active = document.activeElement
    if (active !== document.body && active !== pressedFrom) return
    const target =
      form.querySelector<HTMLElement>('[aria-invalid="true"]') ??
      form.querySelector<HTMLElement>('button[type="submit"]')
    target?.focus()
  }, [failure])

  function open(extracted: ExtractedDraft, course: DraftCourse) {
    drafts.current += 1
    setDraft({
      number: drafts.current,
      course,
      type: extracted.type,
      title: '',
      payload: extracted.payload,
      suggested: extracted.answerSource === 'suggested',
    })
    setErrors(undefined)
    setMissing({})
    setMaybeAt(undefined)
    setFailure(undefined)
    setSaved(undefined)
    place.open(course.id)
  }

  async function save(form: HTMLFormElement, check?: EditorCheck) {
    if (!draft || inFlight.current) return
    const found = check?.()
    if (found && Object.keys(found).length > 0) {
      setErrors({ payload: found })
      return
    }
    const { lessonId, partId } = place
    setMissing({ lesson: !lessonId, part: !!lessonId && !partId })
    if (!lessonId || !partId) {
      ;(lessonId ? partSelect : lessonSelect).current?.focus()
      return
    }
    const courseId = draft.course.id
    const pressedFrom = document.activeElement
    inFlight.current = true
    setSaving(true)
    setErrors(undefined)
    setMaybeAt(undefined)
    setFailure(undefined)
    let id: string | undefined
    let caught: unknown
    try {
      const item = await createItem(
        courseId,
        lessonId,
        partId,
        draft.type,
        draft.payload,
        normaliseTitle(draft.title),
      )
      id = item.id
    } catch (error) {
      caught = error
    }
    if (!mounted.current) return
    const status = caught instanceof ApiError ? caught.status : undefined
    // The save stays busy until the lists are read again.
    if (status === 404) await place.reread()
    if (!mounted.current) return
    inFlight.current = false
    setSaving(false)
    if (id !== undefined) {
      setDraft(undefined)
      setSaved(
        `${lessonPath(courseId, lessonId)}?item=${encodeURIComponent(id)}`,
      )
      onSaved()
      return
    }
    if (status !== 404) {
      if (status !== undefined && status >= 400 && status < 500) {
        setErrors(saveErrorsFor(caught))
      } else {
        // The item may exist: the backend has no key that makes a second request safe.
        setErrors({ payload: {}, banner: 'imports.region.maybeSaved' })
        setMaybeAt(lessonPath(courseId, lessonId))
      }
    }
    setFailure({ form, pressedFrom })
  }

  return {
    draft,
    saving,
    errors,
    missing,
    maybeAt,
    saved,
    place,
    lessonSelect,
    partSelect,
    open,
    save,
    setTitle: (title: string) =>
      setDraft((current) => current && { ...current, title }),
    setPayload: (payload: unknown) =>
      setDraft((current) => current && { ...current, payload }),
    discard() {
      setDraft(undefined)
      setErrors(undefined)
      setMaybeAt(undefined)
    },
    clearSaved: () => setSaved(undefined),
    clearMissing: () => setMissing({}),
    showUnshown: () =>
      setErrors((current) =>
        current && current.banner === undefined
          ? withUnshownBanner(current)
          : current,
      ),
  }
}

export type RegionDraftState = ReturnType<typeof useRegionDraft>
