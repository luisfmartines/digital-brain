import { Suspense, useEffect, useRef, useState, type TouchEvent } from 'react'
import { flushSync } from 'react-dom'
import { Link, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Dumbbell } from 'lucide-react'
import AppHeader from './AppHeader'
import SideMenu from './SideMenu'
import CalendarConnectionNotice from './CalendarConnectionNotice'
import BottomNav from './BottomNav'
import { mainNavigation } from './navigation'
import { primaryPages, primaryPreviews, type PrimaryPagePath } from '../../routes/primaryPages'
import { useProfile } from '../../features/profile/useProfile'
import { useActiveWorkout } from '../../features/workouts/useActiveWorkout'
import { useEnsureWaterHabit } from '../../features/water/queries'
import { ChallengeHealthSync } from '../../features/social/challengeHealth'
import styles from './AppShell.module.css'

const PAGE_TITLES: Record<string, string> = {
  '/': 'Início',
  '/routine': 'Rotina',
  '/workouts': 'Treinos',
  '/workouts/stats': 'Estatísticas',
  '/finance': 'Finanças',
  '/calendar': 'Calendário',
  '/diet': 'Dieta',
  '/profile': 'Perfil',
}

// true = o botão escuro de treino aparece sempre (fora de /workouts).
// false = só aparece quando há um treino em andamento (atalho para retomar).
const ALWAYS_SHOW_WORKOUT_FAB = false
const SWIPE_SETTLE_MS = 240

// Esconde o atalho de treino durante a rolagem e a edição de campos.
function useHideFabs() {
  const [scrolledDown, setScrolledDown] = useState(false)
  const [typing, setTyping] = useState(false)

  useEffect(() => {
    let last = window.scrollY
    const onScroll = () => {
      const y = window.scrollY
      if (Math.abs(y - last) < 8) return
      setScrolledDown(y > last && y > 80)
      last = y
    }
    const isField = (t: EventTarget | null) => t instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)
    const onIn = (e: FocusEvent) => setTyping(isField(e.target))
    const onOut = () => setTyping(false)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('focusin', onIn)
    window.addEventListener('focusout', onOut)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('focusin', onIn)
      window.removeEventListener('focusout', onOut)
    }
  }, [])

  return { scrolledDown, typing }
}

export default function AppShell() {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const { data: profile } = useProfile()
  const { data: active } = useActiveWorkout()
  const { scrolledDown, typing } = useHideFabs()
  const [menuOpen, setMenuOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const shell = useRef<HTMLDivElement>(null)
  const swipe = useRef<{ x: number; y: number; id: number; horizontal: boolean } | null>(null)
  const [preview, setPreview] = useState<PrimaryPagePath | null>(null)
  const settling = useRef<number | null>(null)
  const hideFabs = scrolledDown || typing
  useEnsureWaterHabit() // o hábito de água já vem pronto

  const modules: string[] = profile?.enabled_modules ?? []
  const homeTab = pathname === '/' ? new URLSearchParams(search).get('tab') : null
  const isFeed = homeTab === 'feed'
  const showWorkout =
    modules.includes('workouts') && !pathname.startsWith('/workouts') && (ALWAYS_SHOW_WORKOUT_FAB || !!active)
  const fabCount = Number(pathname === '/' && !isFeed) + Number(showWorkout)

  function closeMenu() {
    shell.current?.style.removeProperty('--drawer-entry')
    setMenuOpen(false)
  }

  const tabs = mainNavigation(modules)
  const tabIndex = tabs.findIndex(({ to }) => to === pathname)
  const activeIndex = tabs.findIndex(({ to }) => pathname === to || (to !== '/' && pathname.startsWith(to + '/')))

  const nextPage = tabIndex < 0 ? undefined : tabs[tabIndex + 1]?.to

  useEffect(() => {
    if (nextPage) void primaryPages[nextPage]().catch(() => undefined)
  }, [nextPage])

  useEffect(() => () => {
    if (settling.current !== null) window.clearTimeout(settling.current)
  }, [])

  function startSwipe(event: TouchEvent<HTMLDivElement>) {
    swipe.current = null
    if (event.touches.length !== 1 || typing || settling.current !== null || (!menuOpen && document.querySelector('dialog[open], [aria-modal="true"]'))) return
    const target = event.target
    if (!(target instanceof Element) || target.closest('input, textarea, select, [contenteditable], [data-no-page-swipe]')) return
    for (let element: Element | null = target; element && element !== event.currentTarget; element = element.parentElement) {
      if (element.scrollWidth > element.clientWidth && /auto|scroll/.test(getComputedStyle(element).overflowX)) return
    }
    const touch = event.touches[0]
    swipe.current = { x: touch.clientX, y: touch.clientY, id: touch.identifier, horizontal: false }
  }

  function swipeDestination(dx: number) {
    if (menuOpen) return dx < 0 ? 'close-menu' : undefined
    return dx > 0 ? 'open-menu' : dx < 0 ? nextPage : undefined
  }

  function moveSwipe(event: TouchEvent<HTMLDivElement>) {
    const start = swipe.current
    if (!start || event.touches.length !== 1) return
    const touch = event.touches[0]
    if (touch.identifier !== start.id) return
    const dx = touch.clientX - start.x
    const dy = touch.clientY - start.y
    if (!start.horizontal) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) swipe.current = null
      if (Math.abs(dx) < 9 || Math.abs(dx) < Math.abs(dy) * 1.35) return
      start.horizontal = true
    }
    const element = event.currentTarget
    const destination = swipeDestination(dx)
    const width = element.firstElementChild?.getBoundingClientRect().width ?? window.innerWidth
    const drawer = Math.min(window.innerWidth * .78, 340)
    const limit = destination === 'open-menu' || destination === 'close-menu' ? drawer : width
    const offset = destination ? Math.sign(dx) * Math.min(Math.abs(dx), limit) : 0
    element.dataset.dragging = ''
    element.toggleAttribute('data-revealing-menu', destination === 'open-menu')
    element.style.setProperty('--page-drag', offset + 'px')
    const incoming = dx < 0 && !menuOpen ? nextPage ?? null : null
    if (incoming && width > 0) element.style.setProperty('--navigation-drag-index', String(tabIndex + Math.abs(offset) / width))
    else element.style.removeProperty('--navigation-drag-index')
    if (preview !== incoming) setPreview(incoming)
  }

  function clearMotion() {
    settling.current = null
    shell.current?.removeAttribute('data-revealing-menu')
    shell.current?.removeAttribute('data-page-settling')
    shell.current?.style.removeProperty('--page-drag')
    shell.current?.style.removeProperty('--navigation-drag-index')
    setPreview(null)
  }

  function settleSwipe(destination?: PrimaryPagePath | 'open-menu' | 'close-menu') {
    swipe.current = null
    const element = shell.current
    if (!element?.hasAttribute('data-dragging')) return
    element.removeAttribute('data-dragging')
    const width = element.firstElementChild?.getBoundingClientRect().width ?? window.innerWidth
    const page = destination !== 'open-menu' && destination !== 'close-menu' ? destination : undefined
    if (page) {
      element.dataset.pageSettling = ''
      element.style.setProperty('--navigation-drag-index', String(tabIndex + 1))
    } else element.style.removeProperty('--navigation-drag-index')
    const offset = page ? -width : destination === 'open-menu' ? Math.min(window.innerWidth * .78, 340)
      : destination === 'close-menu' ? -Math.min(window.innerWidth * .78, 340) : 0
    element.style.setProperty('--page-drag', offset + 'px')
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    settling.current = window.setTimeout(() => {
      if (page) {
        void Promise.resolve(navigate(page, { flushSync: true })).finally(() => {
          // The preview already completed the slide. Reveal the real route in place.
          element.dataset.pageHandoff = ''
          window.scrollTo(0, 0)
          flushSync(clearMotion)
          requestAnimationFrame(() => requestAnimationFrame(() => {
            delete element.dataset.pageHandoff
          }))
        })
        return
      }
      if (destination === 'open-menu') {
        element.style.setProperty('--drawer-entry', '0px')
        flushSync(() => setMenuOpen(true))
      }
      if (destination === 'close-menu') flushSync(closeMenu)
      clearMotion()
    }, reduced ? 0 : SWIPE_SETTLE_MS)
  }

  function finishSwipe(event: TouchEvent<HTMLDivElement>) {
    const start = swipe.current
    if (!start) return
    const touch = Array.from(event.changedTouches).find((point) => point.identifier === start.id)
    const dx = touch ? touch.clientX - start.x : 0
    const width = event.currentTarget.firstElementChild?.getBoundingClientRect().width ?? window.innerWidth
    settleSwipe(start.horizontal && Math.abs(dx) >= Math.min(width * .18, 86) ? swipeDestination(dx) : undefined)
  }

  const PreviewPage = preview && primaryPreviews[preview]

  return (
    <div ref={shell} className={styles.shell} onTouchStart={startSwipe} onTouchMove={moveSwipe} onTouchEnd={finishSwipe} onTouchCancel={() => settleSwipe()}>
      <ChallengeHealthSync />
      <div className={styles.frame} data-menu-open={menuOpen || undefined}>
        <AppHeader title={isFeed ? 'Feed' : PAGE_TITLES[pathname] ?? 'Perfil'} openMenu={() => setMenuOpen(true)} menuOpen={menuOpen} notificationsOpen={notificationsOpen} onNotificationsChange={setNotificationsOpen} />
        <main className={`${styles.content} ${fabCount === 1 ? styles.contentFab : ''} ${fabCount === 2 ? styles.contentFab2 : ''}`}>
          <CalendarConnectionNotice />
          <Outlet />
        </main>
        {showWorkout && (
          <div className={`${styles.fabs} ${(isFeed || pathname !== '/') ? styles.fabsLeft : ''} ${hideFabs ? styles.fabsHidden : ''}`}>
            <Link
              to={active ? `/workouts/active/${active.id}` : '/workouts'}
              className={`${styles.fab} ${styles.fabDark}`}
              aria-label={active ? 'Retomar treino' : 'Treinos'}
            >
              <Dumbbell size={22} />
              {active && <i className={styles.live} />}
            </Link>
          </div>
        )}
        <BottomNav tabs={tabs} activeIndex={activeIndex} />
      </div>
      {preview && PreviewPage && <div inert className={styles.pagePreview} data-swipe-preview={preview}>
        <AppHeader title={PAGE_TITLES[preview]} openMenu={() => undefined} menuOpen={false} notificationsOpen={false} onNotificationsChange={() => undefined} />
        <div className={styles.previewContent}>
          <CalendarConnectionNotice />
          <Suspense fallback={<p className={styles.previewLoading}>Carregando…</p>}>
            <Routes location={preview}><Route path={preview} element={<PreviewPage />} /></Routes>
          </Suspense>
        </div>
      </div>}
      <SideMenu open={menuOpen} onClose={closeMenu} onNotifications={() => { closeMenu(); setNotificationsOpen(true) }} />
    </div>
  )
}
