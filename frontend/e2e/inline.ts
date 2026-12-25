import { expect, type Locator } from '@playwright/test'

// Geometry of the controls that stand inside a line of text (the gaps and the numeric input).
// Fonts differ by browser and system, so every expectation is read from the page itself.

// A length token as the element computes it (`ch` needs the element's own font), in px.
export function tokenPx(control: Locator, token: string) {
  return control.evaluate((el, name) => {
    const style = getComputedStyle(el)
    const probe = document.createElement('div')
    probe.style.cssText = `position:absolute;visibility:hidden;width:var(${name});font-family:${style.fontFamily};font-size:${style.fontSize}`
    el.parentElement!.append(probe)
    const width = probe.getBoundingClientRect().width
    probe.remove()
    return width
  }, token)
}

// The typed text of an input against the room the input has for it.
export function textRoom(input: Locator) {
  return input.evaluate((el) => {
    const field = el as HTMLInputElement
    const style = getComputedStyle(field)
    const probe = document.createElement('span')
    probe.style.cssText = `position:absolute;visibility:hidden;white-space:pre;font-family:${style.fontFamily};font-size:${style.fontSize};font-weight:${style.fontWeight};font-variant-numeric:${style.fontVariantNumeric};letter-spacing:${style.letterSpacing}`
    probe.textContent = field.value
    document.body.append(probe)
    const text = probe.getBoundingClientRect().width
    probe.remove()
    const box = field.getBoundingClientRect()
    return {
      text,
      room:
        box.width -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight) -
        parseFloat(style.borderLeftWidth) -
        parseFloat(style.borderRightWidth),
      width: box.width,
      height: box.height,
      left: box.left,
      scrollLeft: field.scrollLeft,
    }
  })
}

// The whole typed text shows. WebKit reports a `scrollLeft` of up to 2 px on a grown input.
export async function expectWhole(input: Locator) {
  const read = await textRoom(input)
  expect(read.text).toBeLessThanOrEqual(read.room + 1)
  expect(read.scrollLeft).toBeLessThanOrEqual(2)
  return read
}

// How far the baseline of a control's text is from that of the words on its line: the words
// through a zero-size inline box after the control, the control's own from its box and the
// ascent and descent of its font (the text is centred in it).
export function baselineOffset(control: Locator) {
  return control.evaluate((el) => {
    const outer = el.parentElement!.tagName === 'P' ? el : el.parentElement!
    const mark = document.createElement('span')
    mark.style.cssText = 'display:inline-block;width:0;height:0'
    outer.after(mark)
    const words = mark.getBoundingClientRect().bottom
    mark.remove()
    const style = getComputedStyle(el)
    const context = document.createElement('canvas').getContext('2d')!
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    const font = context.measureText('x')
    const top = parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop)
    const bottom =
      parseFloat(style.borderBottomWidth) + parseFloat(style.paddingBottom)
    const box = el.getBoundingClientRect()
    const own =
      box.top +
      top +
      (box.height -
        top -
        bottom -
        font.fontBoundingBoxAscent -
        font.fontBoundingBoxDescent) /
        2 +
      font.fontBoundingBoxAscent
    return Math.abs(own - words)
  })
}

// Every step down from one line of controls to the next is the control height plus a margin
// above and below, so the boxes of two lines never touch.
export async function expectLinesApart(controls: Locator) {
  const tops = await controls.evaluateAll((all) =>
    all.map((el) => el.getBoundingClientRect().top),
  )
  const lines = tops.filter((top, at) => at === 0 || top - tops[at - 1] > 1)
  expect(lines.length).toBeGreaterThan(1)
  const first = controls.first()
  const step =
    (await tokenPx(first, '--control-height')) +
    2 * (await tokenPx(first, '--space-adjacent'))
  for (const [at, top] of lines.entries()) {
    if (at === 0) continue
    expect(Math.abs(top - lines[at - 1] - step)).toBeLessThanOrEqual(1)
  }
}
