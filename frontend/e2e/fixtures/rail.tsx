import { useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, useLocation } from 'react-router'
import '../../src/styles/base.css'
import '../../src/styles/tokens.css'
import { Rail, type RoleItem } from '../../src/ui/Rail'
import { useIsWide } from '../../src/ui/useIsWide'
import i18n from './railI18n'

// The fixture passes five links of its own, so it does not move when a role's list does,
// with existing copy. The two bar links carry the longest current rail labels.
function link(to: string, icon: RoleItem['icon'], label: string): RoleItem {
  return { to, icon, label, current: [{ path: to, end: false }] }
}

const links = [
  link('/one', 'people', 'rail.teachers'),
  link('/two', 'people', 'rail.students'),
  link('/three', 'home', 'rail.home'),
  link('/four', 'book', 'rail.courses'),
  link('/five', 'link', 'lessons.tableLabel'),
]

const user = {
  id: '1',
  name: document.documentElement.lang === 'ru' ? 'Анна' : 'Anna',
  email: 'anna@example.com',
  role: 'STUDENT' as const,
  timeZone: 'UTC',
}

function Frame() {
  const wide = useIsWide()
  const profileButton = useRef<HTMLButtonElement>(null)
  const { pathname } = useLocation()
  return (
    <main data-path={pathname}>
      <Rail
        user={user}
        wide={wide}
        profileButton={profileButton}
        loggingOut={false}
        onLogout={() => {}}
        links={links}
      />
    </main>
  )
}

const container = document.getElementById('fixture')!
createRoot(container).render(
  <I18nextProvider i18n={i18n}>
    <MemoryRouter initialEntries={[container.dataset.path!]}>
      <Frame />
    </MemoryRouter>
  </I18nextProvider>,
)
