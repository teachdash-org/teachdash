import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TVideoIcon } from '../../ui/icons'
import { Translatable } from '../../ui/Translatable'
import { isBlank } from '../isBlank'
import { PlainText } from '../PlainText'
import type { ViewProps } from '../registry'
import type { VideoContent } from './project'
import { isVideoId } from './youtube'
import styles from './View.module.css'

// The player over its placeholder. The caller keys it by `src`: a new address is a new iframe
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
        <div className={styles.placeholder} aria-hidden="true">
          <TVideoIcon />
        </div>
      )}
      <iframe
        className={styles.player}
        title={title}
        lang={lang}
        loading="lazy"
        sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
        allow="encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        src={src}
        onLoad={() => setLoaded(true)}
      />
    </div>
  )
}

// The student's view of a video item (web-item-video R3): the video's title, the player and a
// link to YouTube that is always there, since a blocked player cannot be detected. With no
// valid video id, a muted line only. The View stands in content-language containers, so every
// UI string it draws carries the UI language.
export function VideoView({ content, lang }: ViewProps<VideoContent, unknown>) {
  const { t, i18n } = useTranslation()
  const uiLang = i18n.resolvedLanguage ?? i18n.language
  const { videoId, startSeconds, title } =
    (content as Partial<VideoContent> | null) ?? {}
  if (!isVideoId(videoId)) {
    return (
      <p className={styles.empty} lang={uiLang}>
        {t('items.video.previewEmpty')}
      </p>
    )
  }
  const start =
    Number.isInteger(startSeconds) && startSeconds! > 0
      ? startSeconds
      : undefined
  const videoTitle =
    typeof title === 'string' && !isBlank(title) ? title : undefined
  const src = `https://www.youtube-nocookie.com/embed/${videoId}${start === undefined ? '' : `?start=${start}`}`
  return (
    <div className={styles.view}>
      {videoTitle !== undefined && (
        <Translatable>
          <p className={styles.title} lang={lang || undefined}>
            <PlainText text={videoTitle} />
          </p>
        </Translatable>
      )}
      <Frame
        key={src}
        src={src}
        title={videoTitle ?? t('items.video.frameTitle')}
        lang={videoTitle === undefined ? uiLang : lang || undefined}
      />
      <a
        className={styles.link}
        href={`https://www.youtube.com/watch?v=${videoId}${start === undefined ? '' : `&t=${start}s`}`}
        target="_blank"
        rel="noopener noreferrer"
        lang={uiLang}
      >
        {t('items.video.watch')}
        <span className={styles.visuallyHidden}>
          {' '}
          {t('content.opensInNewTab')}
        </span>
      </a>
    </div>
  )
}
