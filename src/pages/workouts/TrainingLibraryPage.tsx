import { useState } from 'react'
import { ArrowLeft, ArrowUpRight, Check, Clock, Dumbbell, House, SlidersHorizontal } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import Dialog from '../../components/ui/Dialog'
import { supabase } from '../../lib/supabase'
import { LIBRARY_DAYS, LIBRARY_GOALS, LIBRARY_LEVELS, LIBRARY_PLACES, TRAINING_PLANS, type TrainingPlan } from '../../features/workouts/trainingLibrary'
import TrainingExerciseThumbnail from './TrainingExerciseThumbnail'
import styles from './TrainingLibrary.module.css'

const filters = [
  { id: 'frequency', label: 'Dias por semana', options: [2, 3, 4, 5, 6].map(String) },
  { id: 'weekday', label: 'Dia da semana', options: LIBRARY_DAYS },
  { id: 'place', label: 'Local', options: LIBRARY_PLACES },
  { id: 'level', label: 'Nível', options: LIBRARY_LEVELS },
  { id: 'goal', label: 'Objetivo', options: LIBRARY_GOALS },
] as const

const groups = [
  { label: 'Clássicos da academia', match: (plan: TrainingPlan) => plan.classic },
  { label: 'Outros planos de academia', match: (plan: TrainingPlan) => !plan.classic && plan.place === 'Academia' },
  { label: 'Treinos em casa', match: (plan: TrainingPlan) => plan.place === 'Em casa' },
]

const weekDays = [...LIBRARY_DAYS, 'Domingo']

function WeekStrip({ plan }: { plan: TrainingPlan }) {
  return <ul className={styles.week} aria-label="Dias de treino">
    {weekDays.map((day) => {
      const session = plan.sessions.find((item) => item.day === day)
      return <li key={day} data-active={!!session || undefined} title={session ? day + ' · ' + session.name : day + ' · descanso'}>
        <span className={styles.dayStroke} aria-hidden="true" />
        <abbr title={day}>{day.slice(0, 3)}</abbr>
        <span className={styles.srOnly}>{session ? ' — treino' : ' — descanso'}</span>
      </li>
    })}
  </ul>
}

function PlanCard({ plan, search }: { plan: TrainingPlan; search: string }) {
  const times = plan.sessions.map(({ minutes }) => minutes)
  const min = Math.min(...times)
  const max = Math.max(...times)
  const PlaceIcon = plan.place === 'Em casa' ? House : Dumbbell

  return <Link className={styles.card} data-goal={plan.goal} to={'/workouts/library/' + plan.id + search} viewTransition>
    <div className={styles.cardHeading}>
      <span className={styles.placeIcon}><PlaceIcon size={19} aria-hidden="true" /></span>
      <div><small className={styles.goal}>{plan.goal}</small><h3>{plan.name}</h3></div>
      <ArrowUpRight size={17} aria-hidden="true" />
    </div>
    <p>{plan.description}</p>
    <div className={styles.schedule}>
      <div className={styles.scheduleMeta}><strong>{plan.sessions.length}× por semana</strong><span className={styles.time}><Clock size={13} aria-hidden="true" />{min}{min === max ? '' : '–' + max} min</span></div>
      <WeekStrip plan={plan} />
    </div>
    <span className={styles.meta}>{plan.place} · {plan.level}</span>
  </Link>
}

function FilterPanel({ params, onApply, onClose }: {
  params: URLSearchParams
  onApply: (next: URLSearchParams) => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState(() => new URLSearchParams(params))

  function toggle(id: string, value: string) {
    setDraft((current) => {
      const next = new URLSearchParams(current)
      if (next.get(id) === value) next.delete(id)
      else next.set(id, value)
      return next
    })
  }

  return <Dialog title="Filtros da biblioteca" onClose={onClose} closeOnBackdrop>
    <form className={styles.filterForm} onSubmit={(event) => { event.preventDefault(); onApply(draft) }}>
      {filters.map(({ id, label, options }) => <fieldset key={id} className={styles.filterGroup}>
        <legend>{label}</legend>
        <div className={styles.filterOptions}>
          {options.map((option) => <button type="button" key={option} aria-pressed={draft.get(id) === option}
            onClick={() => toggle(id, option)}>
            {id === 'frequency' ? option + ' dias' : option}
            {draft.get(id) === option && <Check size={14} aria-hidden="true" />}
          </button>)}
        </div>
      </fieldset>)}
      <div className={styles.filterOptions}>
        <button type="button" aria-pressed={draft.has('classic')} onClick={() => toggle('classic', '1')}>
          Clássicos da academia {draft.has('classic') && <Check size={14} aria-hidden="true" />}
        </button>
      </div>
      <footer className={styles.filterActions}>
        <button className={styles.filter} type="button" disabled={!draft.size} onClick={() => setDraft(new URLSearchParams())}>Limpar filtros</button>
        <button className={styles.primary} type="submit">Aplicar filtros</button>
      </footer>
    </form>
  </Dialog>
}

function PlanDetail({ plan }: { plan: TrainingPlan }) {
  const cache = useQueryClient()
  const save = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('import_library_plan', {
        plan_key: plan.id,
        sessions: plan.sessions.map(({ letter, name, focus, exercises }) => ({ name: plan.name + ' · ' + letter + ' ' + name, focus, exercises })),
      })
      if (error) throw new Error('Não foi possível adicionar o plano. Tente novamente.')
      return Number(data)
    },
    onSuccess: () => Promise.all([
      cache.invalidateQueries({ queryKey: ['workouts'] }),
      cache.invalidateQueries({ queryKey: ['exercisedb', 'link'] }),
    ]),
  })

  return <>
    <div className={styles.detailLead} data-goal={plan.goal}>
      <span className={styles.goal}>{plan.goal}</span>
      <h2>{plan.name}</h2>
      <p>{plan.description}</p>
      <span className={styles.meta}>{plan.place} · {plan.level} · {plan.sessions.length}× por semana</span>
      <WeekStrip plan={plan} />
      <p className={styles.meta}>Aqueça antes das séries principais e aumente a carga aos poucos conforme sua execução.</p>
    </div>
    {plan.sessions.map((session) => <section key={session.letter} className={styles.session} data-letter={session.letter}>
      <div className={styles.sessionHead}>
        <i aria-hidden="true">{session.letter}</i>
        <div><h2>{session.day} · {session.name}</h2>
          <p>{session.exercises.length} exercícios · {session.focus}</p>
          <p>~{session.minutes} min · {session.exercises.reduce((sum, move) => sum + move.sets, 0)} séries</p>
        </div>
      </div>
      <ul>{session.exercises.map((move) => <li key={move.externalId}>
        <span className={styles.thumb}><TrainingExerciseThumbnail externalId={move.externalId} name={move.name} /></span>
        <div><strong>{move.name}</strong><small><b>{move.sets} × {move.reps}</b> · {move.equipment} · {move.rest} s de descanso</small></div>
      </li>)}</ul>
    </section>)}
    <footer className={styles.sticky}>
      {save.isError && <p role="alert">{save.error.message}</p>}
      {save.isSuccess ? <>
        <p role="status">{save.data > 0 ? 'Plano adicionado às suas rotinas.' : 'Este plano já está nas suas rotinas.'}</p>
        <Link className={styles.primary} to="/workouts" viewTransition>Ver meus treinos</Link>
      </> : <button className={styles.primary} type="button" disabled={save.isPending} onClick={() => save.mutate()}>
        {save.isPending ? 'Adicionando…' : 'Adicionar aos meus treinos'}
      </button>}
    </footer>
  </>
}

export default function TrainingLibraryPage() {
  const { planId } = useParams()
  const [params, setParams] = useSearchParams()
  const [filterOpen, setFilterOpen] = useState(false)
  const plan = TRAINING_PLANS.find(({ id }) => id === planId)
  const search = params.size ? '?' + params.toString() : ''
  const matches = TRAINING_PLANS.filter((item) =>
    (!params.get('frequency') || item.sessions.length === Number(params.get('frequency'))) &&
    (!params.get('weekday') || item.sessions.some(({ day }) => day === params.get('weekday'))) &&
    (!params.get('place') || item.place === params.get('place')) &&
    (!params.get('level') || item.level === params.get('level')) &&
    (!params.get('goal') || item.goal === params.get('goal')) &&
    (!params.has('classic') || item.classic))

  return <main className={styles.page}>
    <header className={styles.header}>
      <Link to={planId ? '/workouts/library' + search : '/workouts'} viewTransition aria-label="Voltar"><ArrowLeft size={20} /></Link>
      <h1>{planId ? 'Biblioteca de treinos' : 'Treinos'}</h1>
    </header>
    {planId ? (plan ? <PlanDetail key={plan.id} plan={plan} /> : <p>Plano indisponível.</p>) : <>
      <div className={styles.intro}>
        <div><h2>Biblioteca de treinos</h2><p>{matches.length} {matches.length === 1 ? 'plano disponível' : 'planos disponíveis'}</p></div>
        <button type="button" className={styles.filter} aria-haspopup="dialog" onClick={() => setFilterOpen(true)}>
          <SlidersHorizontal size={18} /> Filtros {params.size > 0 && <b>{params.size}</b>}
        </button>
      </div>
      {groups.map((group) => {
        const plans = matches.filter(group.match)
        return plans.length > 0 && <section key={group.label} className={styles.group}>
          <h2>{group.label}</h2>
          {plans.map((item) => <PlanCard key={item.id} plan={item} search={search} />)}
        </section>
      })}
      {matches.length === 0 && <p role="status">Nenhum plano para essa combinação de filtros.</p>}
    </>}
    {filterOpen && <FilterPanel params={params} onClose={() => setFilterOpen(false)} onApply={(next) => {
      setParams(next, { replace: true })
      setFilterOpen(false)
    }} />}
  </main>
}
