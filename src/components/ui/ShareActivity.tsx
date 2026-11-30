import { useState } from 'react'
import { Download, Share2 } from 'lucide-react'
import { isNative, useDevice } from '../../expo/device'
import Dialog from './Dialog'
import styles from './ShareActivity.module.css'

type CardKind = 'day' | 'workout' | 'habits' | 'month' | 'profile'
type Metric = { label: string; value: string }
interface Card {
  kind: CardKind
  title: string
  subtitle?: string
  highlight?: string
  highlightLabel?: string
  metrics?: Metric[]
  completed?: string[]
  map?: number[]
}

const themes: Record<CardKind, { label: string; color: string; background: string; panel: string }> = {
  day: { label: 'Meu dia', color: '#cbfc55', background: '#151714', panel: '#242920' },
  workout: { label: 'Treino', color: '#cbfc55', background: '#151714', panel: '#242920' },
  habits: { label: 'Mapa de hábitos', color: '#8be3b4', background: '#112520', panel: '#1f3830' },
  month: { label: 'Resumo mensal', color: '#cbfc55', background: '#111115', panel: '#23232a' },
  profile: { label: 'Perfil', color: '#f8d28d', background: '#292018', panel: '#3e3025' },
}

function renderCard(card: Card) {
  const theme = { ...themes[card.kind] }
  const tokens = card.kind === 'month' ? getComputedStyle(document.documentElement) : null
  const textColor = tokens?.getPropertyValue('--color-text').trim() || '#ffffff'
  if (tokens) {
    theme.color = tokens.getPropertyValue('--color-secondary').trim() || theme.color
    theme.background = tokens.getPropertyValue('--color-bg').trim() || theme.background
    theme.panel = tokens.getPropertyValue('--color-surface-2').trim() || theme.panel
  }
  const canvas = document.createElement('canvas')
  canvas.width = 864
  canvas.height = 1080
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Prévia indisponível.')
  const draw = (value: string, x: number, y: number, size: number, color: string, maxWidth: number, weight = 600) => {
    ctx.font = `${weight} ${size}px system-ui, sans-serif`
    ctx.fillStyle = color
    const chars = [...value]
    const length = chars.length
    while (chars.length && ctx.measureText(chars.join('') + (chars.length < length ? '…' : '')).width > maxWidth) chars.pop()
    ctx.fillText(chars.join('') + (chars.join('') === value ? '' : '…'), x, y)
  }
  const fill = (color: string, x: number, y: number, width: number, height: number, radius = 0) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.roundRect(x, y, width, height, radius)
    ctx.fill()
  }

  fill(theme.background, 0, 0, 864, 1080)
  fill(theme.color, 64, 66, 28, 10, 5)
  draw(theme.label, 108, 83, 31, theme.color, 592, 700)
  draw(card.title, 64, 177, 62, textColor, 736, 750)
  if (card.subtitle) draw(card.subtitle, 66, 229, 28, '#d8d9df', 732)
  let top = 278

  if (card.highlight) {
    fill(theme.panel, 64, top, 736, 201, 26)
    draw(card.highlight, 88, top + 113, 87, theme.color, 688, 800)
    if (card.highlightLabel) draw(card.highlightLabel, 92, top + 160, 28, '#fff', 680)
    top += 224
  }

  if (card.map?.length) {
    for (const [index, level] of card.map.entries()) {
      const x = 64 + index % 7 * 106
      const y = top + Math.floor(index / 7) * 66
      fill(theme.panel, x, y, 96, 54, 10)
      if (level > 0) {
        ctx.globalAlpha = 0.2 + level * 0.2
        fill(theme.color, x, y, 96, 54, 10)
        ctx.globalAlpha = 1
      }
      draw(String(index + 1), x + 12, y + 35, 24, level >= 3 ? '#14211b' : '#fff', 70)
    }
    top += Math.ceil(card.map.length / 7) * 66 + 22
  }

  const monthly = card.kind === 'month'
  const columns = monthly ? 2 : 1
  const rowHeight = monthly ? 198 : 74
  const width = monthly ? 358 : 736
  for (const [index, metric] of (card.metrics ?? []).entries()) {
    const x = 64 + (index % columns) * 378
    const y = top + Math.floor(index / columns) * rowHeight
    fill(theme.panel, x, y, width, monthly ? 176 : 61, monthly ? 24 : 12)
    draw(metric.label, x + 18, y + (monthly ? 54 : 40), monthly ? 27 : 25, textColor, width - 36)
    draw(metric.value, x + (monthly ? 18 : 452), y + (monthly ? 128 : 40), monthly ? 47 : 27, theme.color, monthly ? 322 : 268, 750)
  }
  top += Math.ceil((card.metrics?.length ?? 0) / columns) * rowHeight

  if (card.completed?.length && top < 928) {
    const available = Math.max(1, Math.floor((938 - top - 27) / 33))
    const names = card.completed.slice(0, available)
    if (card.completed.length > available) names.splice(available - 1, 1, `e mais ${card.completed.length - available + 1}`)
    draw('Concluído', 64, top + 22, 24, theme.color, 736, 750)
    names.forEach((name, index) => draw('✓  ' + name, 66, top + 59 + index * 33, 24, '#fff', 730))
  }

  fill(theme.color, 64, 979, 736, 2)
  draw('Hebbian', 64, 1033, 30, textColor, 300, 750)
  return canvas.toDataURL('image/png')
}

export default function ShareActivity({ card, label = 'Compartilhar', iconOnly = false }: { card: Card; label?: string; iconOnly?: boolean }) {
  const [image, setImage] = useState('')
  const [error, setError] = useState('')
  const [sharing, setSharing] = useState(false)
  const device = useDevice()
  const filename = 'hebbian-' + card.kind + '.png'
  const shareNative = isNative ? device?.shareImage : undefined
  const canShareFile = !!image && typeof navigator.share === 'function' &&
    navigator.canShare?.({ files: [new File(['png'], filename, { type: 'image/png' })] }) === true

  function open() {
    setError('')
    try { setImage(renderCard(card)) }
    catch { setError('Não foi possível criar a imagem.') }
  }

  async function share() {
    setSharing(true)
    setError('')
    try {
      const base64 = image.split(',')[1]
      if (canShareFile) {
        const file = new File([Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))], filename, { type: 'image/png' })
        if (!navigator.canShare?.({ files: [file] })) return
        await navigator.share({ files: [file], title: card.title })
      } else if (shareNative) {
        await shareNative(base64, filename)
      }
    } catch (failure) {
      if (!(failure instanceof Error && failure.name === 'AbortError')) setError('Não foi possível compartilhar a imagem.')
    } finally {
      setSharing(false)
    }
  }

  return <div className={styles.control}>
    <button type="button" className={styles.button} aria-label={label} title={iconOnly ? label : undefined} aria-haspopup="dialog" onClick={open}><Share2 size={18} /> {!iconOnly && label}</button>
    {!image && error && <p role="alert">{error}</p>}
    {image && <Dialog title={label} onClose={() => setImage('')} busy={sharing}>
      <img className={styles.preview} src={image} alt={[card.title, card.highlight, ...(card.metrics?.map((metric) => metric.label + ' ' + metric.value) ?? [])].filter(Boolean).join(' · ')} />
      <div className={styles.actions}>
        {(shareNative || canShareFile) &&
          <button type="button" className={styles.button} disabled={sharing} onClick={share}><Share2 size={16} /> Compartilhar imagem</button>}
        {!isNative && <a className={styles.button} href={image} download={filename}><Download size={16} /> Baixar PNG</a>}
      </div>
      {error && <p role="alert">{error}</p>}
    </Dialog>}
  </div>
}
