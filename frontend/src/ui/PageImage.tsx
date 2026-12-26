import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ErrorWithRetry } from './ErrorWithRetry'
import styles from './PageImage.module.css'

// One stored page. The box is exactly the drawn image, so an overlay (`children`) is placed
// in fractions of it, and only once the image is there. Key it by the page: a new element starts loading again.
export function PageImage({
  src,
  width,
  height,
  alt,
  onRetry,
  retrying,
  children,
}: {
  src: string
  // The stored pixels.
  width: number
  height: number
  alt: string
  // The owner checks the import first, then mounts the image again.
  onRetry: () => void
  retrying?: boolean
  children?: ReactNode
}) {
  const { t } = useTranslation()
  const [state, setState] = useState<'loading' | 'loaded' | 'failed'>('loading')

  if (state === 'failed') {
    return (
      <ErrorWithRetry
        message={t('imports.viewer.imageFailed')}
        retryVariant="secondary"
        onRetry={onRetry}
        busy={retrying}
      />
    )
  }
  return (
    <div className={styles.box}>
      <img
        className={styles.image}
        src={src}
        width={width}
        height={height}
        alt={alt}
        // Under an overlay the browser's own image drag would take the pointer.
        draggable={children ? false : undefined}
        onLoad={() => setState('loaded')}
        onError={() => setState('failed')}
      />
      {state === 'loading' ? (
        <span className={styles.loading}>{t('ui.loading')}</span>
      ) : null}
      {state === 'loaded' ? children : null}
    </div>
  )
}
