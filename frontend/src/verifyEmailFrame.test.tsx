import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import './i18n'
import { App } from './App'
import en from './i18n/en.json'
import { setWide } from './test-viewport'
import titleBarStyles from './ui/TitleBar.module.css'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

// Answers /api/me with the role's user, or as anonymous; the verification is held.
function backend(role?: string) {
  fetchMock.mockImplementation((url: string) => {
    if (String(url) === '/api/me') {
      return Promise.resolve(
        role
          ? Response.json({
              id: '1',
              name: 'Anna Smith',
              email: 'a@example.com',
              role,
              timeZone: 'UTC',
            })
          : new Response('{"status":401,"code":"UNAUTHENTICATED"}', {
              status: 401,
              headers: { 'Content-Type': 'application/problem+json' },
            }),
      )
    }
    return new Promise(() => undefined)
  })
}

function openVerify(wide: boolean) {
  setWide(wide)
  window.history.replaceState(null, '', '/verify-email#token=abc')
  return render(
    <MemoryRouter initialEntries={['/verify-email']}>
      <App />
    </MemoryRouter>,
  )
}

// The request is out, so the session is resolved.
async function sent() {
  await vi.waitFor(() =>
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/email-verifications',
      expect.anything(),
    ),
  )
}

const roles = [undefined, 'STUDENT', 'TEACHER', 'ADMIN']
const select = () => screen.getByRole('combobox', { name: en.uiLanguage.label })

test('[web-client/R20-S1] The verify-email page shows the language select at every width, also to a signed-in person', async () => {
  for (const wide of [false, true]) {
    for (const role of roles) {
      // given
      backend(role)

      // when
      const view = openVerify(wide)
      await sent()

      // then
      expect(select().closest('header'), `${role} ${wide}`).toBe(
        screen.getByRole('banner'),
      )
      expect(
        screen.queryByRole('button', { name: en.header.profile }),
      ).toBeNull()
      view.unmount()
      fetchMock.mockClear()
    }
  }
})

test('[web-client/R20-S3] The verify-email page has the select in the band as its first tab stop', async () => {
  for (const role of [undefined, 'STUDENT']) {
    // given
    backend(role)

    // when
    const view = openVerify(false)
    await sent()

    // then
    const band = screen.getByRole('banner')
    const main = screen.getByRole('main')
    expect(band.contains(select()), `${role}`).toBe(true)
    expect(main.contains(select()), `${role}`).toBe(false)
    expect(select().closest('form')).toBeNull()
    expect(
      band.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    const stops = Array.from(
      document.querySelectorAll<HTMLElement>(
        'a[href], button, input, select, textarea',
      ),
    ).filter((element) => !element.hasAttribute('disabled'))
    expect(stops[0], `${role}`).toBe(select())
    view.unmount()
    fetchMock.mockClear()
  }
})

test('[web-client/R36-S27] The verify-email page omits signed-in navigation', async () => {
  for (const wide of [false, true]) {
    for (const role of roles) {
      // given / when
      backend(role)
      const view = openVerify(wide)
      await sent()
      const run = `${role ?? 'anonymous'}, wide: ${wide}`

      // then
      expect(
        screen.queryByRole('navigation', { name: en.rail.label }),
        run,
      ).toBeNull()
      expect(document.querySelector(`.${titleBarStyles.bar}`), run).toBeNull()
      expect(screen.queryByRole('button', { name: /^Back:/ }), run).toBeNull()
      expect(
        screen.queryByRole('button', { name: en.header.profile }),
        run,
      ).toBeNull()
      expect(select().closest('header'), run).toBe(screen.getByRole('banner'))
      view.unmount()
      fetchMock.mockClear()
    }
  }
})
