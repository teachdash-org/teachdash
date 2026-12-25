import type { Page } from '@playwright/test'
import { build } from 'vite'
import { settle } from '../../layout'
import { CATALOGUE } from '../../../src/items/catalogue'

// The application's `App` with a registry of all 20 catalogue types (entry.tsx) and a mocked
// `/api`, for the fit checks of web-content-items R13: the lesson page holds one item of each
// type in its first part. The same build serves the icon sheet at `ICON_SHEET` (shot S1). The
// build is the application's own vite.config.ts with only the entry replaced; nothing is
// written to disk, and nothing of it reaches `frontend/dist` (R13-S4).

const PREFIX = '/__typeCatalogue/'
export const ICON_SHEET = `${PREFIX}icons`
export const LESSON = '/teacher/courses/c1/lessons/l1'
const frontend = decodeURIComponent(
  new URL('../../../', import.meta.url).pathname,
)

type File = { body: string | Uint8Array; type: string }
let bundle: Promise<Map<string, File>> | undefined

const TYPES: Record<string, string> = {
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  woff2: 'font/woff2',
  woff: 'font/woff',
  ttf: 'font/ttf',
}

async function buildFiles(): Promise<Map<string, File>> {
  const result = await build({
    configFile: `${frontend}vite.config.ts`,
    root: frontend,
    logLevel: 'warn',
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    build: {
      write: false,
      cssCodeSplit: false,
      modulePreload: false,
      rollupOptions: {
        input: decodeURIComponent(
          new URL('./entry.tsx', import.meta.url).pathname,
        ),
        output: {
          format: 'es',
          entryFileNames: 'catalogue.js',
          assetFileNames: '[name][extname]',
        },
      },
    },
  })
  const files = new Map<string, File>()
  for (const output of [result].flat()) {
    if (!('output' in output)) {
      throw new Error('Expected a built type catalogue fixture')
    }
    for (const file of output.output) {
      const body = file.type === 'chunk' ? file.code : file.source
      const extension = file.fileName.split('.').pop() ?? ''
      const path =
        extension === 'js' || extension === 'css'
          ? `${PREFIX}catalogue.${extension}`
          : `/${file.fileName}`
      files.set(path, {
        body,
        type: TYPES[extension] ?? 'application/octet-stream',
      })
    }
  }
  return files
}

const SECURITY_HEADERS = [
  'content-security-policy',
  'x-content-type-options',
  'referrer-policy',
]

const NOW = '2026-01-01T00:00:00Z'

/** The id of the item of a type code in the mocked lesson. */
export const itemId = (code: string) => `i-${code}`

export type CatalogueOptions = {
  /** The UI language, the course language and the lang of the page. Default: `en`. */
  lang?: 'en' | 'ru'
}

/**
 * Serves the fixture with the security headers of the running stack (read from a real
 * `GET /`) and mocks `/api` with a lesson whose part "Vocabulary" holds one title-less item of
 * each of the 20 types. `open()` goes to the lesson page, `openItem(code)` to that item's
 * editor, `openSheet()` to the icon sheet.
 */
export async function mountTypeCatalogue(
  page: Page,
  options: CatalogueOptions = {},
) {
  const files = await (bundle ??= buildFiles())
  const real = await page.request.get('/')
  const headers: Record<string, string> = {}
  for (const name of SECURITY_HEADERS) {
    const value = real.headers()[name]
    if (value) headers[name] = value
  }
  if (!headers['content-security-policy']) {
    throw new Error('GET / returned no Content-Security-Policy header')
  }
  const lang = options.lang ?? 'en'
  const html = `<!doctype html>
<html lang="${lang}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>teachdash</title>
    <link rel="stylesheet" href="${PREFIX}catalogue.css" />
  </head>
  <body><div id="root"></div><script type="module" src="${PREFIX}catalogue.js"></script></body>
</html>`
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    ['teachdash.lang', lang],
  )

  await page.route(
    (url) =>
      url.pathname.startsWith('/teacher/') ||
      url.pathname === ICON_SHEET ||
      files.has(url.pathname),
    (route) => {
      const { pathname } = new URL(route.request().url())
      const file = files.get(pathname)
      if (file) {
        return route.fulfill({
          body: file.body as string | Buffer,
          contentType: file.type,
          headers,
        })
      }
      if (route.request().resourceType() !== 'document') return route.fallback()
      return route.fulfill({
        body: html,
        contentType: 'text/html; charset=utf-8',
        headers,
      })
    },
  )

  const items = CATALOGUE.map(({ code }, index) => ({
    id: itemId(code),
    type: code,
    title: null,
    payload: {},
    position: index + 1,
    version: 1,
    createdAt: NOW,
    updatedAt: NOW,
  }))
  const parts = [
    { id: 'p1', title: 'Vocabulary', position: 1 },
    { id: 'p2', title: 'Dialogues', position: 2 },
  ].map((part) => ({ ...part, createdAt: NOW, updatedAt: NOW }))

  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    (route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname.replace('/api/', '')
      if (request.method() === 'GET') {
        if (path === 'me') {
          return route.fulfill({
            json: {
              id: '1',
              name: 'Anna Smith',
              email: 'anna@example.com',
              role: 'TEACHER',
              timeZone: 'UTC',
            },
          })
        }
        if (path === 'teacher/courses/c1') {
          return route.fulfill({
            json: {
              id: 'c1',
              title: lang === 'ru' ? 'Русский B1' : 'English B1',
              instructionLanguage: lang,
              targetLanguage: lang,
            },
          })
        }
        if (path === 'teacher/courses/c1/students') {
          return route.fulfill({ json: [] })
        }
        if (path === 'teacher/courses/c1/lessons') {
          return route.fulfill({
            json: [
              {
                id: 'l1',
                title: 'Greetings',
                position: 1,
                createdAt: NOW,
                updatedAt: NOW,
              },
            ],
          })
        }
        if (path === 'teacher/courses/c1/lessons/l1/parts') {
          return route.fulfill({ json: parts })
        }
        const list =
          /^teacher\/courses\/c1\/lessons\/l1\/parts\/(p\d)\/items$/.exec(path)
        if (list) {
          return route.fulfill({ json: list[1] === 'p1' ? items : [] })
        }
      }
      return route.fulfill({
        status: 404,
        contentType: 'application/problem+json',
        body: JSON.stringify({ status: 404, code: 'NOT_FOUND' }),
      })
    },
  )

  return {
    async open() {
      await page.goto(LESSON)
      await page.locator('[data-item-id]').first().waitFor()
      await settle(page)
    },
    async openItem(code: string) {
      await page.goto(`${LESSON}?item=${itemId(code)}`)
      await page.locator('#item-editor-heading').waitFor()
      await settle(page)
    },
    async openSheet() {
      await page.goto(ICON_SHEET)
      await page.locator('div[data-fixture]').waitFor()
      await settle(page)
    },
  }
}
