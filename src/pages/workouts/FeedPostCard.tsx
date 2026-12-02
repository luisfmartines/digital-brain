import { useState, type CSSProperties } from 'react'
import { Ellipsis, Heart, MessageCircle, Share2, Sparkles, Trash2 } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import Avatar from '../../components/ui/Avatar'
import { activityAppearance } from '../../components/ui/activityAppearance'
import ActionSheet from '../../components/ui/ActionSheet'
import { useConfirmation } from '../../components/ui/useConfirmation'
import { postIcons } from '../../components/ui/postAppearance'
import appearance from '../../components/ui/PostAppearance.module.css'
import { useDevice } from '../../expo/device'
import { useToggleLike, type FeedExercise, type FeedPost } from '../../features/social/queries'
import { POST_LABELS, useDeleteActivityPost } from '../../features/social/publishing'
import { ago, fmtNum } from '../../features/workouts/utils'
import { formatDistance } from '../../features/workouts/activities'
import TrainingExerciseThumbnail from './TrainingExerciseThumbnail'
import feedStyles from './FeedPostCard.module.css'
import styles from './workouts.module.css'

export default function PostCard({ post, userId }: { post: FeedPost; userId: string }) {
  const navigate = useNavigate()
  const device = useDevice()
  const like = useToggleLike()
  const [expanded, setExpanded] = useState(false)
  const [participantsOpen, setParticipantsOpen] = useState(false)
  const participants = [post.author, ...(post.collaborators ?? [])].filter((person) => person != null)
  const group = !!post.collaborators?.length
  const nameOf = (person: (typeof participants)[number]) => person.display_name || person.username || 'Atleta'
  const groupName = participants.length > 3
    ? `${post.author ? nameOf(post.author) : 'Atleta'} e mais ${post.collaborators?.length} pessoas`
    : participants.map(nameOf).join(' e ')
  const w = post.workout
  const routine = post.sharedRoutine
  const exercises: FeedExercise[] = routine?.exercises ?? post.exercises ?? []
  const title = routine?.name ?? w?.name ?? post.activityName
  const PostIcon = post.kind ? postIcons[post.kind] : undefined
  const category = routine ? 'Musculação' : w?.category ?? (w ? 'Musculação' : null)
  const [CategoryIcon, categoryColor] = activityAppearance(category ?? 'Outro')
  const categoryStyle = { '--activity-color': categoryColor } as CSSProperties
  const xp = w?.xp ?? 0
  const remaining = Math.max(0, exercises.length - 3)
  const photos = post.photo_urls?.length ? post.photo_urls : post.photo_url ? [post.photo_url] : []
  const lastComment = post.comments[post.comments.length - 1]
  const openComments = () => navigate(`/feed/posts/${post.id}/comments`)

  async function share() {
    const author = post.author?.display_name ?? 'Um amigo'
    const msg = post.caption ? author + ' · ' + post.caption
      : routine ? author + ' compartilhou ' + routine.name + ' no Hebbian.' : post.kind ? [author, POST_LABELS[post.kind], post.activityName, post.activityValue == null ? null : post.activityValue + (post.kind === 'steps' ? ' passos' : ' min')].filter(Boolean).join(' · ')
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
    <li className={feedStyles.post} data-meal={post.kind === 'meal' || undefined}>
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
          <small>{ago(post.created_at)}</small>
        </div>
        {post.userId === userId && (post.kind === 'study' || post.kind === 'reading') &&
          <ActivityPostActions id={post.id} kind={post.kind} />}
        {xp > 0 && <span className={feedStyles.xp}><Sparkles size={14} aria-hidden="true" /> +{fmtNum(xp)} XP</span>}
      </div>
      {post.kind && PostIcon && <div className={feedStyles.mealLabel + ' ' + appearance.accent} data-kind={post.kind}><PostIcon size={15} aria-hidden="true" /> {POST_LABELS[post.kind]}</div>}
      {title && <header className={feedStyles.heading}>
        {category === title && !routine ? (
          <h2 className={feedStyles.category} style={categoryStyle}><CategoryIcon size={14} aria-hidden="true" /> {title}</h2>
        ) : <>
          {category && <span className={feedStyles.category} style={categoryStyle}><CategoryIcon size={14} aria-hidden="true" /> {category}</span>}
          <h2>{title}</h2>
        </>}
      </header>}
      {post.caption && <p className={feedStyles.caption}>{post.caption}</p>}
      {post.activityValue != null && <dl className={feedStyles.metrics}>
        {post.kind === 'steps' ? <div><dt>Total</dt><dd>{fmtNum(post.activityValue)} passos</dd></div>
          : <div><dt>Tempo</dt><dd>{post.activityValue} min</dd></div>}
      </dl>}
      {w && (w.minutes > 0 || w.volume > 0 || w.distance != null) && <dl className={feedStyles.metrics}>
        {w.minutes > 0 && <div><dt>Tempo</dt><dd>{w.minutes >= 60 ? Math.floor(w.minutes / 60) + 'h ' : ''}{w.minutes % 60}min</dd></div>}
        {w.volume > 0 && <div><dt>Volume</dt><dd>{fmtNum(w.volume)} kg</dd></div>}
        {w.distance != null && <div><dt>Distância</dt><dd>{formatDistance(w.distance)}</dd></div>}
      </dl>}
      {exercises.length > 0 && <section className={feedStyles.preview} aria-label="Exercícios do treino">
        <ul>
          {(expanded ? exercises : exercises.slice(0, 3)).map((entry, index) => (
            <li key={entry.name + ':' + index}>
              <span className={feedStyles.thumbnail}><TrainingExerciseThumbnail name={entry.name}
                exercise={entry.exercise} externalId={entry.externalId} /></span>
              <span><strong>{entry.sets} {entry.sets === 1 ? 'série' : 'séries'}</strong> {entry.name}</span>
            </li>
          ))}
        </ul>
        {remaining > 0 && <button type="button" aria-expanded={expanded} onClick={() => setExpanded((open) => !open)}>
          {expanded ? 'Mostrar menos' : 'Ver mais ' + remaining + (remaining === 1 ? ' exercício' : ' exercícios')}
        </button>}
      </section>}
      {photos.length > 0 && <div className={styles.postPhotos}>
        {photos.map((url, index) => <img key={url} className={styles.photo} src={url} alt={'Foto ' + (index + 1) + ' da publicação'} loading="lazy" />)}
      </div>}
      <div className={styles.postActions + ' ' + feedStyles.actions}>
        <button type="button" className={feedStyles.like} onClick={() => like.mutate({ postId: post.id, liked: post.liked, userId })} aria-label="Curtir" aria-pressed={post.liked}><Heart size={17} fill={post.liked ? 'currentColor' : 'none'} /> {post.likes}</button>
        <button type="button" onClick={openComments} aria-label="Comentários"><MessageCircle size={17} /> {post.comments.length}</button>
        <button type="button" onClick={share} aria-label="Compartilhar"><Share2 size={17} /></button>
        {w && <Link to={'/workouts/view/' + w.id} viewTransition aria-label={'Ver treino completo: ' + w.name}>Ver treino</Link>}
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


function ActivityPostActions({ id, kind }: { id: string; kind: 'study' | 'reading' }) {
  const [open, setOpen] = useState(false)
  const confirmation = useConfirmation()
  const remove = useDeleteActivityPost()
  const label = POST_LABELS[kind].toLowerCase()

  return <>
    <button className={feedStyles.postMenu} type="button" aria-label={'Opções de ' + label} aria-haspopup="dialog"
      disabled={remove.isPending} onClick={() => setOpen(true)}><Ellipsis size={20} /></button>
    {open && <ActionSheet title={'Opções de ' + label} onClose={() => setOpen(false)}>
      <button type="button" onClick={() => {
        setOpen(false)
        confirmation.ask({
          title: 'Excluir publicação de ' + label + '?',
          description: 'Esta publicação deixará de contar para suas sequências e metas de desafios.',
          confirmLabel: 'Excluir publicação',
          danger: true,
          onConfirm: () => remove.mutate(id),
        })
      }}><Trash2 size={17} /> Excluir {label}</button>
    </ActionSheet>}
    {confirmation.dialog}
    {remove.isError && <small role="alert" className={feedStyles.postError}>{remove.error.message}</small>}
  </>
}
