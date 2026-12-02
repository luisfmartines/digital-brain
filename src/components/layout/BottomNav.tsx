import { useEffect, useEffectEvent, useRef, type CSSProperties } from 'react'
import { useDevice, type NavigationGlassBounds } from '../../expo/device'
import { NavLink } from 'react-router-dom'
import type { mainNavigation } from './navigation'
import styles from './BottomNav.module.css'

export default function BottomNav({ tabs, activeIndex }: {
  tabs: ReturnType<typeof mainNavigation>; activeIndex: number
}) {
  const setNavigationGlass = useDevice()?.setNavigationGlass
  const nativeGlass = !!setNavigationGlass
  const reportGlass = useEffectEvent((bounds: NavigationGlassBounds | null) => {
    void setNavigationGlass?.(bounds).catch(() => undefined)
  })
  const nav = useRef<HTMLElement>(null)

  useEffect(() => {
    const element = nav.current
    if (!nativeGlass || !element) return
    const reduceTransparency = window.matchMedia('(prefers-reduced-transparency: reduce)')
    let frame = 0
    let current = ''
    const update = () => {
      const rect = element.getBoundingClientRect()
      const drawer = document.querySelector('[data-menu-open="true"]')
      const hidden = reduceTransparency.matches || !rect.width || rect.right <= 0 || rect.left >= window.innerWidth ||
        (!drawer && !!document.querySelector('dialog[open], [aria-modal="true"]'))
      const bounds = hidden ? null : { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
      const key = JSON.stringify(bounds)
      if (key !== current) {
        current = key
        reportGlass(bounds)
      }
      if (element.getAnimations().some((animation) => animation.playState === 'running')) frame = requestAnimationFrame(update)
    }
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(update)
    }
    const resize = new ResizeObserver(schedule)
    resize.observe(element)
    const overlays = new MutationObserver(schedule)
    overlays.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open', 'aria-modal', 'data-menu-open'] })
    const gesture = new MutationObserver(schedule)
    const shell = element.parentElement?.parentElement
    if (shell) gesture.observe(shell, { attributes: true, attributeFilter: ['style', 'data-dragging', 'data-page-settling', 'data-page-handoff'] })
    element.addEventListener('transitionrun', schedule)
    element.addEventListener('transitionend', schedule)
    window.addEventListener('resize', schedule)
    window.visualViewport?.addEventListener('resize', schedule)
    reduceTransparency.addEventListener('change', schedule)
    schedule()
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      overlays.disconnect()
      gesture.disconnect()
      element.removeEventListener('transitionrun', schedule)
      element.removeEventListener('transitionend', schedule)
      window.removeEventListener('resize', schedule)
      window.visualViewport?.removeEventListener('resize', schedule)
      reduceTransparency.removeEventListener('change', schedule)
      reportGlass(null)
    }
  }, [nativeGlass])
  const metrics = { '--nav-count': tabs.length, '--nav-index': Math.max(0, activeIndex) } as CSSProperties
  return (
    <nav ref={nav} className={styles.nav} style={metrics} aria-label="Navegação principal">
      <span className={styles.indicator} data-nav-indicator data-visible={activeIndex >= 0 || undefined} aria-hidden="true" />
      {tabs.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          aria-label={label}
          title={label}
          viewTransition
          end={to === '/'}
          className={styles.link}
        >
          <Icon size={24} aria-hidden="true" />
        </NavLink>
      ))}
    </nav>
  )
}
