import { useState } from 'react'
import { Activity, ChevronRight, Heart, MessageCircle, Send, Trophy, Zap } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import Avatar from '../../components/ui/Avatar'
import ActionSheet from '../../components/ui/ActionSheet'
import { useDevice } from '../../expo/device'
import { useToggleLike, type FeedPost } from '../../features/social/queries'
import { ago, fmtNum, xpFor } from '../../features/workouts/utils'
import { formatDistance } from '../../features/workouts/activities'
import styles from './workouts.module.css'

export default function PostCard({ post, userId }: { post: FeedPost; userId: string }) {
  const navigate = useNavigate()
  const device = useDevice()
  const like = useToggleLike()
  const [participantsOpen, setParticipantsOpen] = useState(false)
  const participants = [post.author, ...(post.collaborators ?? [])].filter((person) => person != null)
  const group = !!post.collaborators?.length
  const nameOf = (person: (typeof participants)[number]) => person.display_name || person.username || 'Atleta'
  const groupName = participants.length > 3
    ? `${post.author ? nameOf(post.author) : 'Atleta'} e mais ${post.collaborators?.length} pessoas`
    : participants.map(nameOf).join(' e ')
  const w = post.workout
  const photos = post.photo_urls?.length ? post.photo_urls : post.photo_url ? [post.photo_url] : []
  const lastComment = post.comments[post.comments.length - 1]
  const openComments = () => navigate(`/feed/posts/${post.id}/comments`)

  async function share() {
    const author = post.author?.display_name ?? 'Um amigo'
    const msg = post.caption ? author + ' · ' + post.caption
      : w ? `${author} concluiu ${w.name} no Hebbian.` : `${author} compartilhou uma foto no Hebbian.`
    if (device || navigator.share) {
      try {
        if (device) await device.shareText(msg)
        else await navigator.share({ title: 'Hebbian', text: msg })
      } catch {
        // cancelado
      }
    } else {
      await navigator.clipboard.writeText(msg)
    }
  }

  return (
    <li className={styles.post}>
      <div className={styles.postHead}>
        {group ? (
          <button type="button" className={styles.groupAvatars} onClick={() => setParticipantsOpen(true)} aria-label="Ver participantes do treino">
            {participants.slice(0, 2).reverse().map((person) => <span key={person.id}>
              <Avatar url={person.avatar_url} name={nameOf(person)} size={29} />
            </span>)}
          </button>
        ) : post.author ? (
          <Link to={`/profiles/${post.author.id}`} aria-label={`Ver perfil de ${post.author.display_name ?? post.author.username ?? 'Atleta'}`}>
            <Avatar url={post.author.avatar_url} name={post.author.display_name} size={38} />
          </Link>
        ) : <Avatar size={38} />}
        <div className={styles.rText}>
          {group ? <button type="button" className={styles.groupName} aria-haspopup="dialog" onClick={() => setParticipantsOpen(true)}>{groupName}</button>
            : post.author ? <Link className={styles.profileLink} to={`/profiles/${post.author.id}`}><strong>{post.author.display_name ?? 'Atleta'}</strong></Link> : <strong>Atleta</strong>}
          {group && <small>Treino em conjunto</small>}
          {w?.category && <span className={styles.postModality}><Activity size={13} /> {w.category}</span>}
          <small>@{post.author?.username ?? 'usuário'} • {ago(post.created_at)}</small>
        </div>
      </div>
      {post.caption && <p className={styles.postCaption}>{post.caption}</p>}
      {w && !w.category && <div className={styles.postTag}>
        <span><Trophy size={12} /> {w.name}</span>
        <b>{fmtNum(w.volume)} kg de volume</b>
      </div>}
      {photos.length > 0 && <div className={styles.postPhotos}>
        {photos.map((url, index) => <img key={url} className={styles.photo} src={url} alt={`Foto ${index + 1} da publicação`} loading="lazy" />)}
      </div>}
      {w && (
        <button type="button" className={styles.postSummary} onClick={() => navigate(`/workouts/view/${w.id}`)} aria-label={`Ver treino completo: ${w.name}`}>
          <span className={styles.iconBox}><Zap size={15} /></span>
          <div className={styles.rText}>
            <strong>{w.top ? `${w.top.name} ${w.top.weight}kg` : w.category && !w.minutes ? 'Ver treino' : w.name}</strong>
            {(w.minutes > 0 || w.distance != null) && <small>{[
              w.minutes > 0 ? `${w.minutes} min de duração` : null,
              w.distance != null ? formatDistance(w.distance) : null,
            ].filter(Boolean).join(' · ')}</small>}
          </div>
          {!w.category && <span className={styles.badge}>+{xpFor(w.volume)} XP</span>}
          <ChevronRight size={16} className={styles.chev} />
        </button>
      )}
      <div className={styles.postActions}>
        <button type="button" className={post.liked ? styles.likeOn : ''} onClick={() => like.mutate({ postId: post.id, liked: post.liked, userId })} aria-label="Curtir"><Heart size={17} fill={post.liked ? 'currentColor' : 'none'} /> {post.likes}</button>
        <button type="button" onClick={openComments} aria-label="Comentários"><MessageCircle size={17} /> {post.comments.length}</button>
        <button type="button" onClick={share} aria-label="Compartilhar"><Send size={16} /></button>
      </div>
      {lastComment && <p className={styles.commentLine}><b>{lastComment.author?.display_name?.split(' ')[0] ?? 'Usuário'}:</b> {lastComment.content}</p>}
      {post.comments.length > 1 && (
        <button type="button" className={styles.viewAll} onClick={openComments}>Ver todos os {post.comments.length} comentários</button>
      )}
      {participantsOpen && <ActionSheet title="Participantes do treino" onClose={() => setParticipantsOpen(false)}>
        {participants.map((person) => <Link key={person.id} to={`/profiles/${person.id}`} onClick={() => setParticipantsOpen(false)}>
          <Avatar url={person.avatar_url} name={nameOf(person)} size={38} />
          <span><strong>{nameOf(person)}</strong>{person.username && <small>@{person.username}</small>}</span>
        </Link>)}
      </ActionSheet>}
    </li>
  )
}
