import { memo, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { useDevice } from '../../expo/device'
import styles from './AiAvatar.module.css'

export type AiAvatarState = 'idle' | 'happy' | 'thinking' | 'working' | 'celebrating' | 'surprised' | 'sleepy' | 'sad' | 'error' | 'attention'

interface AiAvatarProps {
  state: AiAvatarState
  size: number
  progress: number
}

const rings = [
  { radius: 42, width: 5 },
  { radius: 29, width: 5 },
] as const

const confettiStyle = (x: number, y: number, angle: number) => ({
  '--confetti-x': `${x}px`,
  '--confetti-y': `${y}px`,
  '--confetti-angle': `${angle}deg`,
}) as CSSProperties

function AiAvatar({ state, size, progress }: AiAvatarProps) {
  const avatar = useRef<HTMLSpanElement>(null)
  const face = useRef<SVGGElement>(null)
  const dragListeners = useRef<AbortController | null>(null)
  const device = useDevice()
  const [visible, setVisible] = useState(false)
  const [foreground, setForeground] = useState(() => document.visibilityState === 'visible')
  const expression = state === 'error' ? 'sad' : state
  const resting = expression === 'sleepy' || expression === 'sad'
  const fill = resting ? 0 : expression === 'celebrating' ? 1 : Math.min(1, Math.max(0, progress))

  useEffect(() => {
    const anchor = avatar.current!
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(anchor)
    const updateVisibility = () => setForeground(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', updateVisibility)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', updateVisibility)
    }
  }, [])

  useEffect(() => () => dragListeners.current?.abort(), [])

  function startTracking(event: PointerEvent<HTMLSpanElement>) {
    if (!event.isPrimary || event.button !== 0 || device?.reduceMotion ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    dragListeners.current?.abort()
    const listeners = new AbortController()
    dragListeners.current = listeners
    const { pointerId } = event
    const options = { passive: true, signal: listeners.signal }
    let previous = { x: event.clientX, y: event.clientY, bounds: event.currentTarget.getBoundingClientRect() }

    function move(event: globalThis.PointerEvent) {
      if (event.pointerId !== pointerId || !avatar.current || !face.current) return
      const rect = avatar.current.getBoundingClientRect()
      const moving = rect.left !== previous.bounds.left || rect.top !== previous.bounds.top
      const x = moving ? (event.clientX - previous.x) / 2 : ((event.clientX - rect.left) / rect.width - 0.5) * 6
      const y = moving ? (event.clientY - previous.y) / 2 : ((event.clientY - rect.top) / rect.height - 0.5) * 6
      previous = { x: event.clientX, y: event.clientY, bounds: rect }
      face.current.style.setProperty('--gaze-x', `${Math.max(-3, Math.min(3, x))}px`)
      face.current.style.setProperty('--gaze-y', `${Math.max(-3, Math.min(3, y))}px`)
    }
    function reset() {
      listeners.abort()
      face.current?.style.removeProperty('--gaze-x')
      face.current?.style.removeProperty('--gaze-y')
    }
    function end(event: globalThis.PointerEvent) {
      if (event.pointerId === pointerId) reset()
    }
    window.addEventListener('pointermove', move, options)
    window.addEventListener('pointerup', end, options)
    window.addEventListener('pointercancel', end, options)
    window.addEventListener('blur', reset, options)
  }

  return (
    <span ref={avatar} className={styles.avatar} data-state={expression}
      data-paused={!visible || !foreground || device?.isForeground === false}
      data-reduced-motion={device?.reduceMotion}
      onPointerDown={startTracking}
      style={{ width: size, height: size }} aria-hidden="true">
      <span className={styles.motion} key={expression}>
        <svg className={styles.svg} viewBox="0 0 100 100" fill="none" focusable="false">
          <circle cx="50" cy="51" r="46" className={styles.body} />
          <path d="M18 23A43 43 0 0 1 42 9" className={styles.rim} />
          {rings.map(({ radius, width }, index) => (
            <g key={radius} strokeWidth={width}>
              <circle cx="50" cy="50" r={radius} className={styles.track} />
              <circle cx="50" cy="50" r={radius} className={styles.ring}
                style={{ '--charge': Math.min(1, Math.max(0, fill * rings.length - index)), '--delay': `${index * 90}ms` } as CSSProperties} />
            </g>
          ))}
          {expression === 'thinking' && <circle cx="50" cy="50" r="42" className={styles.orbit} />}
          <circle cx="50" cy="50" r="19" className={styles.center} />
          <g className={styles.face} ref={face}>
            {expression === 'happy' || expression === 'celebrating'
              ? <path d="M39 48q4-6 8 0m6 0q4-6 8 0" className={styles.eyeLine} />
              : <g className={styles.eyes}>
                <ellipse cx="43" cy="47" rx="2.9" ry={expression === 'surprised' ? 5.2 : expression === 'sleepy' ? 1.4 : 3.8} />
                <ellipse cx="57" cy="47" rx="2.9" ry={expression === 'surprised' ? 5.2 : expression === 'sleepy' ? 1.4 : 3.8} />
              </g>}
            {expression === 'surprised'
              ? <circle cx="50" cy="56" r="2.6" className={styles.eyes} />
              : <path d={expression === 'sad' ? 'M47 57q3-3 6 0' : expression === 'working' ? 'M47 55h6' : 'M46 54q4 4 8 0'} className={styles.mouth} />}
            {!resting && <path d="M37 53h2m22 0h2" className={styles.cheeks} />}
          </g>
          {(expression === 'celebrating' || expression === 'sad') && (
            <g className={styles.arrow}>
              <path d="M85 17 55 50m21-23 1-9 10-9-2 8 8-1-9 8-8 3Z" className={styles.shaft} />
              <path d="m55 50 3-10 7 6Z" className={styles.tip} />
            </g>
          )}
          {expression === 'celebrating' && <g className={styles.confetti}>
            <path d="m25 31 3 4" style={confettiStyle(-16, -18, -40)} />
            <path d="m73 36 2-5" style={confettiStyle(21, -17, 40)} />
            <path d="m29 58 3 1" style={confettiStyle(-23, 9, 90)} />
            <path d="m71 64 3-2" style={confettiStyle(20, 10, -90)} />
            <path d="m47 28 3-2" style={confettiStyle(-5, -23, 60)} />
          </g>}
        </svg>
      </span>
    </span>
  )
}

export default memo(AiAvatar)
