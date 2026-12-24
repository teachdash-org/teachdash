import { describe, expect, test } from 'vitest'
import { toUser } from './toUser'

const admin = {
  id: '7f1c0f4e-5b1a-4f3e-9a3d-0b7a1c2d3e4f',
  name: 'Ada',
  email: 'ada@example.com',
  role: 'ADMIN',
  timeZone: 'Europe/Berlin',
}
const teacher = { ...admin, role: 'TEACHER', nativeLanguage: 'ru' }
const student = { ...admin, role: 'STUDENT', nativeLanguage: 'en' }

describe('toUser', () => {
  test.each([
    ['an admin, without a native language', admin],
    ['a teacher', teacher],
    ['a student', student],
  ])('takes %s as it is', (_, body) => {
    expect(toUser(body)).toStrictEqual(body)
  })

  test('takes a numeric id as a string', () => {
    expect(toUser({ ...teacher, id: 5 }).id).toBe('5')
  })

  test('leaves an unknown field out', () => {
    expect(toUser({ ...teacher, plan: 'free' })).toStrictEqual(teacher)
  })

  test('takes an empty name, email and time zone as they are', () => {
    const empty = { ...teacher, name: '', email: '', timeZone: '' }
    expect(toUser(empty)).toStrictEqual(empty)
  })

  test.each([undefined, null, 5, {}])(
    'takes an email and a time zone of %j as empty strings',
    (value) => {
      const user = toUser({ ...teacher, email: value, timeZone: value })
      expect([user.email, user.timeZone]).toStrictEqual(['', ''])
    },
  )

  test.each([undefined, null, '', 5])(
    'leaves a native language of %j out',
    (value) => {
      expect(toUser({ ...teacher, nativeLanguage: value })).not.toHaveProperty(
        'nativeLanguage',
      )
    },
  )

  test.each([
    ['nothing', undefined],
    ['null', null],
    ['a string', 'TEACHER'],
    ['an array', [teacher]],
    ['no id', { ...teacher, id: undefined }],
    ['an empty id', { ...teacher, id: '' }],
    ['an object id', { ...teacher, id: {} }],
    ['no role', { ...teacher, role: undefined }],
    ['an unknown role', { ...teacher, role: 'GUEST' }],
    ['a role in another case', { ...teacher, role: 'teacher' }],
    ['no name', { ...teacher, name: undefined }],
    ['a numeric name', { ...teacher, name: 5 }],
  ])('rejects %s', (_, body) => {
    expect(() => toUser(body)).toThrow('Response is not a user')
  })
})
