import { afterEach, describe, expect, it } from 'vitest'
import { renderContentHtml } from './contentMarkdown'
import { readSelection, translationWords } from './translateText'

afterEach(() => {
  document.body.innerHTML = ''
})

/** A fragment of a page; `data-translate` marks are written in it. */
function page(html: string): HTMLElement {
  document.body.innerHTML = html
  return document.body
}

/** A marked `Content` root with the HTML the renderer makes of the Markdown. */
function theory(markdown: string): HTMLElement {
  const html = renderContentHtml(
    {
      uiLang: 'en',
      opensInNewTab: '(opens in a new tab)',
      scrollTable: 'Table',
      scrollCode: 'Code',
      scrollFormula: 'Formula',
    },
    markdown,
    3,
  )
  return page(`<div data-translate>${html}</div>`)
}

/** The text node and offset of the first `part` below `root`. */
function find(root: Node, part: string): [Text, number] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const node = walker.currentNode as Text
    const at = node.data.indexOf(part)
    if (at >= 0) return [node, at]
  }
  throw new Error(`no text "${part}"`)
}

/** The range from the start of `from` to the end of `to`. */
function between(root: Node, from: string, to = from): Range {
  const range = document.createRange()
  const [startNode, start] = find(root, from)
  const [endNode, end] = find(root, to)
  range.setStart(startNode, start)
  range.setEnd(endNode, end + to.length)
  return range
}

const read = (root: Node, from: string, to = from) =>
  readSelection(between(root, from, to))

describe('the word rule', () => {
  it('[web-translate/R1-S10] splits words as the backend does', () => {
    const cases: [string, string[]][] = [
      [
        "Don't tell my mother-in-law: it’s 'our' café.",
        ["don't", 'tell', 'my', 'mother-in-law', 'it’s', 'our', 'café'],
      ],
      ['CAFE\u0301', ['café']],
      ['Молоко\u0301 в стакане.', ['молоко\u0301', 'в', 'стакане']],
      [
        'exam\u00ADple exam\u2060ple zero\u200Bwidth',
        ['example', 'example', 'zerowidth'],
      ],
      ['e\u00AD\u0301', ['é']],
      [
        'gar\u034Fden wal\uFE0Fnut li\u180Bly ro\u{E0100}se',
        ['garden', 'walnut', 'lily', 'rose'],
      ],
      ["rock-'n'-roll dogs' 'tis", ['rock', 'n', 'roll', 'dogs', 'tis']],
      [
        'COVID-19 3-year year-3 a1-b',
        ['covid', '19', '3', 'year', 'year', '3', 'a1', 'b'],
      ],
      [
        'well\u2010known e\u2013mail can\u2018t o\u02BCclock',
        ['well', 'known', 'e', 'mail', 'can', 't', 'oʼclock'],
      ],
      [
        'snake_case e.g. 3.14 1,000 $5 C++',
        ['snake', 'case', 'e', 'g', '3', '14', '1', '000', '5', 'c'],
      ],
      ['x² ½ 20°C №5', ['x', '20', 'c', '5']],
      ['I ❤️ it 1\uFE0F\u20E3 ok', ['i', 'it', '1\u20E3', 'ok']],
      ['a\u00A0b\u2028c\u0085d — e', ['a', 'b', 'c', 'd', 'e']],
      ['\u2764\uFE0F ?! \u034F\u180B', []],
    ]
    for (const [value, words] of cases) {
      expect(translationWords(value), value).toEqual(words)
    }
  })

  it('[web-translate/R1-S10] completes a selection to whole words', () => {
    const english = theory("Don't tell my mother-in-law.")
    expect(read(english, 'on')?.selection).toBe("Don't")
    expect(read(english, 'law')?.selection).toBe('mother-in-law')

    const russian = theory('Молоко\u0301 в стакане.')
    expect(read(russian, 'око')?.selection).toBe('Молоко\u0301')
  })

  it('[web-translate/R1-S10] completes across the characters the rule deletes', () => {
    const root = page(
      '<p data-translate>an exam\u00ADple of mother\u00AD-in-law and 1\uFE0F-a pro\uFEFFof</p>',
    )
    expect(read(root, 'ple')?.selection).toBe('exam\u00ADple')
    expect(read(root, 'law')?.selection).toBe('mother\u00AD-in-law')
    // U+FEFF is deleted by the rule, so it is not turned into a space.
    expect(read(root, 'of', 'of')?.selection).toBe('of')
    expect(read(root, 'pro')?.selection).toBe('pro\uFEFFof')
    // A digit before a hyphen joins nothing, whatever invisible mark follows it.
    const tail = document.createRange()
    const [node, at] = find(root, '-a')
    tail.setStart(node, at + 1)
    tail.setEnd(node, at + 2)
    expect(readSelection(tail)?.selection).toBe('a')
  })

  it('[web-translate/R1-S10] offers nothing for a selection without a word', () => {
    const root = page('<p data-translate>one, two — three ❤️</p>')
    expect(read(root, ', ')).toBeNull()
    expect(read(root, ' — ')).toBeNull()
    expect(read(root, '❤️')).toBeNull()
  })
})

describe('the text of a block', () => {
  it('[web-translate/R1-S11] takes the nearest block as the context', () => {
    const root = theory(
      [
        '# Fruit heading',
        'First paragraph here.',
        'Second paragraph here.',
        '- apple item\n- pear item\n    - nested entry',
        '| left cell | right cell |\n| --- | --- |\n| lower one | lower two |',
      ].join('\n\n'),
    )
    const context = (word: string) => read(root, word)?.context
    expect(context('Fruit')).toBe('Fruit heading')
    expect(context('Second')).toBe('Second paragraph here.')
    expect(context('apple')).toBe('apple item')
    expect(context('pear')).toBe('pear item')
    expect(context('nested')).toBe('nested entry')
    expect(context('right')).toBe('right cell')
    expect(context('two')).toBe('lower two')
  })

  it('[web-translate/R1-S11] takes the marked element where it has no block', () => {
    const root = page(
      '<p>Gap <span data-translate>I like </span><input /><span data-translate>apples every day.</span></p>',
    )
    const found = read(root, 'apples')
    expect(found?.context).toBe('apples every day.')
    expect(found?.mark).toBe(root.querySelectorAll('[data-translate]')[1])
  })

  it('[web-translate/R1-S12] leaves added text and formulas out and reads a line break as a space', () => {
    const root = theory(
      'Read the [guide](https://example.com) about $x^2$ today,  \nthen rest.',
    )
    expect(root.querySelector('br')).not.toBeNull()
    const found = read(root, 'guide', 'then')
    expect(found?.selection).toBe('guide about today, then')
    expect(found?.context).toBe('Read the guide about today, then rest.')
    expect(read(root, 'x^2')).toBeNull()
  })

  it('[web-translate/R1-S12] reads a control as a space', () => {
    const root = page(
      '<p data-translate>pick<button>chip</button>one<br>more</p>',
    )
    expect(read(root, 'pick', 'more')?.selection).toBe('pick one more')
    expect(read(root, 'chip')).toBeNull()
  })

  it('[web-translate/R1-S13] reads a triple click as one block', () => {
    const root = theory('Green apples are sweet.\n\nPears too.')
    const [first, second] = root.querySelectorAll('p')
    for (const end of [second, second.firstChild!]) {
      const range = document.createRange()
      range.setStart(first.firstChild!, 0)
      range.setEnd(end, 0)
      const found = readSelection(range)
      expect(found?.selection).toBe('Green apples are sweet.')
      expect(found?.context).toBe('Green apples are sweet.')
      expect(found?.range.endContainer).toBe(first.firstChild)
    }
  })

  it('[web-translate/R1-S14] offers nothing over two blocks, two marks or unmarked text', () => {
    const root = page(
      '<div data-translate><p>alpha beta</p><p>gamma delta</p></div>' +
        '<p data-translate>epsilon</p><label>True</label>' +
        '<p data-translate>zeta</p>',
    )
    expect(read(root, 'beta', 'gamma')).toBeNull()
    expect(read(root, 'delta', 'epsilon')).toBeNull()
    expect(read(root, 'epsilon', 'True')).toBeNull()
    expect(read(root, 'True', 'zeta')).toBeNull()
    expect(read(root, 'True')).toBeNull()
  })
})

/** `count` different words of two letters: the word limit binds before the units. */
const shortWords = (count: number) =>
  Array.from(
    { length: count },
    (_, i) =>
      String.fromCharCode(97 + Math.floor(i / 26)) +
      String.fromCharCode(97 + (i % 26)),
  )

/** Words of 20 letters: the unit limit binds before the words. */
const longWords = (count: number) =>
  shortWords(count).map((word) => word + 'x'.repeat(18))

describe('the own UI beside the text', () => {
  it('[web-translate/R1-S13] reads a triple click over the shown hint as one block', () => {
    const root = page(
      '<p data-translate>one two three</p>' +
        '<span data-translate-ui>Select 10 words or fewer.</span>' +
        '<p data-translate>next</p>',
    )
    const [first, second] = root.querySelectorAll('p')
    const range = document.createRange()
    range.setStart(first.firstChild!, 0)
    range.setEnd(second.firstChild!, 0)
    expect(readSelection(range)?.selection).toBe('one two three')
  })
})

describe('the context window', () => {
  it('[web-translate/R1-S15] cuts a long block to the longest run of whole words', () => {
    for (const words of [shortWords(300), longWords(60)]) {
      const root = page(`<p data-translate>${words.join(' ')}</p>`)
      for (const at of [0, Math.floor(words.length / 2), words.length - 1]) {
        const found = read(root, words[at])!
        const sent = found.context.split(' ')
        const first = words.indexOf(sent[0])
        const end = first + sent.length
        expect(sent).toEqual(words.slice(first, end))
        expect(first).toBeLessThanOrEqual(at)
        expect(end).toBeGreaterThan(at)
        const fits = (run: string[]) =>
          run.length <= 120 && run.join(' ').length <= 600
        expect(fits(sent)).toBe(true)
        if (first > 0)
          expect(fits(words.slice(first - 1, end)), 'before').toBe(false)
        if (end < words.length)
          expect(fits(words.slice(first, end + 1)), 'after').toBe(false)
        // a word in the middle has text on both sides
        if (at === Math.floor(words.length / 2)) {
          expect(first).toBeLessThan(at)
          expect(end).toBeGreaterThan(at + 1)
        }
      }
    }
  })

  it('[web-translate/R1-S15] sends a block within both limits whole', () => {
    const text = `(${shortWords(120).join(' ')}).`
    expect(read(page(`<p data-translate>${text}</p>`), 'aa')?.context).toBe(
      text,
    )
  })
})

describe('the limits of a selection', () => {
  it('[web-translate/R1-S16] counts words and UTF-16 units of the selection', () => {
    const words = shortWords(11)
    const root = page(
      `<p data-translate>${words.join(' ')}</p>` +
        `<p data-translate>${'h'.repeat(100)}</p>` +
        `<p data-translate>${'k'.repeat(101)}</p>`,
    )
    expect(read(root, words.slice(0, 10).join(' '))?.limit).toBeNull()
    expect(read(root, words.join(' '))?.limit).toBe('tooManyWords')
    expect(read(root, 'hhh')?.limit).toBeNull()
    expect(read(root, 'kkk')?.limit).toBe('tooLong')
  })
})
