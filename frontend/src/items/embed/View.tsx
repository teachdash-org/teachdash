import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TEmbedIcon } from '../../ui/icons'
import { Translatable } from '../../ui/Translatable'
import { isBlank } from '../isBlank'
import { PlainText } from '../PlainText'
import type { ViewProps } from '../registry'
import videoStyles from '../video/View.module.css'
import { isEmbedMatch, type EmbedMatch } from './parse'
import { PROVIDER_NAMES, type EmbedContent } from './project'
import styles from './View.module.css'

const sourceOf = ({ provider, embedId }: EmbedMatch): string =>
  provider === 'wordwall'
    ? `https://wordwall.net/embed/${embedId}`
    : `https://learningapps.org/watch?app=${embedId}`

// The game over its placeholder. The caller keys it by `src`: a new address is a new iframe
// (a live one that changes `src` adds a history entry) with the placeholder again, while a
// new title changes the attribute only.
function Frame({
  src,
  title,
  lang,
}: {
  src: string
  title: string
  lang: string | undefined
}) {
  // `load` fires on a failure too, so no failure can be told apart or claimed.
  const [loaded, setLoaded] = useState(false)
  return (
    <div className={styles.frame}>
      {!loaded && (
        <div className={videoStyles.placeholder} aria-hidden="true">
          <TEmbedIcon />
        </div>
      )}
      <iframe
        className={videoStyles.player}
        title={title}
        lang={lang}
        loading="lazy"
        sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        src={src}
        onLoad={() => setLoaded(true)}
      />
    </div>
  )
}

// The student's view of an embed item (web-item-embed R3): the activity title, the game and a
// link that opens it in a new tab, always there, since a blocked game cannot be detected. With
// no usable game, a muted line only. The View stands in content-language containers, so every
// UI string it draws carries the UI language.
export function EmbedView({ content, lang }: ViewProps<EmbedContent, unknown>) {
  const { t, i18n } = useTranslation()
  const uiLang = i18n.resolvedLanguage ?? i18n.language
  const game = (content as EmbedContent | null) ?? {}
  if (!isEmbedMatch(game)) {
    return (
      <p className={videoStyles.empty} lang={uiLang}>
        {t('items.embed.previewEmpty')}
      </p>
    )
  }
  const { title } = content
  const activityTitle =
    typeof title === 'string' && !isBlank(title) ? title : undefined
  const src = sourceOf(game)
  return (
    <div className={videoStyles.view}>
      {activityTitle !== undefined && (
        <Translatable>
          <p className={videoStyles.title} lang={lang || undefined}>
            <PlainText text={activityTitle} />
          </p>
        </Translatable>
      )}
      <Frame
        key={src}
        src={src}
        title={activityTitle ?? PROVIDER_NAMES[game.provider]}
        lang={activityTitle === undefined ? uiLang : lang || undefined}
      />
      <a
        className={videoStyles.link}
        href={src}
        target="_blank"
        rel="noopener noreferrer"
        lang={uiLang}
      >
        {t('items.embed.openNewTab')}
        {activityTitle !== undefined && (
          <span className={videoStyles.visuallyHidden}>
            : <span lang={lang || undefined}>{activityTitle}</span>
          </span>
        )}
      </a>
    </div>
  )
}
