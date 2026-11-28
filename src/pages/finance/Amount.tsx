import { brlParts } from '../../features/finance/format'
import styles from './finance.module.css'

// "R$ 5.500,00" com o símbolo e os centavos menores
export default function Amount({ value, size = 'md', hidden = false }: { value: number; size?: 'lg' | 'md'; hidden?: boolean }) {
  const { neg, int, cents } = brlParts(value)
  return (
    <span className={`${styles.amount} ${size === 'lg' ? styles.amountLg : ''}`}>
      {!hidden && neg && '-'}<span className={styles.cur}>R$</span> <span className={styles.int}>{hidden ? '••••' : int}</span>{!hidden && <span className={styles.cents}>,{cents}</span>}
    </span>
  )
}
