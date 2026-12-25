import { createContext, use, type ReactNode } from 'react'
import styles from './DataTable.module.css'

type ColumnSize = 'primary' | 'secondary' | 'fit'
// Where a column's cell sits on the narrow (below 64rem) row: the name and email, the status
// beside the name, the time zone beside the email, or a full line (the actions).
type NarrowArea = 'primary' | 'end-top' | 'end-bottom' | 'full'

export type DataTableColumn = {
  // Plain text for every column; the actions column's header is visually hidden at every
  // width, and the consumer supplies it so the `th` has an accessible name.
  header: string
  size: ColumnSize
  narrow: NarrowArea
  kind?: 'actions'
}

// The tracks come from a preset class picked by joining the columns' `size` values. Only the
// shapes with a preset in the CSS module compile.
const presets = {
  'primary-secondary-secondary': styles.shapePrimarySecondarySecondary,
  'primary-secondary-secondary-fit': styles.shapePrimarySecondarySecondaryFit,
  'primary-secondary-fit': styles.shapePrimarySecondaryFit,
  'primary-fit': styles.shapePrimaryFit,
} as const
type Shape = keyof typeof presets

type JoinSizes<Columns extends readonly { size: string }[]> =
  Columns extends readonly [
    infer First extends { size: string },
    ...infer Rest extends readonly { size: string }[],
  ]
    ? Rest extends readonly []
      ? First['size']
      : `${First['size']}-${JoinSizes<Rest>}`
    : never

// A non-tuple array has no known sizes: `JoinSizes` is `never`, which would pass any check.
type KnownShape<Columns extends readonly { size: string }[]> = [
  JoinSizes<Columns>,
] extends [never]
  ? never
  : JoinSizes<Columns> extends Shape
    ? unknown
    : never

const areas: Record<NarrowArea, string> = {
  primary: styles.areaPrimary,
  'end-top': styles.areaEndTop,
  'end-bottom': styles.areaEndBottom,
  full: styles.areaFull,
}

function cx(...names: (string | false | undefined)[]) {
  return names.filter(Boolean).join(' ')
}

const ColumnsContext = createContext<readonly DataTableColumn[]>([])

// A table of rows with native table elements and explicit ARIA roles (the layout changes the
// display of the elements, and browsers then drop the table semantics). The first column is the
// primary one (name, badge, detail). Render it only with rows: loading, empty and error states
// belong to the page body, and a table with no rows would leave an empty `rowgroup`.
export function DataTable<const Columns extends readonly DataTableColumn[]>({
  label,
  columns,
  equalNarrowTracks,
  regularNames,
  hideHead,
  actionsBelow,
  children,
}: {
  label: string
  columns: Columns & KnownShape<Columns>
  equalNarrowTracks?: boolean
  regularNames?: boolean
  // The header row is not seen at any width; assistive technology still reads it.
  hideHead?: boolean
  // At 64rem and wider, row actions take their own line under the name: in Russian always, in
  // English while the main container is 72rem or less. For the table with an actions column
  // after two secondary ones (the Students table with an invited row).
  actionsBelow?: boolean
  children: ReactNode
}) {
  const shape = columns.map((column) => column.size).join('-') as Shape
  return (
    <ColumnsContext value={columns}>
      <table
        role="table"
        aria-label={label}
        className={cx(
          styles.table,
          presets[shape],
          equalNarrowTracks && styles.equalNarrowTracks,
          regularNames && styles.regularNames,
          hideHead && styles.hideHead,
          actionsBelow && styles.actionsBelow,
        )}
      >
        <thead role="rowgroup" className={styles.head}>
          <tr role="row" className={styles.headRow}>
            {columns.map((column) => (
              <th
                key={column.header}
                role="columnheader"
                scope="col"
                className={cx(
                  styles.headCell,
                  areas[column.narrow],
                  column.kind === 'actions' && styles.hidden,
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className={styles.body}>
          {children}
        </tbody>
      </table>
    </ColumnsContext>
  )
}

// A second, muted line in a cell (the Courses table's target language).
export function CellDetail({ children }: { children: ReactNode }) {
  return <div className={styles.cellDetail}>{children}</div>
}

// A word for a screen reader after the name, not seen (a state that has no badge). It has its own
// visually hidden class, so a page imports no CSS and the header's rule stays the header's.
export function CellHiddenText({ children }: { children: ReactNode }) {
  return <span className={styles.hiddenText}>{children}</span>
}

// One data row: the primary cell from `position` (a muted number before the name, for the
// Title and Actions shape), `name`, `badge` (on the name line, after the name) and
// `detail` (the line under it), then `cells` for the other columns in column order. `follow`
// renders its own row right after this one, one cell spanning every column.
export function DataTableRow({
  position,
  name,
  badge,
  detail,
  cells,
  follow,
}: {
  position?: ReactNode
  name: ReactNode
  badge?: ReactNode
  detail?: ReactNode
  cells: ReactNode[]
  follow?: ReactNode
}) {
  const columns = use(ColumnsContext)
  const [primary, ...others] = columns
  return (
    <>
      {/* `data-hover-row`: this row has a hover fill, so `Button.module.css` gives a quiet
          control in it another one. The follow row has none. */}
      <tr
        role="row"
        className={cx(styles.row, !!follow && styles.hasFollow)}
        data-hover-row
      >
        <td role="cell" className={cx(styles.primary, areas[primary.narrow])}>
          <div
            className={cx(styles.nameLine, position != null && styles.numbered)}
          >
            {position != null ? (
              <span className={styles.position}>{position}</span>
            ) : null}
            {position != null ? (
              <span className={styles.titleGroup}>
                <span className={styles.name}>{name}</span>
                {badge}
              </span>
            ) : (
              <>
                <span className={styles.name}>{name}</span>
                {badge}
              </>
            )}
          </div>
          {detail ? <div className={styles.detail}>{detail}</div> : null}
        </td>
        {others.map((column, index) => (
          <td
            key={column.header}
            role="cell"
            className={cx(
              styles.cell,
              areas[column.narrow],
              column.kind === 'actions' && styles.actions,
            )}
          >
            {cells[index]}
          </td>
        ))}
      </tr>
      {follow ? (
        <tr role="row" className={styles.followRow}>
          <td
            role="cell"
            colSpan={columns.length}
            aria-colspan={columns.length}
            className={styles.followCell}
          >
            {follow}
          </td>
        </tr>
      ) : null}
    </>
  )
}
