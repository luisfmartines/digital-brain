import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { withSocialPhotos, removeSocialPhotos, type PostKind } from './publishing'
import { useAuth } from '../auth/useAuth'
import type { GroupRank } from './groupRankings'

export const CHALLENGE_CATEGORIES = {
  workout: 'Treino', meal: 'Dieta / refeição', reading: 'Leitura', study: 'Estudo', steps: 'Passos',
} satisfies Record<PostKind, string>

export type ChallengeRequirement = { mode: 'post' | 'photo'; goal: number }
export type ChallengeRequirements = Partial<Record<PostKind, ChallengeRequirement>>

export interface Challenge {
  id: string
  name: string
  description: string
  starts_on: string
  ends_on: string
  duration_days: number
  participant_count: number
  active_days: number
  joined: boolean
  is_creator: boolean
  closed: boolean
  requirements?: ChallengeRequirements | null
  workout_photo_goal?: number
  workout_photo_cadence?: 'day' | 'week'
  photo_urls?: string[]
  steps_per_day?: number
  personal_progress?: Omit<GroupRank, 'user_id' | 'display_name' | 'username' | 'avatar_url'> | null
}

export function challengeRequirements(challenge?: Challenge): ChallengeRequirements {
  if (challenge?.requirements) return challenge.requirements
  const goal = challenge?.workout_photo_goal ?? 1
  return goal > 0 ? { workout: { mode: 'photo', goal } } : {}
}

const PAGE_SIZE = 20
const KEY = ['social', 'challenges']

export function useChallenges(featuredId?: string) {
  const { user } = useAuth()
  return useInfiniteQuery({
    queryKey: [...KEY, user?.id, featuredId],
    enabled: !!user,
    initialPageParam: 0,
    queryFn: async ({ pageParam, signal }) => {
      const { data, error } = await supabase.rpc('list_workout_challenges_with_photos', { page_offset: pageParam, featured_id: featuredId ?? null }).abortSignal(signal)
      if (error) throw error
      return (data ?? []) as Challenge[]
    },
    getNextPageParam: (page, _pages, offset) => page.length === PAGE_SIZE ? offset + PAGE_SIZE : undefined,
  })
}

export function useSaveChallenge(existing?: Challenge) {
  const { user } = useAuth()
  const cache = useQueryClient()
  return useMutation({
    mutationFn: async (challenge: { id: string; name: string; description: string; starts_on: string; duration_days: number; requirements: ChallengeRequirements; steps_per_day: number; workout_photo_cadence: 'day' | 'week'; keptPhotos: string[]; photos: File[] }) => {
      if (!user) throw new Error('Entre novamente para criar o desafio.')
      const { id, keptPhotos, photos, ...fields } = challenge
      const { data, cleanUp } = await withSocialPhotos(user.id, id, photos, async (urls) => {
        const table = supabase.from('workout_challenges')
        const values = { ...fields, workout_photo_goal: fields.requirements.workout?.mode === 'photo' ? fields.requirements.workout.goal : 0, photo_urls: [...keptPhotos, ...urls] }
        const result = existing
          ? await table.update(values).eq('id', existing.id).eq('created_by', user.id).select('photo_urls').single()
          : await table.upsert({ id, ...values, created_by: user.id }, { ignoreDuplicates: true }).select('photo_urls').maybeSingle()
        if (!result.error && !result.data && !existing) {
          return await supabase.from('workout_challenges').select('photo_urls').eq('id', id).eq('created_by', user.id).single()
        }
        return result
      })
      await cleanUp(data?.photo_urls ?? [])
      await removeSocialPhotos(user.id, id, (existing?.photo_urls ?? []).filter((url) => !data?.photo_urls.includes(url)))
    },
    onSuccess: () => cache.invalidateQueries({ queryKey: ['social'] }),
  })
}

export function useDeleteChallenge() {
  const { user } = useAuth()
  const cache = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      if (!user) throw new Error('Entre novamente para excluir o desafio.')
      const { data, error } = await supabase.from('workout_challenges').delete()
        .eq('id', id).eq('created_by', user.id).select('photo_urls').single()
      if (error) throw new Error('Não foi possível excluir o desafio.')
      await removeSocialPhotos(user.id, id, data.photo_urls)
    },
    onSuccess: () => cache.invalidateQueries({ queryKey: ['social'] }),
  })
}

export function useChallengeMembership(challengeId: string) {
  const { user } = useAuth()
  const cache = useQueryClient()
  return useMutation({
    mutationFn: async (join: boolean) => {
      if (!user) throw new Error('Entre novamente para atualizar sua participação.')
      const { error } = join
        ? await supabase.from('workout_challenge_members')
          .upsert({ challenge_id: challengeId, user_id: user.id }, { ignoreDuplicates: true })
        : await supabase.from('workout_challenge_members').delete().eq('challenge_id', challengeId).eq('user_id', user.id)
      if (error) throw new Error('Não foi possível atualizar sua participação. Tente novamente.')
    },
    onSuccess: () => cache.invalidateQueries({ queryKey: ['social'] }),
  })
}
