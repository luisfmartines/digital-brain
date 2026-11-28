import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../auth/useAuth'
import type { Profile } from './queries'

interface AppNotification {
  id: string
  kind: 'post' | 'challenge' | 'invite' | 'app'
  title: string
  post_id: string | null
  challenge_id: string | null
  invitation_id: string | null
  created_at: string
  read_at: string | null
  actor: Profile | null
  invitation: { status: 'pending' | 'accepted' | 'declined'; guest_workout: string | null } | null
}

export function useNotifications() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['social', 'notifications', user?.id],
    enabled: !!user,
    refetchInterval: 30_000,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from('app_notifications')
        .select('id, kind, title, post_id, challenge_id, invitation_id, created_at, read_at, actor:profiles!app_notifications_actor_id_fkey(id, display_name, username, avatar_url), invitation:workout_collaborations(status, guest_workout)')
        .eq('recipient_id', user!.id).order('created_at', { ascending: false }).limit(60).abortSignal(signal)
      if (error) throw error
      return data as unknown as AppNotification[]
    },
  })
}

export function useReadNotifications() {
  const { user } = useAuth()
  const cache = useQueryClient()
  return useMutation({
    mutationFn: async (id?: string) => {
      const query = supabase.from('app_notifications').update({ read_at: new Date().toISOString() })
        .eq('recipient_id', user!.id).is('read_at', null)
      if (id) query.eq('id', id)
      const { error } = await query
      if (error) throw new Error('Não foi possível marcar a notificação como lida.')
    },
    onSuccess: () => cache.invalidateQueries({ queryKey: ['social', 'notifications'] }),
  })
}

export function useInviteWorkout(workoutId: string) {
  const { user } = useAuth()
  return useMutation({
    mutationFn: async (friendId: string) => {
      if (!user) throw new Error('Entre novamente para enviar um convite.')
      const { error } = await supabase.from('workout_collaborations').upsert({
        host_workout: workoutId, inviter_id: user.id, invitee_id: friendId,
      }, { onConflict: 'host_workout,invitee_id', ignoreDuplicates: true })
      if (error) throw new Error('Não foi possível convidar. Confirme que vocês se seguem e que o treino está em andamento.')
    },
  })
}

export function useRespondWorkoutInvite() {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: async ({ invitation, accept }: { invitation: string; accept: boolean }) => {
      const { data, error } = await supabase.rpc('respond_workout_invite', { invitation, accept })
      if (error?.message === 'Finish your active workout first') throw new Error('Finalize seu treino ativo antes de aceitar o convite.')
      if (error || (accept && !data)) throw new Error('Este convite está indisponível.')
      return data as string | null
    },
    onSuccess: () => Promise.all([
      cache.invalidateQueries({ queryKey: ['social'] }),
      cache.invalidateQueries({ queryKey: ['workouts'] }),
    ]),
  })
}
