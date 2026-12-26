import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { UploadedMedia } from '../../api/media'
import { jsonEqual } from '../../pages/useItemDraft'
import { Button } from '../../ui/Button'
import buttonStyles from '../../ui/Button.module.css'
import { Choice } from '../../ui/Choice'
import { FieldErrors } from '../../ui/FieldErrors'
import { LiveStatus } from '../../ui/LiveStatus'
import { MediaUpload } from '../../ui/MediaUpload'
import { TextArea } from '../../ui/TextArea'
import { isBlank } from '../isBlank'
import type { EditorProps } from '../registry'
import { nextStatus } from '../reorder/status'
import { audioErrors, audioMessages, type Message } from './messages'
import { mediaUrl, type AudioPayload } from './project'
import styles from './Editor.module.css'

type Fields = { mediaId: string; script: string; hidden: boolean }

// The three values of a payload: "" for a missing or wrongly typed id and script. The box
// reads the flag, and with no stored flag it is ticked only for a blank script.
function fieldsOf(payload: unknown): Fields {
  const { mediaId, script, scriptHidden } = (
    typeof payload === 'object' && payload !== null ? payload : {}
  ) as Record<string, unknown>
  const text = typeof script === 'string' ? script : ''
  return {
    mediaId: typeof mediaId === 'string' ? mediaId : '',
    script: text,
    hidden:
      scriptHidden === true || (scriptHidden === undefined && isBlank(text)),
  }
}

// What the Editor emits (design.md decision 3): `mediaId` once a file exists, the script as
// typed and never trimmed, and none that is blank, `scriptHidden` only as `true` and only with
// a script that is not blank.
function payloadOf({ mediaId, script, hidden }: Fields): AudioPayload {
  return {
    ...(mediaId === '' ? {} : { mediaId }),
    ...(isBlank(script) ? {} : { script }),
    ...(hidden && !isBlank(script) ? { scriptHidden: true } : {}),
  }
}

// Where focus goes once the next render has put the control there.
type Pending = 'choose' | 'replace' | null

// The Audio Editor (web-item-audio R1): the upload area first (the control, or "Replace audio"
// with the player under it), then the script and the checkbox. It holds the three values (the
// box starts ticked with a blank script and no stored flag) and emits on a change only, never
// on mount; `onBusy` is called from the upload control's handlers and from "Keep the current
// audio" only, never from an effect. The values are derived from the payload again only when it
// differs from what they would send (Discard, "Load saved version"); the pane mounts the Editor
// anew for each of those, which aborts a running upload.
export function AudioEditor({
  payload,
  onChange,
  lang,
  onBusy,
  errors,
  registerCheck,
}: EditorProps<AudioPayload>) {
  const { t, i18n } = useTranslation()
  const fileErrorId = useId()
  const hiddenErrorId = useId()
  const [fields, setFields] = useState(() => fieldsOf(payload))
  const derived = fieldsOf(payload)
  if (!jsonEqual(payloadOf(derived), payloadOf(fields))) setFields(derived)
  // The upload control is open over a file that exists ("Replace audio" was pressed).
  const [replacing, setReplacing] = useState(false)
  const [status, setStatus] = useState('')

  const latest = useRef(fields)
  useEffect(() => {
    latest.current = fields
  })
  useEffect(() => {
    registerCheck(() => audioErrors(latest.current.mediaId))
    return () => registerCheck(null)
  }, [registerCheck])
  // The set of errors whose message at the upload area a new file has removed.
  const [removed, setRemoved] = useState<typeof errors | null>(null)
  // Built once per set of errors (and UI language); a later edit changes nothing. A code with
  // no message of its own and none of `fieldErrors` marks nothing, so the footer banner says it.
  const shown = useMemo(() => {
    const text = (message: Message | undefined) =>
      message === undefined || !i18n.exists(message.key)
        ? undefined
        : t(message.key, {
            max: new Intl.NumberFormat(i18n.language).format(
              Number(message.values.max),
            ),
          })
    const placed = audioMessages(errors)
    return {
      mediaId: text(placed.mediaId),
      script: text(placed.script),
      scriptHidden: text(placed.scriptHidden),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errors, i18n.language])
  const fileMessage = removed === errors ? undefined : shown.mediaId

  const area = useRef<HTMLDivElement>(null)
  const replaceButton = useRef<HTMLButtonElement>(null)
  const player = useRef<HTMLAudioElement>(null)
  const pending = useRef<Pending>(null)
  useEffect(() => {
    if (pending.current === 'choose') {
      const choose = area.current?.querySelector('button')
      if (choose === null || choose === undefined) return
      pending.current = null
      choose.focus()
    } else if (pending.current === 'replace') {
      if (replaceButton.current === null) return
      pending.current = null
      replaceButton.current.focus()
    }
  })

  function change(next: Fields) {
    latest.current = next
    setFields(next)
    onChange(payloadOf(next))
  }

  function uploaded(media: UploadedMedia) {
    // read before the control goes: the focus moves only when it would be lost
    const active = document.activeElement
    if (
      active === null ||
      active === document.body ||
      area.current?.contains(active) ||
      player.current === active
    ) {
      pending.current = 'replace'
    }
    setRemoved(errors)
    setReplacing(false)
    setStatus((before) => nextStatus(before, t('items.audio.uploaded')))
    change({ ...latest.current, mediaId: media.id })
  }

  const { mediaId, script, hidden } = fields
  const hasFile = mediaId !== ''
  const open = !hasFile || replacing
  const contentLang = lang || undefined

  return (
    <div className={styles.fields}>
      <div className={styles.file}>
        <div
          role="group"
          tabIndex={-1}
          aria-label={t('media.upload.labelAudio')}
          aria-invalid={fileMessage === undefined ? undefined : true}
          aria-describedby={fileMessage === undefined ? undefined : fileErrorId}
          className={styles.upload}
          ref={area}
        >
          {open ? (
            <div className={styles.control}>
              <MediaUpload
                kind="audio"
                endpoint="teacher"
                onBusyChange={onBusy}
                onUploaded={uploaded}
              />
            </div>
          ) : (
            <div className={buttonStyles.startEdge}>
              <Button
                variant="quiet"
                ref={replaceButton}
                onClick={() => {
                  pending.current = 'choose'
                  setReplacing(true)
                }}
              >
                {t('items.audio.replace')}
              </Button>
            </div>
          )}
          {open && hasFile ? (
            <div className={buttonStyles.startEdge}>
              <Button
                variant="quiet"
                onClick={() => {
                  // the control's running upload ends with it, unreported
                  onBusy(false)
                  pending.current = 'replace'
                  setReplacing(false)
                }}
              >
                {t('items.audio.keep')}
              </Button>
            </div>
          ) : null}
          <FieldErrors
            id={fileErrorId}
            messages={fileMessage === undefined ? [] : [fileMessage]}
          />
        </div>
        {hasFile ? (
          <audio
            key={mediaId}
            ref={player}
            className={styles.player}
            controls
            preload="metadata"
            src={mediaUrl(mediaId)}
            aria-label={t('items.types.audio.full')}
            lang={i18n.language}
          />
        ) : null}
      </div>
      <TextArea
        flush
        rows={8}
        label={t('items.audio.script')}
        value={script}
        error={shown.script}
        lang={contentLang}
        onChange={(value) => change({ ...latest.current, script: value })}
      />
      <div className={styles.hide}>
        <Choice
          type="checkbox"
          checked={hidden}
          invalid={shown.scriptHidden !== undefined}
          describedBy={
            shown.scriptHidden === undefined ? undefined : hiddenErrorId
          }
          onChange={(checked) => change({ ...latest.current, hidden: checked })}
        >
          {t('items.audio.hide')}
        </Choice>
        <FieldErrors
          id={hiddenErrorId}
          messages={
            shown.scriptHidden === undefined ? [] : [shown.scriptHidden]
          }
        />
      </div>
      <LiveStatus message={status} />
    </div>
  )
}
