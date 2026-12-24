import { act, cleanup, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import '../i18n'
import { apiRequest, setUnauthorizedHandler } from '../api/client'
import { useReachability } from '../api/useReachability'
import { AuthProvider, useAuth, type AuthContextValue } from './AuthProvider'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

function problem(status: number, code: string) {
  return new Response(JSON.stringify({ status, code }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  })
}

let auth: AuthContextValue

function Probe() {
  const value = useAuth()
  useEffect(() => {
    auth = value
  })
  return (
    <>
      <p>status: {value.state.status}</p>
      <p>backend: {useReachability()}</p>
    </>
  )
}

test('No flow whose 401 answers the request calls the session-end handler', async () => {
  // given
  const answers = new Map<string, () => Response>()
  const refused: string[] = []
  const refuse = (path: string) =>
    answers.set(path, () => {
      refused.push(path)
      return problem(401, 'UNAUTHENTICATED')
    })
  fetchMock.mockImplementation(async (url: string) =>
    answers.get(url.replace('/api/', ''))!(),
  )
  answers.set('me', () => problem(500, 'INTERNAL_ERROR'))
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  )
  await screen.findByText('status: error')
  // Replaces the handler that AuthProvider set on mount.
  const sessionEnded = vi.fn()
  setUnauthorizedHandler(sessionEnded)

  // when: the startup check is retried
  refuse('me')
  act(() => auth.retry())
  await screen.findByText('status: anonymous')

  // when: login, Log out and set password are refused
  refuse('auth/login')
  await act(() => expect(auth.login('a@example.com', 'x')).rejects.toThrow())
  refuse('auth/logout')
  await act(() => auth.logout())
  refuse('password-links')
  await act(() =>
    expect(auth.setPasswordWithLink('token', 'x')).rejects.toThrow(),
  )

  // when: the reachability check runs
  act(() => {
    window.dispatchEvent(new Event('online'))
  })
  await screen.findByText('backend: reachable')

  // when: the current user is read after a join
  answers.set('join-links/join', () => new Response(null, { status: 204 }))
  await act(() => auth.joinWithLink('token'))

  // when: the current user is read after a 403
  answers.set('auth/login', () =>
    Response.json({ id: '1', name: 'Anna', role: 'TEACHER' }),
  )
  await act(() => auth.login('a@example.com', 'x'))
  answers.set('teacher/courses', () => problem(403, 'FORBIDDEN'))
  await act(() =>
    expect(apiRequest('teacher/courses')).rejects.toMatchObject({
      status: 403,
    }),
  )

  // then: every flow got its 401, and none ended a session through the handler
  expect(refused).toEqual([
    'me',
    'auth/login',
    'auth/logout',
    'password-links',
    'me',
    'me',
    'me',
  ])
  expect(sessionEnded).not.toHaveBeenCalled()
  setUnauthorizedHandler(undefined)
})

test('Only the known call sites pass sessionCheck: false', () => {
  const sources = import.meta.glob<string>(
    ['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}'],
    { query: '?raw', import: 'default', eager: true },
  )
  const counts = Object.fromEntries(
    Object.entries(sources)
      .map(([file, source]) => [
        file,
        source.match(/sessionCheck:\s*false/g)?.length ?? 0,
      ])
      .filter(([, count]) => count !== 0),
  )

  expect(counts).toEqual({
    '/src/auth/AuthProvider.tsx': 5,
    '/src/api/useReachability.ts': 1,
    '/src/api/emailVerification.ts': 1,
  })
})
