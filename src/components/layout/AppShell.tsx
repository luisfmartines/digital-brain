import { useEffect, useRef, useState, type TouchEvent } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Dumbbell } from 'lucide-react'
import AppHeader from './AppHeader'
import SideMenu from './SideMenu'
import CalendarConnectionNotice from './CalendarConnectionNotice'
import BottomNav from './BottomNav'
import { mainNavigation } from './navigation'
import MascotFab from '../mascot/MascotFab'
import Mascot from '../mascot/Mascot'
import { useProfile } from '../../features/profile/useProfile'
import { useActiveWorkout } from '../../features/workouts/useActiveWorkout'
import { useEnsureWaterHabit } from '../../features/water/queries'
import styles from './AppShell.module.css'

const PAGE_TITLES: Record<string, string> = {
  '/': 'Início',
  '/routine': 'Rotina',
  '/workouts': 'Treinos',
  '/workouts/stats': 'Estatísticas',
  '/finance': 'Finanças',
  '/calendar': 'Calendário',
  '/assistant': 'Neural',
  '/profile': 'Perfil',
}

// true = o botão escuro de treino aparece sempre (fora de /workouts).
// false = só aparece quando há um treino em andamento (atalho para retomar).
const ALWAYS_SHOW_WORKOUT_FAB = false

// Esconde os botões flutuantes ao rolar para baixo e enquanto o teclado está aberto,
// para não cobrirem conteúdo nem campos de texto. O mascote só se esconde com o teclado
// (ele é arrastável, então o usuário o posiciona onde não atrapalha).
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
  const [neuralOpening, setNeuralOpening] = useState(false)
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null)
  const hideFabs = scrolledDown || typing
  useEnsureWaterHabit() // o hábito de água já vem pronto

  const modules: string[] = profile?.enabled_modules ?? []
  const homeTab = pathname === '/' ? new URLSearchParams(search).get('tab') : null
  const isFeed = homeTab === 'feed'
  const showAi = modules.includes('assistant') && pathname === '/' && !isFeed
  const showWorkout =
    modules.includes('workouts') && !pathname.startsWith('/workouts') && (ALWAYS_SHOW_WORKOUT_FAB || !!active)
  const fabCount = Number(showAi) + Number(showWorkout)

  function openNeural() {
    setMenuOpen(false)
    if (pathname === '/assistant') return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      void navigate('/assistant')
    } else setNeuralOpening(true)
  }

  useEffect(() => {
    if (!neuralOpening) return
    const timer = window.setTimeout(() => {
      setNeuralOpening(false)
      void navigate('/assistant')
    }, 820)
    return () => window.clearTimeout(timer)
  }, [neuralOpening, navigate])

  function startSwipe(event: TouchEvent<HTMLDivElement>) {
    swipe.current = null
    if (event.touches.length !== 1 || neuralOpening || typing || (!menuOpen && document.querySelector('dialog[open], [aria-modal="true"]'))) return
    const target = event.target
    if (!(target instanceof Element) || target.closest('input, textarea, select, [contenteditable], [data-no-page-swipe]')) return
    for (let element: Element | null = target; element && element !== event.currentTarget; element = element.parentElement) {
      if (element.scrollWidth > element.clientWidth && /auto|scroll/.test(getComputedStyle(element).overflowX)) return
    }

    const touch = event.touches[0]
    swipe.current = { x: touch.clientX, y: touch.clientY, id: touch.identifier }
  }

  function finishSwipe(event: TouchEvent<HTMLDivElement>) {
    const start = swipe.current
    swipe.current = null
    const touch = Array.from(event.changedTouches).find((point) => point.identifier === start?.id)
    if (!start || !touch) return
    const dx = touch.clientX - start.x
    const dy = touch.clientY - start.y
    if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.5) return
    if (menuOpen) {
      if (dx < 0) setMenuOpen(false)
      return
    }
    if (dx > 0) {
      setMenuOpen(true)
      return
    }
    const pages = mainNavigation(modules)
    const index = pages.findIndex(({ to }) => to === pathname)
    const next = index < 0 ? undefined : pages[index + 1]
    if (next) {
      const root = document.documentElement
      root.dataset.swipeTransition = ''
      void Promise.resolve(navigate(next.to, { viewTransition: true })).finally(() => {
        window.setTimeout(() => { delete root.dataset.swipeTransition }, 300)
      })
    }
  }

  return (
    <div className={styles.shell} onTouchStart={startSwipe} onTouchEnd={finishSwipe} onTouchCancel={() => { swipe.current = null }}>
      <div className={styles.frame} data-menu-open={menuOpen || undefined}>
        <AppHeader title={isFeed ? 'Feed' : PAGE_TITLES[pathname] ?? 'Perfil'} openMenu={() => setMenuOpen(true)} menuOpen={menuOpen} />
        <main className={`${styles.content} ${fabCount === 1 ? styles.contentFab : ''} ${fabCount === 2 ? styles.contentFab2 : ''}`}>
          <CalendarConnectionNotice />
          <Outlet />
        </main>
        {showAi && <MascotFab hidden={typing} lifted={showWorkout} onOpen={openNeural} />}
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
        <BottomNav />
      </div>
      <SideMenu open={menuOpen} onClose={() => setMenuOpen(false)} onOpenNeural={openNeural} />
      {neuralOpening && <div className={styles.neuralOpening} role="status" aria-label="Abrindo Neural"><div><Mascot mood="neutro" opening /></div></div>}
    </div>
  )
}
