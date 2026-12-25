import type { Page } from '@playwright/test'
import { build } from 'vite'
import { settle } from '../layout'
import type {
  CourseFixtureRow,
  FixtureConfig,
  FixtureRow,
  StudentFixtureRow,
} from './dataTable'

let bundle: Promise<{ css: string; script: string }> | undefined

async function buildDataTable() {
  const result = await build({
    configFile: false,
    root: decodeURIComponent(new URL('../../', import.meta.url).pathname),
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    build: {
      write: false,
      lib: {
        entry: decodeURIComponent(
          new URL('./dataTable.tsx', import.meta.url).pathname,
        ),
        name: 'DataTableFixture',
        formats: ['iife'],
      },
    },
  })
  const files = [result].flat().flatMap((output) => {
    if ('output' in output) return output.output
    throw new Error('Expected a built data table fixture')
  })
  const styles = files.find(
    (file) => file.type === 'asset' && file.fileName.endsWith('.css'),
  )
  const script = files.find((file) => file.type === 'chunk')
  if (!styles || styles.type !== 'asset' || !script) {
    throw new Error('Expected data table fixture CSS and JavaScript')
  }
  return { css: styles.source.toString(), script: script.code }
}

export const defaultCourses: CourseFixtureRow[] = [
  { title: 'English B1', language: 'English' },
  {
    title: 'Reading club',
    language: 'English',
    target: 'Target language: Russian',
  },
]

export const defaultStudents: StudentFixtureRow[] = [
  {
    name: 'Anna Smith',
    email: 'anna@example.com',
    language: 'English',
    timeZone: 'Europe/Berlin',
  },
  {
    name: 'Ben Jones',
    email: 'ben@example.com',
    language: 'German',
    timeZone: 'Asia/Tokyo',
  },
  {
    name: 'Carla Diaz',
    email: 'carla@example.com',
    language: 'Spanish',
    timeZone: 'America/Bogota',
  },
]

export const defaultRows: FixtureRow[] = [
  {
    name: 'Anna Smith',
    email: 'anna@example.com',
    status: 'ACTIVE',
    timeZone: 'Europe/Berlin',
  },
  {
    name: 'Ben Jones',
    email: 'ben@example.com',
    status: 'WAITING',
    timeZone: 'Asia/Tokyo',
  },
  {
    name: 'Carla Diaz',
    email: 'carla@example.com',
    status: 'DEACTIVATED',
    timeZone: 'America/Bogota',
  },
]

export async function mountDataTable(
  page: Page,
  {
    lang = 'en',
    rows = defaultRows,
    courses,
    students,
    invitedStudents,
    count = '12',
    action = 'Add teacher',
    plainTitle = false,
    columnWidth,
  }: Partial<FixtureConfig> & {
    lang?: 'en' | 'ru'
    // The main column's width in CSS px; the default is what the viewport leaves.
    columnWidth?: number
  } = {},
) {
  bundle ??= buildDataTable()
  const { css, script } = await bundle
  const config: FixtureConfig = {
    rows,
    courses,
    students,
    invitedStudents,
    count,
    action,
    plainTitle,
  }
  await page.setContent(`<!doctype html>
    <html lang="${lang}">
      <head><meta name="viewport" content="width=device-width, initial-scale=1" /></head>
      <body><div id="fixture" data-config="${JSON.stringify(config).replaceAll('&', '&amp;').replaceAll('"', '&quot;')}"></div></body>
    </html>`)
  await page.addStyleTag({ content: css })
  await page.addScriptTag({ content: script })
  if (columnWidth !== undefined) {
    await page.locator('[data-fixture-column]').evaluate((column, width) => {
      column.style.width = `${width}px`
    }, columnWidth)
  }
  await settle(page)
}
