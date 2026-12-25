export type OverlayBounds = Pick<
  DOMRectReadOnly,
  'left' | 'top' | 'right' | 'bottom'
>
export type OverlayPlacement = {
  left: number
  top: number
  side: string
  maxHeight?: number
}

type PlacementInput = {
  anchor: DOMRectReadOnly
  overlay: DOMRectReadOnly
  viewport: OverlayBounds
}

export function fitsOverlay(
  placement: OverlayPlacement,
  { overlay, viewport }: PlacementInput,
) {
  return (
    placement.left >= viewport.left &&
    placement.top >= viewport.top &&
    placement.left + overlay.width <= viewport.right &&
    placement.top + overlay.height <= viewport.bottom
  )
}

export function clampOverlayStart(
  start: number,
  size: number,
  min: number,
  max: number,
) {
  return Math.max(min, Math.min(start, max - size))
}

/** What an overlay stands by: an element, or a rectangle (such as a selection's) with the
 * element that holds it. */
export type OverlayAnchor =
  | HTMLElement
  | {
      getBoundingClientRect(): DOMRectReadOnly
      parentElement: HTMLElement | null
    }

function anchorIsVisible(
  anchor: OverlayAnchor,
  box: DOMRectReadOnly,
  viewport: OverlayBounds,
) {
  let { left, top, right, bottom } = viewport
  for (
    let parent = anchor.parentElement;
    parent;
    parent = parent.parentElement
  ) {
    const style = getComputedStyle(parent)
    if (style.overflowX === 'visible' && style.overflowY === 'visible') continue
    const rect = parent.getBoundingClientRect()
    if (style.overflowX !== 'visible') {
      left = Math.max(left, rect.left + parent.clientLeft)
      right = Math.min(
        right,
        rect.left + parent.clientLeft + parent.clientWidth,
      )
    }
    if (style.overflowY !== 'visible') {
      top = Math.max(top, rect.top + parent.clientTop)
      bottom = Math.min(
        bottom,
        rect.top + parent.clientTop + parent.clientHeight,
      )
    }
  }
  return (
    box.right > left && box.left < right && box.bottom > top && box.top < bottom
  )
}

export function watchOverlayPosition(
  anchor: OverlayAnchor,
  overlay: HTMLElement,
  choosePlacement: (input: PlacementInput) => OverlayPlacement | undefined,
  alsoObserve?: HTMLElement | null,
  onHidden?: () => void,
  // Placed also while the anchor is out of sight; `choosePlacement` keeps it in the window.
  stays?: boolean,
) {
  const root = document.documentElement

  function update() {
    // --space-inline uses rem. The computed root font size resolves that unit.
    const style = getComputedStyle(root)
    const inset =
      parseFloat(style.getPropertyValue('--space-inline')) *
      parseFloat(style.fontSize)
    const viewport = {
      left: inset,
      top: inset,
      right: root.clientWidth - inset,
      bottom: root.clientHeight - inset,
    }
    const box = anchor.getBoundingClientRect()
    const placement =
      stays || anchorIsVisible(anchor, box, viewport)
        ? choosePlacement({
            anchor: box,
            overlay: overlay.getBoundingClientRect(),
            viewport,
          })
        : undefined
    if (!placement) {
      onHidden?.()
      delete overlay.dataset.side
      return
    }
    overlay.style.setProperty('left', `${placement.left}px`)
    overlay.style.setProperty('top', `${placement.top}px`)
    if (placement.maxHeight !== undefined) {
      overlay.style.setProperty('max-height', `${placement.maxHeight}px`)
    }
    overlay.dataset.side = placement.side
  }

  const observer = new ResizeObserver(update)
  const observed = anchor instanceof Element ? anchor : anchor.parentElement
  if (observed) observer.observe(observed)
  observer.observe(overlay)
  if (alsoObserve) observer.observe(alsoObserve)
  window.addEventListener('scroll', update, true)
  window.addEventListener('resize', update)
  update()

  return () => {
    observer.disconnect()
    window.removeEventListener('scroll', update, true)
    window.removeEventListener('resize', update)
    overlay.style.removeProperty('max-height')
    delete overlay.dataset.side
  }
}
