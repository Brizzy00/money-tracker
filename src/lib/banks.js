// Recognising banks, and tidying the way they write transfers.

const BANKS = [
  ['OPay', /\bopay\b/], ['Access Bank', /\baccess ?bank/], ['GTBank', /\bgt ?bank|\bgtco\b|guaranty trust/],
  ['Zenith Bank', /\bzenith ?bank/], ['UBA', /\buba\b|united bank for africa|\bubagroup/], ['FCMB', /\bfcmb\b|first city monument/],
  ['First Bank', /\bfirst ?bank/], ['Kuda', /\bkuda/], ['Moniepoint', /\bmonie ?point/], ['PalmPay', /\bpalmpay/],
  ['Stanbic IBTC', /\bstanbic/], ['Sterling Bank', /\bsterling ?bank|\bsterling\.ng/], ['Fidelity Bank', /\bfidelity ?bank/],
  ['Union Bank', /\bunion ?bank/], ['Wema Bank', /\bwema ?bank|\balat\b/], ['Polaris Bank', /\bpolaris ?bank/],
  ['Ecobank', /\becobank/], ['Providus Bank', /\bprovidus/], ['Keystone Bank', /\bkeystone ?bank/], ['Jaiz Bank', /\bjaiz/],
  ['Unity Bank', /\bunity ?bank/], ['Standard Chartered', /\bstandard ?chartered|\bsc\.com/], ['Globus Bank', /\bglobus ?bank/],
  ['Titan Trust Bank', /\btitan ?trust/], ['Lotus Bank', /\blotus ?bank/], ['TAJBank', /\btaj ?bank/], ['VBank', /\bvbank\b|\bvfd\b/],
  ['Carbon', /\bgetcarbon|\bcarbon microfinance/], ['FairMoney', /\bfair ?money/], ['MoMo PSB', /\bmomo\b/],
]

// The bank mentioned most. Pass only text from outside the transactions, which
// name other banks.
export function findBank(texts) {
  const all = texts.join('\n').toLowerCase()
  const hits = BANKS
    .map(([name, pattern]) => [name, all.match(new RegExp(pattern, 'g'))?.length ?? 0])
    .sort((a, b) => b[1] - a[1])
  return hits[0][1] > 0 ? hits[0][0] : undefined
}

const words = s => new Set(s.toLowerCase().split(/[^a-z]+/).filter(Boolean))

// The account holder, whatever order the bank prints the names in and even if
// it leaves one out. At least two names must match, with no extra ones.
export function isHolder(name, holder) {
  const [x, y] = [words(name ?? ''), words(holder ?? '')]
  return x.size >= 2 && [...x].every(w => y.has(w))
}

// Money moved into savings and investment apps is still the user's.
export const SAVINGS_APP = /\bpiggy ?(vest|tech)|\bcowrywise|\brisevest/i

export const FEE = /^(commission|vat|wht|(fgn )?stamp duty|sms alert|handling charge|nip charge|e-?levy|(electronic money transfer|emt|transfer) (levy|fee|charge)|(account|card) maintenance)\b/i

const CHANNEL = '(?:nip|nibss|neft|rtgs|mobile|mob|web|ussd|app|online|internet|instant|inter-?bank|intra-?bank|outward|inward|bank|payment|transfer|trf|tfr|trsf)'
const CHANNEL_ONLY = new RegExp(`^${CHANNEL}(?:[\\s:-]+${CHANNEL})*(?:\\s+(?:to|from))?$`, 'i')
const DIRECTED = new RegExp(`^${CHANNEL}(?:[\\s:/-]+${CHANNEL})*[\\s:/-]+(to|from)\\b[\\s:/-]*(.+)$`, 'i')
const isCode = s => /^[\W\d_]*$/.test(s) || /^(?=\S*\d)[A-Z0-9*_-]{8,}$/i.test(s)
const isBank = s => BANKS.some(([, p]) => p.test(s.toLowerCase()) && s.split(/\s+/).length <= 4)

// "NIP/GTBANK/GRACE OBI/fuel/000012345678" becomes "Transfer to GRACE OBI, fuel".
export function tidyTransfer(raw, flow) {
  const text = (raw ?? '').replace(/\s+/g, ' ').trim()
  const directed = text.match(DIRECTED)
  const parts = (directed ? directed[2] : text).split(/[/|]/).map(p => p.trim()).filter(Boolean)
  const isTransfer = directed || (parts.length > 1 && CHANNEL_ONLY.test(parts[0]))
  if (!isTransfer) return text
  const named = parts.filter(p => !isCode(p) && !isBank(p) && !CHANNEL_ONLY.test(p))
  // Three capitals are usually a bank's code.
  const useful = named.length > 1 ? named.filter(p => !/^[A-Z]{3}$/.test(p)) : named
  if (!useful.length) return text
  return `Transfer ${directed?.[1].toLowerCase() ?? (flow === 'in' ? 'from' : 'to')} ${useful.join(', ')}`
}

export const transferName = description => description.match(/^Transfer (?:to|from) ([^,|]+)/)?.[1] ?? ''
