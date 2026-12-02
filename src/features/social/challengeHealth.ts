import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useDevice } from '../../expo/device'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../auth/useAuth'

export const challengeCalendar = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
})

export function useChallengeHealth() {
  const device = useDevice()
  const { user } = useAuth()
  const cache = useQueryClient()
  const userId = user?.id
  const storageKey = `hebbian:challenge-health:v1:${userId}`
  const statusKey = ['challenge-health-consent', userId]
  const stepsKey = ['challenge-health-steps', userId]
  const supported = !!device?.readHealthSteps
  const consent = useQuery({
    queryKey: statusKey,
    enabled: !!userId && supported,
    staleTime: Infinity,
    queryFn: () => {
      try { return localStorage.getItem(storageKey) === 'true' }
      catch { return false }
    },
  }).data ?? false

  async function read(prompt: boolean) {
    if (!device?.readHealthSteps || !userId) return { status: 'unavailable' as const }
    async function hasActiveChallenge() {
      const { data, error } = await supabase.rpc('has_active_steps_challenge')
      if (error) throw error
      return !!data
    }
    if (!prompt && !await hasActiveChallenge()) return { status: 'idle' as const }

    const now = new Date()
    const day = challengeCalendar.format(now)
    const result = await device.readHealthSteps(new Date(`${day}T00:00:00-03:00`).toISOString(), now.toISOString(), prompt)
    if (result.status !== 'ok') return result

    const count = Math.min(2_147_483_647, Math.max(0, Math.floor(result.count)))
    if (prompt && !await hasActiveChallenge()) return { status: 'ok' as const, count }
    const previous = cache.getQueryData<{ day?: string; count?: number }>(stepsKey)
    if (previous?.day !== day || previous.count !== count) {
      const { data: { session } } = await supabase.auth.getSession()
      if (session?.user.id !== userId) return { status: 'idle' as const }
      const { error } = await supabase.rpc('record_challenge_health_steps', { day, total: count })
      if (error) throw error
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['social', 'challenges'] }),
        cache.invalidateQueries({ queryKey: ['social', 'group-ranking', 'challenge'] }),
      ])
    }
    return { status: 'ok' as const, day, count }
  }

  const sync = useQuery({
    queryKey: stepsKey,
    enabled: !!userId && supported && consent && device?.isForeground !== false,
    queryFn: () => read(false),
    refetchInterval: 60_000,
    staleTime: 30_000,
    retry: 1,
  })
  const connect = useMutation({
    mutationFn: () => read(true),
    onSuccess: (result) => {
      cache.setQueryData(stepsKey, result)
      if (result.status === 'ok' || result.status === 'no-data') {
        try { localStorage.setItem(storageKey, 'true') } catch { /* The current session can still sync. */ }
        cache.setQueryData(statusKey, true)
      }
    },
  })

  return { supported, consent, sync, connect, status: sync.data?.status }
}

export function ChallengeHealthSync() {
  useChallengeHealth()
  return null
}
