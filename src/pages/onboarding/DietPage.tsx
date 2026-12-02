import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useAuth } from '../../features/auth/useAuth'
import { litersLabel } from '../../features/water/queries'
import { supabase } from '../../lib/supabase'
import styles from './Conversation.module.css'

export default function DietPage() {
  const { user } = useAuth()
  const query = useQuery({
    queryKey: ['tally-nutrition', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from('user_settings').select('tally_onboarding,water_goal_ml').eq('user_id', user!.id).maybeSingle()
      if (error) throw error
      return data
    },
  })
  const plan = query.data?.tally_onboarding?.healthPlan?.nutrition
  const metrics = plan ? [
    ['Calorias', plan.calories, 'kcal'], ['Proteína', plan.protein, 'g'], ['Carboidratos', plan.carbs, 'g'], ['Gordura', plan.fat, 'g'],
  ] as const : []
  return <section className={styles.controls}>
    <h1>Dieta</h1>
    <p className={styles.note}>O diário de dieta chega em breve.</p>
    {query.isLoading && <p role="status">Carregando seu plano…</p>}
    {query.isError && <p role="alert">Não foi possível carregar o plano. <button type="button" onClick={() => void query.refetch()}>Tentar novamente</button></p>}
    {query.data && <div className={styles.metrics}>
      <div><span>Água</span><strong>{litersLabel(query.data.water_goal_ml)}</strong></div>
      {metrics.map(([label, value, unit]) => <div key={label}><span>{label}</span><strong>{Number(value).toLocaleString('pt-BR')} {unit}</strong></div>)}
    </div>}
    {query.isSuccess && !plan && <p className={styles.note}>Calorias e macros a definir.</p>}
    <Link className={styles.secondary} to="/profile">Voltar para o perfil</Link>
  </section>
}
