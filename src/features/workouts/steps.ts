import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../auth/useAuth'

export function useDailySteps(day: string) {
  const { user } = useAuth()
  const cache = useQueryClient()
  const key = ['workouts', 'steps', user?.id, day]
  const read = useQuery({
    queryKey: key,
    enabled: !!user,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from('daily_steps').select('steps').eq('user_id', user!.id).eq('log_date', day).abortSignal(signal).maybeSingle()
      if (error) throw error
      return data?.steps ?? 0
    },
  })
  const save = useMutation({
    mutationFn: async (steps: number) => {
      if (!user) throw new Error('Entre novamente para registrar os passos.')
      const { error } = await supabase.from('daily_steps').upsert({ user_id: user.id, log_date: day, steps }, { onConflict: 'user_id,log_date' })
      if (error) throw new Error('Não foi possível registrar os passos.')
      return steps
    },
    onSuccess: (steps) => cache.setQueryData(key, steps),
  })
  return { read, save }
}
