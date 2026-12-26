import styles from './LineTable.module.css'

export type LineTableRow = {
  line: number
  name: string
  email: string
  reason: string
}

// The lines of a pasted list that were not added, in a dialog: the line number, then the
// name, email and reason stacked, so that two columns fit at every width. Everything wraps.
export function LineTable({
  caption,
  lineHeader,
  studentHeader,
  rows,
}: {
  caption: string
  lineHeader: string
  studentHeader: string
  rows: LineTableRow[]
}) {
  return (
    <table className={styles.table}>
      <caption className={styles.caption}>{caption}</caption>
      <thead>
        <tr>
          <th scope="col" className={`${styles.head} ${styles.line}`}>
            {lineHeader}
          </th>
          <th scope="col" className={styles.head}>
            {studentHeader}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.line}>
            <td className={`${styles.cell} ${styles.line}`}>{row.line}</td>
            <td className={styles.cell}>
              <div className={styles.name}>{row.name}</div>
              <div className={styles.email}>{row.email}</div>
              <div>{row.reason}</div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
