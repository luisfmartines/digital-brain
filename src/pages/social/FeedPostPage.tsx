import { ArrowLeft } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { useAuth } from '../../features/auth/useAuth'
import { usePostConversation } from '../../features/social/queries'
import { useBackNavigation } from '../../hooks/useBackNavigation'
import FeedPostCard from '../workouts/FeedPostCard'
import workouts from '../workouts/workouts.module.css'
import styles from './Social.module.css'

export default function FeedPostPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const post = usePostConversation(id)
  const back = useBackNavigation('/?tab=feed')
  return <main className={styles.standalone}>
    <header className={styles.detailHeader}>
      <button className={workouts.back} type="button" onClick={back} aria-label="Voltar"><ArrowLeft size={20} /></button>
      <h1>Publicação</h1>
    </header>
    {post.isPending ? <p role="status">Carregando publicação…</p>
      : post.isError ? <p role="alert">Não foi possível carregar a publicação. <button type="button" onClick={() => post.refetch()}>Tentar novamente</button></p>
        : post.data && user ? <ul className={workouts.list}><FeedPostCard post={post.data} userId={user.id} /></ul>
          : <p>Esta publicação está indisponível.</p>}
  </main>
}
