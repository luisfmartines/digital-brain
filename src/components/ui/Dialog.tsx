import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X, type LucideIcon } from 'lucide-react'
import styles from './Dialog.module.css'

export default function Dialog({ title, children, onClose, busy = false, className, closeIcon: CloseIcon = X, closeLabel = 'Fechar' }: {
  title: string; children: ReactNode; onClose: () => void; busy?: boolean; className?: string
  closeIcon?: LucideIcon; closeLabel?: string
}) {
  const panel = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const node = panel.current
    node?.showModal()
    return () => { node?.close() }
  }, [])

  return (
    <dialog ref={panel} className={className ? styles.dialog + ' ' + className : styles.dialog} aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose() }}>
      <div className={styles.panel}>
        <header className={styles.header}>
          <h2 id={titleId}>{title}</h2>
          <button type="button" className={styles.close} aria-label={closeLabel} disabled={busy} onClick={onClose}><CloseIcon size={20} /></button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
