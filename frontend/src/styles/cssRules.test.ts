import { expect, test } from 'vitest'
import { spawnSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const srcDir = join(import.meta.dirname, '..')

function filesUnder(dir: string) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
}

const read = (file: string) => readFileSync(file, 'utf8')
const ui = (name: string) => read(join(srcDir, 'ui', `${name}.module.css`))
const squash = (text: string) =>
  text.replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim()

// The declarations of the rule `selector { ... }` (not inside a media block), squashed.
function rule(css: string, selector: string) {
  const escaped = selector.replace(/[.]/g, '\\.')
  const match = new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`).exec(css)
  expect(match, `rule ${selector}`).not.toBeNull()
  return squash(match![1])
}

const nonTestSources = filesUnder(srcDir).filter(
  (file) => /\.(css|tsx?)$/.test(file) && !/\.test\.tsx?$/.test(file),
)
const cssFiles = filesUnder(srcDir).filter((file) => file.endsWith('.css'))

test('[web-client/R24-S3] Headings use the type tokens', () => {
  // given the CSS of Title, Section and Dialog
  const title = ui('Title')

  // when the heading rules are read
  // then Title uses the title size, tight line height and strong weight, with no size step
  const titleRule = rule(title, '.title')
  expect(titleRule).toContain('font-size: var(--text-title);')
  expect(titleRule).toContain('line-height: var(--line-height-tight);')
  expect(titleRule).toContain('font-weight: var(--weight-strong);')
  expect(title).not.toContain('@media')

  // and the Section heading and the Dialog title use the large tokens
  for (const [file, selector] of [
    ['Section', '.heading'],
    ['Dialog', '.title'],
  ]) {
    const heading = rule(ui(file), selector)
    expect(heading, file).toContain('font-size: var(--text-large);')
    expect(heading, file).toContain('line-height: var(--line-height-large);')
    expect(heading, file).toContain('font-weight: var(--weight-strong);')
  }

  // and no CSS file contains a raw font-weight number
  for (const file of cssFiles) {
    expect(read(file), file).not.toMatch(/(?<![\w-])font-weight\s*:\s*\d/)
  }
})

test('[web-client/R46-S1] The heading rules balance wrapped lines', () => {
  // given the CSS of Title and Section, when the .title and .heading rules are read
  // then each contains text-wrap: balance
  expect(rule(ui('Title'), '.title')).toContain('text-wrap: balance;')
  expect(rule(ui('Section'), '.heading')).toContain('text-wrap: balance;')
})

test('[web-client/R24-S4] Page padding follows the space roles', () => {
  // given the CSS of Page
  const page = ui('Page')

  // when its padding rules are read
  // then the padding is block by group, and from 40rem it is the page padding
  expect(rule(page, '.page')).toContain(
    'padding: var(--space-block) var(--space-group);',
  )
  const wide = /@media \(min-width: 40rem\)\s*\{\s*\.page\s*\{([^}]*)\}/.exec(
    page,
  )
  expect(squash(wide?.[1] ?? '')).toBe('padding: var(--space-page);')
})

test('[web-client/R25-S1] No removed token name is left', () => {
  // given every css, ts and tsx file under src except the test files
  // when they are searched for the removed names
  const removed =
    /--color-border|--color-action-success|--shadow-card|--space-[1-4](?![\w-])|--arrow-width/

  // then none occurs
  for (const file of nonTestSources) {
    expect(read(file), file).not.toMatch(removed)
  }
})

test('[web-client/R25-S2] Every referenced token is defined', () => {
  // given every var(--name) in the css and tsx files, and the names tokens.css defines
  const defined = new Set(
    [
      ...read(join(srcDir, 'styles', 'tokens.css')).matchAll(/(--[\w-]+)\s*:/g),
    ].map((match) => match[1]),
  )

  // when each referenced name is looked up, then it is defined
  for (const file of nonTestSources.filter((name) => !name.endsWith('.ts'))) {
    for (const match of read(file).matchAll(/var\(\s*(--[\w-]+)/g)) {
      expect(defined.has(match[1]), `${file}: ${match[1]}`).toBe(true)
    }
  }
})

test('[web-client/R25-S3] Lint fails on an undefined token', () => {
  // given a temporary folder laid out like src, with a CSS file that reads an
  // undefined token (the name is built here, so no source file holds the literal)
  const folder = mkdtempSync(join(tmpdir(), 'tokens-'))
  const name = ['-', '-', 'not-', 'defined'].join('')
  try {
    mkdirSync(join(folder, 'styles'))
    mkdirSync(join(folder, 'ui'))
    writeFileSync(join(folder, 'styles', 'tokens.css'), ':root {\n}\n')
    writeFileSync(
      join(folder, 'ui', 'x.module.css'),
      `.x {\n  color: var(${name});\n}\n`,
    )
    const script = join(
      import.meta.dirname,
      '../../scripts/check-design-tokens.mjs',
    )

    // when the script runs with that folder as its argument
    const failed = spawnSync(process.execPath, [script, folder], {
      encoding: 'utf8',
    })

    // then it exits non-zero and stderr names the file, the line and the token
    expect(failed.status).not.toBe(0)
    expect(failed.stderr).toContain(`ui/x.module.css:2`)
    expect(failed.stderr).toContain(name)

    // and with the name defined in the folder's tokens.css it exits with 0
    writeFileSync(
      join(folder, 'styles', 'tokens.css'),
      `:root {\n  ${name}: #ffffff;\n}\n`,
    )
    const passed = spawnSync(process.execPath, [script, folder], {
      encoding: 'utf8',
    })
    expect(passed.status).toBe(0)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

test('[web-client/R26-S2] Control edges and decorative edges use their own tokens', () => {
  // given the CSS of Field, Button, IssuedLink, List, Dialog and the phone bars
  const control =
    'border: var(--border-width) solid var(--color-control-border);'
  const divider = 'border: var(--border-width) solid var(--color-divider);'

  // when their border rules are read
  // then the operated edges use the control border
  expect(rule(ui('Field'), '.input')).toContain(control)
  expect(rule(ui('Button'), '.secondary')).toContain(control)
  expect(rule(ui('IssuedLink'), '.input')).toContain(control)

  // and the decorative edges use the divider while the dialog has no border
  expect(rule(ui('List'), '.item')).toContain(divider)
  expect(rule(ui('IssuedLink'), '.box')).toContain(divider)
  expect(rule(ui('Dialog'), '.dialog')).toContain('border: 0;')
  expect(ui('TitleBar')).toContain(
    'border-block-end: var(--border-width) solid var(--color-divider);',
  )
  expect(rule(ui('Rail'), '.tabBar')).toContain(
    'border-block-start: var(--border-width) solid var(--color-divider);',
  )

  // and the field error border is 2px in the danger text colour
  const invalid = rule(ui('Field'), '.invalid')
  expect(invalid).toContain('border-width: var(--border-width-strong);')
  expect(invalid).toContain('border-color: var(--color-danger-text);')
})

test('[web-client/R27-S2] There is no success variant', () => {
  // given Button.tsx and Button.module.css
  const tsx = read(join(srcDir, 'ui', 'Button.tsx'))
  const css = ui('Button')

  // when the variants are read
  // then the variant type is the six variants
  expect(tsx).toMatch(
    /variant\?:\s*\|?\s*'primary'\s*\|\s*'secondary'\s*\|\s*'quiet'\s*\|\s*'dangerText'\s*\|\s*'muted'\s*\|\s*'danger'\n/,
  )

  // and the CSS has no success rule and no success token
  expect(css).not.toMatch(/\.success/)
  expect(css).not.toContain('--color-action-success')
})

test('[web-client/R27-S3] The danger rule fills with the danger action colour', () => {
  // given Button.module.css
  // when the .danger rule is read
  const danger = rule(ui('Button'), '.danger')

  // then it fills and edges with the danger action and sets the on-accent text
  expect(danger).toContain('background: var(--color-danger-action);')
  expect(danger).toContain(
    'border: var(--border-width) solid var(--color-danger-action);',
  )
  expect(danger).toContain('color: var(--color-on-accent);')
})

test('[web-client/R28-S1] No card has a shadow', () => {
  // given the CSS files under src/ui
  const files = cssFiles.filter((file) =>
    file.includes(`${join(srcDir, 'ui')}/`),
  )

  // when their box-shadow declarations are read
  // then each one is the overlay shadow
  for (const file of files) {
    for (const match of read(file).matchAll(/box-shadow\s*:\s*([^;]+);/g)) {
      expect(squash(match[1]), file).toBe('var(--shadow-overlay)')
    }
  }

  // and the card-like rules have none
  for (const [name, selector] of [
    ['List', '.item'],
    ['StatusMessage', '.status'],
    ['IssuedLink', '.box'],
  ]) {
    expect(rule(ui(name), selector), name).not.toContain('box-shadow')
  }
  expect(ui('TitleBar')).not.toContain('box-shadow')
  expect(rule(ui('Rail'), '.tabBar')).not.toContain('box-shadow')
})

test('[web-client/R28-S2] The select chevron rules', () => {
  // given Field.module.css
  const css = ui('Field')

  // when the arrow and select rules are read
  const arrow = rule(css, '.arrow')
  const select = rule(css, '.select')

  // then the arrow is inert, muted and inset by the border and the group space
  expect(arrow).toContain('pointer-events: none;')
  expect(arrow).toContain('color: var(--color-text-muted);')
  expect(arrow).toContain(
    'right: calc(var(--border-width) + var(--space-group));',
  )

  // and the select drops the native look and clears the chevron
  expect(select).toContain('appearance: none;')
  expect(select).toContain(
    'padding-right: calc(var(--space-group) + var(--icon-size) + var(--space-inline));',
  )

  // and there is no .arrowIcon rule
  expect(css).not.toContain('.arrowIcon')
})

test('[web-client/R27-S5] The new variants have their own look', () => {
  // given Button.module.css
  const css = ui('Button')

  // when the rules of quiet, dangerText and muted are read
  const quiet = rule(css, '.quiet')
  const dangerText = rule(css, '.dangerText')
  const muted = rule(css, '.muted')

  // then quiet is transparent with text colour and a sunken hover fill
  expect(quiet).toContain('color: var(--color-text);')
  expect(quiet).toContain('background: transparent;')
  expect(squash(css)).toMatch(
    /\.quiet:hover:not\(:disabled\):not\(\[aria-disabled='true'\]\) \{ background: var\(--color-surface-sunken\); \}/,
  )

  // and dangerText is danger text with a danger background hover
  expect(dangerText).toContain('color: var(--color-danger-text);')
  expect(squash(css)).toMatch(
    /\.dangerText:hover:not\(:disabled\):not\(\[aria-disabled='true'\]\) \{ background: var\(--color-danger-background\); \}/,
  )

  // and muted is muted text that goes to the text colour on hover
  expect(muted).toContain('color: var(--color-text-muted);')
  expect(squash(css)).toMatch(
    /\.muted:hover:not\(:disabled\):not\(\[aria-disabled='true'\]\) \{ color: var\(--color-text\); \}/,
  )

  // and the three have the neutral background as their active fill
  for (const name of ['quiet', 'dangerText', 'muted']) {
    expect(squash(css)).toMatch(
      new RegExp(
        `\\.${name}:active:not\\(:disabled\\)[^{]*\\{ background: var\\(--color-neutral-background\\); \\}`,
      ),
    )
  }
})

test('[web-client/R27-S6] The secondary button has text colour', () => {
  // given Button.module.css
  const css = ui('Button')

  // when the .secondary rule is read
  const secondary = rule(css, '.secondary')

  // then its text, fill and border are the specified tokens
  expect(secondary).toContain('color: var(--color-text);')
  expect(secondary).toContain('background: var(--color-surface);')
  expect(secondary).toContain(
    'border: var(--border-width) solid var(--color-control-border);',
  )

  // and no variant other than primary uses the accent as a text colour
  for (const name of ['secondary', 'quiet', 'dangerText', 'muted', 'danger']) {
    expect(rule(css, `.${name}`)).not.toMatch(
      /(^|[ ;])color: var\(--color-accent\)/,
    )
  }
})

test('[web-client/R27-S7] Every button state is a token', () => {
  // given Button.module.css
  const css = squash(ui('Button'))
  const base = rule(ui('Button'), '.button')

  // when the base rule is read, then it is made of the specified tokens
  expect(base).toContain('min-height: var(--control-height);')
  expect(base).toContain('padding: 0 var(--space-group);')
  expect(base).toContain('font-weight: var(--weight-strong);')
  expect(base).toContain('line-height: var(--line-height-tight);')

  // and the transitions list the four properties with the fast duration only
  expect(base).toContain(
    'transition: background-color var(--duration-fast), border-color var(--duration-fast), color var(--duration-fast), opacity var(--duration-fast);',
  )

  // and hover is inside the hover media query, on enabled buttons only
  const media = /@media \(hover: hover\) \{(.*?)\} \.primary:active/.exec(css)
  expect(media).not.toBeNull()
  const hover = media![1]
  expect(hover).toMatch(
    /\.primary:hover:not\(:disabled\):not\(\[aria-disabled='true'\]\) \{ background: var\(--color-accent-hover\); border-color: var\(--color-accent-hover\); \}/,
  )
  expect(hover).toMatch(
    /\.secondary:hover:not\(:disabled\):not\(\[aria-disabled='true'\]\), \.quiet:hover:not\(:disabled\):not\(\[aria-disabled='true'\]\) \{ background: var\(--color-surface-sunken\); \}/,
  )
  expect(hover).toMatch(
    /\.danger:hover:not\(:disabled\):not\(\[aria-disabled='true'\]\) \{ background: var\(--color-danger-action-hover\); border-color: var\(--color-danger-action-hover\); \}/,
  )
  expect(
    css.replace(/@media \(hover: hover\) \{.*?\} \.primary:active/, ''),
  ).not.toContain(':hover')

  // and active is a token step, with none for the danger fill
  expect(css).toMatch(
    /\.primary:active:not\(:disabled\):not\(\[aria-disabled='true'\]\) \{ background: var\(--color-accent-active\); border-color: var\(--color-accent-active\); \}/,
  )
  expect(css).toMatch(
    /\.secondary:active:not\(:disabled\):not\(\[aria-disabled='true'\]\), \.quiet:active:not\(:disabled\):not\(\[aria-disabled='true'\]\), \.dangerText:active:not\(:disabled\):not\(\[aria-disabled='true'\]\), \.muted:active:not\(:disabled\):not\(\[aria-disabled='true'\]\) \{ background: var\(--color-neutral-background\); \}/,
  )
  expect(css).not.toContain('.danger:active')

  // and disabled dims and shows not-allowed
  expect(rule(ui('Button'), '.button:disabled')).toContain(
    'opacity: var(--opacity-disabled); cursor: not-allowed;',
  )
})

test('[web-client/R27-S8] The icon-led rule insets the start padding', () => {
  // given Button.module.css
  const css = ui('Button')

  // when the icon-led rule is read
  const withIcon = rule(css, '.withIcon')

  // then it uses a logical property and the inset token, and no :has
  expect(withIcon).toBe(
    'padding-inline-start: calc(var(--space-group) - var(--button-icon-inset));',
  )
  expect(css).not.toContain(':has')

  // and the gap stays the inline space
  expect(rule(css, '.button')).toContain('gap: var(--space-inline);')
})

test('[web-client/R27-S9] The full-width variant is for the lone submit on phones', () => {
  // given Button.module.css and the TSX files
  const css = squash(ui('Button'))

  // when the full-width rule is read, then it is inside the phone media query
  expect(css).toMatch(
    /@media \(max-width: 63\.999rem\) \{ \.fullWidth \{ width: 100%; \} \}/,
  )

  // and only the submit buttons of the login, set-password, join and forgot-password pages
  // use it
  const users = nonTestSources
    .filter((file) => file.endsWith('.tsx'))
    .filter((file) => /<Button[^>]*\bfullWidth\b/s.test(read(file)))
    .map((file) => file.slice(srcDir.length + 1))
    .sort()
  expect(users).toEqual([
    'pages/ForgotPasswordPage.tsx',
    'pages/JoinPage.tsx',
    'pages/LoginPage.tsx',
    'pages/SetPasswordPage.tsx',
  ])

  // and each file uses it as often as it has such buttons: the join page's submit, its
  // "Join {teacher}" button and its "Send again", one submit on each of the others (a tag
  // may span lines)
  const uses = Object.fromEntries(
    users.map((file) => [
      file,
      read(join(srcDir, file)).match(/<Button[^>]*\bfullWidth\b/g)?.length ?? 0,
    ]),
  )
  expect(uses).toEqual({
    'pages/ForgotPasswordPage.tsx': 1,
    'pages/JoinPage.tsx': 3,
    'pages/LoginPage.tsx': 1,
    'pages/SetPasswordPage.tsx': 1,
  })

  // and the ButtonRow rules are unchanged
  expect(ui('ButtonRow')).not.toContain('width')
})

test('[web-client/R30-S1] One global focus rule, never removed', () => {
  // given base.css and every css file under src
  const base = squash(read(join(srcDir, 'styles', 'base.css')))

  // when the focus rules are read, then base.css has one :focus-visible rule
  expect(base.match(/:focus-visible/g)).toHaveLength(1)
  expect(base).toContain(
    ':focus-visible { outline: var(--border-width-strong) solid var(--color-focus-ring); outline-offset: var(--focus-offset); }',
  )

  // and no css file removes an outline
  for (const file of cssFiles) {
    expect(read(file), file).not.toMatch(/outline:\s*(none|0)\b/)
  }
})

test('[web-client/R30-S4] The error rules keep the field still', () => {
  // given Field.module.css
  const css = ui('Field')

  // when the invalid and message rules are read
  const invalid = rule(css, '.invalid')
  const error = rule(css, '.error')

  // then the invalid rule pads the start by one border width less, and removes no outline
  expect(invalid).toContain(
    'padding-inline-start: calc(var(--space-group) - var(--border-width));',
  )
  expect(css).not.toMatch(/outline:\s*(none|0)\b/)

  // and the message is a flex row with the small text and the danger colour
  expect(error).toContain('display: flex;')
  expect(error).toContain('gap: var(--space-inline);')
  expect(error).toContain('font-size: var(--text-small);')
  expect(error).toContain('line-height: var(--line-height-small);')
  expect(error).toContain('color: var(--color-danger-text);')
  for (const banned of ['text-overflow', 'white-space: nowrap']) {
    expect(error).not.toContain(banned)
  }
  // overflow, overflow-x and overflow-y are banned; overflow-wrap does not clip (design D22)
  expect(error).not.toMatch(/overflow(-x|-y)?\s*:/)

  // and the icon is centred on the first line with tokens only
  expect(rule(css, '.error > svg')).toBe(
    'margin-top: calc((var(--text-small) * var(--line-height-small) - var(--icon-size-small)) / 2);',
  )
})

test('[web-client/R30-S7] Fields hover, disabled and read-only', () => {
  // given Field.module.css
  const css = squash(ui('Field'))

  // when the hover and state rules are read
  // then the hover border is inside a hover media query and skips the other states
  expect(css).toContain(
    '@media (hover: hover) { .input:hover:not(:disabled):not([readonly]):not(.invalid) { border-color: var(--color-text-muted); } }',
  )
  expect(css).not.toContain(':read-only')

  // and the field keeps its height
  expect(rule(ui('Field'), '.input')).toContain(
    'min-height: var(--control-height);',
  )

  // and a disabled field and its arrow dim and show not-allowed
  expect(rule(ui('Field'), '.input:disabled')).toBe(
    'opacity: var(--opacity-disabled); cursor: not-allowed;',
  )
  expect(css).toContain(
    '.select:disabled + .arrow, .select:disabled ~ .selectIcon { opacity: var(--opacity-disabled); cursor: not-allowed; }',
  )

  // and the read-only issued link keeps its sunken fill
  expect(rule(ui('IssuedLink'), '.input')).toContain(
    'background: var(--color-surface-sunken);',
  )
})

test('[web-client/R30-S8] The toggle has no hand-made rule', () => {
  // given Field.module.css
  // when it is read, then there is no .toggle rule
  expect(ui('Field')).not.toContain('.toggle')
})

test('[web-client/R13-S6] The icon-led select rules', () => {
  // given Field.module.css
  const css = ui('Field')

  // when the icon rules are read
  const icon = rule(css, '.selectIcon')
  const led = rule(css, '.selectWithIcon')

  // then the icon sits at the border plus the group space, muted and inert
  expect(icon).toContain(
    'left: calc(var(--border-width) + var(--space-group));',
  )
  expect(icon).toContain('color: var(--color-text-muted);')
  expect(icon).toContain('pointer-events: none;')

  // and the select pads its start by the group space, the icon and the inline space
  expect(led).toBe(
    'padding-inline-start: calc(var(--space-group) + var(--icon-size) + var(--space-inline));',
  )

  // and an invalid one keeps that minus one border width
  expect(rule(css, '.selectWithIcon.invalid')).toBe(
    'padding-inline-start: calc(var(--space-group) + var(--icon-size) + var(--space-inline) - var(--border-width));',
  )

  // and the arrow stays right after the select, so the disabled rule still matches it
  expect(squash(css)).toContain('.select:disabled + .arrow')
})

test('[web-client/R36-S2] Only the rail layout takes the full viewport height', () => {
  // given the CSS of the app frame
  const css = ui('AppFrame')

  // then the layout below 64rem has no frame rule of its own, so it stays as before
  expect(squash(css)).not.toContain('.frame')
  expect(rule(css, '.withRail')).toContain('min-height: 100vh;')
  expect(squash(css).match(/min-height/g)).toHaveLength(1)
})

test('[web-client/R43-S2] The band rules', () => {
  // given PublicFrame.module.css
  const css = ui('PublicFrame')

  // when the band rule is read
  const band = rule(css, '.band')

  // then it is the rail fill with a divider below, no shadow, a minimum height of the
  // top bar, and it wraps
  expect(band).toContain('background: var(--color-rail);')
  expect(band).toContain(
    'border-block-end: var(--border-width) solid var(--color-divider);',
  )
  expect(band).toContain('min-block-size: var(--topbar-height);')
  expect(band).toContain('flex-wrap: wrap;')
  expect(band).toContain('padding: var(--space-adjacent) var(--space-group);')
  expect(css).not.toContain('shadow')
})

test('[web-client/R43-S4] The form layout offsets the title from the band', () => {
  // given Page.module.css
  const css = ui('Page')

  // when the form rule and its wide variant are read
  const form = rule(css, '.form')

  // then the offset is --space-section below 40rem and --login-top-offset from 40rem
  expect(form).toContain('padding-block-start: var(--space-section);')
  expect(form).toContain(
    'inline-size: min(var(--form-width), 100% - 2 * var(--space-group));',
  )
  expect(squash(css)).toMatch(
    /@media \(min-width: 40rem\) \{[^@]*\.form \{ padding-block-start: var\(--login-top-offset\);/,
  )
  // and nothing centres it vertically
  expect(css).not.toMatch(/\.form[^}]*(min-block-size|min-height|100vh)/)
})

test('[web-client/R43-S6] The banner gap rule lists the form layout', () => {
  // given Page.module.css
  const css = squash(ui('Page'))

  // when the banner gap rule is read
  // then it lists the form class beside the reading and intro ones
  expect(css).toContain(
    ":is(.page, .form, .intro) > :is([role='status'], [role='alert']) { margin-bottom: var(--space-block); }",
  )
})

test('[web-client/R43-S7] The shared Text rule wraps lines prettily', () => {
  // given Text.module.css
  // when the .text rule is read, then it has text-wrap: pretty
  expect(rule(ui('Text'), '.text')).toContain('text-wrap: pretty;')
})

test('[web-client/R31-S9] An empty status region is taken out of the layout, not hidden', () => {
  // given base.css and Page.module.css
  const basic = squash(read(join(srcDir, 'styles', 'base.css')))
  const page = squash(ui('Page'))

  // when the empty-region rules are read
  // then an empty status is absolute, and a page content holding only empty ones has no margin
  expect(basic).toContain("[role='status']:empty { position: absolute; }")
  expect(page).toContain(
    ".content:not(:has(> :not([role='status']:empty))) { margin-block-end: 0; }",
  )
  // and neither rule hides the region from assistive technology
  for (const css of [basic, page]) {
    const rules = css
      .replace(/\/\*.*?\*\//g, '')
      .match(/[^{}]*role='status'\]:empty[^{]*\{[^}]*\}/g)
    expect(rules).not.toBeNull()
    for (const found of rules!) {
      expect(found).not.toMatch(/display:\s*none|visibility:\s*hidden/)
    }
  }
})

test('[web-client/R35-S7] The menu declares its hover fill only inside the hover media query', () => {
  // given Menu.module.css
  const css = squash(ui('Menu').replace(/\/\*[\s\S]*?\*\//g, ''))

  // when the hover media block is taken out
  const media = /@media \(hover: hover\) \{((?:[^{}]*\{[^{}]*\})*)\s*\}/.exec(
    css,
  )

  // then the block holds the hover fill
  expect(media).not.toBeNull()
  expect(media![1]).toContain(
    '.action:hover { background: var(--color-surface-sunken); }',
  )
  // and no hover rule outside it paints a fill
  const outside = css.replace(media![0], '')
  for (const [, selector, body] of outside.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (selector.includes(':hover')) {
      expect(body.trim(), selector).toBe('background: transparent;')
    }
  }
})

test('A text link underline sits at the underline offset token', () => {
  expect(rule(ui('TextLink'), '.link')).toContain(
    'text-underline-offset: var(--underline-offset);',
  )
})

test('[web-live-lesson/R2-S16] The live panel insets its focus ring only beside the text', () => {
  // given LiveParticipants.module.css
  const css = squash(ui('LiveParticipants').replace(/\/\*[\s\S]*?\*\//g, ''))

  // when the block of the layout's side-by-side width is taken out
  const beside =
    /@container main \(min-width: 59rem\) \{((?:[^{}]*\{[^{}]*\})*)\s*\}/.exec(
      css,
    )

  // then the inset is in it, and nowhere else: under the text the ring stays off the names
  expect(beside).not.toBeNull()
  expect(beside![1]).toContain(
    '.panel:focus-visible { outline-offset: calc(-1 * var(--border-width-strong)); }',
  )
  expect(css.replace(beside![0], '')).not.toContain('outline-offset')
})

test('[web-live-lesson/R2-S16] A mark goes under a name it would squeeze', () => {
  // given StateList.module.css, when the rules of a list that its holder scrolls are read
  // then the row wraps and the mark keeps the end side
  const css = ui('StateList')
  expect(rule(css, '.unbounded .item')).toContain('flex-wrap: wrap;')
  expect(rule(css, '.unbounded .state')).toContain('margin-inline-start: auto;')
})

test('[web-live-lesson/R2-S2] The head and the rows keep the room of what arrives later', () => {
  // given the rules of the live head and of the participants panel, when they are read
  // then the count has one line kept for it, in tabular figures
  const head = ui('LiveHead')
  expect(rule(head, '.pending')).toContain(
    'min-block-size: calc(var(--line-height) * var(--text-base));',
  )
  expect(rule(head, '.lines')).toContain('font-variant-numeric: tabular-nums;')
  // and the hidden room and the mark share a cell, so the row takes the wider of the two
  const panel = ui('LiveParticipants')
  expect(rule(panel, '.mark')).toContain('display: grid;')
  expect(squash(panel)).toContain('.mark > * { grid-area: 1 / 1; }')
  expect(rule(panel, '.room')).toContain('visibility: hidden;')
  expect(squash(panel)).toContain(
    '.room [data-room]::after { content: attr(data-room); }',
  )
})

test('[web-live-lesson/R2-S16] No row of the live panel covers its focus ring or stops short', () => {
  // given StateList.module.css, when the rule of a row its holder scrolls is read
  const row = rule(ui('StateList'), '.unbounded .item')

  // then the row is not contained, so the ring is painted over it, and it ends at the divider
  expect(row).toContain('content-visibility: visible;')
  expect(row).toContain('padding-inline-end: 0;')
})
