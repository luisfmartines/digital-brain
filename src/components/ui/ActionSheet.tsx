import type { ReactNode } from 'react'
import Dialog from './Dialog'
import styles from './ActionSheet.module.css'

export default function ActionSheet({ title, onClose, children, busy }: { title: string; onClose: () => void; children: ReactNode; busy?: boolean }) {
  return <Dialog title={title} onClose={onClose} busy={busy} closeOnBackdrop className={styles.sheet}><div className={styles.choices}>{children}</div></Dialog>
}
