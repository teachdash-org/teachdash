import { useLayoutEffect } from 'react'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { apiRequest } from '../api/client'
import { AuthProvider, useAuth, type AuthContextValue } from './AuthProvider'

const fetchMock = vi.fn()
const user = {
  id: '1',
  name: 'Ann',
  email: 'ann@example.com',
  role: 'TEACHER',
  timeZone: 'UTC',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function problem(code: string, status: number) {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

const probe: { current?: AuthContextValue } = {}
const auth = new Proxy({} as AuthContextValue, {
  get: (_, key) => probe.current?.[key as keyof AuthContextValue],
})
function Probe() {
  const value = useAuth()
  useLayoutEffect(() => {
    probe.current = value
  })
  return null
}

function mount() {
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  )
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  sessionStorage.clear()
})

test('start: 200 from me gives the user', async () => {
  fetchMock.mockResolvedValue(json(user))
  mount()
  expect(auth.state.status).toBe('loading')
  await waitFor(() => expect(auth.state).toEqual({ status: 'user', user }))
})

test('start: 401 from me gives anonymous without a reason', async () => {
  fetchMock.mockResolvedValue(problem('UNAUTHENTICATED', 401))
  mount()
  await waitFor(() => expect(auth.state).toEqual({ status: 'anonymous' }))
})

test('start: a 500 or a network failure gives error, and retry recovers', async () => {
  fetchMock.mockResolvedValueOnce(problem('INTERNAL_ERROR', 500))
  mount()
  await waitFor(() => expect(auth.state.status).toBe('error'))

  fetchMock.mockRejectedValueOnce(new TypeError('network'))
  act(() => auth.retry())
  await waitFor(() => expect(auth.state.status).toBe('error'))

  fetchMock.mockResolvedValueOnce(json(user))
  act(() => auth.retry())
  expect(auth.state.status).toBe('loading')
  await waitFor(() => expect(auth.state.status).toBe('user'))
})

test('login sends credentials and sets the user', async () => {
  fetchMock.mockResolvedValueOnce(problem('UNAUTHENTICATED', 401))
  mount()
  await waitFor(() => expect(auth.state.status).toBe('anonymous'))

  fetchMock.mockResolvedValueOnce(json(user))
  let result
  await act(async () => {
    result = await auth.login('ann@example.com', 'secret')
  })
  const [url, init] = fetchMock.mock.calls[1]
  expect(url).toBe('/api/auth/login')
  expect(JSON.parse(init.body)).toEqual({
    email: 'ann@example.com',
    password: 'secret',
  })
  expect(result).toEqual(user)
  expect(auth.state).toEqual({ status: 'user', user })
})

test('failed login rejects and stays anonymous without a reason', async () => {
  fetchMock.mockResolvedValueOnce(problem('UNAUTHENTICATED', 401))
  mount()
  await waitFor(() => expect(auth.state.status).toBe('anonymous'))

  fetchMock.mockResolvedValueOnce(problem('INVALID_CREDENTIALS', 401))
  await act(async () => {
    await expect(auth.login('a@b.c', 'x')).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    })
  })
  expect(auth.state).toEqual({ status: 'anonymous' })
})

test('setPasswordWithLink posts token and password and sets the user', async () => {
  fetchMock.mockResolvedValueOnce(problem('UNAUTHENTICATED', 401))
  mount()
  await waitFor(() => expect(auth.state.status).toBe('anonymous'))

  fetchMock.mockResolvedValueOnce(json(user))
  await act(async () => {
    await auth.setPasswordWithLink('tok', 'longenough')
  })
  const [url, init] = fetchMock.mock.calls[1]
  expect(url).toBe('/api/password-links')
  expect(JSON.parse(init.body)).toEqual({
    token: 'tok',
    password: 'longenough',
  })
  expect(auth.state).toEqual({ status: 'user', user })
})

test('logout success gives anonymous without a reason', async () => {
  fetchMock.mockResolvedValueOnce(json(user))
  mount()
  await waitFor(() => expect(auth.state.status).toBe('user'))

  fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }))
  await act(async () => {
    await auth.logout()
  })
  expect(auth.state).toEqual({ status: 'anonymous', loggedOut: true })
})

test('logout answered 401 also gives anonymous without a reason', async () => {
  fetchMock.mockResolvedValueOnce(json(user))
  mount()
  await waitFor(() => expect(auth.state.status).toBe('user'))

  fetchMock.mockResolvedValueOnce(problem('UNAUTHENTICATED', 401))
  await act(async () => {
    await auth.logout()
  })
  expect(auth.state).toEqual({ status: 'anonymous', loggedOut: true })
})

test('logout failing otherwise keeps the user and returns the error', async () => {
  fetchMock.mockResolvedValueOnce(json(user))
  mount()
  await waitFor(() => expect(auth.state.status).toBe('user'))

  fetchMock.mockResolvedValueOnce(problem('INTERNAL_ERROR', 500))
  await act(async () => {
    await expect(auth.logout()).rejects.toMatchObject({ status: 500 })
  })
  expect(auth.state).toEqual({ status: 'user', user })
})

test('a 401 from another request ends the session with the current path', async () => {
  window.history.replaceState(null, '', '/teacher?tab=1')
  fetchMock.mockResolvedValueOnce(json(user))
  mount()
  await waitFor(() => expect(auth.state.status).toBe('user'))

  fetchMock.mockResolvedValueOnce(problem('UNAUTHENTICATED', 401))
  await act(async () => {
    await apiRequest('courses').catch(() => undefined)
  })
  expect(auth.state).toEqual({
    status: 'anonymous',
    sessionEnded: { path: '/teacher?tab=1' },
  })
  window.history.replaceState(null, '', '/')
})

test('a 401 from login does not end a session', async () => {
  fetchMock.mockResolvedValueOnce(json(user))
  mount()
  await waitFor(() => expect(auth.state.status).toBe('user'))

  fetchMock.mockResolvedValueOnce(problem('INVALID_CREDENTIALS', 401))
  await act(async () => {
    await auth.login('a@b.c', 'x').catch(() => undefined)
  })
  expect(auth.state).toEqual({ status: 'user', user })
})

test('updateProfile patches me and stores the returned user', async () => {
  fetchMock.mockResolvedValueOnce(json(user))
  mount()
  await waitFor(() => expect(auth.state.status).toBe('user'))

  const updated = { ...user, name: 'Anna', timeZone: 'Europe/Berlin' }
  fetchMock.mockResolvedValueOnce(json(updated))
  await act(async () => {
    await auth.updateProfile('Anna', 'Europe/Berlin')
  })
  const [url, init] = fetchMock.mock.calls[1]
  expect(url).toBe('/api/me')
  expect(init.method).toBe('PATCH')
  expect(JSON.parse(init.body)).toEqual({
    name: 'Anna',
    timeZone: 'Europe/Berlin',
  })
  expect(auth.state).toEqual({ status: 'user', user: updated })
})

test('failed updateProfile rejects and keeps the stored user', async () => {
  fetchMock.mockResolvedValueOnce(json(user))
  mount()
  await waitFor(() => expect(auth.state.status).toBe('user'))

  fetchMock.mockResolvedValueOnce(problem('VALIDATION_FAILED', 400))
  await act(async () => {
    await expect(auth.updateProfile('', 'UTC')).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
    })
  })
  expect(auth.state).toEqual({ status: 'user', user })
})

test('a late updateProfile answer does not undo a logout', async () => {
  fetchMock.mockResolvedValueOnce(json(user))
  mount()
  await waitFor(() => expect(auth.state.status).toBe('user'))

  let finishSave: (response: Response) => void = () => undefined
  fetchMock.mockReturnValueOnce(
    new Promise<Response>((resolve) => {
      finishSave = resolve
    }),
  )
  let saving: Promise<unknown> = Promise.resolve()
  act(() => {
    saving = auth.updateProfile('Anna', 'UTC')
  })
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }))
  await act(async () => {
    await auth.logout()
  })
  expect(auth.state).toEqual({ status: 'anonymous', loggedOut: true })

  await act(async () => {
    finishSave(json({ ...user, name: 'Anna' }))
    await saving
  })
  expect(auth.state).toEqual({ status: 'anonymous', loggedOut: true })
})

const second = { ...user, id: '2', name: 'Bob', email: 'bob@example.com' }

// Holds the next request until `answer` or `fail` is called.
function holdNext() {
  let answer: (response: Response) => void = () => undefined
  let fail: (error: Error) => void = () => undefined
  fetchMock.mockReturnValueOnce(
    new Promise<Response>((resolve, reject) => {
      answer = resolve
      fail = reject
    }),
  )
  return { answer, fail }
}

// A held request of the signed-in teacher; its failure is kept for the assertion.
function heldRequest(path: string) {
  const held = holdNext()
  const failure = apiRequest(path).then(
    () => undefined,
    (error: unknown) => error,
  )
  return {
    async answer401() {
      await act(async () => {
        held.answer(problem('UNAUTHENTICATED', 401))
        await failure
      })
      return failure
    },
  }
}

async function signedInTeacher() {
  fetchMock.mockResolvedValueOnce(json(user))
  mount()
  await waitFor(() => expect(auth.state.status).toBe('user'))
}

async function logOut() {
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))
  await act(async () => {
    await auth.logout()
  })
}

const signIns = {
  'a login': () => {
    fetchMock.mockResolvedValueOnce(json(second))
    return auth.login('bob@example.com', 'secret')
  },
  'a set-password link': () => {
    fetchMock.mockResolvedValueOnce(json(second))
    return auth.setPasswordWithLink('tok', 'longenough')
  },
  'an email verification': () => {
    fetchMock.mockResolvedValueOnce(json({ teacherName: 'Maria' }, 201))
    fetchMock.mockResolvedValueOnce(json(second))
    return auth.verifyEmail('tok')
  },
  'a join answered 200': () => {
    fetchMock.mockResolvedValueOnce(json({ id: '2' }))
    fetchMock.mockResolvedValueOnce(json(second))
    return auth.joinWithLink('tok', {
      name: 'Bob',
      email: 'bob@example.com',
      nativeLanguage: 'en',
      password: 'fake-password',
      timeZone: 'UTC',
    })
  },
}
const signInWays = Object.keys(signIns) as (keyof typeof signIns)[]

async function signIn(way: keyof typeof signIns) {
  await act(async () => {
    await signIns[way]()
  })
}

test.each(signInWays)(
  '[web-auth/R6-S5] A late 401 of an old session is ignored (%s)',
  async (way) => {
    // given a held request of a teacher who then logs out, and another person signs in
    await signedInTeacher()
    const held = heldRequest('courses')
    await logOut()
    await signIn(way)

    // when
    const failure = await held.answer401()

    // then
    expect(auth.state).toEqual({ status: 'user', user: second })
    expect(failure).toMatchObject({ status: 401 })
  },
)

test('[web-auth/R6-S5] A 401 after the logout and before the next login changes nothing', async () => {
  // given
  await signedInTeacher()
  const held = heldRequest('courses')
  await logOut()

  // when
  const failure = await held.answer401()

  // then the login page stays as the logout left it
  expect(auth.state).toEqual({ status: 'anonymous', loggedOut: true })
  expect(failure).toMatchObject({ status: 401 })
})

test.each(signInWays)(
  '[web-auth/R6-S9] A late 401 is ignored after signing in again without a Log out (%s)',
  async (way) => {
    // given two held requests of a teacher, the first of which ends the session
    await signedInTeacher()
    const first = heldRequest('courses')
    const late = heldRequest('lessons')
    await first.answer401()
    expect(auth.state).toMatchObject({ status: 'anonymous' })
    await signIn(way)

    // when
    const failure = await late.answer401()

    // then
    expect(auth.state).toEqual({ status: 'user', user: second })
    expect(failure).toMatchObject({ status: 401 })
  },
)

test('[web-auth/R6-S9] A late 401 is ignored after another account set a password while the teacher was signed in', async () => {
  // given
  await signedInTeacher()
  const held = heldRequest('courses')
  await signIn('a set-password link')

  // when
  await held.answer401()

  // then
  expect(auth.state).toEqual({ status: 'user', user: second })
})

test('[web-auth/R6-S8] A late profile answer does not bring back the previous user', async () => {
  // given a held profile save, a logout and another person signing in
  await signedInTeacher()
  const held = holdNext()
  let saving: Promise<unknown> = Promise.resolve()
  act(() => {
    saving = auth.updateProfile('Anna', 'UTC')
  })
  await logOut()
  await signIn('a login')

  // when
  await act(async () => {
    held.answer(json({ ...user, name: 'Anna' }))
    await saving
  })

  // then
  expect(auth.state).toEqual({ status: 'user', user: second })
})

const logoutAnswers = {
  '204': (held: ReturnType<typeof holdNext>) =>
    held.answer(new Response(null, { status: 204 })),
  '401': (held: ReturnType<typeof holdNext>) =>
    held.answer(problem('UNAUTHENTICATED', 401)),
  '500': (held: ReturnType<typeof holdNext>) =>
    held.answer(problem('INTERNAL_ERROR', 500)),
  'a network error': (held: ReturnType<typeof holdNext>) =>
    held.fail(new TypeError('network')),
}

test.each(
  signInWays.flatMap((way) =>
    (Object.keys(logoutAnswers) as (keyof typeof logoutAnswers)[]).map(
      (answer) => [way, answer] as const,
    ),
  ),
)(
  '[web-auth/R6-S11] A late Log out answer does not end a newer sign-in (%s, %s)',
  async (way, answer) => {
    // given a held Log out, a 401 of another request and a sign-in in the same tab
    await signedInTeacher()
    const other = heldRequest('courses')
    const held = holdNext()
    let leaving: Promise<void> = Promise.resolve()
    act(() => {
      leaving = auth.logout()
    })
    await other.answer401()
    await signIn(way)

    // when
    await act(async () => {
      logoutAnswers[answer](held)
      // then it resolves, so the frame shows no "Could not log out" banner
      await expect(leaving).resolves.toBeUndefined()
    })

    // then
    expect(auth.state).toEqual({ status: 'user', user: second })
  },
)

test.each([
  ['204', true],
  ['401', true],
  ['500', false],
  ['a network error', false],
] as const)(
  '[web-auth/R16-S4] Log out removes the value only when it ends the session (%s)',
  async (answer, removed) => {
    // given a signed-in student, no page that could open `/login`, and a stored value
    const stored = JSON.stringify({ path: '/join', token: 'fake-token' })
    fetchMock.mockResolvedValueOnce(json({ ...user, role: 'STUDENT' }))
    mount()
    await waitFor(() => expect(auth.state.status).toBe('user'))
    sessionStorage.setItem('returnTo', stored)
    const held = holdNext()

    // when "Log out" is chosen and answered
    await act(async () => {
      const leaving = auth.logout().catch(() => undefined)
      logoutAnswers[answer](held)
      await leaving
    })

    // then
    expect(sessionStorage.getItem('returnTo')).toBe(removed ? null : stored)
  },
)

test.each(signInWays)(
  '[web-auth/R6-S11] A newer sign-in starts with an idle Log out (%s)',
  async (way) => {
    // given a held Log out, a 401 of another request and a sign-in in the same tab
    await signedInTeacher()
    const other = heldRequest('courses')
    const old = holdNext()
    let leaving: Promise<void> = Promise.resolve()
    act(() => {
      leaving = auth.logout()
    })
    expect(auth.loggingOut).toBe(true)
    await other.answer401()

    // when
    await signIn(way)

    // then the item is idle and the new person's Log out is sent
    expect(auth.loggingOut).toBe(false)
    const next = holdNext()
    const sent = fetchMock.mock.calls.length
    act(() => {
      void auth.logout()
    })
    expect(fetchMock.mock.calls).toHaveLength(sent + 1)

    // and the old answer does not end the busy state of the new request
    await act(async () => {
      old.answer(new Response(null, { status: 204 }))
      await leaving
    })
    expect(auth.loggingOut).toBe(true)
    await act(async () => {
      next.answer(new Response(null, { status: 204 }))
    })
    expect(auth.loggingOut).toBe(false)
  },
)

test('a 401 of the new session right after login ends the session', async () => {
  // given an anonymous visitor
  fetchMock.mockResolvedValueOnce(problem('UNAUTHENTICATED', 401))
  mount()
  await waitFor(() => expect(auth.state.status).toBe('anonymous'))
  fetchMock.mockResolvedValueOnce(json(user))
  fetchMock.mockResolvedValueOnce(problem('UNAUTHENTICATED', 401))

  // when the 401 arrives before React has rendered the signed-in state
  await act(async () => {
    await auth.login('ann@example.com', 'secret')
    await apiRequest('courses').catch(() => undefined)
  })

  // then
  expect(auth.state).toMatchObject({
    status: 'anonymous',
    sessionEnded: { path: '/' },
  })
})

// No screen lets a person sign in while the startup request is unanswered, so the rule
// that its late answer is ignored is proven here (web-auth/R6).
test.each(
  (['setPassword', 'login'] as const).flatMap((way) =>
    (['a 401', 'a network error', 'an admin'] as const).map(
      (late) => [way, late] as const,
    ),
  ),
)(
  'a user signed in by %s stays when the held startup me then answers %s',
  async (way, late) => {
    // given the startup me is held
    let answer: (response: Response) => void = () => undefined
    let fail: (error: Error) => void = () => undefined
    fetchMock.mockReturnValueOnce(
      new Promise<Response>((resolve, reject) => {
        answer = resolve
        fail = reject
      }),
    )
    mount()
    fetchMock.mockResolvedValueOnce(json(user))
    await act(async () => {
      await (way === 'login'
        ? auth.login('ann@example.com', 'secret')
        : auth.setPasswordWithLink('abc', 'long-enough-1'))
    })

    // when
    await act(async () => {
      if (late === 'a 401') {
        answer(problem('UNAUTHENTICATED', 401))
      } else if (late === 'a network error') {
        fail(new TypeError('network'))
      } else {
        answer(json({ ...user, id: '2', role: 'ADMIN' }))
      }
      await new Promise((resolve) => setTimeout(resolve))
    })

    // then
    expect(auth.state).toEqual({ status: 'user', user })
  },
)

const admin = { ...second, role: 'ADMIN' }

function forbidden() {
  return problem('FORBIDDEN', 403)
}

// Sends a request that is refused; its failure is kept for the assertion.
function refusedRequest(path: string) {
  fetchMock.mockResolvedValueOnce(forbidden())
  return apiRequest(path).then(
    () => undefined,
    (error: unknown) => error,
  )
}

function meReads() {
  return fetchMock.mock.calls.filter(([url]) => url === '/api/me').length
}

// A refused action of the signed-in teacher whose check of who is logged in is held.
async function heldCheck() {
  const action = holdNext()
  const failure = apiRequest('courses').then(
    () => undefined,
    (error: unknown) => error,
  )
  const check = holdNext()
  await act(async () => {
    action.answer(forbidden())
    await vi.waitFor(() => expect(meReads()).toBe(2))
  })
  return { check, failure }
}

test('[web-auth/R2-S11] One check for two refusals', async () => {
  // given two requests answered 403 FORBIDDEN while the check is held
  await signedInTeacher()
  const first = holdNext()
  const other = holdNext()
  const check = holdNext()
  let ended = 0
  const failures = ['courses', 'lessons'].map((path) =>
    apiRequest(path).catch((error: unknown) => {
      ended += 1
      return error
    }),
  )

  // when both answers arrive
  await act(async () => {
    first.answer(forbidden())
    other.answer(forbidden())
    await vi.waitFor(() => expect(meReads()).toBe(2))
  })

  // then one check serves both, and neither request has ended yet
  expect(ended).toBe(0)
  await act(async () => {
    check.answer(json(user))
    await Promise.all(failures)
  })
  expect(meReads()).toBe(2)
  expect(ended).toBe(2)
  expect(auth.state).toEqual({ status: 'user', user })
})

test('[web-auth/R2-S11] No check for CSRF_INVALID, nor for a visitor', async () => {
  // given a signed-in teacher
  await signedInTeacher()
  fetchMock.mockResolvedValueOnce(problem('CSRF_INVALID', 403))
  const csrf = await apiRequest('courses').catch((error: unknown) => error)
  expect(csrf).toMatchObject({ status: 403, code: 'CSRF_INVALID' })
  expect(meReads()).toBe(1)

  // and after a Log out, a visitor
  await logOut()
  const refused = await refusedRequest('courses')
  expect(refused).toMatchObject({ status: 403, code: 'FORBIDDEN' })
  expect(meReads()).toBe(1)
  expect(auth.state).toEqual({ status: 'anonymous', loggedOut: true })
})

test.each(['a Log out', 'a 401', 'a new sign-in'])(
  '[web-auth/R6-S10] A late role-check answer does not sign anyone back in (after %s)',
  async (event) => {
    // given a refused action whose check is held, and a request still running
    await signedInTeacher()
    const oldAction = holdNext()
    const stale = apiRequest('lessons').catch((error: unknown) => error)
    const { check, failure } = await heldCheck()
    if (event === 'a 401') {
      await heldRequest('students').answer401()
    } else {
      await logOut()
      if (event === 'a new sign-in') {
        await signIn('a login')
      }
    }
    const before = auth.state

    // when the check answers only now
    await act(async () => {
      check.answer(json(admin))
      await failure
    })

    // then
    expect(auth.state).toBe(before)
    expect(before.status).toBe(event === 'a new sign-in' ? 'user' : 'anonymous')
    expect(await failure).toMatchObject({ status: 403 })

    // and a refusal of the old session after a new sign-in asks for nothing
    if (event === 'a new sign-in') {
      await act(async () => {
        oldAction.answer(forbidden())
        await stale
      })
      expect(meReads()).toBe(2)
      expect(auth.state).toBe(before)
    }
  },
)

test('[web-auth/R6-S12] Log out still ends the session after a role switch', async () => {
  // given a held check, and a Log out chosen meanwhile whose request is held too
  await signedInTeacher()
  const { check, failure } = await heldCheck()
  const held = holdNext()
  let leaving: Promise<void> = Promise.resolve()
  act(() => {
    leaving = auth.logout()
  })

  // when the check answers with an admin
  await act(async () => {
    check.answer(json(admin))
    await failure
  })
  expect(auth.state).toEqual({ status: 'user', user: admin })
  expect(auth.loggingOut).toBe(true)

  // and then the Log out answers
  await act(async () => {
    held.answer(new Response(null, { status: 204 }))
    await leaving
  })

  // then
  expect(auth.state).toEqual({ status: 'anonymous', loggedOut: true })
})
