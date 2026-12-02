import { Droplet, Minus, Plus } from 'lucide-react'
import { litersLabel, WATER_GOAL_STEP, WATER_MAX, WATER_MIN } from '../../features/water/queries'
import styles from './WaterGoalCard.module.css'

export default function WaterGoalCard({ value, suggested, onChange }: {
  value: number
  suggested?: number
  onChange?: (value: number) => void
}) {
  const valid = Number.isFinite(value)
  const current = valid ? value : suggested ?? WATER_MIN

  function adjust(delta: number) {
    const next = Math.round(current / WATER_GOAL_STEP) * WATER_GOAL_STEP + delta
    onChange?.(Math.max(WATER_MIN, Math.min(WATER_MAX, next)))
  }

  return <section className={styles.card} aria-label="Meta diária de água">
    <header className={styles.header}>
      <span className={styles.icon}><Droplet size={20} aria-hidden="true" /></span>
      <div>
        <strong>Meta diária de água</strong>
        {suggested !== undefined && <small>Sugestão da Tally · {litersLabel(suggested)}</small>}
      </div>
    </header>
    {onChange ? <>
      <div className={styles.stepper}>
        <button type="button" aria-label="Diminuir 250 ml" onClick={() => adjust(-WATER_GOAL_STEP)} disabled={valid && value <= WATER_MIN}><Minus size={20} /></button>
        <label className={styles.amount}>
          <input required type="number" inputMode="decimal" aria-label="Água (L)" min={WATER_MIN / 1000} max={WATER_MAX / 1000}
            step={WATER_GOAL_STEP / 1000} value={valid ? value / 1000 : ''} onChange={(event) => onChange(event.target.valueAsNumber * 1000)} />
          <span aria-hidden="true">L / dia</span>
        </label>
        <button type="button" aria-label="Aumentar 250 ml" onClick={() => adjust(WATER_GOAL_STEP)} disabled={valid && value >= WATER_MAX}><Plus size={20} /></button>
      </div>
      <footer className={styles.footer}>
        <small>Ajuste de 250 ml por toque</small>
        {suggested !== undefined && suggested !== value &&
          <button type="button" onClick={() => onChange(suggested)}>Restaurar sugestão</button>}
      </footer>
    </> : <p className={styles.total}>{litersLabel(value)} <small>/ dia</small></p>}
  </section>
}
