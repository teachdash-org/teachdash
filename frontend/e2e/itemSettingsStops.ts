import type { Locator } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }

// The controls of the form of the hint and the number of attempts (web-content-items R25),
// in Tab order. It stands after the item's footer, so every Tab walk from the footer to "How
// students see it" passes them.
export function settingsStops(
  pane: Locator,
  { autoChecked, lang = 'en' }: { autoChecked: boolean; lang?: 'en' | 'ru' },
) {
  const copy = (lang === 'ru' ? ru : en).items.answering
  const limit = pane.getByRole('combobox', {
    name: copy.attempts,
    exact: true,
  })
  const hint = pane.getByRole('textbox', { name: copy.hint, exact: true })
  const save = pane.getByRole('button', {
    name: autoChecked ? copy.save : copy.saveHint,
    exact: true,
  })
  return autoChecked ? [limit, hint, save] : [hint, save]
}
