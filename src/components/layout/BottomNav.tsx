import { useEffect, useEffectEvent, useRef } from 'react'
import { useDevice, type NavigationGlassBounds } from '../../expo/device'
import { NavLink } from 'react-router-dom'
import { useProfile } from '../../features/profile/useProfile'
import { mainNavigation } from './navigation'
import styles from './BottomNav.module.css'

export default function BottomNav() {
  const { data: profile } = useProfile()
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
      const centered = Math.abs(rect.left + rect.width / 2 - window.innerWidth / 2) < 1
      const hidden = reduceTransparency.matches || !rect.width || !centered ||
        !!document.querySelector('dialog[open], [aria-modal="true"], [data-menu-open="true"], [aria-label="Abrindo Neural"]')
      const bounds = hidden ? null : { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
      const key = JSON.stringify(bounds)
      if (key !== current) {
        current = key
        reportGlass(bounds)
      }
    }
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(update)
    }
    const resize = new ResizeObserver(schedule)
    resize.observe(element)
    const overlays = new MutationObserver(schedule)
    overlays.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open', 'aria-modal', 'data-menu-open'] })
    element.addEventListener('transitionend', schedule)
    window.addEventListener('resize', schedule)
    window.visualViewport?.addEventListener('resize', schedule)
    reduceTransparency.addEventListener('change', schedule)
    schedule()
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      overlays.disconnect()
      element.removeEventListener('transitionend', schedule)
      window.removeEventListener('resize', schedule)
      window.visualViewport?.removeEventListener('resize', schedule)
      reduceTransparency.removeEventListener('change', schedule)
      reportGlass(null)
    }
  }, [nativeGlass])
  const enabled: string[] = profile?.enabled_modules ?? []
  const tabs = mainNavigation(enabled)

  return (
    <nav ref={nav} className={styles.nav} aria-label="Navegação principal">
      {tabs.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          aria-label={label}
          title={label}
          viewTransition
          end={to === '/'}
          className={({ isActive }) => `${styles.link} ${isActive ? styles.active : ''}`}
        >
          <Icon size={24} aria-hidden="true" />
        </NavLink>
      ))}
    </nav>
  )
}
