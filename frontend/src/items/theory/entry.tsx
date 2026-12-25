import { useTranslation } from 'react-i18next'
import i18n from '../../i18n'
import { Content } from '../../ui/Content'
import { TextArea } from '../../ui/TextArea'
import { Translatable } from '../../ui/Translatable'
import type { EditorProps, ItemTypeEntry, ViewProps } from '../registry'
import { catalogueRowOf } from '../catalogue'
import { firstLine, payloadText } from '../text'
import styles from './entry.module.css'

// The payload of a theory item: Markdown with `$…$` formulas (items R5). A student sees it
// unchanged (student-content R3).
export type TheoryPayload = { text: string }

// The Theory editor: the Markdown text in a plain textarea "Text" of 12 rows, in the content
// language (web-content-items R7-S10). Nothing is checked on the client (M18): an error at
// `payload.text` comes from the backend and shows at the textarea, the message of its first
// code being the editor's own ("Enter the text.") or else the shared field message; a code
// with neither marks nothing, so the footer banner shows it (R7-S11, R7-S13).
function TheoryEditor({
  payload,
  onChange,
  errors,
  lang,
}: EditorProps<TheoryPayload>) {
  const { t, i18n } = useTranslation()
  const code = errors['payload.text']?.[0]
  const messageKey =
    code === undefined
      ? undefined
      : [`items.theory.errors.${code}`, `fieldErrors.${code}`].find((key) =>
          i18n.exists(key),
        )
  return (
    <TextArea
      label={t('items.theory.textLabel')}
      value={payloadText(payload) ?? ''}
      lang={lang}
      error={messageKey === undefined ? undefined : t(messageKey)}
      onChange={(text) => onChange({ ...payload, text })}
    />
  )
}

// The student's view of a theory item: the text through the shared renderer in the content
// language, its headings from level 4 (under the preview's "How students see it", an h3).
// A blank text, which the renderer would draw as nothing (R4-S10), shows a muted line in the
// UI language instead, so the box never collapses to nothing (R8-S30).
function TheoryView({ content, lang }: ViewProps<TheoryPayload, unknown>) {
  const { t, i18n } = useTranslation()
  const text = payloadText(content) ?? ''
  if (text.trim() === '') {
    return (
      <p className={styles.empty} lang={i18n.resolvedLanguage ?? i18n.language}>
        {t('items.editor.preview.empty')}
      </p>
    )
  }
  return (
    <Translatable>
      <Content text={text} lang={lang} headingLevel={4} />
    </Translatable>
  )
}

const THEORY = catalogueRowOf('theory')

export const theoryEntry: ItemTypeEntry<TheoryPayload, TheoryPayload> = {
  code: THEORY.code,
  names: THEORY.names,
  icon: THEORY.icon,
  // The starting text is in the UI language whatever the content language is (M7, R2-S13).
  initialPayload: () => ({ text: i18n.t('items.placeholder.theory') }),
  outlineText: (payload) => firstLine(payloadText(payload)),
  Editor: TheoryEditor,
  project: (payload) => payload,
  View: TheoryView,
}
