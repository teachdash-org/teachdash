import { use, useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Item } from '../api/items'
import { catalogueRow } from '../items/catalogue'
import {
  entryFor,
  ItemTypesContext,
  typeNames,
  type AnyItemTypeEntry,
} from '../items/registry'
import { ChoiceInput } from './Choice'
import { icons } from './icons'
import { rowName, rowParts } from './rowParts'
import { StatusBadge } from './StatusBadge'
import { useIsWide } from './useIsWide'
import styles from './ItemRows.module.css'

// The open draft of a part (web-content-items R15): the type it was picked with and whether it
// is the open item. It is one more row, last in its part, and is not an item.
export type DraftRow = {
  type: string
  selected: boolean
  onChoose?: (row: HTMLButtonElement) => void
}

// Select mode of the lesson page (web-homework R1): the ids of the ticked items and the change
// of one row's checkbox.
export type RowSelection = {
  checked: ReadonlySet<string>
  onToggle: (itemId: string, checked: boolean) => void
  // The part is hidden from students: its items are treated as teacher-only.
  partHidden?: boolean
}

// What a ready part holds below its head: the rows, or the empty text, then `children`
// ("Add item"), `--space-inline` apart.
export function ItemsBody({
  title,
  items,
  selectedId,
  onChoose,
  afterSelected,
  draft,
  notice,
  select,
  children,
}: {
  title: string
  items: Item[]
  // An alert above the rows (the reload failed, the item is gone), `--space-inline` over them.
  notice?: ReactNode
  // The selected item (task 2.3 sets it from `?item`); a row shows it only from 64rem.
  selectedId?: string
  // A row was pressed; the page decides what choosing does.
  onChoose?: (item: Item, row: HTMLButtonElement) => void
  // Rendered in the selected row's list item, after its button (the second skip link).
  afterSelected?: ReactNode
  // The draft open in this part: its row comes last, so the empty text gives way to it.
  draft?: DraftRow
  // Set in select mode: the rows are checkbox rows.
  select?: RowSelection
  children?: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <div className={styles.body}>
      {notice}
      {items.length === 0 && draft === undefined ? (
        <p className={styles.empty}>
          {t(select ? 'homeworkSelect.noItems' : 'items.empty')}
        </p>
      ) : (
        <ItemRows
          title={title}
          items={items}
          selectedId={selectedId}
          onChoose={onChoose}
          afterSelected={afterSelected}
          draft={draft}
          select={select}
        />
      )}
      {children}
    </div>
  )
}

// The rows of one part, a list named after the part. Each row is one button; the selected
// row is marked only from 64rem (phones have two views and no selected row). In select mode
// each row is a label holding a checkbox instead.
export function ItemRows({
  title,
  items,
  selectedId,
  onChoose,
  afterSelected,
  draft,
  select,
}: {
  title: string
  items: Item[]
  selectedId?: string
  onChoose?: (item: Item, row: HTMLButtonElement) => void
  afterSelected?: ReactNode
  draft?: DraftRow
  select?: RowSelection
}) {
  const { t } = useTranslation()
  const wide = useIsWide()
  const types = use(ItemTypesContext)
  return (
    <ul aria-label={t('items.listLabel', { title })} className={styles.list}>
      {items.map((item) => {
        if (select) {
          return (
            <li key={item.id}>
              <SelectItemRow item={item} types={types} select={select} />
            </li>
          )
        }
        const { name, text, Icon } = rowParts(item, types, t)
        const selected = wide && selectedId === item.id
        const hidden = item.teacherOnly ? t('items.hidden.label') : undefined
        return (
          <li key={item.id}>
            <button
              type="button"
              className={styles.row}
              data-item-id={item.id}
              aria-current={selected ? 'true' : undefined}
              aria-label={[rowName(name, text), hidden]
                .filter(Boolean)
                .join(', ')}
              onClick={(event) => onChoose?.(item, event.currentTarget)}
            >
              <span className={styles.icon} aria-hidden="true">
                {Icon ? <Icon /> : null}
              </span>
              <span className={styles.type}>{name}</span>
              <span className={styles.text}>{text}</span>
              {hidden ? (
                <span className={styles.badge}>
                  <StatusBadge tone="neutral" wrapLabelOnNarrow>
                    {hidden}
                  </StatusBadge>
                </span>
              ) : null}
            </button>
            {selected ? afterSelected : null}
          </li>
        )
      })}
      {draft ? (
        <DraftItemRow
          draft={draft}
          selected={wide && draft.selected}
          afterSelected={afterSelected}
        />
      ) : null}
    </ul>
  )
}

// A row of select mode: the whole row is the label of its checkbox. An item hidden from
// students (itself or its part), or of a display-only type (the catalogue group "material"),
// cannot be ticked, and the row says why; hidden wins.
function SelectItemRow({
  item,
  types,
  select,
}: {
  item: Item
  types: readonly AnyItemTypeEntry[]
  select: RowSelection
}) {
  const { t } = useTranslation()
  const reasonId = useId()
  const { name, text, Icon } = rowParts(item, types, t)
  const hidden = item.teacherOnly || select.partHidden === true
  const disabled = hidden || catalogueRow(item.type)?.group === 'material'
  const checked = !disabled && select.checked.has(item.id)
  const state = disabled ? styles.disabled : checked ? styles.checked : ''
  return (
    <label
      className={`${styles.row} ${styles.choose} ${state}`}
      data-item-id={item.id}
    >
      <span className={styles.check}>
        <ChoiceInput
          type="checkbox"
          checked={checked}
          disabled={disabled}
          ariaLabel={rowName(name, text)}
          describedBy={disabled ? reasonId : undefined}
          onChange={(next) => select.onToggle(item.id, next)}
        />
      </span>
      <span className={styles.icon} aria-hidden="true">
        {Icon ? <Icon /> : null}
      </span>
      <span className={styles.type}>{name}</span>
      <span className={styles.text}>{text}</span>
      {disabled ? (
        <span id={reasonId} className={styles.reason}>
          {t(hidden ? 'homeworkSelect.hidden' : 'homeworkSelect.notAnswerable')}
        </span>
      ) : null}
    </label>
  )
}

// The row of the open draft: the type's icon and short name as any row, and the muted text
// "Not saved yet" in place of an outline text. It has no item id, so no row lookup finds it.
function DraftItemRow({
  draft,
  selected,
  afterSelected,
}: {
  draft: DraftRow
  selected: boolean
  afterSelected?: ReactNode
}) {
  const { t } = useTranslation()
  const entry = entryFor(draft.type, use(ItemTypesContext))
  const name = t(typeNames(entry).short)
  const text = t('items.draft.notSaved')
  const Icon = entry ? icons[entry.icon] : null
  return (
    <li>
      <button
        type="button"
        className={styles.row}
        data-draft-row=""
        aria-current={selected ? 'true' : undefined}
        aria-label={`${name}, ${text}`}
        onClick={(event) => draft.onChoose?.(event.currentTarget)}
      >
        <span className={styles.icon} aria-hidden="true">
          {Icon ? <Icon /> : null}
        </span>
        <span className={styles.type}>{name}</span>
        <span className={`${styles.text} ${styles.draftText}`}>{text}</span>
      </button>
      {selected ? afterSelected : null}
    </li>
  )
}
