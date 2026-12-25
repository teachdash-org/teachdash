import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { App } from '../../../src/App'
import '../../../src/i18n'
import { CATALOGUE } from '../../../src/items/catalogue'
import {
  ItemTypesContext,
  type AnyItemTypeEntry,
} from '../../../src/items/registry'
import { icons } from '../../../src/ui/icons'
import '../../../src/styles/tokens.css'
import '../../../src/styles/base.css'
import './sheet.css'

// The test registry of web-content-items R13 (design.md decision 8): an entry for each of the
// 20 types of the catalogue, with the catalogue's own names, description and icon and a stub
// editor. It is not the application's registry; this folder is test-only and deletable as one
// unit (mountTypeCatalogue.ts serves it). The marker below is searched for in `frontend/dist`
// after the build (R13-S4): it must never be found there.
export const FIXTURE_MARKER = 'teachdash-fixture-type-catalogue-registry'

function StubEditor() {
  return <div data-fixture={FIXTURE_MARKER} />
}

const registry: readonly AnyItemTypeEntry[] = CATALOGUE.map(
  ({ code, icon, names }) =>
    ({
      code,
      names,
      icon,
      initialPayload: () => ({}),
      outlineText: () => '',
      Editor: StubEditor,
      project: (payload: unknown) => payload,
      View: () => null,
    }) as AnyItemTypeEntry,
)

// The icon sheet (shot S1): the 20 icons in the catalogue's order, one row at 20 px in the
// muted colour of the product, then the same icons at 80 px (wrapping where the width ends).
function IconSheet() {
  const row = (className: string) => (
    <ul className={className}>
      {CATALOGUE.map(({ code, icon }) => {
        const Icon = icons[icon]
        return (
          <li key={code} title={`${code} (${icon})`}>
            <Icon />
          </li>
        )
      })}
    </ul>
  )
  return (
    <div className="sheet" data-fixture={FIXTURE_MARKER}>
      {row('small')}
      {row('big')}
    </div>
  )
}

const sheet = location.pathname.endsWith('/icons')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {sheet ? (
      <IconSheet />
    ) : (
      <BrowserRouter>
        <ItemTypesContext value={registry}>
          <App />
        </ItemTypesContext>
      </BrowserRouter>
    )}
  </StrictMode>,
)
