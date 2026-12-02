import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useAuth } from '../auth/useAuth'
import type { PostKind } from './publishing'
import { supabase } from '../../lib/supabase'

export type RankingKind = 'community' | 'challenge'

export type GroupRank = {
  user_id: string; display_name: string | null; username: string | null; avatar_url: string | null
  position: number; streak: number; active_days: number; today_photos?: number | null; period_photos?: number | null
  period_progress?: Partial<Record<PostKind, number>> | null
  steps_today?: number | null
  completed_days?: number | null
}

export function useGroupRanking(kind: RankingKind, target?: string) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['social', 'group-ranking', kind, user?.id, target],
    enabled: !!user && !!target,
    queryFn: async () => {
      const { data, error } = await supabase.rpc(kind === 'community' ? 'community_streak_ranking' : 'challenge_photo_ranking', { target })
      if (error) throw error
      return (data ?? []) as GroupRank[]
    },
  })
}

export function useGroupRankingPage(kind: RankingKind, target: string) {
  const { user } = useAuth()
  return useInfiniteQuery({
    queryKey: ['social', 'group-ranking', kind, user?.id, target, 'detail'],
    enabled: !!user && !!target,
    initialPageParam: 0,
    queryFn: async ({ pageParam, signal }) => {
      const { data, error } = await supabase.rpc(kind === 'community' ? 'community_streak_ranking_page' : 'challenge_photo_ranking_page', { target, page_offset: pageParam }).abortSignal(signal)
      if (error) throw error
      return (data ?? []) as GroupRank[]
    },
    getNextPageParam: (page, _pages, offset) => page.length === 30 ? offset + page.length : undefined,
  })
}

const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' })
const monthName = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', month: 'long', year: 'numeric' })
export const rankingMonth = () => {
  const now = new Date()
  const [year, month] = calendar.format(now).split('-').map(Number)
  return { label: monthName.format(now), days: new Date(Date.UTC(year, month, 0)).getUTCDate() }
}

export function rankingPath(kind: RankingKind, id: string) {
  return '/feed/' + (kind === 'community' ? 'communities/' : 'challenges/') + id
}
