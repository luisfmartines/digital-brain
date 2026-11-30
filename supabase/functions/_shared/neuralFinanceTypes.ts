export interface NeuralExpense {
  id: string
  description: string
  amount: number
  occurred_on: string
}

export interface NeuralFinanceResult {
  reply: string
  removal?: NeuralExpense[]
}
