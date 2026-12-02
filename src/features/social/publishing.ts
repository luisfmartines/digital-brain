import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../auth/useAuth'
import type { ActivityCategory } from '../workouts/activities'
import { resizeImage } from '../workouts/utils'

export const MAX_PHOTOS = 3
const MAX_BYTES = 6 * 1024 * 1024
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

export function photoError(file: File) {
  if (!IMAGE_TYPES.has(file.type)) return 'Escolha uma foto JPG, PNG, WebP ou GIF.'
  if (file.size > MAX_BYTES) return 'Cada foto pode ter até 6 MB.'
  if (!file.size) return 'A foto está vazia.'
  return null
}

export async function withSocialPhotos<T>(
  userId: string, draftId: string, files: File[], save: (urls: string[]) => Promise<{ data: T; error: { code: string } | null }>,
  privatePost = false,
) {
  if (files.length > MAX_PHOTOS) throw new Error(`Anexe até ${MAX_PHOTOS} fotos.`)
  const bucket = supabase.storage.from(privatePost ? 'exercise-photos' : 'post-media')
  const attachment = (path: string) => privatePost ? 'private-post:' + path : bucket.getPublicUrl(path).data.publicUrl
  const uploaded: string[] = []
  async function cleanUp(urls: string[] = []) {
    const unused = uploaded.filter((path) => !urls.includes(attachment(path)))
    if (unused.length) await bucket.remove(unused).catch(() => undefined)
  }
  const results = await Promise.allSettled(files.map(async (file) => {
    const invalid = photoError(file)
    if (invalid) throw new Error(invalid)
    const image = await resizeImage(file, 1280)
    const path = userId + (privatePost ? '/private-posts/' : '/') + draftId + '-' + crypto.randomUUID() + '.jpg'
    const { error } = await bucket.upload(path, image, { contentType: 'image/jpeg' })
    if (error) throw error
    uploaded.push(path)
    return attachment(path)
  }))
  const urls = results.flatMap((result) => result.status === 'fulfilled' ? [result.value] : [])
  if (urls.length !== files.length) {
    await cleanUp()
    throw new Error('Não foi possível enviar todas as fotos. Tente novamente.')
  }
  const result = await save(urls)
  if (result.error) {
    if (/^[0-9A-Z]{5}$/.test(result.error.code) || result.error.code === 'PGRST202') await cleanUp()
    throw new Error('Não foi possível salvar. Tente novamente.')
  }
  return { data: result.data, cleanUp }
}

export async function removeSocialPhotos(userId: string, draftId: string, urls: string[]) {
  const bucket = supabase.storage.from('post-media')
  const prefix = userId + '/' + draftId + '-'
  const base = bucket.getPublicUrl(prefix).data.publicUrl
  const paths = urls.filter((url) => url.startsWith(base) && /^[a-f0-9-]{36}[.]jpg$/i.test(url.slice(base.length)))
    .map((url) => prefix + url.slice(base.length))
  if (paths.length) await bucket.remove(paths).catch(() => undefined)
}

export type ActivityPostKind = 'study' | 'reading' | 'steps'
export type PostKind = 'workout' | 'meal' | ActivityPostKind
export const POST_LABELS = { workout: 'Treino', meal: 'Refeição', study: 'Estudo', reading: 'Leitura', steps: 'Passos' } satisfies Record<PostKind, string>

export type PostAudience = 'everyone' | 'club_friends' | 'friends' | 'clubs' | 'self'

interface PublishInput {
  id: string
  caption: string
  photos: File[]
  audience: PostAudience
  minutes?: number
  category?: ActivityCategory
  activityName?: string
  steps?: number
  kind?: PostKind
}

export function usePublishPost() {
  const { user } = useAuth()
  const cache = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, caption, photos, audience, category, minutes, kind, activityName, steps }: PublishInput) => {
      if (!user) throw new Error('Entre novamente para publicar.')
      const { data, cleanUp } = await withSocialPhotos(user.id, id, photos, async (urls) => {
        if (kind === 'meal') return await supabase.rpc('publish_meal_post', {
          draft_id: id, post_caption: caption, selected_photos: urls, post_audience: audience,
        })
        if (kind === 'study' || kind === 'reading' || kind === 'steps') return await supabase.rpc('publish_activity_post', {
          draft_id: id, post_caption: caption, selected_photos: urls, post_audience: audience,
          activity_kind: kind, activity_name: activityName ?? null, activity_value: (kind === 'steps' ? steps : minutes) ?? null,
        })
        return await supabase.rpc('publish_post_with_audience', {
          draft_id: id, post_caption: caption, selected_photos: urls, post_audience: audience,
          activity_category: category ?? null, activity_name: null, activity_minutes: minutes ?? null, activity_distance: null,
        })
      }, audience === 'self')
      if (Array.isArray(data)) await cleanUp(data)
    },
    onSuccess: () => Promise.all([
      cache.invalidateQueries({ queryKey: ['social'] }),
      cache.invalidateQueries({ queryKey: ['workouts'] }),
      cache.invalidateQueries({ queryKey: ['profile'] }),
      cache.invalidateQueries({ queryKey: ['home'] }),
      cache.invalidateQueries({ queryKey: ['monthly-activity'] }),
    ]),
  })
}

export function usePublishRoutine() {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: async ({ draftId, routineId, caption, audience }: {
      draftId: string; routineId: string; caption: string; audience: PostAudience
    }) => {
      const { error } = await supabase.rpc('publish_routine_post', {
        draft_id: draftId, source_routine: routineId, post_caption: caption, post_audience: audience,
      })
      if (error) throw new Error('Não foi possível publicar a rotina. Tente novamente.')
    },
    onSuccess: () => cache.invalidateQueries({ queryKey: ['social'] }),
  })
}

export function useDeleteActivityPost() {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('remove_activity_post', { target: id })
      if (error) throw new Error('Não foi possível excluir a publicação. Tente novamente.')
    },
    onSuccess: () => cache.invalidateQueries({ queryKey: ['social'] }),
  })
}
