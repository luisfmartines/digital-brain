import { useState } from 'react'
import AiAvatar, { type AiAvatarState } from '../../components/assistant/AiAvatar'
import { AI_NAME } from '../../features/assistant/aiName'
import styles from './AiAvatarReviewPage.module.css'

const expressions = [
  ['idle', 'Em repouso'],
  ['happy', 'Feliz'],
  ['thinking', 'Pensando'],
  ['working', 'Trabalhando'],
  ['celebrating', 'Celebrando'],
  ['surprised', 'Surpresa'],
  ['sleepy', 'Sonolenta'],
  ['sad', 'Triste'],
  ['error', 'Erro'],
  ['attention', 'Chamando atenção'],
] as const satisfies readonly (readonly [AiAvatarState, string])[]

export default function AiAvatarReviewPage() {
  const [state, setState] = useState<AiAvatarState>('idle')
  const [progress, setProgress] = useState(50)
  const [play, setPlay] = useState(0)
  const stateLabel = expressions.find(([value]) => value === state)?.[1]
  const avatarProps = { state, progress: progress / 100 }

  function changeState(next: AiAvatarState) {
    setState(next)
    setPlay((current) => current + 1)
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1>{AI_NAME}</h1>
        <p>Revise as expressões e arraste sobre o alvo para testar o olhar.</p>
      </header>
      <section className={styles.stage} aria-label="Prévia do personagem">
        <figure className={styles.detail}>
          <AiAvatar key={play} {...avatarProps} size={176} />
          <figcaption aria-live="polite">{stateLabel}</figcaption>
        </figure>
        <figure className={styles.actual}>
          <AiAvatar key={play} {...avatarProps} size={56} />
          <figcaption>56 px</figcaption>
        </figure>
      </section>
      <fieldset className={styles.states}>
        <legend>Estado</legend>
        <div className={styles.options}>
          {expressions.map(([value, label]) => (
            <button type="button" key={value} aria-pressed={state === value} onClick={() => changeState(value)}>
              {label}
            </button>
          ))}
        </div>
      </fieldset>
      <div className={styles.controls}>
        <label>
          <span>Progresso do dia <output>{progress}%</output></span>
          <input type="range" aria-label="Progresso do dia" min={0} max={100} value={progress} onChange={(event) => setProgress(event.currentTarget.valueAsNumber)} />
        </label>
      </div>
    </main>
  )
}
