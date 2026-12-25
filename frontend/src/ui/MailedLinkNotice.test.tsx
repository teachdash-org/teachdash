import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { afterEach, expect, test, vi } from 'vitest'
import '../i18n'
import en from '../i18n/en.json'
import ru from '../i18n/ru.json'
import { emptyStatuses, statusTexts } from '../test-status'
import buttonStyles from './Button.module.css'
import { MailedLinkNotice, type SendAgainResult } from './MailedLinkNotice'

const EMAIL = 'anna@example.com'

afterEach(async () => {
  cleanup()
  await i18next.changeLanguage('en')
})

// A send-again request that the test answers when it chooses.
function held() {
  let answer: (result: SendAgainResult) => void = () => undefined
  const onSendAgain = vi.fn(
    () =>
      new Promise<SendAgainResult>((resolve) => {
        answer = resolve
      }),
  )
  return {
    onSendAgain,
    answer: async (result: SendAgainResult) => {
      await act(async () => {
        answer(result)
      })
    },
  }
}

// The first button: its name is "Sending…" while busy.
const sendAgain = () => screen.getAllByRole('button')[0]
const close = () => screen.getByRole('button', { name: en.mailedLink.close })

test('[web-admin-teachers/R8-S1] The notice says where the link went, with two secondary buttons', () => {
  render(
    <MailedLinkNotice
      email={EMAIL}
      onClose={() => undefined}
      onSendAgain={() => Promise.resolve({ ok: true })}
    />,
  )

  expect(
    screen.getByText(
      'A link is on its way to anna@example.com. It works once within 7 days and replaces any earlier link.',
    ),
  ).toBeTruthy()
  expect(sendAgain().classList.contains(buttonStyles.secondary)).toBe(true)
  expect(close().classList.contains(buttonStyles.secondary)).toBe(true)
  expect(screen.queryByRole('textbox')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Copy' })).toBeNull()
  // the sentence is not a live region: the owner announces the notice
  expect(screen.getByText(/on its way/).closest('[role="status"]')).toBeNull()
})

test('[web-admin-teachers/R8-S1] The notice reads in Russian with a non-breaking space in 7 days', async () => {
  await i18next.changeLanguage('ru')
  render(
    <MailedLinkNotice
      email={EMAIL}
      onClose={() => undefined}
      onSendAgain={() => Promise.resolve({ ok: true })}
    />,
  )

  expect(screen.getByText(/anna@example\.com/).textContent).toBe(
    'Ссылка отправляется на anna@example.com. Она действует один раз в течение 7\u00a0дней и заменяет любую предыдущую ссылку.',
  )
  // the test transform of vite.config.ts turns the space after a one-letter word plain; copyRules reads the raw file
  expect(screen.getByRole('button', { name: 'Отправить ещё раз' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Закрыть' })).toBeTruthy()
  expect(ru.mailedLink.sending).toBe('Отправка…')
})

test('[web-admin-teachers/R8-S8] Without onSendAgain only Close is offered', () => {
  const onClose = vi.fn()
  render(<MailedLinkNotice email={EMAIL} onClose={onClose} />)

  expect(screen.queryByRole('button', { name: /Send again/ })).toBeNull()
  expect(screen.getAllByRole('button')).toHaveLength(1)
  fireEvent.click(close())
  expect(onClose).toHaveBeenCalledTimes(1)
})

test('[web-admin-teachers/R8-S1] The actions slot sits between Send again and Close', () => {
  render(
    <MailedLinkNotice
      email={EMAIL}
      onClose={() => undefined}
      onSendAgain={() => Promise.resolve({ ok: true })}
      actions={<button type="button">Wrong address?</button>}
    />,
  )

  expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([
    'Send again',
    'Wrong address?',
    'Close',
  ])
})

test('[web-admin-teachers/R8-S4] Send again is busy while the request runs, and a second press sends nothing', async () => {
  const request = held()
  render(
    <MailedLinkNotice
      email={EMAIL}
      onClose={() => undefined}
      onSendAgain={request.onSendAgain}
    />,
  )
  const button = sendAgain()

  fireEvent.click(button)
  fireEvent.click(button)

  expect(request.onSendAgain).toHaveBeenCalledTimes(1)
  expect(button.hasAttribute('disabled')).toBe(true)
  expect(button.getAttribute('aria-busy')).toBe('true')
  expect(button.textContent).toContain(en.mailedLink.sending)
  expect(button.querySelector('svg')).toBeNull()
  expect(close().hasAttribute('disabled')).toBe(false)
  expect(button.getAttribute('aria-disabled')).toBeNull()

  await request.answer({ ok: true })

  expect(button.hasAttribute('disabled')).toBe(false)
  expect(button.getAttribute('aria-busy')).toBeNull()
})

test('[web-admin-teachers/R8-S5] A success shows one status line, cleared and set again on a repeat', async () => {
  const request = held()
  render(
    <MailedLinkNotice
      email={EMAIL}
      onClose={() => undefined}
      onSendAgain={request.onSendAgain}
    />,
  )
  // the region exists, empty, before the first press
  expect(emptyStatuses()).toHaveLength(1)
  const region = screen.getAllByRole('status')[0]

  fireEvent.click(sendAgain())
  await request.answer({ ok: true })
  expect(statusTexts()).toEqual([en.mailedLink.sentAgain])

  fireEvent.click(sendAgain())
  // cleared while the second request runs: the text is set again on the answer
  expect(statusTexts()).toEqual([])
  await request.answer({ ok: true })

  expect(statusTexts()).toEqual([en.mailedLink.sentAgain])
  expect(screen.getAllByRole('status')[0]).toBe(region)
  expect(request.onSendAgain).toHaveBeenCalledTimes(2)
})

test('[web-admin-teachers/R8-S5] Focus returns to Send again when the request ends, unless it moved', async () => {
  const request = held()
  render(
    <MailedLinkNotice
      email={EMAIL}
      onClose={() => undefined}
      onSendAgain={request.onSendAgain}
    />,
  )
  sendAgain().focus()
  fireEvent.click(sendAgain())
  // a native-disabled button loses focus in some browsers
  sendAgain().blur()
  await request.answer({ ok: true })
  expect(document.activeElement).toBe(sendAgain())

  fireEvent.click(sendAgain())
  close().focus()
  await request.answer({ ok: true })
  expect(document.activeElement).toBe(close())
})

test('[web-admin-teachers/R8-S6] A rate limit is an alert with no Try again, and the next press clears it', async () => {
  const request = held()
  render(
    <MailedLinkNotice
      email={EMAIL}
      onClose={() => undefined}
      onSendAgain={request.onSendAgain}
    />,
  )
  sendAgain().focus()
  fireEvent.click(sendAgain())
  sendAgain().blur()
  await request.answer({
    ok: false,
    message: en.errors.RATE_LIMITED,
    retryable: false,
  })

  const alert = screen.getByRole('alert')
  expect(alert.textContent).toBe(en.errors.RATE_LIMITED)
  expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
  expect(sendAgain().hasAttribute('disabled')).toBe(false)
  expect(close().hasAttribute('disabled')).toBe(false)
  expect(document.activeElement).toBe(sendAgain())
  // below the buttons
  expect(
    sendAgain().closest('div')!.compareDocumentPosition(alert) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()

  fireEvent.click(sendAgain())
  expect(screen.queryByRole('alert')).toBeNull()
  expect(request.onSendAgain).toHaveBeenCalledTimes(2)
})

test('[web-admin-teachers/R8-S7] Another error has Try again, which keeps focus while it runs and hands it to Send again on success', async () => {
  const request = held()
  render(
    <MailedLinkNotice
      email={EMAIL}
      onClose={() => undefined}
      onSendAgain={request.onSendAgain}
    />,
  )
  fireEvent.click(sendAgain())
  await request.answer({ ok: false, message: 'Server error', retryable: true })

  expect(screen.getByRole('alert').textContent).toBe('Server error')
  const retry = screen.getByRole('button', { name: en.ui.tryAgain })
  retry.focus()
  fireEvent.click(retry)

  // pending: aria-disabled, not natively disabled, focus kept, presses ignored
  expect(request.onSendAgain).toHaveBeenCalledTimes(2)
  expect(retry.getAttribute('aria-disabled')).toBe('true')
  expect(retry.hasAttribute('disabled')).toBe(false)
  expect(retry.getAttribute('aria-busy')).toBeNull()
  expect(document.activeElement).toBe(retry)
  fireEvent.click(retry)
  fireEvent.click(sendAgain())
  expect(request.onSendAgain).toHaveBeenCalledTimes(2)
  expect((sendAgain() as HTMLButtonElement).disabled).toBe(true)
  expect(screen.getByRole('alert').textContent).toBe('Server error')

  await request.answer({ ok: false, message: 'Again', retryable: true })
  expect(screen.getByRole('alert').textContent).toBe('Again')
  expect(document.activeElement).toBe(retry)
  expect(retry.getAttribute('aria-disabled')).toBeNull()

  fireEvent.click(retry)
  await request.answer({ ok: true })

  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
  expect(statusTexts()).toEqual([en.mailedLink.sentAgain])
  expect(document.activeElement).toBe(sendAgain())
})

test('[web-admin-teachers/R8-S7] After a successful retry focus stays where the person moved it', async () => {
  const request = held()
  render(
    <MailedLinkNotice
      email={EMAIL}
      onClose={() => undefined}
      onSendAgain={request.onSendAgain}
    />,
  )
  fireEvent.click(sendAgain())
  await request.answer({ ok: false, message: 'Server error', retryable: true })
  fireEvent.click(screen.getByRole('button', { name: en.ui.tryAgain }))
  close().focus()

  await request.answer({ ok: true })

  expect(document.activeElement).toBe(close())
})

test('[web-admin-teachers/R8-S16] A final error removes Send again and Try again, and focus goes to Close', async () => {
  const request = held()
  render(
    <MailedLinkNotice
      email={EMAIL}
      onClose={() => undefined}
      onSendAgain={request.onSendAgain}
    />,
  )
  sendAgain().focus()
  fireEvent.click(sendAgain())
  await request.answer({
    ok: false,
    message: 'The account is deactivated.',
    retryable: false,
    final: true,
  })

  expect(screen.getByRole('alert').textContent).toBe(
    'The account is deactivated.',
  )
  expect(screen.queryByRole('button', { name: /Send again/ })).toBeNull()
  expect(screen.queryByRole('button', { name: en.ui.tryAgain })).toBeNull()
  expect(screen.getAllByRole('button')).toEqual([close()])
  expect(document.activeElement).toBe(close())
})

const WRONG = 'Wrong address?'

for (const id of ['web-admin-teachers/R8-S16', 'web-teacher-students/R6-S13']) {
  test(`[${id}] A final error removes the extra actions too, so only Close remains`, async () => {
    const request = held()
    render(
      <MailedLinkNotice
        email={EMAIL}
        onClose={() => undefined}
        onSendAgain={request.onSendAgain}
        actions={<button type="button">{WRONG}</button>}
      />,
    )
    expect(screen.getByRole('button', { name: WRONG })).toBeTruthy()
    fireEvent.click(sendAgain())
    await request.answer({
      ok: false,
      message: 'The account is deactivated.',
      retryable: false,
      final: true,
    })

    expect(screen.queryByRole('button', { name: WRONG })).toBeNull()
    expect(screen.getAllByRole('button')).toEqual([close()])
  })
}

test('[web-admin-teachers/R8-S17] A failure that is not final keeps the extra actions between Send again and Close', async () => {
  const request = held()
  render(
    <MailedLinkNotice
      email={EMAIL}
      onClose={() => undefined}
      onSendAgain={request.onSendAgain}
      actions={<button type="button">{WRONG}</button>}
    />,
  )
  fireEvent.click(sendAgain())
  await request.answer({
    ok: false,
    message: 'Too many requests.',
    retryable: false,
  })

  expect(
    screen.getAllByRole('button').map((button) => button.textContent),
  ).toEqual(['Send again', WRONG, 'Close'])
})

test('[web-admin-teachers/R8-S9] An answer after the notice is gone changes nothing and raises no error', async () => {
  const request = held()
  const view = render(
    <MailedLinkNotice
      email={EMAIL}
      onClose={() => undefined}
      onSendAgain={request.onSendAgain}
    />,
  )
  fireEvent.click(sendAgain())
  view.unmount()
  const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)

  await request.answer({ ok: true })

  expect(errors).not.toHaveBeenCalled()
  expect(document.body.textContent).toBe('')
  errors.mockRestore()
})

test('[web-admin-teachers/R8-S11] The email wraps and the box has no CSS of its own', () => {
  const long = `${'a'.repeat(200)}@example.com`
  render(
    <MailedLinkNotice
      email={long}
      onClose={() => undefined}
      onSendAgain={() => Promise.resolve({ ok: true })}
    />,
  )

  const text = screen.getByText(new RegExp(long))
  // the sentence wraps long words (`wrap`), the box and the buttons come from shared parts
  expect(text.className).toMatch(/wrap/)
  expect(sendAgain().closest('section')).toBeTruthy()
  expect(close().parentElement?.className).toMatch(/row/)
})

test('[web-admin-teachers/R8-S11] The busy label of Send again reserves its width in both languages', () => {
  render(
    <MailedLinkNotice
      email={EMAIL}
      onClose={() => undefined}
      onSendAgain={() => Promise.resolve({ ok: true })}
    />,
  )
  fireEvent.click(sendAgain())
  const button = sendAgain()

  // idle and busy label share one grid cell: the width cannot change
  expect(button.querySelectorAll('span[aria-hidden="true"]')).toHaveLength(1)
  expect(button.textContent).toContain(en.mailedLink.sendAgain)
  expect(button.textContent).toContain(en.mailedLink.sending)
})

test('[web-admin-teachers/R8-S14] An answer that cannot be shown is an error with Try again inside the notice, and both buttons stay', async () => {
  const request = held()
  render(
    <MailedLinkNotice
      email={EMAIL}
      onClose={() => undefined}
      onSendAgain={request.onSendAgain}
    />,
  )
  fireEvent.click(sendAgain())
  await request.answer({
    ok: false,
    message: 'Anna Smith: a link was created, but it could not be shown.',
    retryable: true,
  })

  expect(screen.getByRole('alert').textContent).toContain('could not be shown')
  expect(screen.getByRole('button', { name: en.ui.tryAgain })).toBeTruthy()
  expect(sendAgain().textContent).toBe(en.mailedLink.sendAgain)
  expect(close()).toBeTruthy()
  expect(statusTexts()).toEqual([])
})

test('[web-admin-teachers/R8-S4] A press the owner did not run ends with Send again enabled and no message', async () => {
  const onSendAgain = vi.fn(() => Promise.resolve(undefined))
  render(
    <MailedLinkNotice
      email={EMAIL}
      onClose={() => undefined}
      onSendAgain={onSendAgain}
    />,
  )

  await act(async () => {
    fireEvent.click(sendAgain())
  })

  expect(onSendAgain).toHaveBeenCalledTimes(1)
  expect(sendAgain().textContent).toBe(en.mailedLink.sendAgain)
  expect((sendAgain() as HTMLButtonElement).disabled).toBe(false)
  expect(screen.queryByText(en.mailedLink.sentAgain)).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('[web-admin-teachers/R8-S4] Send again is disabled while the owner has another request running', () => {
  const onSendAgain = vi.fn(() => Promise.resolve({ ok: true } as const))
  render(
    <MailedLinkNotice
      email={EMAIL}
      onClose={() => undefined}
      onSendAgain={onSendAgain}
      sendDisabled
    />,
  )

  expect((sendAgain() as HTMLButtonElement).disabled).toBe(true)
  expect(sendAgain().textContent).toBe(en.mailedLink.sendAgain)
  fireEvent.click(sendAgain())
  expect(onSendAgain).not.toHaveBeenCalled()
})

test('[web-admin-teachers/R8-S4] An owner that rejects ends like a press that came to nothing', async () => {
  const onSendAgain = vi.fn(() => Promise.reject(new Error('owner broke')))
  render(
    <MailedLinkNotice
      email={EMAIL}
      onClose={() => undefined}
      onSendAgain={onSendAgain}
    />,
  )

  await act(async () => {
    fireEvent.click(sendAgain())
  })

  expect(onSendAgain).toHaveBeenCalledTimes(1)
  expect(sendAgain().textContent).toBe(en.mailedLink.sendAgain)
  expect((sendAgain() as HTMLButtonElement).disabled).toBe(false)
  expect(screen.queryByRole('alert')).toBeNull()
})
