import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CalendarDays, ChevronRight, CheckCircle2, Clock, Dumbbell, Flame, Repeat2, Weight } from 'lucide-react'
import { useAuth } from '../../features/auth/useAuth'
import { monthLabel } from '../../features/finance/summary'
import { supabase } from '../../lib/supabase'
import Dialog from '../../components/ui/Dialog'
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

const calendar = new Intl.DateTimeFormat('sv-SE', {
  year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'America/Sao_Paulo',
})

function readWindow() {
  const [year, month, day] = calendar.format(new Date()).split('-').map(Number)
  if (day > 3) return null
  const previous = new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 7)
  return { month: previous, firstDay: day === 1 }
}

const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

function duration(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  if (seconds > 0 && !minutes) return '< 1 min'
  return minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`
}

function Summary({ month, userId }: { month: string; userId: string }) {
  const query = useQuery({
    queryKey: ['monthly-activity', userId, month],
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

  return <div className={styles.page}>
    <p className={styles.period}>{monthLabel(month)}</p>
    {query.isPending && <p role="status">Carregando resumo…</p>}
    {query.isError && <p role="alert">Não foi possível carregar o resumo. <button type="button" onClick={() => query.refetch()}>Tentar novamente</button></p>}
    {metrics && <>
      <dl className={styles.metrics}>
        {metrics.map(({ label, value, Icon }) => <div key={label}><Icon size={19} aria-hidden="true" /><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      <ShareActivity label="Compartilhar resumo" card={{ kind: 'month', title: monthLabel(month), metrics }} />
    </>}
  </div>
}

function MonthlyMessage({ month, firstDay, userId }: { month: string; firstDay: boolean; userId: string }) {
  const key = 'hebbian:monthly-summary:' + userId
  const [open, setOpen] = useState(() => {
    if (!firstDay) return false
    try { return localStorage.getItem(key) !== month }
    catch { return true }
  })

  function close() {
    setOpen(false)
    try { localStorage.setItem(key, month) } catch { /* A mensagem continua disponível no Início. */ }
  }

  return <>
    <button type="button" className={styles.notice} aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <CalendarDays size={20} aria-hidden="true" />
      <span><strong>Seu resumo mensal chegou</strong><small>{monthLabel(month)}</small></span>
      <ChevronRight size={18} aria-hidden="true" />
    </button>
    {open && <Dialog title="Resumo mensal" onClose={close}><Summary month={month} userId={userId} /></Dialog>}
  </>
}

export default function MonthlySummary() {
  const { user } = useAuth()
  const [period, setPeriod] = useState(readWindow)
  useEffect(() => {
    const refresh = () => {
      const next = readWindow()
      setPeriod((current) => current?.month === next?.month && current?.firstDay === next?.firstDay ? current : next)
    }
    const timer = window.setInterval(refresh, 30_000)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  return period && user ? <MonthlyMessage key={user.id + period.month} {...period} userId={user.id} /> : null
}
