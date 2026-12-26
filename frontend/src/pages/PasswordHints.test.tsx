import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '../i18n'
import { App } from '../App'
import { setUiLanguage } from '../i18n'
import en from '../i18n/en.json'
import liveStyles from '../ui/LiveStatus.module.css'

const fetchMock = vi.fn()

function problem(
  status: number,
  code: string,
  errors?: { field: string; code: string }[],
) {
  return new Response(JSON.stringify({ status, code, errors }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function teacherResponse() {
  return new Response(
    JSON.stringify({
      id: '1',
      name: 'Tina Teacher',
      email: 't@example.com',
      role: 'TEACHER',
      timeZone: 'UTC',
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  )
}

// What the two forms have in common: where their fields are, which request they send.
type Form = {
  name: string
  // Opens the form; `answer` is the reply to the password request.
  open: (answer?: () => Response) => Promise<void>
  password: string
  repeat: string
  button: string
  // Fills the required fields that are not the two new-password fields.
  fillOthers: () => void
  // The requests that send the new password.
  sent: () => unknown[]
}

const profile: Form = {
  name: 'profile password form',
  async open(answer = () => new Response(null, { status: 204 })) {
    fetchMock.mockImplementation((url: string, init?: RequestInit) =>
      Promise.resolve(
        url === '/api/me/password' && init?.method === 'POST'
          ? answer()
          : teacherResponse(),
      ),
    )
    render(
      <MemoryRouter initialEntries={['/profile']}>
        <App />
      </MemoryRouter>,
    )
    await screen.findByLabelText(en.profile.currentPassword)
  },
  password: en.profile.newPassword,
  repeat: en.profile.repeatPassword,
  button: en.profile.changePassword,
  fillOthers() {
    fireEvent.change(screen.getByLabelText(en.profile.currentPassword), {
      target: { value: 'old-password' },
    })
  },
  sent: () =>
    fetchMock.mock.calls.filter(([url]) => url === '/api/me/password'),
}

const setPassword: Form = {
  name: 'set-password page',
  async open(answer = () => new Response(null, { status: 204 })) {
    window.history.replaceState(null, '', '/set-password#token=abc')
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(
        String(url).endsWith('/password-links')
          ? answer()
          : String(url).endsWith('/password-links/check')
            ? new Response(null, { status: 204 })
            : problem(401, 'UNAUTHENTICATED'),
      ),
    )
    render(
      <MemoryRouter initialEntries={['/set-password']}>
        <App />
      </MemoryRouter>,
    )
    await screen.findByLabelText(en.setPassword.password)
  },
  password: en.setPassword.password,
  repeat: en.setPassword.confirm,
  button: en.setPassword.submit,
  fillOthers() {},
  sent: () =>
    fetchMock.mock.calls.filter(([url]) =>
      String(url).endsWith('/password-links'),
    ),
}

const forms = [profile, setPassword]

const join: Form = {
  name: 'join form',
  async open(answer = () => json({ id: '1' }, 201)) {
    window.history.replaceState(null, '', '/join#token=abc')
    fetchMock.mockImplementation((url: string) => {
      const path = String(url)
      if (path.endsWith('/languages')) {
        return Promise.resolve(json([{ code: 'en', content: false }]))
      }
      if (path.endsWith('/join-links/preview')) {
        return Promise.resolve(json({ teacherName: 'Tina Teacher' }))
      }
      return Promise.resolve(
        path.endsWith('/join-links/join')
          ? answer()
          : problem(401, 'UNAUTHENTICATED'),
      )
    })
    render(
      <MemoryRouter initialEntries={['/join']}>
        <App />
      </MemoryRouter>,
    )
    await screen.findByLabelText(en.join.name)
    await waitFor(() =>
      expect(
        (screen.getByLabelText(en.join.nativeLanguage) as HTMLSelectElement)
          .options.length,
      ).toBeGreaterThan(1),
    )
  },
  password: en.join.password,
  repeat: en.join.confirm,
  button: en.join.submit,
  fillOthers() {
    type(en.join.name, 'Anna Student')
    type(en.join.email, 'anna@example.com')
    type(en.join.nativeLanguage, 'en')
  },
  sent: () =>
    fetchMock.mock.calls.filter(([url]) =>
      String(url).endsWith('/join-links/join'),
    ),
}

const allForms = [profile, setPassword, join]

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(async () => {
  cleanup()
  vi.useRealTimers()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
  await setUiLanguage('en')
})

function field(label: string) {
  return screen.getByLabelText(label) as HTMLInputElement
}

function type(label: string, value: string) {
  fireEvent.change(field(label), { target: { value } })
}

function press(form: Form) {
  fireEvent.click(screen.getByRole('button', { name: form.button }))
}

// The text that describes the field for assistive technology, if any.
function hintOf(label: string) {
  const id = field(label).getAttribute('aria-describedby')
  return id ? (document.getElementById(id)?.textContent ?? null) : null
}

const hints = [en.password.tooShort, en.password.tooLong, en.password.mismatch]

function expectNoHint() {
  for (const text of hints) {
    expect(screen.queryByText(text), text).toBeNull()
  }
}

describe('new-password hints', () => {
  it.each(forms)(
    '[web-client/R14-S1] Short new password ($name)',
    async (form) => {
      // given
      await form.open()

      // when
      type(form.password, 'abc')

      // then
      expect(hintOf(form.password)).toBe(en.password.tooShort)
      type(form.password, 'abcdefgh')
      expectNoHint()
      expect(hintOf(form.password)).toBeNull()
    },
  )

  it.each(forms)(
    '[web-client/R14-S2] New password over 72 bytes ($name)',
    async (form) => {
      // given
      await form.open()

      // when
      type(form.password, 'я'.repeat(40))

      // then
      expect(hintOf(form.password)).toBe(en.password.tooLong)
      type(form.password, 'я'.repeat(36))
      expectNoHint()
    },
  )

  it.each(forms)(
    '[web-client/R14-S3] Repeat that differs ($name)',
    async (form) => {
      // given
      await form.open()
      type(form.password, 'teacher-pass-2')

      // when
      type(form.repeat, 'teacher')

      // then
      expect(hintOf(form.repeat)).toBe(en.password.mismatch)
      type(form.repeat, 'teacher-pass-2')
      expectNoHint()
    },
  )

  it.each(forms)(
    '[web-client/R14-S4] New password edited after the repeat matched ($name)',
    async (form) => {
      // given
      await form.open()
      type(form.password, 'teacher-pass-2')
      type(form.repeat, 'teacher-pass-2')
      expectNoHint()

      // when
      type(form.password, 'teacher-pass-23')

      // then
      expect(hintOf(form.repeat)).toBe(en.password.mismatch)
    },
  )

  it.each(forms)(
    '[web-client/R14-S5] Empty fields show no hint ($name)',
    async (form) => {
      // given
      await form.open()
      expectNoHint()

      // when
      type(form.password, 'teacher-pass-2')
      expectNoHint()
      type(form.password, '')

      // then
      expectNoHint()
    },
  )

  it.each(forms)(
    '[web-client/R14-S6] Two hints at once ($name)',
    async (form) => {
      // given
      await form.open()

      // when
      type(form.password, 'abc')
      type(form.repeat, 'abd')

      // then
      expect(hintOf(form.password)).toBe(en.password.tooShort)
      expect(hintOf(form.repeat)).toBe(en.password.mismatch)
    },
  )

  it.each(forms)(
    '[web-client/R14-S7] Submitting with a hint sends nothing ($name)',
    async (form) => {
      // given
      await form.open()
      form.fillOthers()
      type(form.password, 'teacher-pass-2')
      type(form.repeat, 'teacher-pass-3')
      expect(hintOf(form.repeat)).toBe(en.password.mismatch)

      // when
      const button = screen.getByRole('button', {
        name: form.button,
      }) as HTMLButtonElement
      expect(button.disabled).toBe(false)
      press(form)

      // then
      expect(button.disabled).toBe(false)
      expect(form.sent()).toHaveLength(0)
      expect(hintOf(form.repeat)).toBe(en.password.mismatch)
    },
  )

  it.each(forms)(
    '[web-client/R14-S12] Submitting with a hint moves the focus to it ($name)',
    async (form) => {
      // given
      await form.open()
      form.fillOthers()
      type(form.password, 'abc')
      type(form.repeat, 'abd')
      const button = screen.getByRole('button', { name: form.button })
      button.focus()
      expect(document.activeElement).toBe(button)

      // when
      press(form)

      // then
      expect(form.sent()).toHaveLength(0)
      expect(document.activeElement).toBe(field(form.password))

      // when
      type(form.password, 'teacher-pass-2')
      press(form)

      // then
      expect(form.sent()).toHaveLength(0)
      expect(document.activeElement).toBe(field(form.repeat))
    },
  )

  it.each(forms)(
    '[web-client/R14-S8] Hint belongs to its field ($name)',
    async (form) => {
      // given
      await form.open()

      // when
      type(form.password, 'abc')

      // then
      expect(field(form.password).getAttribute('aria-invalid')).toBe('true')
      expect(hintOf(form.password)).toBe(en.password.tooShort)
      expect(field(form.repeat).getAttribute('aria-invalid')).toBeNull()
    },
  )
})

it('[web-client/R14-S9] Current password is not checked while typing', async () => {
  // given
  await profile.open()
  // The language select loads its list after the form shows; count after that request.
  await waitFor(() =>
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).endsWith('/languages')),
    ).toBe(true),
  )
  const callsBefore = fetchMock.mock.calls.length

  // when
  type(en.profile.currentPassword, 'x')

  // then
  expectNoHint()
  for (const label of [
    en.profile.currentPassword,
    en.profile.newPassword,
    en.profile.repeatPassword,
  ]) {
    expect(hintOf(label), label).toBeNull()
  }
  expect(fetchMock.mock.calls).toHaveLength(callsBefore)
})

it('[web-client/R14-S10] No hints after a successful change', async () => {
  // given
  await profile.open()
  profile.fillOthers()
  type(en.profile.newPassword, 'teacher-pass-2')
  type(en.profile.repeatPassword, 'teacher-pass-2')

  // when
  press(profile)

  // then
  expect(await screen.findByText(en.profile.passwordChanged)).toBeTruthy()
  for (const label of [
    en.profile.currentPassword,
    en.profile.newPassword,
    en.profile.repeatPassword,
  ]) {
    expect(field(label).value, label).toBe('')
    expect(hintOf(label), label).toBeNull()
  }
  expectNoHint()
})

it('[web-client/R14-S11] A hint replaces an old backend error', async () => {
  // given
  await setPassword.open(() => problem(409, 'LINK_CONFLICT'))
  type(en.setPassword.password, 'teacher-pass-2')
  type(en.setPassword.confirm, 'teacher-pass-2')
  press(setPassword)
  expect(await screen.findByText(en.errors.LINK_CONFLICT)).toBeTruthy()
  await waitFor(() =>
    expect(
      (
        screen.getByRole('button', {
          name: en.setPassword.submit,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false),
  )
  expect(setPassword.sent()).toHaveLength(1)

  // when
  type(en.setPassword.confirm, 'teacher-pass-3')
  press(setPassword)

  // then
  expect(hintOf(en.setPassword.confirm)).toBe(en.password.mismatch)
  expect(screen.queryByText(en.errors.LINK_CONFLICT)).toBeNull()
  expect(setPassword.sent()).toHaveLength(1)
})

it.each(allForms)(
  '[web-client/R14-S18] The minimum length is counted in code points ($name)',
  async (form) => {
    // given
    await form.open()
    form.fillOthers()
    expectNoHint()
    const enter = (value: string) => {
      type(form.password, value)
      type(form.repeat, value)
    }

    // 4 code points in 8 UTF-16 units, then 7 in 11
    for (const value of ['😀'.repeat(4), 'abc' + '😀'.repeat(4)]) {
      // when
      enter(value)

      // then
      expect(hintOf(form.password), value).toBe(en.password.tooShort)
      await act(async () => press(form))
      expect(form.sent(), value).toHaveLength(0)
      expect(hintOf(form.password), value).toBe(en.password.tooShort)
    }

    // when
    enter('')

    // then
    expectNoHint()

    // when 8 code points in 9 UTF-16 units
    enter('abcdefg😀')

    // then
    expectNoHint()

    // when 8 code points in 32 bytes
    enter('😀'.repeat(8))

    // then
    expectNoHint()
    await act(async () => press(form))
    expect(form.sent()).toHaveLength(1)
    // let the answer arrive before the next test
    await waitFor(() =>
      expect(document.querySelector('[aria-busy="true"]')).toBeNull(),
    )
  },
)

// The visually hidden status region of the form that holds the new password field.
function hintRegion(form: Form) {
  const region = field(form.password)
    .closest('form')!
    .querySelector(`[role="status"].${liveStyles.status}`)
  expect(region, 'hint region').not.toBeNull()
  return region as HTMLElement
}

async function openTimed(form: Form, answer?: () => Response) {
  await form.open(answer)
  const region = hintRegion(form)
  vi.useFakeTimers()
  return region
}

function wait(ms: number) {
  return act(() => vi.advanceTimersByTimeAsync(ms))
}

// Counts the changes of the region's content from now on.
function watch(region: HTMLElement) {
  const changes: MutationRecord[] = []
  const observer = new MutationObserver((records) => changes.push(...records))
  observer.observe(region, {
    childList: true,
    characterData: true,
    subtree: true,
  })
  return () => [...changes, ...observer.takeRecords()].length
}

async function switchLanguage(language: 'en' | 'ru') {
  await act(async () => {
    await setUiLanguage(language)
  })
}

describe('new-password hints are announced', () => {
  it.each(allForms)(
    '[web-client/R14-S13] A hint is announced once after a pause ($name)',
    async (form) => {
      // given
      const region = await openTimed(form)
      expect(region.textContent).toBe('')

      // when
      for (const value of ['a', 'ab', 'abc']) {
        await wait(400)
        type(form.password, value)
        expect(region.textContent).toBe('')
      }

      // then
      await wait(999)
      expect(region.textContent).toBe('')
      await wait(1)
      expect(region.textContent).toBe(en.password.tooShort)
      const changes = watch(region)
      await wait(5000)
      expect(changes()).toBe(0)
      expect(hintOf(form.password)).toBe(en.password.tooShort)
    },
  )

  it('[web-client/R14-S14] A gone or unchanged hint is not announced', async () => {
    // given
    const region = await openTimed(setPassword)
    type(setPassword.password, 'abc')
    await wait(1000)
    expect(region.textContent).toBe(en.password.tooShort)

    // when
    const changes = watch(region)
    type(setPassword.password, 'abcd')
    await wait(2000)

    // then
    expect(changes()).toBe(0)
    type(setPassword.password, 'abcdefgh')
    expect(region.textContent).toBe('')
    await wait(2000)
    expect(region.textContent).toBe('')
    type(setPassword.password, 'abcdefg')
    await wait(1000)
    expect(region.textContent).toBe(en.password.tooShort)
  })

  it.each(forms)(
    '[web-client/R14-S15] Two hints at once ($name)',
    async (form) => {
      // given
      let region = await openTimed(form)

      // when
      type(form.password, 'abc')
      await wait(500)
      type(form.repeat, 'abd')
      await wait(1000)

      // then
      expect(region.textContent).toBe(
        `${en.password.tooShort} ${en.password.mismatch}`,
      )

      // when the first hint was announced before the repeat was typed
      cleanup()
      vi.useRealTimers()
      region = await openTimed(form)
      type(form.password, 'abc')
      await wait(1000)
      expect(region.textContent).toBe(en.password.tooShort)
      type(form.repeat, 'abd')
      await wait(1000)

      // then
      expect(region.textContent).toBe(en.password.mismatch)
    },
  )

  it.each(allForms)(
    '[web-client/R14-S16] A submit does not announce a hint a second time ($name)',
    async (form) => {
      // given
      let region = await openTimed(form)
      form.fillOthers()
      type(form.password, 'abc')
      type(form.repeat, 'abd')
      await wait(500)

      // when
      await act(async () => press(form))

      // then
      expect(document.activeElement).toBe(field(form.password))
      await wait(2000)
      expect(region.textContent).toBe('')

      // and the repeat's hint counts as heard: the next submit reads it
      type(form.password, 'teacher-pass-2')
      await wait(1000)
      expect(region.textContent).toBe('')

      // when Enter is pressed in the repeat field, which keeps the focus
      cleanup()
      vi.useRealTimers()
      region = await openTimed(form)
      form.fillOthers()
      type(form.password, 'teacher-pass-2')
      type(form.repeat, 'teacher-pass-3')
      field(form.repeat).focus()
      await act(async () => {
        fireEvent.submit(field(form.repeat).closest('form')!)
      })

      // then
      expect(document.activeElement).toBe(field(form.repeat))
      await wait(1000)
      expect(region.textContent).toBe(en.password.mismatch)
      const changes = watch(region)
      await act(async () => press(form))
      await wait(2000)
      expect(changes()).toBe(0)
      expect(form.sent()).toHaveLength(0)
    },
  )

  it.each([
    { form: profile, fill: () => {}, focused: en.profile.currentPassword },
    {
      form: join,
      fill: () => {
        type(en.join.name, 'Anna Student')
        type(en.join.email, 'anna@example.com')
        // A matching repeat: an empty required field would block the submit.
        type(en.join.confirm, 'abc')
      },
      focused: en.join.nativeLanguage,
    },
  ])(
    '[web-client/R14-S16] A submit that focuses a field without a hint does not stop the announcement ($form.name)',
    async ({ form, fill, focused }) => {
      // given
      const region = await openTimed(form)
      fill()
      type(form.password, 'abc')
      await wait(500)

      // when
      await act(async () => press(form))

      // then
      expect(document.activeElement).toBe(field(focused))
      expect(form.sent()).toHaveLength(0)
      await wait(499)
      expect(region.textContent).toBe('')
      await wait(1)
      expect(region.textContent).toBe(en.password.tooShort)
    },
  )

  it('[web-client/R14-S14] A hint that turns into another one is new', async () => {
    // given
    const region = await openTimed(setPassword)
    type(setPassword.password, 'abc')
    await wait(1000)
    expect(region.textContent).toBe(en.password.tooShort)

    // when "too short" turns into "too long"
    type(setPassword.password, 'я'.repeat(40))
    await wait(1000)

    // then
    expect(region.textContent).toBe(en.password.tooLong)
  })
})

describe('new-password hints that are not announced', () => {
  it('[web-client/R14-S17] A language switch after an announced hint, and back', async () => {
    // given
    const region = await openTimed(setPassword)
    type(setPassword.password, 'abc')
    await wait(1000)
    expect(region.textContent).toBe(en.password.tooShort)

    for (const language of ['ru', 'en'] as const) {
      // when
      await switchLanguage(language)

      // then
      expect(region.textContent).toBe('')
      await wait(2000)
      expect(region.textContent).toBe('')
    }
  })

  it('[web-client/R14-S17] A language switch before a hint was announced', async () => {
    // given
    const region = await openTimed(setPassword)
    type(setPassword.password, 'abc')
    await wait(500)

    for (const language of ['ru', 'en'] as const) {
      // when
      await switchLanguage(language)
      await wait(2000)

      // then
      expect(region.textContent).toBe('')
    }
  })

  it('[web-client/R14-S17] A successful password change', async () => {
    // given an announced hint, then a valid pair
    const region = await openTimed(profile)
    profile.fillOthers()
    type(profile.password, 'abc')
    await wait(1000)
    type(profile.password, 'teacher-pass-2')
    type(profile.repeat, 'teacher-pass-2')

    // when
    await act(async () => press(profile))
    await wait(2000)

    // then
    expect(screen.getByText(en.profile.passwordChanged)).toBeTruthy()
    expect(region.textContent).toBe('')
  })

  it('[web-client/R14-S17] Leaving the page and coming back', async () => {
    // given
    await openTimed(setPassword)
    type(setPassword.password, 'abc')
    await wait(500)

    // when
    cleanup()
    await wait(2000)
    vi.useRealTimers()
    const region = await openTimed(setPassword)
    await wait(2000)

    // then
    expect(region.textContent).toBe('')
  })

  it.each(allForms)(
    '[web-client/R14-S17] A submit of empty fields ($name)',
    async (form) => {
      // given
      const region = await openTimed(form)

      // when
      await act(async () => {
        fireEvent.submit(field(form.password).closest('form')!)
      })
      await wait(2000)

      // then
      expect(region.textContent).toBe('')
    },
  )

  it('[web-client/R14-S17] A backend error under the new password field', async () => {
    // given
    const region = await openTimed(setPassword, () =>
      problem(400, 'VALIDATION_FAILED', [
        { field: 'password', code: 'TOO_SHORT' },
      ]),
    )
    type(setPassword.password, 'teacher-pass-2')
    type(setPassword.repeat, 'teacher-pass-2')

    // when
    await act(async () => press(setPassword))
    await wait(2000)

    // then
    expect(hintOf(setPassword.password)).toBe(en.fieldErrors.TOO_SHORT)
    expect(region.textContent).toBe('')
  })
})
