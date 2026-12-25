export const PRESET = {
  expense: ['Food & Drink', 'Housing', 'Transport', 'Shopping', 'Health', 'Entertainment', 'Bills', 'Other'],
  income: ['Salary', 'Freelance', 'Investment', 'Gift', 'Other'],
}

export function allCategories(custom, type) {
  if (type === 'transfer') return ['Transfer']
  return [...PRESET[type], ...custom[type].filter(c => !PRESET[type].includes(c))]
}
