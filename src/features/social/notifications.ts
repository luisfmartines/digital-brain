import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../auth/useAuth'
import type { Profile } from './queries'

export interface AppNotification {
  id: string
  kind: 'post' | 'challenge' | 'invite' | 'app'
  interaction?: 'like' | 'comment' | null
  title: string
  post_id: string | null
  challenge_id: string | null
  invitation_id: string | null
  created_at: string
  read_at: string | null
  actor: Profile | null
  post: { caption: string | null; photo_url: string | null; photo_urls: string[] | null } | null
  invitation: { status: 'pending' | 'accepted' | 'declined'; guest_workout: string | null } | null
}

export const INVITE_LIFETIME_MS = 10_000
export const inviteDeadline = (item: AppNotification) => Date.parse(item.created_at) + INVITE_LIFETIME_MS

export function useNotificationUpdates() {
  const { user } = useAuth()
  const userId = user?.id
  const cache = useQueryClient()
  const [connected, setConnected] = useState(false)
  useEffect(() => {
    if (!userId) return
    const refresh = () => { void cache.invalidateQueries({ queryKey: ['social', 'notifications', userId] }) }
    const channel = supabase.channel(`notifications:${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_notifications', filter: `recipient_id=eq.${userId}` }, refresh)
      .subscribe((status) => {
        setConnected(status === 'SUBSCRIBED')
        if (status === 'SUBSCRIBED') refresh()
      })
    return () => { void supabase.removeChannel(channel) }
  }, [cache, userId])
  return connected
}

export function useNotifications(refetchInterval = 30_000) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['social', 'notifications', user?.id],
    enabled: !!user,
    refetchInterval,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from('app_notifications')
        .select('id, kind, interaction, title, post_id, challenge_id, invitation_id, created_at, read_at, actor:profiles!app_notifications_actor_id_fkey(id, display_name, username, avatar_url), invitation:workout_collaborations(status, guest_workout), post:posts!app_notifications_post_id_fkey(caption, photo_url, photo_urls)')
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

export function useDeleteNotification() {
  const { user } = useAuth()
  const cache = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      if (!user) throw new Error('Entre novamente para excluir a notificação.')
      const { error } = await supabase.from('app_notifications').delete()
        .eq('id', id).eq('recipient_id', user.id).not('read_at', 'is', null)
      if (error) throw new Error('Não foi possível excluir a notificação.')
    },
    onSuccess: () => cache.invalidateQueries({ queryKey: ['social', 'notifications'] }),
  })
}

export function useInviteWorkout(workoutId: string) {
  const { user } = useAuth()
  return useMutation({
    mutationFn: async (friendId: string) => {
      if (!user) throw new Error('Entre novamente para enviar um convite.')
      const { error } = await supabase.rpc('send_workout_invite', { session_id: workoutId, friend_id: friendId })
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
