import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  centredRect,
  handlePoints,
  hitTest,
  keyStep,
  moveRect,
  pagePoint,
  rectFromCorners,
  resizeByHandle,
  resizeByStep,
  tooSmall,
  toPercent,
  type Handle,
  type Point,
  type Rect,
  type Size,
} from './regionGeometry'
import styles from './RegionSelect.module.css'
import { useDebouncedCallback } from './useDebouncedCallback'

// The pause after the last key before the position is announced.
const ANNOUNCE_MS = 500
// A press that moves less than this, in CSS pixels, is a click.
const DRAG_PX = 4
// How far from a handle a press still takes it, in CSS pixels across.
const MOUSE_HANDLE_PX = 24
const TOUCH_HANDLE_PX = 44

const ARROWS: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
}

type Drag = {
  pointerId: number
  client: Point
  point: Point
  // The part of the region under the press; `outside` draws a new one.
  grip: Handle | 'inside' | 'outside'
  base: Rect | null
  moved: boolean
}

// The line of help of the selection, which describes it.
export function RegionHelp({
  id,
  children,
}: {
  id: string
  children: ReactNode
}) {
  return (
    <div id={id} className={styles.help}>
      {children}
    </div>
  )
}

// The selection over a page image: one rectangle, drawn by dragging, by two corners or by
// keys. It stands in the box of the image and speaks in stored pixels of the page; `region`
// changes when a drag or a key is done, not while the pointer moves.
export function RegionSelect({
  page,
  size,
  region,
  onChange,
  onStart,
  onAnnounce,
  onEnter,
  onLeave,
  describedBy,
  readOnly,
  ref,
}: {
  // The page's number, for the name of the selection.
  page: number
  size: Size
  region: Rect | null
  onChange?: (region: Rect | null) => void
  // A press has become a drag; `onChange` follows only at the release.
  onStart?: () => void
  onAnnounce?: (message: string) => void
  // Enter on a region, told when the key is released.
  onEnter?: () => void
  // Escape with nothing left to remove.
  onLeave?: () => void
  describedBy?: string
  // Shows the region and takes no input.
  readOnly?: boolean
  ref?: Ref<HTMLDivElement>
}) {
  const { t } = useTranslation()
  // The region while a drag moves it.
  const [preview, setPreview] = useState<Rect>()
  // The first of two corners.
  const [corner, setCorner] = useState<Point>()
  const drag = useRef<Drag>(undefined)
  const ignoreClick = useRef(false)
  const armed = useRef(false)

  const announceRegion = useCallback(
    (rect: Rect) => {
      const position = t('imports.region.position', toPercent(rect, size))
      onAnnounce?.(
        tooSmall(rect)
          ? `${position} ${t('imports.region.tooSmall')}`
          : position,
      )
    },
    [t, size, onAnnounce],
  )
  const later = useDebouncedCallback(announceRegion, ANNOUNCE_MS)

  const cancelDrag = useCallback(() => {
    if (!drag.current) return
    drag.current = undefined
    ignoreClick.current = true
    setPreview(undefined)
  }, [])

  useEffect(() => {
    window.addEventListener('blur', cancelDrag)
    return () => window.removeEventListener('blur', cancelDrag)
  }, [cancelDrag])

  const drawn = preview ?? region
  const across = (x: number) => `${(x / size.width) * 100}%`
  const down = (y: number) => `${(y / size.height) * 100}%`
  const picture = (
    <svg className={styles.drawing} aria-hidden="true" focusable="false">
      {drawn
        ? [styles.halo, styles.outline].map((look) => (
            <rect
              key={look}
              className={look}
              x={across(drawn.left)}
              y={down(drawn.top)}
              width={across(drawn.width)}
              height={down(drawn.height)}
            />
          ))
        : null}
      {drawn && !readOnly
        ? handlePoints(drawn).map(([handle, at]) => (
            <circle
              key={handle}
              className={styles.handle}
              data-handle={handle}
              cx={across(at.x)}
              cy={down(at.y)}
            />
          ))
        : null}
      {corner && !readOnly ? (
        <circle
          className={styles.corner}
          data-corner
          cx={across(corner.x)}
          cy={down(corner.y)}
        />
      ) : null}
    </svg>
  )

  if (readOnly) return <div className={styles.readOnly}>{picture}</div>

  const pointOf = (event: PointerEvent | MouseEvent) =>
    pagePoint(
      { x: event.clientX, y: event.clientY },
      event.currentTarget.getBoundingClientRect(),
      size,
    )

  function dragged(from: Drag, to: Point): Rect {
    const { base, grip, point } = from
    if (!base || grip === 'outside') return rectFromCorners(point, to)
    if (grip === 'inside') {
      return moveRect(base, to.x - point.x, to.y - point.y, size)
    }
    return resizeByHandle(base, grip, to, size)
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (drag.current && event.pointerId !== drag.current.pointerId) {
      // A second finger: a pinch.
      cancelDrag()
      return
    }
    ignoreClick.current = false
    if (event.button !== 0) return
    // Some WebKit sends no `click` for a tap whose press was canceled.
    if (event.pointerType === 'mouse') event.preventDefault()
    event.currentTarget.focus({ preventScroll: true })
    event.currentTarget.setPointerCapture(event.pointerId)
    const point = pointOf(event)
    const width = event.currentTarget.getBoundingClientRect().width
    const reach =
      (event.pointerType === 'mouse' ? MOUSE_HANDLE_PX : TOUCH_HANDLE_PX) / 2
    drag.current = {
      pointerId: event.pointerId,
      client: { x: event.clientX, y: event.clientY },
      point,
      grip: region
        ? hitTest(region, point, (reach * size.width) / width)
        : 'outside',
      base: region,
      moved: false,
    }
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current
    if (!current || event.pointerId !== current.pointerId) return
    if (!current.moved) {
      const far = Math.hypot(
        event.clientX - current.client.x,
        event.clientY - current.client.y,
      )
      if (far < DRAG_PX) return
      current.moved = true
      onStart?.()
      later.cancel()
      setCorner(undefined)
      // So the same position is announced again at the release.
      onAnnounce?.('')
    }
    setPreview(dragged(current, pointOf(event)))
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current
    if (!current || event.pointerId !== current.pointerId) return
    drag.current = undefined
    if (!current.moved) return
    ignoreClick.current = true
    const rect = dragged(current, pointOf(event))
    setPreview(undefined)
    onChange?.(rect)
    announceRegion(rect)
  }

  // A click that no drag made sets one of two corners: a mouse, a finger or assistive
  // technology, also inside the region.
  function onClick(event: MouseEvent<HTMLDivElement>) {
    if (ignoreClick.current) {
      ignoreClick.current = false
      return
    }
    // A click with no place, as some assistive technology sends it, would mark the top left.
    if (event.clientX === 0 && event.clientY === 0) return
    later.cancel()
    const point = pointOf(event)
    if (!corner) {
      setCorner(point)
      onChange?.(null)
      onAnnounce?.(t('imports.region.secondCorner'))
      return
    }
    const rect = rectFromCorners(corner, point)
    setCorner(undefined)
    onChange?.(rect)
    announceRegion(rect)
  }

  function change(rect: Rect) {
    setCorner(undefined)
    onChange?.(rect)
    later.schedule(rect)
  }

  function escape() {
    later.cancel()
    if (drag.current) {
      cancelDrag()
    } else if (corner || region) {
      setCorner(undefined)
      onChange?.(null)
      onAnnounce?.(t('imports.region.cleared'))
    } else {
      onLeave?.()
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.ctrlKey || event.altKey || event.metaKey) return
    const arrow = ARROWS[event.key]
    if (!arrow && event.key !== 'Enter' && event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    if (event.key === 'Escape') {
      escape()
    } else if (event.key === 'Enter') {
      // A held key repeats: only the first press counts.
      if (event.repeat) return
      if (region) armed.current = true
      else change(centredRect(size))
    } else if (!region) {
      change(centredRect(size))
    } else {
      const step = keyStep(size)
      const transform = event.shiftKey ? resizeByStep : moveRect
      change(transform(region, arrow.x * step.x, arrow.y * step.y, size))
    }
  }

  function onKeyUp(event: KeyboardEvent) {
    if (event.key !== 'Enter' || !armed.current) return
    armed.current = false
    onEnter?.()
  }

  return (
    <div
      ref={ref}
      className={styles.surface}
      role="application"
      tabIndex={0}
      aria-label={t('imports.region.surface', { page })}
      aria-describedby={describedBy}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={cancelDrag}
      onLostPointerCapture={cancelDrag}
      onClick={onClick}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      onBlur={() => {
        armed.current = false
      }}
    >
      {picture}
    </div>
  )
}
