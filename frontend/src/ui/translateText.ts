/**
 * What can be translated in the DOM and what is sent for it (web-translate R1). Pure
 * functions: they read the nodes they are given and change nothing.
 */
import contentStyles from './Content.module.css'
import { FORMULA_ATTRIBUTE } from './contentMarkdown'
import { OWN_UI_ATTRIBUTE } from './translateContext'

/** The attribute of an element that renders exactly one stored string. */
export const MARK_ATTRIBUTE = 'data-translate'

const MAX_SELECTION_WORDS = 10
const MAX_SELECTION_UNITS = 100
const MAX_CONTEXT_WORDS = 120
const MAX_CONTEXT_UNITS = 600

// The word rule is a port of the backend's `TranslationWords`: keep the two identical.
const INVISIBLE_SET =
  '[\\p{Cf}\\u{FE00}-\\u{FE0F}\\u{E0100}-\\u{E01EF}\\u{180B}-\\u{180D}\\u{180F}\\u{034F}]'
const INVISIBLE = new RegExp(INVISIBLE_SET, 'gu')
const NOT_KEPT = /[^\p{L}\p{M}\p{Nd}\p{No}\p{P}\p{Z}\p{Sm}\p{Sc}°№\s]/gu
const WORD =
  /[\p{L}\p{M}\p{Nd}]+(?:(?<=[\p{L}\p{M}])['’-](?=\p{L})[\p{L}\p{M}\p{Nd}]+)*/gu

/** The same rule on text as the DOM holds it: the characters the rule deletes stay part
 * of a word, and are no letter or mark for a joiner. */
const RAW_CHAR = `(?:[\\p{L}\\p{M}\\p{Nd}]|${INVISIBLE_SET})`
const RAW_WORD = new RegExp(
  `${RAW_CHAR}+(?:(?<=(?!${INVISIBLE_SET})[\\p{L}\\p{M}]${INVISIBLE_SET}*)['’-](?=${INVISIBLE_SET}*\\p{L})${RAW_CHAR}+)*`,
  'gu',
)

/** The words of a value, in lower case, as the backend counts and compares them. */
export function translationWords(value: string): string[] {
  const cleaned = value
    .normalize('NFC')
    .replace(INVISIBLE, '')
    .normalize('NFC')
    .replace(NOT_KEPT, ' ')
    .normalize('NFC')
  return (cleaned.match(WORD) ?? []).map((word) => word.toLowerCase())
}

/** A value as it is sent: each run of whitespace is one space and the ends are trimmed. */
function sentText(value: string): string {
  // U+FEFF is a space to JavaScript, but a character the word rule deletes.
  return value.replace(/[^\S\uFEFF]+/g, ' ').trim()
}

type Span = { start: number; end: number }

function wordSpans(text: string): Span[] {
  return Array.from(text.matchAll(RAW_WORD))
    .filter((match) => match[0].replace(INVISIBLE, '') !== '')
    .map((match) => ({
      start: match.index,
      end: match.index + match[0].length,
    }))
}

/** Text that the reader sees but no stored string holds: it is sent as a space. */
const SKIPPED = `button, input, select, textarea, [${OWN_UI_ATTRIBUTE}], [${FORMULA_ATTRIBUTE}], .${contentStyles.visuallyHidden}`

/** The blocks of rendered Markdown; one of them is the context of a word in it. */
const BLOCKS = 'p, h1, h2, h3, h4, h5, h6, li, td, th, pre'

function blockOf(node: Text, mark: Element): Element {
  let element = node.parentElement!
  while (element !== mark && !element.matches(BLOCKS)) {
    element = element.parentElement!
  }
  return element
}

/** The text of a block and where each of its text nodes starts in it. */
function blockText(block: Element) {
  let text = ''
  const offsets = new Map<Node, number>()
  const walk = (parent: Element) => {
    for (const child of parent.childNodes) {
      if (child instanceof Text) {
        offsets.set(child, text.length)
        text += child.data
      } else if (child instanceof Element) {
        // A nested list or block is a context of its own.
        if (child.matches(`${SKIPPED}, ${BLOCKS}, ul, ol, br`)) text += ' '
        else walk(child)
      }
    }
  }
  walk(block)
  return { text, offsets }
}

type Covered = { node: Text; start: number; end: number }

/** The parts of text nodes that the range really holds; a boundary at the very start or
 * end of a node, as a triple click leaves it, holds nothing of it. */
function coveredText(range: Range): Covered[] {
  const root = range.commonAncestorContainer
  const nodes: Text[] = []
  if (root instanceof Text) {
    nodes.push(root)
  } else {
    const walker = root.ownerDocument!.createTreeWalker(
      root,
      NodeFilter.SHOW_TEXT,
    )
    while (walker.nextNode()) nodes.push(walker.currentNode as Text)
  }
  return nodes
    .filter((node) => range.intersectsNode(node))
    .map((node) => ({
      node,
      start: node === range.startContainer ? range.startOffset : 0,
      end: node === range.endContainer ? range.endOffset : node.length,
    }))
    .filter(
      ({ node, start, end }) =>
        node.data.slice(start, end).trim() !== '' &&
        !node.parentElement?.closest(SKIPPED),
    )
}

/** The block if it is within both limits, and otherwise the longest run of its whole
 * words around the characters `from` to `to`, grown on both sides in turn. */
function contextWindow(
  text: string,
  words: Span[],
  from: number,
  to: number,
): string {
  const whole = sentText(text)
  if (words.length <= MAX_CONTEXT_WORDS && whole.length <= MAX_CONTEXT_UNITS) {
    return whole
  }
  let first = words.findIndex((word) => word.end > from)
  let last = words.filter((word) => word.start < to).length - 1
  const slice = (a: number, b: number) =>
    sentText(
      text.slice(Math.min(from, words[a].start), Math.max(to, words[b].end)),
    )
  const fits = (a: number, b: number) =>
    a >= 0 &&
    b < words.length &&
    b - a < MAX_CONTEXT_WORDS &&
    slice(a, b).length <= MAX_CONTEXT_UNITS
  for (let grown = true; grown;) {
    grown = false
    if (fits(first - 1, last)) {
      first--
      grown = true
    }
    if (fits(first, last + 1)) {
      last++
      grown = true
    }
  }
  return slice(first, last)
}

/** Why a selection cannot be sent; each value is also the key of its hint. */
export type SelectionLimit = 'tooManyWords' | 'tooLong'

export type TranslatableSelection = {
  /** The marked element that holds the whole selection. */
  mark: Element
  /** The covered text, before the completion to words; for the position on screen. */
  range: Range
  /** The selected words, completed to whole words, as they are sent. */
  selection: string
  context: string
  limit: SelectionLimit | null
}

/**
 * What a selection offers to translate, or `null`: nothing covered, text outside one
 * marked element or one block of it, or no word in it.
 */
export function readSelection(range: Range): TranslatableSelection | null {
  const covered = coveredText(range)
  let mark: Element | null = null
  let block: Element | null = null
  for (const { node } of covered) {
    const nodeMark: Element | null = node.parentElement!.closest(
      `[${MARK_ATTRIBUTE}]`,
    )
    if (!nodeMark) return null
    const nodeBlock = blockOf(node, nodeMark)
    if (block && (nodeMark !== mark || nodeBlock !== block)) return null
    mark = nodeMark
    block = nodeBlock
  }
  if (!mark || !block) return null

  const { text, offsets } = blockText(block)
  const head = covered[0]
  const tail = covered[covered.length - 1]
  let from = offsets.get(head.node)! + head.start
  let to = offsets.get(tail.node)! + tail.end
  const words = wordSpans(text)
  for (const word of words) {
    if (word.start < to && word.end > from) {
      from = Math.min(from, word.start)
      to = Math.max(to, word.end)
    }
  }
  const selection = sentText(text.slice(from, to))
  const count = translationWords(selection).length
  if (count === 0) return null

  const coveredRange = range.cloneRange()
  coveredRange.setStart(head.node, head.start)
  coveredRange.setEnd(tail.node, tail.end)
  return {
    mark,
    range: coveredRange,
    selection,
    context: contextWindow(text, words, from, to),
    limit:
      count > MAX_SELECTION_WORDS
        ? 'tooManyWords'
        : selection.length > MAX_SELECTION_UNITS
          ? 'tooLong'
          : null,
  }
}
