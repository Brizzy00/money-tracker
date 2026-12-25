// Works out what a payment was for. Clues are tried from strongest to weakest:
//   1. the note on the payment ("fuel", "loan repayment")
//   2. what the user chose for this payee before
//   3. what they chose for a similar payee (another branch of the same shop)
//   4. the payee's name ("... OIL AND GAS LTD", "POS Transfer - ...")
//   5. family, who share the account holder's surname
// If none apply it returns null, and the app asks instead of guessing.

export const normalise = s => (s ?? '').toLowerCase().replace(/[^a-z]+/g, ' ').trim()

const FAMILY = 'Family & friends'

const NOTES = {
  expense: [
    ['Loans',        /\b(loan|borrow(ed)?|lend|lent|repay(ment)?|debt|instal?lment)\b/],
    ['Giving',       /\b(offering|tithe|seed|sacrifice|donation|charity|church|mosque|zakat|sadaqah)\b/],
    ['Transport',    /\b(fuel|petrol|diesel|engine oil|transport|cab|taxi|uber|bolt|ride|bus|flight|ticket|mechanic)\b/],
    ['Food & Drink', /\b(food|lunch|dinner|breakfast|drinks?|snacks?|groceries|foodstuff|pizza|shawarma|suya)\b/],
    ['Bills',        /\b(cooking gas|gas|light|nepa|electricity|wifi|internet|data|airtime|subscription|dstv)\b/],
    ['Housing',      /\b(rent|house|landlord|agency fee|caution fee)\b/],
    ['Education',    /\b(school|tuition|masters|application|exam|course|fees|books?)\b/],
    ['Health',       /\b(hospital|drugs?|medicine|pharmacy|clinic|test)\b/],
    ['Shopping',     /\b(shoes?|shirt|clothes|bag|wristwatch|watch|phone|ipod|pouch|laptop|charger)\b/],
    [FAMILY,         /\b(birthday|gift|baby|mum|mom|dad|upkeep|allowance|wedding|aso ebi)\b/],
  ],
  income: [
    // Not Salary: a bonus shouldn't start a new month.
    ['Bonus',        /\bbonus\b/],
    ['Salary',       /\b(salary|payroll|wages)\b/],
    ['Loans',        /\b(loan|borrow(ed)?|repay(ment)?|debt|instal?lment)\b/],
    ['Refund',       /\b(refund|reversal|reversed|returned)\b/],
    ['Gift',         /\b(gift|birthday|congratulations|congrats)\b/],
    [FAMILY,         /\b(fuel|cooking gas|gas|wifi|rent|upkeep|allowance|food|school|masters|application|engine oil)\b/],
  ],
}

const NAMES = {
  expense: [
    ['Bills',         /\b(lpg|bill payment|airtime|mobile data|electricity|electric|dstv|gotv|ikedc|ekedc|aedc|internet|sms|ussd|stamp duty|charges?|fee|vat)\b/],
    ['Transport',     /\b(uber|bolt|fuel|petrol|petroleum|oil (and )?gas|filling station|rano|shafa|nnpc|conoil|energies|lagride|indrive|motors?|autos?)\b/],
    ['Entertainment', /\b(netflix|spotify|showmax|cinemas?|betting|lounge)\b/],
    ['Food & Drink',  /\b(restaurant|chowdeck|chow|glovo|eatery|cafe|supermarket|pizza|chicken|kitchen|foods?|bakery|grills?|suya|ramen|kilimanjaro|bukka|drinks)\b/],
    ['Health',        /\b(pharmacy|pharmaceuticals?|hospital|clinic|herbs|medical)\b/],
    ['Shopping',      /\b(jumia|konga|mart|stores?|boutique|shoprite|phoneworld|phones?|gadgets?|fashion|wears|garments?|clothings?|fabrics)\b/],
    ['Education',     /\b(school|university|academy|college)\b/],
    ['Giving',        /\b(church|ministry|ministries|parish|mosque|foundation)\b/],
    ['Cash',          /\bpos transfer\b/],
    ['Loans',         /\b(repay for|easemoni|bnpl|loan)\b/],
    ['Housing',       /\b(rent|properties|estate)\b/],
  ],
  income: [
    ['Bonus',         /\bbonus\b/],
    ['Salary',        /\b(salary|payroll)\b/],
    ['Loans',         /\brepayment\b/],
    ['Investment',    /\b(interest|dividend)\b/],
    ['Refund',        /\b(refund|reversal)\b/],
  ],
}

const match = (rules, text) => rules.find(([, pattern]) => pattern.test(text))?.[0] ?? null
const isTransfer = description => /^\s*(?:(?:nip|mobile|web|app|instant|online|ussd)\W+)*(transfer|trf|tfr)\b/i.test(description)

// "Transfer to ADA OBI, for fuel" has the note "for fuel".
function noteOf(description) {
  if (!isTransfer(description)) return ''
  return normalise((description ?? '').split(/[|,]/).slice(1).join(' '))
}

export function categoryFromNote(type, description) {
  const note = noteOf(description ?? '')
  // "Bag refund" on money sent is paying someone back, not buying a bag.
  if (type === 'expense' && /\brefund\b/.test(note) && !/\bloan\b/.test(note)) return null
  return note && NOTES[type] ? match(NOTES[type], note) : null
}

// Who the money went to or came from, without the words banks add around it.
export function payeeOf(description) {
  const name = normalise((description ?? '').split(/[|,]/)[0])
    .replace(/^((transfer|trf|tfr|nip|mobile|pos|web|card|payment|purchase|opay|to|from|at)\b ?)+/, '')
    .trim()
  return name || normalise(description)
}

// One shared word is enough for a shop, but not for a person's first name.
function stems(description) {
  const [first, second] = payeeOf(description).split(' ')
  return [
    second && `${first} ${second}`,
    first?.length > 3 && !isTransfer(description) && first,
  ].filter(Boolean)
}

export function makeCategoriser(transactions, { holder = '' } = {}) {
  const past = new Map()    // payee -> Map(category -> times chosen)
  const similar = new Map() // first word(s) -> category, or null if they disagree
  for (const t of transactions) {
    // "Other" is not an answer, and a note only explains its own payment.
    if (t.type === 'transfer' || t.category === 'Other' || !normalise(t.description)) continue
    if (categoryFromNote(t.type, t.description) === t.category) continue
    const key = `${t.type}:${payeeOf(t.description)}`
    if (!past.has(key)) past.set(key, new Map())
    past.get(key).set(t.category, (past.get(key).get(t.category) ?? 0) + 1)
    for (const stem of stems(t.description)) {
      const s = `${t.type}:${stem}`
      similar.set(s, similar.has(s) && similar.get(s) !== t.category ? null : t.category)
    }
  }
  const usual = key => {
    const choices = past.get(key)
    return choices ? [...choices].sort((a, b) => b[1] - a[1])[0][0] : null
  }
  const surname = normalise(holder).split(' ').at(-1)

  return (type, description) =>
    categoryFromNote(type, description)
    ?? usual(`${type}:${payeeOf(description)}`)
    ?? stems(description).map(stem => similar.get(`${type}:${stem}`)).find(Boolean)
    ?? match(NAMES[type], normalise(description))
    ?? (surname.length > 3 && isTransfer(description) && payeeOf(description).split(' ').includes(surname) ? FAMILY : null)
}
