import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Dumbbell, Layers, Plus, Timer, Trophy, Zap } from 'lucide-react'
import Avatar from '../../components/ui/Avatar'
import { useAuth } from '../../features/auth/useAuth'
import { useLeaderboard, type Rival } from '../../features/social/queries'
import { useRoutines, useStartWorkout } from '../../features/workouts/queries'
import { fmtNum } from '../../features/workouts/utils'
import { addDays, startOfWeek } from '../../lib/date'
import styles from './RankingView.module.css'

const metrics = [
  { id: 'volume_kg', label: 'Carga', unit: 'kg', icon: Dumbbell },
  { id: 'minutes', label: 'Tempo', unit: 'min', icon: Timer },
  { id: 'sets', label: 'Séries', unit: 'séries', icon: Layers },
] as const
const dateFormat = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' })

export default function RankingView() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const routines = useRoutines()
  const start = useStartWorkout()
  const [currentWeek] = useState(() => startOfWeek(new Date()))
  const [weekStart, setWeekStart] = useState(currentWeek)
  const [metric, setMetric] = useState<(typeof metrics)[number]>(metrics[0])
  const board = useLeaderboard(weekStart)
  const sorted = [...(board.data ?? [])].sort((a, b) => b[metric.id] - a[metric.id])
  const position = sorted.findIndex((athlete) => athlete.user_id === user?.id) + 1
  const podium = [2, 1, 3].filter((place) => place <= sorted.length)

  function renderAthlete(athlete: Rival, place: number) {
    const onPodium = place <= 3
    const leader = place === 1
    const name = athlete.display_name ?? athlete.username ?? 'Atleta'
    const own = athlete.user_id === user?.id
    return <li key={athlete.user_id} value={place} className={styles.athlete} data-leader={leader || undefined}>
      <Link to={own ? '/profile' : '/profiles/' + athlete.user_id} viewTransition>
        <span className={styles.position} aria-label={place + 'º lugar'}>
          {leader && <Trophy size={13} aria-hidden="true" />}
          {place}º
        </span>
        <Avatar url={athlete.avatar_url} name={athlete.display_name ?? athlete.username} size={leader ? 42 : 38} />
        <span className={styles.identity}>
          <strong title={name}>{name}</strong>
          {own ? <small>Você</small> : !onPodium && athlete.username && <small>@{athlete.username}</small>}
        </span>
        <span className={styles.score}>
          <strong>{fmtNum(athlete[metric.id])} <small>{metric.unit}</small></strong>
          <span><Zap size={12} aria-hidden="true" /> +{fmtNum(athlete.xp)} XP</span>
        </span>
      </Link>
    </li>
  }

  return <section className={styles.board} aria-labelledby="ranking-title">
    <header className={styles.header}>
      <div><h1 id="ranking-title">Classificação semanal</h1><p>{sorted.length} {sorted.length === 1 ? 'atleta' : 'atletas'} no seu círculo</p></div>
      <div className={styles.period}>
        <button type="button" aria-label="Semana anterior" onClick={() => setWeekStart(addDays(weekStart, -7))}><ChevronLeft size={17} /></button>
        <span aria-live="polite">{dateFormat.format(weekStart)} – {dateFormat.format(addDays(weekStart, 6))}</span>
        <button type="button" aria-label="Próxima semana" disabled={weekStart.getTime() === currentWeek.getTime()} onClick={() => setWeekStart(addDays(weekStart, 7))}><ChevronRight size={17} /></button>
      </div>
    </header>

    <div className={styles.metrics} role="group" aria-label="Métrica da classificação">
      {metrics.map((item) => <button type="button" key={item.id} aria-pressed={metric.id === item.id} onClick={() => setMetric(item)}>
        <item.icon size={16} aria-hidden="true" /> {item.label}
      </button>)}
    </div>

    {board.isPending ? <p className={styles.state} role="status">Carregando classificação…</p>
      : board.isError ? <p className={styles.state} role="alert">Não foi possível carregar a classificação. <button type="button" onClick={() => board.refetch()}>Tentar novamente</button></p>
      : sorted.length === 0 ? <p className={styles.state}>Nenhum treino registrado no seu círculo nesta semana.</p>
      : <>
        <ol className={styles.podium} aria-label="Pódio">
          {podium.map((place) => renderAthlete(sorted[place - 1], place))}
        </ol>
        {sorted.length > 3 && <ol className={styles.list} start={4} aria-label="Demais posições">
          {sorted.slice(3).map((athlete, index) => renderAthlete(athlete, index + 4))}
        </ol>}
      </>}
    {!!position && <footer className={styles.footer}>
      <span>Sua posição <strong>{position}º</strong></span>
      <button type="button" disabled={start.isPending || routines.isPending}
        onClick={() => start.mutate(routines.data?.[0], { onSuccess: (id) => navigate('/workouts/active/' + id) })}>
        <Plus size={16} /> Registrar carga
      </button>
      {start.isError && <p role="alert">Não foi possível iniciar o treino. Tente novamente.</p>}
    </footer>}
  </section>
}
