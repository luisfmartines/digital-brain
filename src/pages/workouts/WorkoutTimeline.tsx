import { useState, type CSSProperties, type ReactNode } from 'react'
import { Check, ChevronLeft, ChevronRight, Footprints, Layers3, Plus, Timer, Weight } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import Dialog from '../../components/ui/Dialog'
import { useDailySteps } from '../../features/workouts/steps'
import { activityAppearance } from '../../components/ui/activityAppearance'
import { addDays, localDateStr, parseDate, startOfDay, startOfWeek } from '../../lib/date'
import { useHistory, type HistoryItem } from '../../features/workouts/queries'
import { fmtNum, mins } from './helpers'
import styles from './WorkoutTimeline.module.css'

const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' })
const longDate = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
const month = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' })
const shortDate = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' })

function StepsMetric({ day }: { day: string }) {
  const { read, save } = useDailySteps(day)
  const [draft, setDraft] = useState<string | null>(null)
  const value = draft?.trim() ? Number(draft) : Number.NaN
  const valid = Number.isInteger(value) && value >= 0 && value <= 150000
  return <div>
    <Footprints size={15} aria-hidden="true" /><dt>Passos</dt>
    <dd><button type="button" className={styles.stepsButton} aria-label="Registrar passos do dia" onClick={() => {
      save.reset()
      setDraft(String(read.data ?? 0))
    }}>{read.data === undefined ? '–' : fmtNum(read.data)}</button></dd>
    {draft !== null && <Dialog title="Passos do dia" onClose={() => setDraft(null)} busy={save.isPending}>
      <form className={styles.stepForm} onSubmit={(event) => {
        event.preventDefault()
        if (valid) save.mutate(value, { onSuccess: () => setDraft(null) })
      }}>
        <p>Informe o total de passos do dia.</p>
        <label>Passos<input type="number" inputMode="numeric" min={0} max={150000} step={1} required value={draft}
          disabled={save.isPending} onChange={(event) => setDraft(event.target.value)} /></label>
        {save.isError && <p role="alert">{save.error.message}</p>}
        <button type="submit" disabled={!valid || save.isPending}>{save.isPending ? 'Salvando…' : 'Salvar passos'}</button>
      </form>
    </Dialog>}
  </div>
}

export default function WorkoutTimeline({ renderRoutines, onRegister }: { renderRoutines: () => ReactNode; onRegister: (day: string) => void }) {
  const today = startOfDay()
  const todayKey = localDateStr(today)
  const [params, setParams] = useSearchParams()
  const requested = params.get('day')
  const selected = requested && /^\d{4}-\d{2}-\d{2}$/.test(requested) && requested <= todayKey
    && localDateStr(parseDate(requested)) === requested ? requested : todayKey
  const weekStart = startOfWeek(parseDate(selected))
  const days = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index))
  const end = days[days.length - 1]
  const query = useHistory(localDateStr(weekStart))
  const workoutsByDay = new Map<string, HistoryItem[]>()
  for (const workout of query.data ?? []) {
    const key = localDateStr(new Date(workout.ended_at))
    const entries = workoutsByDay.get(key)
    if (entries) entries.push(workout)
    else workoutsByDay.set(key, [workout])
  }
  const workouts = workoutsByDay.get(selected) ?? []
  const seconds = workouts.reduce((sum, workout) => sum + workout.seconds, 0)
  const stats = [
    { label: 'Volume', value: fmtNum(workouts.reduce((sum, workout) => sum + workout.volume, 0)) + ' kg', Icon: Weight },
    { label: 'Tempo', value: (seconds > 0 ? mins(seconds) : 0) + ' min', Icon: Timer },
    { label: 'Séries', value: fmtNum(workouts.reduce((sum, workout) => sum + workout.sets, 0)), Icon: Layers3 },
  ]

  function select(day: string) {
    setParams((current) => {
      const next = new URLSearchParams(current)
      if (day === todayKey) next.delete('day')
      else next.set('day', day)
      return next
    }, { replace: true, preventScrollReset: true })
  }

  function moveWeek(amount: number) {
    const next = localDateStr(addDays(parseDate(selected), amount * 7))
    select(next > todayKey ? todayKey : next)
  }

  return (
    <section className={styles.timeline} aria-label="Treinos por dia">
      <div className={styles.week}>
        <header className={styles.weekHeader}>
          <div>
            <p>{shortDate.format(weekStart)} – {shortDate.format(end)}</p>
          </div>
          <div className={styles.weekArrows}>
            <button type="button" onClick={() => moveWeek(-1)} aria-label="Semana anterior"><ChevronLeft size={19} /></button>
            <button type="button" onClick={() => moveWeek(1)} disabled={end >= today} aria-label="Próxima semana"><ChevronRight size={19} /></button>
          </div>
        </header>
        <div className={styles.days} role="group" aria-label="Dias da semana">
          {days.map((day) => {
            const key = localDateStr(day)
            const trained = workoutsByDay.has(key)
            const future = key > todayKey
            const dayStatus = query.isSuccess && !future ? (trained ? ', com treino' : ', sem treino registrado') : ''
            return <button type="button" key={key} aria-label={longDate.format(day) + dayStatus} aria-pressed={selected === key}
              aria-current={key === todayKey ? 'date' : undefined} data-trained={trained || undefined}
              disabled={future} onClick={() => select(key)}>
              <small>{weekday.format(day)}</small><strong>{day.getDate()}</strong>
              <span className={styles.mark} aria-hidden="true">{trained ? <Check size={13} strokeWidth={3} /> : '·'}</span>
            </button>
          })}
        </div>
        {query.isSuccess && (
          <dl className={styles.metrics} aria-label="Totais do dia">
            {stats.map(({ label, value, Icon }) => <div key={label}>
              <Icon size={15} aria-hidden="true" /><dt>{label}</dt><dd>{value}</dd>
            </div>)}
            <StepsMetric key={selected} day={selected} />
          </dl>
        )}
      </div>
      {query.isPending ? <p role="status">Carregando treinos…</p>
        : query.isError ? <>
          <p role="alert">Não foi possível carregar os treinos. <button type="button" onClick={() => query.refetch()}>Tentar novamente</button></p>
          {renderRoutines()}
        </>
        : <div className={styles.selectedDay} key={selected}>
          {workouts.length ? <section className={styles.recorded} aria-label="Treinos registrados">
            <div className={styles.dayHeading}><h1>Treinos registrados</h1><span>{selected === todayKey ? 'Hoje' : longDate.format(parseDate(selected))}</span></div>
            <ul className={styles.sessions} aria-label="Treinos registrados no dia">
              {workouts.map((workout) => {
                const category = workout.category || 'Musculação'
                const [Icon, color] = activityAppearance(category)
                return <li key={workout.id}><Link to={'/workouts/view/' + workout.id} viewTransition>
                  <span className={styles.modalityIcon} style={{ '--modality-color': color } as CSSProperties}><Icon size={20} aria-hidden="true" /></span>
                  <div><strong>{workout.name}</strong><small>{category}{workout.seconds > 0 ? ' · ' + mins(workout.seconds) + ' min' : ''}</small></div>
                  <span className={styles.completed}><Check size={13} /> <span>Concluído</span></span>
                  <ChevronRight className={styles.sessionChevron} size={16} aria-hidden="true" />
                </Link></li>
              })}
            </ul>
            <button className={styles.register} type="button" onClick={() => onRegister(selected)}><Plus size={19} /> Registrar novo treino</button>
          </section> : renderRoutines()}
        </div>}
      <Link className={styles.history} to="/workouts/stats?tab=history" viewTransition>Histórico de treinos <small>{month.format(parseDate(selected))}</small><ChevronRight size={16} /></Link>
    </section>
  )
}
