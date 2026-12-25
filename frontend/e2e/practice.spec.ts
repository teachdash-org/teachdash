import { expect, test, type Locator } from '@playwright/test'
import en from '../src/i18n/en.json' with { type: 'json' }
import ru from '../src/i18n/ru.json' with { type: 'json' }
import { expectNoSideScroll, seedStudent } from './studentSetup'

const PAIRS = [
  { sourceLanguage: 'en', translationLanguage: 'ru', total: 120, learned: 100 },
  { sourceLanguage: 'ru', translationLanguage: 'en', total: 1, learned: 0 },
]

// Nothing of the text is cut: no hidden overflow, inside the window.
async function expectWhole(text: Locator, where: string) {
  const cut = await text.evaluate((element) => {
    const style = getComputedStyle(element)
    const box = element.getBoundingClientRect()
    return {
      wider: element.scrollWidth - element.clientWidth > 1,
      taller:
        style.overflow !== 'visible' &&
        element.scrollHeight - element.clientHeight > 1,
      outside: box.left < 0 || box.right > window.innerWidth + 0.5,
      empty: box.width === 0 || box.height === 0,
    }
  })
  expect(cut, where).toEqual({
    wider: false,
    taller: false,
    outside: false,
    empty: false,
  })
}

test('[web-vocabulary/R6-S14] The start view fits a phone', async ({
  page,
  playwright,
  baseURL,
}) => {
  // given two pairs, and a choice the backend refuses
  await seedStudent(page, playwright, baseURL, [], { targetLanguage: 'ru' })
  await page.route('**/api/student/vocabulary/practice?*', (route) =>
    new URL(route.request().url()).searchParams.get('mode') === 'CHOOSE'
      ? route.fulfill({
          status: 409,
          contentType: 'application/problem+json',
          body: JSON.stringify({ status: 409, code: 'NOT_ENOUGH_ENTRIES' }),
        })
      : route.fulfill({
          json: {
            mode: 'TYPE',
            sourceLanguage: 'en',
            translationLanguage: 'ru',
            pairs: PAIRS,
            tasks: [],
          },
        }),
  )
  await page.setViewportSize({ width: 360, height: 640 })

  for (const copy of [en, ru]) {
    await page.evaluate(
      (code) => localStorage.setItem('teachdash.lang', code),
      copy === ru ? 'ru' : 'en',
    )
    await page.goto('/student/vocabulary/practice')
    const start = page.getByRole('button', {
      name: copy.vocabulary.practice.start,
    })

    // when "Start" brings the hint
    await start.click()
    const hint = page.getByText(copy.vocabulary.practice.chooseHint)
    await expect(hint).toBeVisible()

    // then nothing scrolls sideways and every text is whole
    await expectNoSideScroll(page, copy.vocabulary.practice.title)
    const texts = [
      page.getByRole('heading', {
        level: 1,
        name: copy.vocabulary.practice.title,
      }),
      page.getByText(copy.vocabulary.practice.mode, { exact: true }),
      page.getByText(copy.vocabulary.practice.choose, { exact: true }),
      page.getByText(copy.vocabulary.practice.type, { exact: true }),
      hint,
      start,
    ]
    for (const [index, text] of texts.entries()) {
      await expectWhole(text, `${copy === ru ? 'ru' : 'en'} text ${index}`)
    }
    const select = page.getByRole('combobox', {
      name: copy.vocabulary.practice.languages,
    })
    await expectWhole(select, 'select')
    // the chosen pair is drawn whole inside the select, on as many lines as it needs
    const chosen = select.locator('xpath=..').locator('[data-select-value]')
    await expect(chosen).toHaveText(
      (await select.locator('option:checked').textContent())!,
    )
    await expectWhole(chosen, 'the chosen pair')
    const outer = (await select.boundingBox())!
    const inner = (await chosen.boundingBox())!
    expect(inner.height).toBeLessThanOrEqual(outer.height + 0.5)
    expect(inner.width).toBeLessThanOrEqual(outer.width + 0.5)

    // and "Start" is reachable above the tab bar
    await start.scrollIntoViewIfNeeded()
    await expect(start).toBeInViewport({ ratio: 1 })
    const bar = (await page
      .getByRole('navigation', { name: copy.rail.label })
      .boundingBox())!
    const box = (await start.boundingBox())!
    expect(box.y + box.height).toBeLessThanOrEqual(bar.y)
  }
})
