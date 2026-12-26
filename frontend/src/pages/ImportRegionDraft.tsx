import { useEffect, useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Choice } from '../ui/Choice'
import { DraftNotice } from '../ui/DraftNotice'
import { EditorPane } from '../ui/EditorPane'
import { StatusMessage } from '../ui/StatusMessage'
import { Text } from '../ui/Text'
import { TextLink } from '../ui/TextLink'
import { ImportRegionPickers } from './ImportRegionPickers'
import { alreadySaved, itemPath, messageValues } from './regionMessages'
import type { RegionDraft, RegionDraftState } from './useRegionDraft'

// The draft of a region in the editor of its type, with its lesson and part under the head.
export function ImportRegionDraft({
  state,
  draft,
  phone,
  onDiscard,
}: {
  state: RegionDraftState
  draft: RegionDraft
  // Below 64rem: the editor follows the page in one column.
  phone: boolean
  onDiscard: (opener: HTMLButtonElement) => void
}) {
  const { t, i18n } = useTranslation()
  const { place, saving, maybeAt, imageLine } = state
  const hintId = useId()
  const already = imageLine && alreadySaved(imageLine)
  const heading = useRef<HTMLHeadingElement>(null)

  // A draft that opens takes the focus, its editor at the top of the window.
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    heading.current?.closest('section')?.scrollIntoView({ block: 'start' })
  }, [draft.number])

  return (
    <EditorPane
      phone={phone}
      headingRef={heading}
      lockWhileSaving
      bannerValues={
        state.imageBanner &&
        messageValues(state.imageBanner, i18n.resolvedLanguage)
      }
      view={{
        kind: 'item',
        // What the editor shows of an item that no request has created yet.
        item: {
          id: 'new',
          type: draft.type,
          title: null,
          payload: draft.payload,
          position: 0,
          version: 0,
          teacherOnly: false,
          hint: null,
          maxAttempts: null,
          createdAt: '',
          updatedAt: '',
        },
        partTitle: place.parts.items.find((part) => part.id === place.partId)
          ?.title,
        position: 0,
        total: 0,
        lang: draft.course.lang,
        draft: {
          title: draft.title,
          payload: draft.payload,
          unsaved: true,
          setTitle: state.setTitle,
          setPayload: state.setPayload,
        },
        draftNumber: draft.number,
        saving,
        errors: state.errors,
      }}
      actions={{
        onSave: (form, _fromBanner, check) => void state.save(form, check),
        onDiscard,
        onErrorsUnshown: state.showUnshown,
      }}
      bannerAction={
        maybeAt ? (
          <TextLink to={maybeAt} target="_blank">
            {t('imports.region.openLesson')}
          </TextLink>
        ) : undefined
      }
      notice={
        <DraftNotice>
          <ImportRegionPickers
            place={place}
            courseTitle={draft.course.title}
            lang={draft.course.lang}
            disabled={saving}
            missing={state.missing}
            onChoose={state.clearMissing}
            lessonRef={state.lessonSelect}
            partRef={state.partSelect}
            headingRef={heading}
          />
          {imageLine && already ? (
            <Text wrap noMargin>
              {t(already.key, already.values)}{' '}
              <TextLink to={itemPath(imageLine)} target="_blank">
                {t('imports.region.open')}
              </TextLink>
            </Text>
          ) : (
            // The hint stands directly under its checkbox.
            <div>
              <Choice
                type="checkbox"
                checked={draft.alsoImage}
                onChange={state.setAlsoImage}
                describedBy={draft.answersPrinted ? hintId : undefined}
                disabled={saving}
              >
                {t('imports.region.image.also')}
              </Choice>
              {draft.answersPrinted ? (
                <div id={hintId}>
                  <Text noMargin>
                    {t('imports.region.image.answersPrinted')}
                  </Text>
                </div>
              ) : null}
            </div>
          )}
          {draft.suggested ? (
            <StatusMessage tone="neutral">
              {t('imports.region.suggested')}
            </StatusMessage>
          ) : null}
        </DraftNotice>
      }
    />
  )
}
