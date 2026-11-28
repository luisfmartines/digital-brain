import { useState, type FormEvent } from 'react'
import { ArrowDownLeft, ArrowRight, ArrowUpRight } from 'lucide-react'
import { EXPENSE_CATEGORIES, categoryOf } from '../../features/finance/categories'
import { useAddTransaction } from '../../features/finance/queries'
import MoneyField from './MoneyField'
import styles from './finance.module.css'

export default function QuickAdd({ onAdded }: { onAdded: () => void }) {
  const add = useAddTransaction()
  const [type, setType] = useState<'expense' | 'income'>('expense')
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0].id)
  const [amount, setAmount] = useState(0)
  const [title, setTitle] = useState('')
  const isIncome = type === 'income'

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (amount <= 0 || add.isPending) return
    add.mutate({
      type, amount, title: title.trim(), category: isIncome ? 'income' : category,
      group: isIncome ? undefined : categoryOf(category).group,
    }, { onSuccess: onAdded })
  }

  return (
    <form className={styles.entryForm} onSubmit={submit}>
      <fieldset disabled={add.isPending} className={styles.entryFields}>
        <legend>Tipo de lançamento</legend>
        <div className={styles.entryTypes}>
          <label><input type="radio" name="entry-type" checked={!isIncome} onChange={() => setType('expense')} /><ArrowUpRight size={17} /> Despesa</label>
          <label><input type="radio" name="entry-type" checked={isIncome} onChange={() => setType('income')} /><ArrowDownLeft size={17} /> Receita</label>
        </div>
        <div className={styles.entryField}><span>Valor</span><MoneyField value={amount} onChange={setAmount} label="Valor" className={styles.entryMoney} /></div>
        {!isIncome && <label className={styles.entryField}>Categoria
          <select value={category} onChange={(event) => setCategory(event.target.value)}>
            {EXPENSE_CATEGORIES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>}
        <label className={styles.entryField}>Descrição <input value={title} maxLength={60} onChange={(event) => setTitle(event.target.value)}
          placeholder={isIncome ? 'Ex. pagamento de freelance' : 'Ex. almoço'} /></label>
      </fieldset>
      {add.isError && <p className={styles.error} role="alert">{add.error instanceof Error ? add.error.message : 'Não foi possível salvar.'}</p>}
      <button type="submit" className={styles.entrySave} disabled={amount <= 0 || add.isPending}>
        {add.isPending ? 'Salvando…' : isIncome ? 'Salvar receita' : 'Salvar despesa'} <ArrowRight size={16} />
      </button>
    </form>
  )
}
