import { useState, type CSSProperties } from 'react'
import { Check, LayoutGrid, Search } from 'lucide-react'
import Dialog from './Dialog'
import { activityAppearance } from './activityAppearance'
import { ACTIVITIES, type ActivityCategory } from '../../features/workouts/activities'
import styles from './ActivityPicker.module.css'

const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR').trim()

type PickerProps = { onClose: () => void; title?: string } & (
  { value: ActivityCategory | ''; onSelect: (category: ActivityCategory) => void; onClear?: () => void }
  | { selected: ActivityCategory[]; onConfirm: (categories: ActivityCategory[]) => void }
)

export default function ActivityPicker(props: PickerProps) {
  const { onClose, title = 'Modalidades' } = props
  const [selection, setSelection] = useState(() => 'selected' in props ? [...new Set(props.selected)] : [])
  const [search, setSearch] = useState('')
  const match = normalize(search)
  const options = ACTIVITIES.filter((category) => normalize(category).includes(match))
  const onClear = 'onClear' in props ? props.onClear : undefined

  return (
    <Dialog title={title} onClose={onClose} className={styles.screen}>
      <label className={styles.search}><Search size={17} /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Buscar modalidade" placeholder="Buscar por nome" /></label>
      {options.length || (onClear && !match) ? <div className={styles.grid}>
        {onClear && !match && <button type="button" aria-pressed={'value' in props && props.value === ''} onClick={onClear}>
          <span style={{ '--activity-tone': '#a4bc75' } as CSSProperties}><LayoutGrid size={25} aria-hidden="true" /></span>Todas as modalidades
        </button>}
        {options.map((category) => {
          const [Icon, color] = activityAppearance(category)
          const selected = 'selected' in props ? selection.includes(category) : category === props.value
          return <button key={category} type="button" aria-pressed={selected} onClick={() => {
            if ('onSelect' in props) props.onSelect(category)
            else setSelection((items) => items.includes(category) ? items.filter((item) => item !== category) : [...items, category])
          }}>
            <span style={{ '--activity-tone': color } as CSSProperties}><Icon size={25} aria-hidden="true" /></span>
            {category}
            {selected && <Check className={styles.selectedMark} size={14} aria-hidden="true" />}
          </button>
        })}
      </div> : <p role="status">Nenhuma modalidade encontrada.</p>}
      {'onConfirm' in props && <footer className={styles.selectionFooter}>
        <button type="button" disabled={!selection.length} onClick={() => props.onConfirm(selection)}>Confirmar categorias ({selection.length})</button>
      </footer>}
    </Dialog>
  )
}
