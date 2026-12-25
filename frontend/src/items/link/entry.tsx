import { useTranslation } from 'react-i18next'
import { Translatable } from '../../ui/Translatable'
import { catalogueRowOf } from '../catalogue'
import { isBlank } from '../isBlank'
import { PlainText } from '../PlainText'
import type { ItemTypeEntry, ViewProps } from '../registry'
import { hostOf } from './check'
import { fieldsOf, LinkEditor, payloadOf, type LinkPayload } from './Editor'
import styles from './entry.module.css'

// The content of a link item for a student, which is the payload without a blank note. Total
// over `null` and unknown data.
function project(payload: unknown): LinkPayload {
  return payloadOf(fieldsOf(payload))
}

// "Title (host)"; the title alone without a usable address, the host alone without a title, ""
// with neither, so the row shows the type's name alone (web-item-link R3).
function outlineText(payload: unknown): string {
  const { url, title } = fieldsOf(payload)
  const host = hostOf(url)
  const name = isBlank(title) ? '' : title
  if (host === undefined) return name
  return name ? `${name} (${host})` : host
}

// The View of a link item: the title as a link to a new tab with a visible hint, the host
// beside it, the note under them, all as plain text. An anchor exists only for an address that
// passes the check, so no stored string such as `javascript:` is ever a link.
function LinkView({ content, lang }: ViewProps<LinkPayload, unknown>) {
  const { t, i18n } = useTranslation()
  const uiLang = i18n.resolvedLanguage ?? i18n.language
  const { url, title, note } = project(content)
  const host = hostOf(url)
  const hasTitle = !isBlank(title)
  if (host === undefined && !hasTitle && note === undefined) {
    return (
      <p className={styles.empty} lang={uiLang}>
        {t('items.editor.preview.empty')}
      </p>
    )
  }
  const own = lang || undefined
  return (
    <div className={styles.view}>
      {(host !== undefined || hasTitle) && (
        <p className={styles.line}>
          {hasTitle &&
            (host === undefined ? (
              <Translatable>
                <span className={styles.title}>
                  <PlainText text={title} lang={own} />
                </span>
              </Translatable>
            ) : (
              <a
                className={styles.link}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <PlainText text={title} lang={own} />{' '}
                <span lang={uiLang}>{t('content.opensInNewTab')}</span>
              </a>
            ))}
          {host !== undefined && (
            <span className={styles.host} dir="ltr" translate="no">
              {host}
            </span>
          )}
        </p>
      )}
      {note !== undefined && (
        <Translatable>
          <p className={styles.note} lang={own}>
            {note}
          </p>
        </Translatable>
      )}
    </div>
  )
}

const LINK = catalogueRowOf('link')

export const linkEntry: ItemTypeEntry<LinkPayload, LinkPayload> = {
  code: LINK.code,
  names: LINK.names,
  icon: LINK.icon,
  // No valid payload exists before an address is written: the Editor starts from the draft.
  initialPayload: () => null,
  draftPayload: () => ({ url: '', title: '' }),
  outlineText,
  Editor: LinkEditor,
  project,
  View: LinkView,
}
