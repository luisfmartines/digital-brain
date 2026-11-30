export const MUSCLES: Record<string, string> = {
  chest: 'Peito', back: 'Costas', shoulders: 'Ombros', biceps: 'Bíceps', triceps: 'Tríceps',
  quads: 'Quadríceps', hamstrings: 'Posteriores', glutes: 'Glúteos', calves: 'Panturrilhas', core: 'Core',
}
export const muscleLabel = (m: string) => MUSCLES[m] ?? m

export interface SetLike { weight_kg: number | null; reps: number | null; completed: boolean; is_warmup: boolean }
export interface Timing { started_at: string; ended_at: string | null; paused_seconds: number; paused_at: string | null }

export const volumeOf = (sets: SetLike[]) =>
  sets.reduce((a, s) => a + (s.completed ? (s.weight_kg ?? 0) * (s.reps ?? 0) : 0), 0)
export const fmtNum = (n: number) => Math.round(n).toLocaleString('pt-BR')
// Mesma fórmula do servidor
export const xpFor = (volume: number) => Math.min(500, 50 + Math.round(volume / 100))

export function workoutSeconds(w: Timing, now: number) {
  const end = w.ended_at ? new Date(w.ended_at).getTime() : w.paused_at ? new Date(w.paused_at).getTime() : now
  return Math.max(0, Math.floor((end - new Date(w.started_at).getTime()) / 1000) - w.paused_seconds)
}

export function fmtClock(total: number) {
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  return [h, m, total % 60].map((n) => String(n).padStart(2, '0')).join(':')
}
export const mins = (secs: number) => Math.max(1, Math.round(secs / 60))

export function relDays(iso: string) {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)
  if (d <= 0) return 'Hoje'
  if (d === 1) return 'Ontem'
  if (d < 7) return `há ${d} dias`
  const w = Math.floor(d / 7)
  return `há ${w} ${w > 1 ? 'semanas' : 'semana'}`
}

export function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'agora mesmo'
  if (s < 3600) return `há ${Math.floor(s / 60)} min`
  if (s < 86400) {
    const h = Math.floor(s / 3600)
    return `há ${h} ${h > 1 ? 'horas' : 'hora'}`
  }
  return relDays(iso)
}

export const estimateMinutes = (rows: { target_sets: number; rest_seconds: number }[]) =>
  Math.max(5, Math.round(rows.reduce((a, r) => a + r.target_sets * (45 + r.rest_seconds), 0) / 300) * 5)

// Reduz a foto antes de enviar (economiza armazenamento)
function renderImage(image: CanvasImageSource, width: number, height: number, max: number): Promise<Blob> {
  const scale = Math.min(1, max / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const context = canvas.getContext('2d')
  if (!context) return Promise.reject(new Error('Não foi possível processar a imagem.'))
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Não foi possível processar a imagem'))), 'image/jpeg', 0.82)
  )
}

export async function decodePhoto(file: File) {
  const bitmap = typeof createImageBitmap === 'function' ? await createImageBitmap(file).catch(() => null) : null
  if (bitmap) return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() }

  // WebViews can display images whose format their ImageBitmap decoder does not support.
  const url = URL.createObjectURL(file)
  const image = new Image()
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('Não foi possível abrir esta foto. Escolha outra imagem.'))
      image.src = url
    })
    return { source: image, width: image.naturalWidth, height: image.naturalHeight, release: () => URL.revokeObjectURL(url) }
  } catch (error) {
    URL.revokeObjectURL(url)
    throw error
  }
}

export async function resizeImage(file: File, max: number): Promise<Blob> {
  const image = await decodePhoto(file)
  try {
    return await renderImage(image.source, image.width, image.height, max)
  } finally {
    image.release()
  }
}
