import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Dumbbell, Layers, Plus, Timer, Zap } from 'lucide-react'
import PodiumRanking from '../../components/ui/PodiumRanking'
import { useAuth } from '../../features/auth/useAuth'
import { useLeaderboard } from '../../features/social/queries'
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
      : <PodiumRanking rows={sorted} userId={user?.id}
        score={(athlete) => <>{fmtNum(athlete[metric.id])} <small>{metric.unit}</small></>}
        detail={(athlete) => <><Zap size={12} aria-hidden="true" /> +{fmtNum(athlete.xp)} XP</>} />}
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
