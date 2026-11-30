import { useState } from 'react'
import { Info } from 'lucide-react'
import Dialog from '../../components/ui/Dialog'
import { useSetMonthlyIncome } from '../../features/finance/queries'
import MoneyField from './MoneyField'
import styles from './finance.module.css'

interface Props {
  income: number
  savingsGoal: number | null
  onClose: () => void
}

export default function IncomeSheet({ income, savingsGoal, onClose }: Props) {
  const save = useSetMonthlyIncome()
  const [value, setValue] = useState(income)

  return (
    <Dialog title="Renda mensal" onClose={onClose} className={styles.financeDialog} closeOnBackdrop busy={save.isPending}>
      <form className={styles.sheetForm} onSubmit={(event) => {
        event.preventDefault()
        if (value > 0 && !save.isPending) save.mutate({ income: value, previousIncome: income, savingsGoal }, { onSuccess: onClose })
      }}>
        <p className={styles.sheetNote}><Info size={14} /> Valor líquido (depois dos descontos). É a base da sua sobra no mês, a mesma que aparece na Home.</p>
        <MoneyField value={value} onChange={setValue} label="Renda mensal" autoFocus className={styles.sheetMoney} />
        {save.isError && <p className={styles.error}>{save.error instanceof Error ? save.error.message : 'Não foi possível salvar'}</p>}
        <button
          type="submit" className={styles.primary} disabled={value <= 0 || save.isPending}
        >
          Salvar renda
        </button>
      </form>
    </Dialog>
  )
}
