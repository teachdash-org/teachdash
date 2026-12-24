import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { DataTable, DataTableRow } from './DataTable'

afterEach(cleanup)

const columns = [
  { header: 'Name', size: 'primary', narrow: 'primary' },
  { header: 'Status', size: 'secondary', narrow: 'end-top' },
  { header: 'Time zone', size: 'secondary', narrow: 'end-bottom' },
  { header: 'Actions', size: 'fit', narrow: 'full', kind: 'actions' },
] as const

function table(rows: React.ReactNode) {
  return render(
    <DataTable label="Teachers" columns={columns}>
      {rows}
    </DataTable>,
  )
}

function expectRole(element: Element, role: string) {
  expect(element.getAttribute('role')).toBe(role)
}

test('[web-client/R37-S1] The table, its rows and its cells carry explicit roles', () => {
  table(
    <>
      <DataTableRow
        name="Anna Smith"
        detail="anna@example.com"
        cells={['Active', 'Europe/Berlin', <button key="a">Reset</button>]}
      />
      <DataTableRow
        name="Ben Jones"
        detail="ben@example.com"
        cells={['Waiting', 'Asia/Tokyo', <button key="a">Reset</button>]}
      />
    </>,
  )
  const grid = screen.getByRole('table', { name: 'Teachers' })
  expect(screen.getAllByRole('table')).toHaveLength(1)
  // jsdom gives native table elements these roles anyway: check the attributes themselves,
  // which Safari needs once the layout drops the table semantics.
  expectRole(grid, 'table')

  const groups = within(grid).getAllByRole('rowgroup')
  expect(groups.map((group) => group.tagName)).toEqual(['THEAD', 'TBODY'])
  for (const group of groups) expectRole(group, 'rowgroup')

  const headers = within(grid).getAllByRole('columnheader')
  expect(headers.map((header) => header.textContent)).toEqual([
    'Name',
    'Status',
    'Time zone',
    'Actions',
  ])
  for (const header of headers) {
    expect(header.tagName).toBe('TH')
    expect(header.getAttribute('scope')).toBe('col')
    expectRole(header, 'columnheader')
  }
  expect(screen.getByRole('columnheader', { name: 'Actions' })).toBeTruthy()

  const rows = within(grid).getAllByRole('row')
  expect(rows).toHaveLength(3)
  for (const row of rows) expectRole(row, 'row')
  expect(within(groups[0]).getAllByRole('row')).toHaveLength(1)
  expect(within(groups[1]).getAllByRole('row')).toHaveLength(2)
  for (const row of within(groups[1]).getAllByRole('row')) {
    const cells = within(row).getAllByRole('cell')
    expect(cells).toHaveLength(columns.length)
    for (const cell of cells) expectRole(cell, 'cell')
  }
})

test('[web-client/R41-S1] The follow row is its own row with one cell spanning all columns', () => {
  table(
    <>
      <DataTableRow
        name="Anna Smith"
        cells={['Active', 'Europe/Berlin', null]}
        follow={
          <>
            <span>Issued link</span>
            <button>Copy</button>
          </>
        }
      />
      <DataTableRow name="Ben Jones" cells={['Waiting', 'Asia/Tokyo', null]} />
    </>,
  )
  const body = screen.getAllByRole('rowgroup')[1]
  const rows = within(body).getAllByRole('row')
  expect(rows).toHaveLength(3)

  const [first, follow, last] = rows
  expect(first.nextElementSibling).toBe(follow)
  for (const row of rows) expectRole(row, 'row')
  const followCells = within(follow).getAllByRole('cell')
  expect(followCells).toHaveLength(1)
  expectRole(followCells[0], 'cell')
  expect(within(follow).getByRole('button', { name: 'Copy' })).toBeTruthy()
  expect(within(follow).getByText('Issued link')).toBeTruthy()
  expect(followCells[0].getAttribute('colspan')).toBe('4')
  expect(followCells[0].getAttribute('aria-colspan')).toBe('4')

  expect(last.nextElementSibling).toBeNull()
  expect(within(last).getAllByRole('cell')).toHaveLength(columns.length)
})

test('[web-client/R41-S2] The badge sits on the name line after the name', () => {
  table(
    <DataTableRow
      name="Anna Smith"
      badge={<span>Just added</span>}
      detail="anna@example.com"
      cells={['Active', 'Europe/Berlin', null]}
    />,
  )
  const [first] = within(screen.getAllByRole('rowgroup')[1]).getAllByRole(
    'cell',
  )
  const name = within(first).getByText('Anna Smith')
  const badge = within(first).getByText('Just added')
  const email = within(first).getByText('anna@example.com')
  expect(name.compareDocumentPosition(badge)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  )
  expect(badge.compareDocumentPosition(email)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  )
  expect(name.parentElement).toBe(badge.parentElement)
  expect(name.parentElement!.contains(email)).toBe(false)
})

test('[web-client/R37-S1] The Title and Actions shape keeps the roles and puts the position before the name', () => {
  render(
    <DataTable
      label="Lessons"
      columns={
        [
          { header: 'Title', size: 'primary', narrow: 'primary' },
          {
            header: 'Actions',
            size: 'fit',
            narrow: 'full',
            kind: 'actions',
          },
        ] as const
      }
    >
      <DataTableRow
        position={1}
        name="Greetings"
        cells={[<button key="a">Rename</button>]}
      />
    </DataTable>,
  )
  const grid = screen.getByRole('table', { name: 'Lessons' })
  expect(
    within(grid)
      .getAllByRole('columnheader')
      .map((header) => header.textContent),
  ).toEqual(['Title', 'Actions'])
  const cells = within(within(grid).getAllByRole('row')[1]).getAllByRole('cell')
  expect(cells).toHaveLength(2)
  expect(cells[0].textContent).toBe('1Greetings')
  expect(within(cells[1]).getByRole('button', { name: 'Rename' })).toBeTruthy()
})

test('[web-client/R38-S5] The shape with a primary and two secondary columns renders three cells and no actions header', () => {
  const studentColumns = [
    { header: 'Name', size: 'primary', narrow: 'primary' },
    { header: 'Language', size: 'secondary', narrow: 'end-top' },
    { header: 'Time zone', size: 'secondary', narrow: 'end-bottom' },
  ] as const
  render(
    <DataTable label="Students" columns={studentColumns}>
      <DataTableRow
        name="Anna Smith"
        detail="anna@example.com"
        cells={['English', 'Europe/Berlin']}
      />
    </DataTable>,
  )
  const grid = screen.getByRole('table', { name: 'Students' })
  expect(
    within(grid)
      .getAllByRole('columnheader')
      .map((header) => header.textContent),
  ).toEqual(['Name', 'Language', 'Time zone'])
  const cells = within(within(grid).getAllByRole('row')[1]).getAllByRole('cell')
  expect(cells.map((cell) => cell.textContent)).toEqual([
    'Anna Smithanna@example.com',
    'English',
    'Europe/Berlin',
  ])
  expect(grid.className).toMatch(/shapePrimarySecondarySecondary(?!Fit)/)
})

test('Only the data row is marked as a row with a hover fill', () => {
  table(
    <DataTableRow
      name="Anna Smith"
      detail="anna@example.com"
      cells={['Active', 'Europe/Berlin', <button key="a">Reset</button>]}
      follow={<p>Issued link</p>}
    />,
  )
  const [, data, follow] = screen.getAllByRole('row')
  expect(data.hasAttribute('data-hover-row')).toBe(true)
  expect(follow.hasAttribute('data-hover-row')).toBe(false)
})
