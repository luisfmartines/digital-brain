import { useEffect, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Navigate, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import AiAvatar from '../../components/assistant/AiAvatar'
import { useAuth } from '../../features/auth/useAuth'
import { useConnectGoogle, useGoogleConnection } from '../../features/calendar/google'
import { useProfile } from '../../features/profile/useProfile'
import {
  answersForSave, clearConversation, healthPlanFor, isCalendarPending, markCalendarPending, pendingConversation,
} from '../../features/onboarding/conversation'
import styles from './Conversation.module.css'

export default function FinishConversationPage() {
  const { user } = useAuth()
  const profile = useProfile()
  const navigate = useNavigate()
  const cache = useQueryClient()
  const google = useConnectGoogle()
  const connection = useGoogleConnection()
  const [draft] = useState(() => pendingConversation(user?.email))
  const [saved, setSaved] = useState(false)
  const started = useRef(false)
  const calendar = isCalendarPending(user?.id)

  const { mutate: save, isPending: busy, isError: error } = useMutation({
    mutationFn: async () => {
      if (!draft || !user) throw new Error('Configuração indisponível.')
      const answers = answersForSave(draft.answers)
      const plan = healthPlanFor(answers)
      const { error } = await supabase.rpc('finish_tally_onboarding', {
        answers, health_plan: { bmi: plan.bmi, waterMl: plan.waterMl, nutrition: plan.nutrition },
      })
      if (error) throw error
      if (answers.calendar === 'connect') {
        try { markCalendarPending(user.id, true) } catch { /* The preference is already in the profile. */ }
      }
      try { clearConversation() } catch { /* The transaction is idempotent. */ }
      return answers.calendar === 'connect'
    },
    onSuccess: async (connect) => {
      if (connect) setSaved(true)
      await Promise.all([cache.invalidateQueries({ queryKey: ['profile', user?.id] }), cache.invalidateQueries({ queryKey: ['home'] })])
      if (!connect) void navigate('/', { replace: true })
    },
  })

  const needsSaving = !!draft && profile.data?.onboarding_completed === false
  useEffect(() => {
    if (!needsSaving || started.current) return
    started.current = true
    save()
  }, [needsSaving, save])

  function enter() {
    if (user) {
      try { markCalendarPending(user.id, false) } catch { /* Storage may be unavailable. */ }
    }
    void navigate('/', { replace: true })
  }

  if (profile.isPending) return <main className={styles.finish}><p role="status">Carregando seu perfil…</p></main>
  if (profile.isError) return <main className={styles.finish}><button className={styles.primary} onClick={() => void profile.refetch()}>Tentar carregar seu perfil novamente</button></main>
  if ((saved || calendar) && connection.data) return <main className={styles.finish}>
    <h1>Google Agenda conectado</h1><button className={styles.primary} onClick={enter}>Ir para a Home</button>
  </main>
  if (saved || calendar) return <main className={styles.finish}>
    <AiAvatar state="happy" size={82} progress={1} />
    <h1>Conectar Google Agenda</h1>
    <p>Confirme a conexão na sua conta Google para ver os compromissos no Hebbian.</p>
    {google.isError && <p role="alert">Não consegui abrir a conexão. Tente novamente ou continue para a Home.</p>}
    <button type="button" className={styles.primary} disabled={google.isPending} onClick={() => google.mutate(undefined, {
      onSuccess: () => { void connection.refetch() },
    })}>Conectar Google Agenda</button>
    <button type="button" className={styles.secondary} onClick={enter}>Depois</button>
  </main>
  if (!draft || profile.data?.onboarding_completed) return <Navigate to="/" replace />
  return <main className={styles.finish}>
    <AiAvatar state={busy ? 'working' : error ? 'error' : 'happy'} size={96} progress={1} />
    <h1>{error ? 'Finalize sua configuração' : 'Preparando seu Hebbian'}</h1>
    {error ? <>
      <p className={styles.error} role="alert">Não consegui salvar suas respostas.</p>
      <button type="button" className={styles.primary} onClick={() => save()}>Tentar novamente</button>
    </> : <p role="status">Salvando suas respostas na sua conta…</p>}
  </main>
}
