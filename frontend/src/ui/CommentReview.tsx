import {
  Fragment,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { Button } from './Button'
import { ButtonRow } from './ButtonRow'
import styles from './CommentReview.module.css'
import { Dialog, DialogActions } from './Dialog'
import { DiscardChangesDialog } from './DiscardChangesDialog'
import { TeacherComment } from './TeacherComment'
import { TextArea } from './TextArea'
import { useFieldErrors } from './useFieldErrors'
import type { useRowReview } from './useRowReview'

// The most the backend takes, in UTF-16 units (`answers` R12); only the counter and the
// backend's answer say so, the field cuts nothing.
const COMMENT_MAX = 2000

// The teacher's comment on one answered item (web-course-students R8): the saved comment,
// the editor that replaces it, and the dialogs before a comment or typed text is dropped.
export function CommentReview({
  itemId,
  title,
  comment,
  commentedAt,
  submittedAt,
  review,
  addRef,
  editRef,
  removeRef,
  saveRef,
  onSave,
  onRemove,
  onAct,
  onUnsaved,
  onCommit,
}: {
  itemId: string
  // The item heading, which the accessible names carry.
  title: string
  comment: string | null
  commentedAt: string | null
  submittedAt: string
  // The row's one request at a time, shared with the verdict.
  review: ReturnType<typeof useRowReview>
  // The buttons of the block, for the row's focus moves.
  addRef: RefObject<HTMLButtonElement | null>
  editRef: RefObject<HTMLButtonElement | null>
  removeRef: RefObject<HTMLButtonElement | null>
  saveRef: RefObject<HTMLButtonElement | null>
  onSave: (text: string) => Promise<void>
  onRemove: () => Promise<void>
  // Before a request: the page keeps the row in its place while the list above changes.
  onAct: () => void
  // Whether the row holds typed text that leaving would lose.
  onUnsaved: (itemId: string, unsaved: boolean) => void
  // After every commit of the block, for the row's rule on removed focus.
  onCommit: () => void
}) {
  const { t } = useTranslation()
  const saved = comment !== null && comment.trim() !== '' ? comment : null
  // The editor's text; `null` while it is closed.
  const [draft, setDraft] = useState<string | null>(null)
  // The text of a save that answered 204, until a read shows it.
  const [sent, setSent] = useState<string | null>(null)
  const [seen, setSeen] = useState(submittedAt)
  const [dialog, setDialog] = useState<{
    kind: 'remove' | 'discard'
    opener: HTMLElement
  } | null>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  // Where focus goes once the editor has opened or a press of the teacher has closed it.
  const wanted = useRef<'field' | 'comment'>(null)
  const fields = useFieldErrors(
    [{ key: 'text', backend: 'text', ref: field }],
    {
      'text:TOO_LONG': t('lessonResults.review.tooLong'),
    },
  )
  // For a dialog whose opener a re-read removed.
  const [fallback] = useState(() => ({
    get current() {
      return editRef.current ?? addRef.current
    },
  }))

  // A new answer: what was sent belongs to the old one, so the draft is unsaved again.
  if (seen !== submittedAt) {
    setSeen(submittedAt)
    setSent(null)
  } else if (sent !== null && comment === sent) {
    setSent(null)
    if (draft === sent) setDraft(null)
  }

  const unsaved = draft !== null && draft !== (comment ?? '') && draft !== sent

  useLayoutEffect(() => {
    if (!unsaved) return
    onUnsaved(itemId, true)
    return () => onUnsaved(itemId, false)
  }, [unsaved, itemId, onUnsaved])

  useLayoutEffect(() => {
    const target = wanted.current
    wanted.current = null
    if (target === 'field') field.current?.focus()
    else if (target === 'comment') fallback.current?.focus()
    onCommit()
  })

  // Safari focuses no pressed button: take focus, and keep it on a pending one.
  const holdFocus = (event: MouseEvent<HTMLButtonElement>) => {
    if (review.pending) event.preventDefault()
  }
  const takeFocus = (event: MouseEvent<HTMLButtonElement>) => {
    const active = document.activeElement
    if (!active || active.contains(event.currentTarget)) {
      event.currentTarget.focus({ preventScroll: true })
    }
  }

  const open = (text: string) => {
    if (review.pending) return
    review.dismiss()
    fields.clearAll()
    setSent(null)
    setDraft(text)
    wanted.current = 'field'
  }

  const close = () => {
    fields.clearAll()
    setSent(null)
    setDraft(null)
    wanted.current = 'comment'
  }

  const cancel = (event: MouseEvent<HTMLButtonElement>) => {
    if (review.pending) return
    takeFocus(event)
    review.dismiss()
    if (unsaved) setDialog({ kind: 'discard', opener: event.currentTarget })
    else close()
  }

  const save = async (event: MouseEvent<HTMLButtonElement>) => {
    if (review.pending || draft === null) return
    takeFocus(event)
    onAct()
    fields.clearAll()
    const text = draft
    const outcome = await review.run(
      'save',
      () => onSave(text),
      (failure) =>
        failure instanceof ApiError &&
        failure.status === 400 &&
        fields.place(failure),
    )
    if (outcome !== 'other') setSent(text)
  }

  const remove = () => {
    setDialog(null)
    onAct()
    void review.run('remove', onRemove)
  }

  // Each state is keyed: no button of one is reused for a button of another, so a press's
  // focus never turns up on a different action.
  return (
    <div className={styles.comment}>
      {draft !== null ? (
        <Fragment key="editor">
          <TextArea
            flush
            label={t('lessonResults.review.comment')}
            ariaLabel={t('lessonResults.review.commentFor', { title })}
            rows={4}
            value={draft}
            onChange={setDraft}
            textareaRef={field}
            limits={t('lessonResults.review.counter', {
              n: draft.length,
              max: COMMENT_MAX,
            })}
            error={fields.errors.text}
          />
          <ButtonRow flush>
            <Button
              ref={saveRef}
              ariaLabel={t('lessonResults.review.saveFor', { title })}
              ariaDisabled={review.pending}
              onMouseDown={holdFocus}
              onClick={(event) => void save(event)}
            >
              {t('lessonResults.review.save')}
            </Button>
            <Button
              variant="secondary"
              ariaLabel={t('lessonResults.review.cancelFor', { title })}
              ariaDisabled={review.pending}
              onMouseDown={holdFocus}
              onClick={cancel}
            >
              {t('lessonResults.review.cancel')}
            </Button>
          </ButtonRow>
        </Fragment>
      ) : saved !== null ? (
        <Fragment key="saved">
          <TeacherComment
            comment={saved}
            commentedAt={commentedAt}
            label={(date) =>
              date === undefined
                ? t('lessonResults.review.comment')
                : t('lessonResults.review.commentOn', { date })
            }
          />
          <ButtonRow flush startEdge>
            <Button
              ref={editRef}
              variant="muted"
              ariaLabel={t('lessonResults.review.editCommentFor', { title })}
              ariaDisabled={review.pending}
              onMouseDown={holdFocus}
              onClick={() => open(saved)}
            >
              {t('lessonResults.review.editComment')}
            </Button>
            <Button
              ref={removeRef}
              variant="muted"
              ariaLabel={t('lessonResults.review.removeCommentFor', { title })}
              ariaDisabled={review.pending}
              onMouseDown={holdFocus}
              onClick={(event) => {
                if (review.pending) return
                takeFocus(event)
                review.dismiss()
                setDialog({ kind: 'remove', opener: event.currentTarget })
              }}
            >
              {t('lessonResults.review.removeComment')}
            </Button>
          </ButtonRow>
        </Fragment>
      ) : (
        <ButtonRow key="add" flush startEdge>
          <Button
            ref={addRef}
            variant="quiet"
            icon="plus"
            ariaLabel={t('lessonResults.review.addCommentFor', { title })}
            ariaDisabled={review.pending}
            onMouseDown={holdFocus}
            onClick={() => open('')}
          >
            {t('lessonResults.review.addComment')}
          </Button>
        </ButtonRow>
      )}
      {dialog?.kind === 'remove' ? (
        <RemoveCommentDialog
          opener={dialog.opener}
          fallbackFocus={fallback}
          onCancel={() => setDialog(null)}
          onConfirm={remove}
        />
      ) : null}
      {dialog?.kind === 'discard' ? (
        <DiscardChangesDialog
          body={t('lessonResults.review.discardBody')}
          opener={dialog.opener}
          fallbackFocus={fallback}
          onCancel={() => setDialog(null)}
          onConfirm={() => {
            setDialog(null)
            close()
          }}
        />
      ) : null}
    </div>
  )
}

// Asked before a comment is removed: the safe choice first and focused. It closes at once on
// confirm; the row shows the request (D7).
function RemoveCommentDialog({
  opener,
  fallbackFocus,
  onCancel,
  onConfirm,
}: {
  opener: HTMLElement
  fallbackFocus: RefObject<HTMLElement | null>
  onCancel: () => void
  onConfirm: () => void
}) {
  const { t } = useTranslation()
  const keep = useRef<HTMLButtonElement>(null)
  return (
    <Dialog
      title={t('lessonResults.review.removeTitle')}
      body={t('lessonResults.review.removeBody')}
      returnFocusTo={opener}
      fallbackFocus={fallbackFocus}
      initialFocus={keep}
      onCancel={onCancel}
      onClose={onCancel}
    >
      <DialogActions>
        <Button ref={keep} variant="secondary" onClick={onCancel}>
          {t('lessonResults.review.keep')}
        </Button>
        <Button variant="danger" onClick={onConfirm}>
          {t('lessonResults.review.removeComment')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
