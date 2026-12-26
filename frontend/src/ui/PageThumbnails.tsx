import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import styles from './PageThumbnails.module.css'
import { useIsWide } from './useIsWide'

type ThumbnailPage = { n: number; width: number; height: number }

// The pages as buttons: a column beside the image from 64rem, a strip above it below. It
// scrolls itself to keep the current page visible and never moves the document.
export function PageThumbnails({
  pages,
  current,
  src,
  onSelect,
  mark,
  revealAgain,
}: {
  pages: readonly ThumbnailPage[]
  current: number
  src: (n: number) => string
  onSelect: (n: number) => void
  // What else stands in a page's slot, after its button.
  mark?: (n: number) => ReactNode
  // A change of it scrolls to the current page again, as when the slots change size.
  revealAgain?: string
}) {
  const { t } = useTranslation()
  const wide = useIsWide()
  const box = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const strip = box.current!
    let height: string | undefined

    // The column ends inside the window also while the page header is above it: its height
    // is what the window leaves under the layout's place in the document, whatever the
    // header's height is. True when that changed.
    function fit() {
      const top = strip.parentElement!.getBoundingClientRect().top
      const next = wide
        ? `calc(100dvh - ${Math.round(top + window.scrollY)}px - var(--space-page))`
        : ''
      if (next === height) return false
      height = next
      strip.style.removeProperty('max-height')
      if (next) strip.style.setProperty('max-height', next)
      return true
    }

    // By the strip's own offsets: `scrollIntoView` would move the document too.
    function reveal() {
      const slot = strip.querySelector('[aria-current="true"]')?.closest('li')
      if (!slot) return
      const inner = slot.getBoundingClientRect()
      const outer = strip.getBoundingClientRect()
      if (inner.top < outer.top) {
        strip.scrollTop -= Math.ceil(outer.top - inner.top)
      } else if (inner.bottom > outer.bottom) {
        strip.scrollTop += Math.ceil(inner.bottom - outer.bottom)
      }
      if (inner.left < outer.left) {
        strip.scrollLeft -= Math.ceil(outer.left - inner.left)
      } else if (inner.right > outer.right) {
        strip.scrollLeft += Math.ceil(inner.right - outer.right)
      }
    }

    function onResize() {
      if (fit()) reveal()
    }

    fit()
    reveal()
    window.addEventListener('resize', onResize)
    // The header can change height without a resize of the window.
    const observer =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(onResize)
    observer?.observe(document.body)
    return () => {
      window.removeEventListener('resize', onResize)
      observer?.disconnect()
    }
  }, [wide, current, revealAgain])

  return (
    <div ref={box} className={styles.box}>
      <ul className={styles.list} aria-label={t('imports.viewer.thumbnails')}>
        {pages.map((page) => (
          <li key={page.n} className={styles.item}>
            <Thumbnail
              page={page}
              src={src(page.n)}
              current={page.n === current}
              onSelect={() => onSelect(page.n)}
            />
            {mark?.(page.n)}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Thumbnail({
  page,
  src,
  current,
  onSelect,
}: {
  page: ThumbnailPage
  src: string
  current: boolean
  onSelect: () => void
}) {
  const { t, i18n } = useTranslation()
  const [failed, setFailed] = useState(false)
  return (
    <button
      type="button"
      className={styles.button}
      aria-label={t('imports.viewer.page', { number: page.n })}
      aria-current={current ? 'true' : undefined}
      onClick={onSelect}
    >
      {failed ? (
        // As high as the page would be, so a failure moves no other thumbnail.
        <span className={styles.number}>
          <svg
            viewBox={`0 0 ${page.width} ${page.height}`}
            aria-hidden="true"
          />
          <span>
            {new Intl.NumberFormat(i18n.resolvedLanguage).format(page.n)}
          </span>
        </span>
      ) : (
        <img
          className={styles.image}
          src={src}
          width={page.width}
          height={page.height}
          alt=""
          loading="lazy"
          onError={() => setFailed(true)}
        />
      )}
    </button>
  )
}
