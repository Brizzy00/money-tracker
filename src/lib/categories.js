export const PRESET = {
  expense: ['Food & Drink', 'Housing', 'Transport', 'Shopping', 'Health', 'Entertainment', 'Bills', 'Education', 'Family & friends', 'Giving', 'Loans', 'Cash', 'Other'],
  income: ['Salary', 'Bonus', 'Freelance', 'Investment', 'Gift', 'Family & friends', 'Refund', 'Loans', 'Other'],
}

export function allCategories(custom, type) {
  if (type === 'transfer') return ['Transfer']
  return [...PRESET[type], ...custom[type].filter(c => !PRESET[type].includes(c))]
}
