import { lazy, Suspense, useEffect, useRef, useState, type PointerEvent } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import AiAvatar, { type AiAvatarState } from '../../components/assistant/AiAvatar'
import Dialog from '../../components/ui/Dialog'
import { AI_NAME } from '../../features/assistant/aiName'
import styles from './HomeTally.module.css'

const Chat = lazy(() => import('../assistant/AssistantPage'))
const size = 62
type Position = { side: 'left' | 'right'; height: number; horizontal?: number }
type Drag = { id: number; startX: number; startY: number; left: number; top: number; moved: boolean }

function restorePosition(key: string): Position | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null')
    if ((value?.side === 'left' || value?.side === 'right') &&
      Number.isFinite(value.height) && value.height >= 0 && value.height <= 1) return { ...value, horizontal: Number.isFinite(value.horizontal) ? clamp(value.horizontal, 0, 1) : value.side === 'left' ? 0 : 1 }
  } catch { /* Storage may be unavailable. */ }
  return null
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max))

export default function HomeTally({ userId, progress, completed }: { userId: string; progress: number; completed: string | null }) {
  const key = `hebbian:tally-position:v1:${userId}`
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const [expanded, setExpanded] = useState(false)
  const sheetDrag = useRef<{ id: number; y: number } | null>(null)
  const prompt = (location.state as { prompt?: string } | null)?.prompt
  const [open, setOpen] = useState(() => params.get('tally') === 'open')
  const [hasOpened, setHasOpened] = useState(open)
  const [position, setPosition] = useState(() => restorePosition(key))
  const [reaction, setReaction] = useState<AiAvatarState>('happy')
  const [celebrate, setCelebrate] = useState(false)
  const [hour, setHour] = useState(() => new Date().getHours())
  const [keyboard, setKeyboard] = useState(false)
  const area = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const suppressClick = useRef(false)
  const previousMet = useRef<string | null>(null)

  useEffect(() => {
    const id = window.setInterval(() => setHour(new Date().getHours()), 60_000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    const el = area.current
    if (!el) return
    let timer = 0
    const onScroll = () => {
      el.dataset.scrolling = ''
      window.clearTimeout(timer)
      timer = window.setTimeout(() => delete el.dataset.scrolling, 180)
    }
    const viewport = window.visualViewport
    const onResize = () => setKeyboard(!!viewport && window.innerHeight - viewport.height > 110)
    window.addEventListener('scroll', onScroll, { passive: true })
    viewport?.addEventListener('resize', onResize)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('scroll', onScroll)
      viewport?.removeEventListener('resize', onResize)
    }
  }, [])

  useEffect(() => {
    if (completed === null) return
    const old = previousMet.current
    previousMet.current = completed
    if (old === null || !completed.split(',').some((goal) => goal && !old.split(',').includes(goal))) return
    // Schedule the reaction after the new progress has rendered.
    const start = window.setTimeout(() => setCelebrate(true), 0)
    return () => window.clearTimeout(start)
  }, [completed])

  useEffect(() => {
    if (!celebrate) return
    const end = window.setTimeout(() => setCelebrate(false), 1300)
    return () => window.clearTimeout(end)
  }, [celebrate])

  useEffect(() => {
    if (reaction !== 'happy') return
    const timeout = window.setTimeout(() => setReaction('idle'), 1000)
    return () => window.clearTimeout(timeout)
  }, [reaction, open])

  function closeChat() {
    setOpen(false)
    setExpanded(false)
    if (params.has('tally')) {
      const next = new URLSearchParams(params)
      next.delete('tally')
      setParams(next, { replace: true })
    }
  }

  function start(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || !event.isPrimary) return
    const rect = event.currentTarget.getBoundingClientRect()
    const bounds = area.current!.getBoundingClientRect()
    drag.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY,
      left: rect.left - bounds.left, top: rect.top - bounds.top, moved: false }
    suppressClick.current = false
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const item = drag.current
    if (!item || event.pointerId !== item.id) return
    const dx = event.clientX - item.startX
    const dy = event.clientY - item.startY
    if (!item.moved && Math.hypot(dx, dy) < 6) return
    item.moved = true
    const bounds = area.current!.getBoundingClientRect()
    const el = event.currentTarget
    el.style.setProperty('--drag-x', `${clamp(item.left + dx, 0, bounds.width - size)}px`)
    el.style.setProperty('--drag-y', `${clamp(item.top + dy, 0, bounds.height - size)}px`)
    el.dataset.dragging = ''
  }

  function finish(event: PointerEvent<HTMLButtonElement>, cancelled: boolean) {
    const item = drag.current
    if (!item || item.id !== event.pointerId) return
    drag.current = null
    const el = event.currentTarget
    if (!item.moved) return
    suppressClick.current = true
    if (!cancelled) {
      const rect = el.getBoundingClientRect()
      const bounds = area.current!.getBoundingClientRect()
      const next: Position = { side: rect.left + rect.width / 2 < bounds.left + bounds.width / 2 ? 'left' : 'right',
        horizontal: clamp((rect.left - bounds.left) / Math.max(1, bounds.width - size), 0, 1),
        height: clamp((rect.top - bounds.top) / Math.max(1, bounds.height - size), 0, 1) }
      setPosition(next)
      try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* Keep the in-memory position. */ }
    }
    el.style.removeProperty('--drag-x')
    el.style.removeProperty('--drag-y')
    delete el.dataset.dragging
  }

  const mood = celebrate ? 'celebrating' : hour >= 22 || hour < 6 ? 'sleepy' : progress >= .5 || hour < 11 ? 'happy' : 'idle'

  return <>
    <div className={styles.area} ref={area} data-keyboard={keyboard || undefined}>
      <button type="button" className={styles.fab}
        data-side={position?.side ?? 'left'} style={{ left: position ? `calc((100% - ${size}px) * ${position.horizontal ?? (position.side === 'left' ? 0 : 1)})` : 0, right: 'auto', top: `calc((100% - ${size}px) * ${position?.height ?? 1})` }}
        aria-label={`Conversar com a ${AI_NAME}`} aria-haspopup="dialog" data-no-page-swipe
        onPointerDown={start} onPointerMove={move} onPointerUp={(event) => finish(event, false)}
        onPointerCancel={(event) => finish(event, true)} onContextMenu={(event) => event.preventDefault()}
        onClick={(event) => {
          if (event.detail && suppressClick.current) return
          setReaction('happy')
          setHasOpened(true)
          setOpen(true)
        }}>
        <AiAvatar state={open ? reaction : mood} size={size} progress={progress} />
      </button>
    </div>
    {hasOpened && <Dialog title={AI_NAME} titleIcon={<AiAvatar state={reaction} size={38} progress={progress} />}
      open={open} onClose={closeChat} className={expanded ? styles.sheet + ' ' + styles.fullscreen : styles.sheet}>
      <div className={styles.expand} data-no-page-swipe
        onPointerDown={(event) => {
          sheetDrag.current = { id: event.pointerId, y: event.clientY }
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerUp={(event) => {
          const gesture = sheetDrag.current
          sheetDrag.current = null
          if (gesture?.id === event.pointerId && gesture.y - event.clientY > 60) {
            setExpanded(true)
          }
        }}
        onPointerCancel={() => { sheetDrag.current = null }}>
        <button type="button" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>{expanded ? 'Reduzir conversa' : 'Puxe para cima para ampliar a conversa'}</button>
      </div>
      <Suspense fallback={<p role="status">Abrindo conversa…</p>}><Chat onState={setReaction} prompt={prompt} /></Suspense>
    </Dialog>}
  </>
}
