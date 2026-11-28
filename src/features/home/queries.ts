import { useMutation, useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../auth/useAuth'
import { localDateStr } from '../../lib/date'
import { toggleHabitLog, useInvalidateHabits } from '../habits/queries'
import { monthKey, monthRange, totals } from '../finance/summary'
import { syncRecurringFinance } from '../finance/queries'

export function useTasksSummary() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['home', 'tasks', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const start = new Date()
      start.setHours(0, 0, 0, 0)
      const end = new Date()
      end.setHours(23, 59, 59, 999)
      const open = () => supabase.from('tasks').select('id', { count: 'exact', head: true }).is('completed_at', null).is('deleted_at', null)
      const [next, today, doneToday, dueNow] = await Promise.all([
        supabase.from('tasks').select('id, title, notes, due_at', { count: 'exact' }).is('completed_at', null).is('deleted_at', null)
          .order('due_at', { ascending: true, nullsFirst: false }).limit(1),
        open().gte('due_at', start.toISOString()).lte('due_at', end.toISOString()),
        supabase.from('tasks').select('title', { count: 'exact' }).gte('completed_at', start.toISOString()).lte('completed_at', end.toISOString()).is('deleted_at', null)
          .order('completed_at', { ascending: false }).limit(12),
        open().lte('due_at', end.toISOString()),
      ])
      if (next.error) throw next.error
      return {
        next: (next.data?.[0] ?? null) as { id: string; title: string; notes: string | null; due_at: string | null } | null,
        pending: next.count ?? 0,
        today: today.count ?? 0,
        doneToday: doneToday.count ?? 0,
        completedTitles: (doneToday.data ?? []).map(({ title }) => title as string),
        dueNow: dueNow.count ?? 0,
      }
    },
  })
}

export function useTodayHabits() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['home', 'habits', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const today = localDateStr()
      const dow = new Date().getDay()
      const since = new Date()
      since.setDate(since.getDate() - 90)
      const [habits, logs] = await Promise.all([
        supabase.from('habits').select('id, name, weekdays').is('deleted_at', null).is('archived_at', null).order('created_at'),
        supabase.from('habit_logs').select('habit_id, log_date').gte('log_date', localDateStr(since)),
      ])
      if (habits.error) throw habits.error
      if (logs.error) throw logs.error
      const logRows = (logs.data ?? []) as { habit_id: string; log_date: string }[]
      const habitRows = (habits.data ?? []) as { id: string; name: string; weekdays: number[] | null }[]
      const doneToday = new Set(logRows.filter((l) => l.log_date === today).map((l) => l.habit_id))
      const activeIds = new Set(habitRows.map((h) => h.id))
      const days = new Set(logRows.filter((l) => activeIds.has(l.habit_id)).map((l) => l.log_date))
      let streak = 0
      const d = new Date()
      if (!days.has(localDateStr(d))) d.setDate(d.getDate() - 1)
      while (days.has(localDateStr(d))) {
        streak++
        d.setDate(d.getDate() - 1)
      }
      return {
        streak,
        habits: habitRows.filter((h) => (h.weekdays ?? []).includes(dow)).map((h) => ({ id: h.id, name: h.name, done: doneToday.has(h.id) })),
      }
    },
  })
}

export function useToggleHabit() {
  const invalidate = useInvalidateHabits()
  return useMutation({
    mutationFn: ({ habitId, done }: { habitId: string; done: boolean }) => toggleHabitLog(habitId, localDateStr(), done),
    onSuccess: invalidate,
  })
}

// A sobra (margin) vem da MESMA conta usada na página de Finanças (features/finance/summary.ts)
export function useMonthFinance(enabled = true) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['home', 'finance', user?.id],
    enabled: !!user && enabled,
    queryFn: async () => {
      const { from, to } = monthRange(monthKey())
      await syncRecurringFinance()
      const [settings, tx] = await Promise.all([
        supabase.from('user_settings').select('monthly_income').maybeSingle(),
        supabase.from('transactions').select('type, kind, amount').gte('occurred_on', from).lt('occurred_on', to).is('deleted_at', null),
      ])
      if (settings.error) throw settings.error
      if (tx.error) throw tx.error
      const income = Number(settings.data?.monthly_income ?? 0)
      return { income, ...totals(income, (tx.data ?? []) as { type: 'expense' | 'income'; kind: string | null; amount: number }[]) }
    },
  })
}

// Água agora é ligada ao hábito de água (ver features/water)
export { useWater, useAddWater } from '../water/queries'

export function useWorkoutsToday() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['home', 'workouts', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const start = new Date()
      start.setHours(0, 0, 0, 0)
      const { count, error } = await supabase
        .from('workouts').select('id', { count: 'exact', head: true })
        .eq('user_id', user!.id)
        .gte('ended_at', start.toISOString()).is('deleted_at', null)
      if (error) throw error
      return count ?? 0
    },
  })
}
