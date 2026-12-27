import { expect, type Locator } from '@playwright/test'

// The long matches of web-item-matching R8-S3: 500 characters of words, and one word of 500
// letters with no space. Used on the teacher's pages and on the student page.
export function longMatches(lang: 'en' | 'ru') {
  const [words, letter] =
    lang === 'ru'
      ? ['очень длинное соответствие без конца ', 'ж']
      : ['a very long match that goes on and on ', 'w']
  return {
    sentence: `${words.repeat(20).slice(0, 499)}.`,
    word: letter.repeat(500),
  }
}

// A paired long item shows its whole text on as many lines as it needs, with no clamp and no
// ellipsis, and its pair number beside the first line.
export async function expectWholeBesideNumber(
  item: Locator,
  text: string,
  number: number,
) {
  const shown = await item.evaluate((el) => {
    const badge = el.querySelector(':scope > span[aria-hidden="true"]')!
    const label = el.querySelector(':scope > span:not([aria-hidden])')!
    const inner = label.firstElementChild!
    const range = document.createRange()
    range.selectNodeContents(inner)
    const lines = [...range.getClientRects()]
    const own = el.getBoundingClientRect()
    const chip = badge.getBoundingClientRect()
    const styles = [el, label, inner].map((node) => getComputedStyle(node))
    return {
      text: label.textContent,
      number: badge.textContent,
      lines: new Set(lines.map((line) => Math.round(line.top))).size,
      outside: lines.filter(
        (line) =>
          line.left < own.left - 0.5 ||
          line.right > own.right + 0.5 ||
          line.top < own.top - 0.5 ||
          line.bottom > own.bottom + 0.5,
      ).length,
      cut: el.scrollHeight - el.clientHeight,
      clamps: styles.map((style) => style.webkitLineClamp),
      overflows: styles.map((style) => style.textOverflow),
      chipWidth: chip.width,
      // from the middle of the number to the middle of the first line
      fromFirstLine: Math.abs(
        chip.top + chip.height / 2 - (lines[0].top + lines[0].height / 2),
      ),
      lineHeight: parseFloat(styles[1].lineHeight),
      beforeText: lines[0].left - chip.right,
    }
  })
  expect(shown.text).toBe(text)
  expect(shown.number).toBe(String(number))
  expect(shown.lines).toBeGreaterThan(1)
  expect(shown.outside).toBe(0)
  expect(shown.cut).toBeLessThanOrEqual(1)
  for (const clamp of shown.clamps) expect(['none', '']).toContain(clamp)
  expect(shown.overflows).toEqual(['clip', 'clip', 'clip'])
  expect(shown.chipWidth).toBeGreaterThan(0)
  expect(shown.fromFirstLine).toBeLessThan(shown.lineHeight / 2)
  expect(shown.beforeText).toBeGreaterThanOrEqual(0)
}

// The two lists of a View: side by side, or the matches under the items.
export async function expectListsPlaced(
  items: Locator,
  matches: Locator,
  sideBySide: boolean,
) {
  const first = (await items.boundingBox())!
  const second = (await matches.boundingBox())!
  if (sideBySide) {
    expect(second.x).toBeGreaterThanOrEqual(first.x + first.width)
    expect(Math.abs(second.y - first.y)).toBeLessThanOrEqual(1)
  } else {
    expect(second.y).toBeGreaterThanOrEqual(first.y + first.height - 0.5)
    expect(Math.abs(second.x - first.x)).toBeLessThanOrEqual(1)
  }
}
