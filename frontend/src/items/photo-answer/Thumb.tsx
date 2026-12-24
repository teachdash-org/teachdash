import { useState } from 'react'
import { icons } from '../../ui/icons'
import styles from './Thumb.module.css'

const PlaceholderIcon = icons.tImage

type Status = 'loading' | 'loaded' | 'failed'

// The thumbnail of a photo (web-item-photo-answer R2-S13, design.md D15): a fixed 4:3 frame, the
// `tImage` placeholder behind a transparent `<img>` until the picture has loaded, then the
// picture whole (`object-fit: contain`), so a loaded image changes no layout. With no `src`
// (a photo not prepared yet, one that cannot be read) or when the image fails to load, the
// placeholder stays. The `<img>` is decorative (`alt=""`): the tile's visible "Photo n" names
// it. Shared by the student's list and the sent photos. The owner keys it by `src`, so a new
// URL starts again.
export function Thumb({
  src,
  lazy,
  onFailed,
}: {
  src?: string
  lazy?: boolean
  onFailed?: () => void
}) {
  const [status, setStatus] = useState<Status>('loading')
  return (
    <div className={styles.frame}>
      {status === 'loaded' ? null : <PlaceholderIcon />}
      {src === undefined || status === 'failed' ? null : (
        <img
          className={status === 'loaded' ? styles.loaded : styles.loading}
          src={src}
          alt=""
          loading={lazy ? 'lazy' : undefined}
          decoding={lazy ? 'async' : undefined}
          onLoad={() => setStatus('loaded')}
          onError={() => {
            setStatus('failed')
            onFailed?.()
          }}
        />
      )}
    </div>
  )
}
