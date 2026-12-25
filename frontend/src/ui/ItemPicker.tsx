import {
  use,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import { CATALOGUE, CATALOGUE_GROUPS, catalogueRow } from '../items/catalogue'
import { ItemTypesContext, type AnyItemTypeEntry } from '../items/registry'
import { Button } from './Button'
import { icons } from './icons'
import buttonStyles from './Button.module.css'
import styles from './ItemPicker.module.css'
import { placePicker } from './pickerPlacement'
import { StatusMessage } from './StatusMessage'
import { useIsWide } from './useIsWide'
import { TREE_IN_PLACE_QUERY, useMediaQuery } from './useMediaQuery'

// Converts a `--space-*` token (rem) to CSS pixels with the root font size.
function tokenPx(name: string): number {
  const style = getComputedStyle(document.documentElement)
  const value = parseFloat(style.getPropertyValue(name)) || 0
  return value * (parseFloat(style.fontSize) || 16)
}

// Whether any part of the anchor is inside the visible area: the viewport minus the parts
// of it that an ancestor with overflow clips (the outline scrolls with the document, but a
// frame may scroll on its own).
function anchorInView(
  anchor: HTMLElement,
  box: DOMRectReadOnly,
  area: { left: number; top: number; right: number; bottom: number },
) {
  let { left, top, right, bottom } = area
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

// The registered entries as the picker shows them (web-content-items R12, R2-S30, R7-S17): per
// catalogue group that has a registered type, its label and its entries in the catalogue's
// order; an entry whose code is in no group follows in registry order, under no label.
function groupEntries(types: readonly AnyItemTypeEntry[]) {
  const order = (code: string) =>
    CATALOGUE.findIndex((row) => row.code === code)
  const groups: {
    key: string
    label?: string
    entries: AnyItemTypeEntry[]
  }[] = []
  for (const { id, label } of CATALOGUE_GROUPS) {
    const entries = types
      .filter((entry) => catalogueRow(entry.code)?.group === id)
      .sort((a, b) => order(a.code) - order(b.code))
    if (entries.length > 0) groups.push({ key: id, label, entries })
  }
  const others = types.filter((entry) => catalogueRow(entry.code) === undefined)
  if (others.length > 0) groups.push({ key: 'other', entries: others })
  return groups
}

// Which part's picker is open (one at a time), whether its create runs and its banner. The
// page owns it; the create request (task 7.1) drives `begin`, `fail` and `finish`.
export function useItemPicker() {
  const [state, setState] = useState<{
    partId: string
    busyType?: string
    error?: string
  }>()
  const busy = state?.busyType !== undefined

  return {
    // The props of the picker of one part.
    propsFor: (partId: string) => ({
      open: state?.partId === partId,
      busyType: state?.partId === partId ? state.busyType : undefined,
      error: state?.partId === partId ? state.error : undefined,
      onOpenChange: (open: boolean) => {
        // A locked picker takes no change: it closes only when the create succeeds.
        if (busy) return
        // Opening closes the open one; closing clears the banner, so a reopened panel is
        // clean (R2-S24).
        if (open) setState({ partId })
        else if (state?.partId === partId) setState(undefined)
      },
    }),
    // A create of `type` runs in the open picker: the panel is locked, the banner goes.
    begin: (type: string) =>
      setState((current) =>
        current ? { partId: current.partId, busyType: type } : current,
      ),
    // The create failed: the panel stays open with the banner, entries enabled again.
    fail: (error: string) =>
      setState((current) =>
        current ? { partId: current.partId, error } : current,
      ),
    // The create succeeded: the panel closes.
    finish: () => setState(undefined),
    busy,
  }
}

// The quiet "Add item" button and its type picker: a disclosure whose panel is a list of
// native buttons, one per entry of the item type registry in its order, a popover right of the button from 64rem and an inline panel under it
// below. The page owns whether it is open (one picker at a time) and what a pick does;
// while `busyType` is set a create runs and the panel is locked: nothing closes it and
// every entry is disabled. The panel follows the button in the DOM.
export function ItemPicker({
  open,
  onOpenChange,
  busyType,
  error,
  onPick,
  triggerRef,
  hasTargetLanguage = false,
}: {
  // The course has a target language: without one, a type that needs it is not offered.
  hasTargetLanguage?: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  // The code of the type being created (its entry reads "Adding…"), undefined while idle.
  busyType?: string
  // The banner at the bottom of the panel (a failed create); the page clears it on close.
  error?: string
  // An entry was pressed: the code of its type.
  onPick: (type: string, entry: HTMLButtonElement) => void
  // Receives "Add item" when it mounts and null when it goes (the page gives it focus).
  triggerRef?: (element: HTMLButtonElement | null) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const wide = useIsWide()
  const types = use(ItemTypesContext)
  const groups = groupEntries(
    types.filter((entry) => hasTargetLanguage || !entry.needsTargetLanguage),
  )
  const trigger = useRef<HTMLButtonElement | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  const busy = busyType !== undefined
  const popover = open && wide
  // What the document-level listeners read: the latest values, not the ones they closed over.
  const latest = useRef({ busy, onOpenChange })
  useLayoutEffect(() => {
    latest.current = { busy, onOpenChange }
  })

  function setTrigger(element: HTMLButtonElement | null) {
    trigger.current = element
    triggerRef?.(element)
  }

  // A pointer is down on "Add item": the focus it takes from the panel is no Tab out.
  const pressingTrigger = useRef(false)
  // A pointer is down inside the panel: where a button takes no focus on a press (Safari), the
  // focus it takes from the entry is no Tab out either.
  const pressingPanel = useRef(false)

  // Closes the panel and puts focus on "Add item" without scrolling it into view.
  function closeToTrigger() {
    trigger.current?.focus({ preventScroll: true })
    latest.current.onOpenChange(false)
  }

  // The tree leaving the layout moves the button without resizing it, and only after the
  // resize event, so neither listener below sees it.
  const treeInPlace = useMediaQuery(TREE_IN_PLACE_QUERY)

  // The popover is placed against its button and placed again on scroll and resize. When
  // idle, a scroll that takes the button out of the visible area closes it (PK5); while a
  // create runs it stays open, off screen with its button (PK7b).
  useLayoutEffect(() => {
    const element = panel.current
    const anchor = trigger.current
    if (!popover || !element || !anchor) return
    const root = document.documentElement

    function update(scrolled: boolean) {
      if (!element || !anchor) return
      const inset = tokenPx('--space-inline')
      const gap = tokenPx('--space-adjacent')
      const width = root.clientWidth
      const height = root.clientHeight
      const box = anchor.getBoundingClientRect()
      const inView = anchorInView(anchor, box, {
        left: 0,
        top: 0,
        right: width,
        bottom: height,
      })
      if (!inView && scrolled && !latest.current.busy) {
        closeToTrigger()
        return
      }
      // without the limit the panel is measured whole, and loses where it was scrolled to
      const { scrollTop } = element
      element.style.removeProperty('max-height')
      const size = element.getBoundingClientRect()
      if (!inView) {
        // Out of view and locked: beside the button, outside the viewport with it.
        element.style.setProperty('left', `${box.right + gap}px`)
        element.style.setProperty('top', `${box.top}px`)
        element.dataset.side = 'below'
        return
      }
      const placement = placePicker({
        anchor: box,
        panel: { width: size.width, height: size.height },
        viewport: { width, height },
        inset,
        gap,
      })
      element.style.setProperty('left', `${placement.left}px`)
      element.style.setProperty('top', `${placement.top}px`)
      if (placement.maxHeight !== undefined) {
        element.style.setProperty('max-height', `${placement.maxHeight}px`)
      }
      element.scrollTop = scrollTop
      element.dataset.side = placement.side
    }

    // the panel's own scroll moves nothing it is placed against
    const onScroll = (event: Event) => {
      if (event.target instanceof Node && element.contains(event.target)) return
      update(true)
    }
    const onResize = () => update(false)
    const observer =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver(onResize)
        : undefined
    observer?.observe(anchor)
    observer?.observe(element)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onResize)
    update(false)
    return () => {
      observer?.disconnect()
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onResize)
    }
  }, [popover, treeInPlace])

  // Opening focuses the first entry.
  useLayoutEffect(() => {
    if (open) panel.current?.querySelector('button')?.focus()
  }, [open])

  // An outside press closes an idle panel; it is not consumed, so a press on a row also
  // selects the row, and focus stays where the press put it. The floating popover closes on
  // `pointerdown`. The inline panel below 64rem is in the page flow: removing it on
  // `pointerdown` would shift every later row under the finger before the tap lands, so it
  // closes on the `click`, whose target is already fixed.
  // Below 64rem a press outside is under way (down, not yet clicked): the focus it takes from
  // the panel (Chrome focuses a tapped button) must not close the panel before the click.
  const pressingOutside = useRef(false)
  useEffect(() => {
    if (!open) return
    function isOutside(event: Event) {
      const target = event.target
      return (
        !latest.current.busy &&
        target instanceof Node &&
        !panel.current?.contains(target) &&
        !trigger.current?.contains(target)
      )
    }
    function onDown(event: Event) {
      if (!isOutside(event)) return
      if (wide) latest.current.onOpenChange(false)
      else pressingOutside.current = true
    }
    function onClick(event: Event) {
      pressingOutside.current = false
      if (!wide && isOutside(event)) latest.current.onOpenChange(false)
    }
    function onCancel() {
      pressingOutside.current = false
    }
    document.addEventListener('pointerdown', onDown, true)
    document.addEventListener('pointercancel', onCancel, true)
    if (!wide) document.addEventListener('click', onClick, true)
    return () => {
      document.removeEventListener('pointerdown', onDown, true)
      document.removeEventListener('pointercancel', onCancel, true)
      document.removeEventListener('click', onClick, true)
      pressingOutside.current = false
    }
  }, [open, wide])

  // Crossing 64rem with the panel open and idle closes it, focus on "Add item"; a busy
  // panel stays and takes the placement of the new width.
  const wasWide = useRef(wide)
  useEffect(() => {
    if (wasWide.current === wide) return
    wasWide.current = wide
    if (open && !latest.current.busy) closeToTrigger()
  })

  // A press that is released or cancelled outside the picker (dragged out) ends here too.
  useEffect(() => {
    function release() {
      pressingTrigger.current = false
      pressingPanel.current = false
    }
    document.addEventListener('pointerup', release, true)
    document.addEventListener('pointercancel', release, true)
    return () => {
      document.removeEventListener('pointerup', release, true)
      document.removeEventListener('pointercancel', release, true)
    }
  }, [])

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    pressingTrigger.current = false
    pressingPanel.current = false
    pressingOutside.current = false
    if (event.key !== 'Escape' || !open) return
    // A running create keeps the panel; the key is still this picker's.
    event.preventDefault()
    event.stopPropagation()
    if (!busy) closeToTrigger()
  }

  // Focus that leaves the panel for another control (Tab, Shift+Tab) closes it and lets the
  // key's own move stand. A focus lost to nowhere (a window blur) closes nothing.
  function onPanelBlur(event: FocusEvent<HTMLDivElement>) {
    const next = event.relatedTarget
    // A press on "Add item" focuses it first; its click is the one that closes (R2-S11).
    if (next === trigger.current && pressingTrigger.current) return
    if (pressingPanel.current || pressingOutside.current) return
    if (busy || !(next instanceof Node) || event.currentTarget.contains(next)) {
      return
    }
    onOpenChange(false)
  }

  // A panel whose button had scrolled out, locked, is brought back when focus returns to it.
  // A tap on an entry focuses it on pointerdown: scrolling then moves the page before the
  // click, which misses. Focus that moves inside the panel keeps the page where it is.
  function onPanelFocus(event: FocusEvent<HTMLDivElement>) {
    const anchor = trigger.current
    if (!anchor || pressingPanel.current) return
    const from = event.relatedTarget
    if (from instanceof Node && event.currentTarget.contains(from)) return
    const width = document.documentElement.clientWidth
    const height = document.documentElement.clientHeight
    if (
      !anchorInView(anchor, anchor.getBoundingClientRect(), {
        left: 0,
        top: 0,
        right: width,
        bottom: height,
      })
    ) {
      anchor.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }

  return (
    <div
      className={`${styles.picker} ${buttonStyles.startEdge}`}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        pressingTrigger.current =
          event.target instanceof Node &&
          !!trigger.current?.contains(event.target)
        pressingPanel.current =
          event.target instanceof Node &&
          !!panel.current?.contains(event.target)
      }}
      onPointerUp={() => {
        pressingTrigger.current = false
        pressingPanel.current = false
      }}
      onPointerCancel={() => {
        pressingTrigger.current = false
        pressingPanel.current = false
      }}
    >
      <Button
        ref={setTrigger}
        variant="quiet"
        icon="plus"
        ariaExpanded={open}
        ariaControls={id}
        onClick={() => {
          if (busy) return
          onOpenChange(!open)
        }}
      >
        {t('items.add')}
      </Button>
      {open ? (
        <div
          ref={panel}
          id={id}
          className={styles.panel}
          data-floating={wide ? '' : undefined}
          onBlur={onPanelBlur}
          onFocus={onPanelFocus}
        >
          <ul aria-label={t('items.picker.label')} className={styles.list}>
            {groups.map(({ key, label, entries }) => (
              <li key={key} className={styles.group}>
                {label !== undefined ? (
                  <p id={`${id}-${key}`} className={styles.label}>
                    {t(label)}
                  </p>
                ) : null}
                <ul
                  aria-labelledby={
                    label !== undefined ? `${id}-${key}` : undefined
                  }
                  className={styles.list}
                >
                  {entries.map(({ code, icon, names }) => {
                    const Icon = icons[icon]
                    const pressed = busyType === code
                    return (
                      <li key={code}>
                        <button
                          type="button"
                          className={styles.entry}
                          disabled={busy}
                          aria-busy={pressed ? true : undefined}
                          onClick={(event) => onPick(code, event.currentTarget)}
                        >
                          <span className={styles.icon} aria-hidden="true">
                            <Icon />
                          </span>
                          <span className={styles.text}>
                            <span className={styles.name}>
                              {pressed ? t('items.adding') : t(names.full)}
                            </span>
                            <span className={styles.description}>
                              {t(names.description)}
                            </span>
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </li>
            ))}
          </ul>
          {error ? <StatusMessage tone="danger">{error}</StatusMessage> : null}
        </div>
      ) : null}
    </div>
  )
}
