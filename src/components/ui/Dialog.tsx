import { useLayoutEffect, useId, useRef, type ReactNode } from 'react'
import { X, type LucideIcon } from 'lucide-react'
import styles from './Dialog.module.css'

export default function Dialog({ title, titleIcon, children, onClose, busy = false, open = true, closeOnBackdrop = false, className, closeIcon: CloseIcon = X, closeLabel = 'Fechar' }: {
  title: string; titleIcon?: ReactNode; children: ReactNode; onClose: () => void; busy?: boolean; className?: string
  closeIcon?: LucideIcon; closeLabel?: string; open?: boolean; closeOnBackdrop?: boolean
}) {
  const panel = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useLayoutEffect(() => {
    const node = panel.current
    if (open) node?.showModal()
    else node?.close()
    return () => { node?.close() }
  }, [open])

  return (
    <dialog ref={panel} inert={!open} aria-hidden={!open || undefined} className={className ? styles.dialog + ' ' + className : styles.dialog} aria-labelledby={titleId}
      onClick={closeOnBackdrop ? (event) => { if (!busy && event.target === event.currentTarget) onClose() } : undefined}
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose() }}>
      <div className={styles.panel}>
        <header className={styles.header}>
          <h2 id={titleId}>{titleIcon}{title}</h2>
          <button type="button" className={styles.close} aria-label={closeLabel} disabled={busy} onClick={onClose}><CloseIcon size={20} /></button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
