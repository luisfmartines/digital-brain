import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useAuth } from '../auth/useAuth'
import { supabase } from '../../lib/supabase'

export type GroupRank = {
  user_id: string; display_name: string | null; username: string | null; avatar_url: string | null
  position: number; streak: number; active_days: number; today_photos?: number | null; period_photos?: number | null
}

export function useGroupRanking(kind: 'community' | 'challenge', target?: string) {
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

export function useCommunityRankingPage(target?: string) {
  const { user } = useAuth()
  return useInfiniteQuery({
    queryKey: ['social', 'group-ranking', 'community-detail', user?.id, target],
    enabled: !!user && !!target,
    initialPageParam: 0,
    queryFn: async ({ pageParam, signal }) => {
      const { data, error } = await supabase.rpc('community_streak_ranking_page', { target, page_offset: pageParam }).abortSignal(signal)
      if (error) throw error
      return (data ?? []) as GroupRank[]
    },
    getNextPageParam: (page, _pages, offset) => page.length === 30 ? offset + page.length : undefined,
  })
}
