import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Translatable } from '../../ui/Translatable'
import { PlainText } from '../PlainText'
import type { ViewProps } from '../registry'
import { ImageFrame } from './ImageFrame'
import type { ImageContent } from './project'
import styles from './View.module.css'

// The student's view of an image item (web-item-image R3): the figure (the frame, then the
// caption), and under it the link to the full size, which is always there. With no usable image,
// one muted line. The View stands in a content-language container, so the caption and the alt
// text carry the content `lang` and every UI string the UI language.
export function ImageView({ content, lang }: ViewProps<ImageContent, unknown>) {
  const { t, i18n } = useTranslation()
  const uiLang = i18n.resolvedLanguage ?? i18n.language
  const link = useRef<HTMLAnchorElement>(null)
  const { url, caption, alt } = (content as Partial<ImageContent> | null) ?? {}
  if (typeof url !== 'string') {
    return (
      <p className={styles.empty} lang={uiLang}>
        {t('items.image.previewEmpty')}
      </p>
    )
  }
  const contentLang = lang || undefined
  const text = (value: unknown) =>
    typeof value === 'string' && value !== '' ? value : undefined
  const shownCaption = text(caption)
  return (
    <div className={styles.view}>
      <figure className={styles.figure}>
        <ImageFrame
          key={url}
          url={url}
          alt={text(alt)}
          contentLang={contentLang}
          uiLang={uiLang}
          lazy
          // "Try again" goes with the failure: focus moves to a named control
          onRetried={() => link.current?.focus()}
        />
        {shownCaption !== undefined && (
          <Translatable>
            <figcaption className={styles.caption} lang={contentLang}>
              <PlainText text={shownCaption} />
            </figcaption>
          </Translatable>
        )}
      </figure>
      <a
        ref={link}
        className={styles.link}
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        lang={uiLang}
      >
        {t('items.image.openFull')}{' '}
        <span className={styles.visuallyHidden}>
          {t('content.opensInNewTab')}
        </span>
      </a>
    </div>
  )
}
