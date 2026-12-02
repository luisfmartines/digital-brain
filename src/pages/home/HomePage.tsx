import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowRight, Check, CheckCircle2, ChevronDown, ChevronRight, Droplet, Flame, Dumbbell, Play, Wallet,
  type LucideIcon,
} from 'lucide-react'
import { completionPercent } from '../../features/home/completion'
import { useProfile } from '../../features/profile/useProfile'
import { useAuth } from '../../features/auth/useAuth'
import HomeTally from './HomeTally'
import {
  useMonthFinance, useTasksSummary, useTodayHabits, useToggleHabit, useWorkoutsToday,
} from '../../features/home/queries'
import { WATER_STEP, litersLabel, useAddWater, useWater } from '../../features/water/queries'
import ShareActivity from '../../components/ui/ShareActivity'
import MonthlySummary from './MonthlySummary'
import SocialFeed, { Posts } from '../social/SocialFeed'
import { useLastPerformed, useRoutines, useStartWorkout } from '../../features/workouts/queries'
import { useTasks, useToggleTask } from '../../features/tasks/queries'
import RoutineThumbnailStack from '../workouts/RoutineThumbnailStack'
import routineStyles from '../workouts/workouts.module.css'
import { formatBRL } from '../../features/onboarding/utils'
import styles from './Home.module.css'

function taskLine(t: { due_at: string | null; notes: string | null }) {
  if (!t.due_at) return t.notes ?? 'Sem horário definido'
  const d = new Date(t.due_at)
  const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === new Date().toDateString()) return `Programada para ${time}`
  return `${d.toLocaleDateString('pt-BR', { month: 'short', day: 'numeric' })} · ${time}`
}

interface HeroRow { key: string; icon: LucideIcon; label: string; text: string; ratio: number; counts: boolean; action?: ReactNode; to?: string }

function Overview() {
  const { user } = useAuth()
  const { data: profile } = useProfile()
  const tasks = useTasksSummary()
  const habits = useTodayHabits()
  const toggle = useToggleHabit()
  const finance = useMonthFinance(profile?.enabled_modules?.includes('finance') === true && !profile.hide_finances)
  const water = useWater()
  const addWater = useAddWater()
  const workoutSummary = useWorkoutsToday()
  const workoutsToday = workoutSummary.data ?? 0
  const routines = useRoutines().data ?? []
  const last = useLastPerformed().data ?? {}
  const startWorkout = useStartWorkout()
  const navigate = useNavigate()

  const modules: string[] = profile?.enabled_modules ?? []
  const has = (m: string) => modules.includes(m)
  const firstName = profile?.display_name?.split(' ')[0] ?? ''
  const [expanded, setExpanded] = useState(false)
  const taskList = useTasks(expanded && has('tasks'))
  const toggleTask = useToggleTask()
  const preview = tasks.data?.next
  const visibleTasks = expanded ? [...(taskList.data?.pending ?? []), ...(taskList.data?.done ?? [])] : preview ? [{ ...preview, completed_at: null }] : []

  const now = new Date()
  const dateLabel = now.toLocaleDateString('pt-BR', { weekday: 'short', month: 'short', day: 'numeric' })
  const margin = finance.data?.margin ?? 0
  const habitList = habits.data?.habits ?? []
  const doneCount = habitList.filter((h) => h.done).length
  const streak = habits.data?.streak ?? 0

  const ml = water.data?.ml ?? 0
  const goal = water.data?.goal ?? 2500
  const tasksTotal = (tasks.data?.doneToday ?? 0) + (tasks.data?.dueNow ?? 0)

  const rows: HeroRow[] = []
  if (has('habits')) rows.push({ key: 'habits', icon: Flame, label: 'Hábitos', text: `${doneCount}/${habitList.length} hábitos`, ratio: habitList.length ? doneCount / habitList.length : 0, counts: habitList.length > 0 })
  if (has('tasks')) rows.push({ key: 'tasks', icon: CheckCircle2, label: 'Tarefas', text: `${tasks.data?.doneToday ?? 0}/${tasksTotal} tarefas`, ratio: tasksTotal ? (tasks.data?.doneToday ?? 0) / tasksTotal : 0, counts: tasksTotal > 0 })
  rows.push({
    key: 'water', icon: Droplet, label: 'Água', text: `${litersLabel(ml)} / ${litersLabel(goal)}`, ratio: goal ? ml / goal : 0, counts: true,
    to: '/routine?tab=habits&edit=water', // toca no nome para ajustar a meta (de 500 em 500 ml)
    action: <button type="button" className={styles.heroPlus} onClick={() => addWater.mutate(WATER_STEP)} disabled={addWater.isPending} aria-label={`Adicionar ${WATER_STEP} ml de água`}>+{WATER_STEP}</button>,
  })
  if (has('workouts')) rows.push({ key: 'workout', icon: Dumbbell, label: 'Treino', text: `${Math.min(workoutsToday, 1)}/1 treino`, ratio: Math.min(workoutsToday, 1), counts: true })
  const overall = completionPercent(rows.filter((row) => row.counts).map((row) => row.ratio))
  const progressReady = water.isSuccess && (!has('tasks') || tasks.isSuccess)
    && (!has('habits') || habits.isSuccess) && (!has('workouts') || workoutSummary.isSuccess)

  // Rotina "pronta hoje": a que você treinou há mais tempo
  const ready = [...routines].sort((a, b) => (last[a.id] ?? '').localeCompare(last[b.id] ?? ''))[0]
  function startReady() {
    if (!ready) return navigate('/workouts/routines/new')
    startWorkout.mutate(ready, { onSuccess: (id) => navigate(`/workouts/active/${id}`) })
  }

  return (
    <>
      <div className={styles.topRow}>
        <span className={styles.date}>{dateLabel}</span>
      </div>

      <h1 className={styles.hello}>Olá{firstName && <>{', '}<span>{firstName}</span></>}</h1>
      <section className={styles.hero} aria-label="Resumo do dia">
        <div className={styles.sectionRow}>
          <h2>Resumo do dia</h2>
          <ShareActivity iconOnly label="Compartilhar meu dia" card={{ kind: 'day', title: 'Meu progresso', subtitle: dateLabel,
            highlight: overall + '%', highlightLabel: 'concluído hoje', metrics: rows.map((row) => ({ label: row.label, value: row.text })),
            completed: [
              ...(has('habits') ? habitList.filter((habit) => habit.done).map((habit) => habit.name) : []),
              ...(has('tasks') ? (tasks.data?.completedTitles ?? []) : []),
            ] }} />
        </div>
        <div className={styles.heroPct}>
          <strong>{overall}%</strong>
          <small>concluído hoje</small>
        </div>
        <ul className={styles.heroRows}>
          {rows.map((r) => (
            <li key={r.key}>
              <div className={styles.heroLine}>
                {r.to ? (
                  <Link to={r.to} className={styles.heroLink}><r.icon size={13} /> {r.label} <ChevronRight size={11} /></Link>
                ) : (
                  <span><r.icon size={13} /> {r.label}</span>
                )}
                <b>{r.text}</b>
                {r.action}
              </div>
              <span className={styles.heroBar}><i style={{ width: `${Math.min(100, r.ratio * 100)}%` }} /></span>
            </li>
          ))}
        </ul>
      </section>

      {has('tasks') && (
        <section className={styles.card}>
          <div className={styles.cardHead}>
            <span className={styles.iconBox}><CheckCircle2 size={18} /></span>
            <div className={styles.titleBox}>
              <strong>Tarefas</strong>
              <span className={styles.cap}>{tasks.data?.pending ?? 0} {tasks.data?.pending === 1 ? 'pendente' : 'pendentes'}</span>
            </div>
            <button type="button" className={styles.expand} aria-expanded={expanded}
              onClick={() => setExpanded((open) => !open)}>
              {expanded ? 'Recolher' : 'Ver todas'} <ChevronDown size={16} />
            </button>
          </div>
          {expanded && taskList.isPending && <p className={styles.meta} role="status">Carregando tarefas…</p>}
          {expanded && taskList.isError && <p role="alert">Não foi possível carregar as tarefas. <button type="button" onClick={() => taskList.refetch()}>Tentar novamente</button></p>}
          {toggleTask.isError && <p role="alert">Não foi possível atualizar a tarefa.</p>}
          {visibleTasks.length > 0 && <ul className={styles.taskList}>
            {visibleTasks.map((task) => (
              <li key={task.id}>
                <button type="button" className={styles.habit} aria-pressed={!!task.completed_at}
                  aria-label={(task.completed_at ? 'Reabrir ' : 'Concluir ') + task.title}
                  disabled={toggleTask.isPending} onClick={() => toggleTask.mutate({ id: task.id, done: !!task.completed_at })}>
                  <span className={styles.box + (task.completed_at ? ' ' + styles.boxOn : '')}>{task.completed_at && <Check size={12} />}</span>
                  <span className={styles.titleBox}><strong className={task.completed_at ? styles.struck : ''}>{task.title}</strong><small className={styles.meta}>{taskLine(task)}</small></span>
                </button>
              </li>
            ))}
          </ul>}
          {!visibleTasks.length && !(expanded ? taskList.isPending || taskList.isError : tasks.isPending) && (
            <Link to="/routine?tab=tasks" className={styles.strip}>
              <span className={styles.stripText}>Abrir tarefas</span><ArrowRight size={14} />
            </Link>
          )}
        </section>
      )}

      {has('habits') && (
        <section className={styles.card}>
          <div className={styles.cardHead}>
            <span className={styles.iconBox}><Flame size={18} /></span>
            <div className={styles.titleBox}>
              <span className={styles.cap}>Hábitos</span>
              <strong>{streak > 0 ? `Sequência ativa de ${streak} dias` : 'Hábitos de hoje'}</strong>
            </div>
            <span className={styles.meta}>{doneCount} de {habitList.length} concluídos</span>
          </div>
          {habitList.length > 0 ? (
            <div className={styles.habitGrid}>
              {habitList.slice(0, 4).map((h) => (
                <button key={h.id} type="button" className={styles.habit} onClick={() => toggle.mutate({ habitId: h.id, done: h.done })}>
                  <span className={`${styles.box} ${h.done ? styles.boxOn : ''}`}>{h.done && <Check size={12} />}</span>
                  <span className={h.done ? styles.struck : ''}>{h.name}</span>
                </button>
              ))}
            </div>
          ) : (
            <Link to="/routine?tab=habits" className={styles.strip}>
              <span className={styles.stripText}>Nenhum hábito programado hoje</span>
              <ArrowRight size={14} />
            </Link>
          )}
        </section>
      )}

      {(has('workouts') || has('finance')) && <div className={styles.compactGrid}>
        {has('workouts') && <section className={routineStyles.routine} aria-label="Próximo treino">
          <span className={styles.cap}>Próximo treino</span>
          {ready ? <>
            <RoutineThumbnailStack exercises={ready.routine_exercises} />
            <div className={routineStyles.routineInfo}>
              <h2><Link className={routineStyles.routinePreviewHit} to={'/workouts/routines/' + ready.id} viewTransition>{ready.name}</Link></h2>
              <small>{ready.routine_exercises.length} {ready.routine_exercises.length === 1 ? 'exercício' : 'exercícios'}</small>
            </div>
          </> : <p className={styles.meta}>Nenhuma rotina</p>}
          <button type="button" className={routineStyles.routineAction + ' ' + routineStyles.quickStart}
            onClick={startReady} disabled={startWorkout.isPending}><Play size={14} /> {ready ? 'Iniciar' : 'Criar rotina'}</button>
          {startWorkout.isError && <small role="alert">Não foi possível iniciar o treino.</small>}
        </section>}
        {has('finance') && <Link to="/finance" viewTransition className={styles.balanceCard}>
          <span className={styles.cap}>Saldo do mês</span>
          <span className={styles.iconBox}><Wallet size={18} /></span>
          <strong>{profile?.hide_finances ? 'R$ ••••' : formatBRL(margin)}</strong>
        </Link>}
      </div>}

      <section className={styles.homeFeed} aria-labelledby="home-feed">
        <div className={styles.sectionRow}><h2 id="home-feed">Feed</h2><Link to="/?tab=feed">Ver feed <ChevronRight size={16} /></Link></div>
        <Posts />
      </section>
      <MonthlySummary />
      {user && <HomeTally key={user.id} userId={user.id} progress={overall / 100}
        completed={progressReady ? rows.filter((row) => row.counts && row.ratio >= 1).map((row) => row.key).join(',') : null} />}
    </>
  )
}

export default function HomePage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'feed' ? 'feed' : 'home'

  return (
    <div className={styles.page}>
      <div className={styles.tabs} role="tablist">
        {(['home', 'feed'] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            className={tab === t ? styles.tabOn : styles.tab}
            onClick={() => setParams(t === 'home' ? {} : { tab: t }, { replace: true })}
          >
            {t === 'home' ? 'Início' : 'Feed'}
          </button>
        ))}
      </div>
      {tab === 'feed' ? <SocialFeed /> : <Overview />}
    </div>
  )
}
