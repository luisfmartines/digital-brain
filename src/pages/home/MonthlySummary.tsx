import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, Clock, Dumbbell, Flame, Repeat2, Weight } from 'lucide-react'
import { useAuth } from '../../features/auth/useAuth'
import { monthLabel } from '../../features/finance/summary'
import { supabase } from '../../lib/supabase'
import ShareActivity from '../../components/ui/ShareActivity'
import styles from './MonthlySummary.module.css'

interface Summary {
  habits: number
  tasks: number
  workouts: number
  seconds: number
  volume: number
  reps: number
}

const currentMonth = () => new Intl.DateTimeFormat('sv-SE', {
  year: 'numeric', month: '2-digit', timeZone: 'America/Sao_Paulo',
}).format(new Date())

const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

function duration(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  if (seconds > 0 && !minutes) return '< 1 min'
  return minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`
}

export default function MonthlySummary() {
  const { user } = useAuth()
  const [month, setMonth] = useState(currentMonth)
  const query = useQuery({
    queryKey: ['monthly-activity', user?.id, month],
    enabled: !!user && /^[0-9]{4}-[0-9]{2}$/.test(month),
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.rpc('monthly_activity_summary', { month_start: month + '-01' }).abortSignal(signal)
      if (error || !data) throw new Error('Não foi possível carregar o resumo do mês.')
      return data as Summary
    },
  })
  const data = query.data
  const metrics = data && [
    { label: 'Hábitos concluídos', value: number.format(data.habits), Icon: Flame },
    { label: 'Tarefas concluídas', value: number.format(data.tasks), Icon: CheckCircle2 },
    { label: 'Treinos registrados', value: number.format(data.workouts), Icon: Dumbbell },
    { label: 'Tempo na academia', value: duration(data.seconds), Icon: Clock },
    { label: 'Volume de treino', value: number.format(data.volume) + ' kg', Icon: Weight },
    { label: 'Repetições', value: number.format(data.reps), Icon: Repeat2 },
  ]

  return <section className={styles.page} aria-labelledby="monthly-title">
    <div className={styles.heading}>
      <h1 id="monthly-title">Resumo mensal</h1>
      <label>Mês <input type="month" value={month} max={currentMonth()} onChange={(event) => {
        if (event.target.value && event.target.value <= currentMonth()) setMonth(event.target.value)
      }} /></label>
    </div>
    {query.isPending && <p role="status">Carregando resumo…</p>}
    {query.isError && <p role="alert">Não foi possível carregar o resumo. <button type="button" onClick={() => query.refetch()}>Tentar novamente</button></p>}
    {metrics && <>
      <dl className={styles.metrics}>
        {metrics.map(({ label, value, Icon }) => <div key={label}><Icon size={19} aria-hidden="true" /><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      <ShareActivity label="Compartilhar resumo" card={{ kind: 'month', title: monthLabel(month), metrics }} />
    </>}
  </section>
}
