export const inr = n => '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// "20+10" -> 30. Only digits, dots and + are allowed.
export function parseAmt(s) {
  s = String(s ?? '').replace(/[,\s]/g, '')
  if (!/^\d*\.?\d*(\+\d*\.?\d*)*$/.test(s)) return 0
  return s.split('+').reduce((a, x) => a + (parseFloat(x) || 0), 0)
}

export const total = e => Object.values(e.paid || {}).reduce((a, v) => a + Number(v), 0)

export function balances(people, expenses, payments = []) {
  const b = {}
  people.forEach(p => (b[p.id] = 0))
  expenses.forEach(e => {
    const among = (e.among || []).filter(i => i in b)
    if (!among.length) return
    for (const k in e.paid) if (k in b) b[k] += Number(e.paid[k])
    const share = total(e) / among.length
    among.forEach(i => (b[i] -= share))
  })
  payments.forEach(p => {
    if (p.from in b) b[p.from] += Number(p.amount)
    if (p.to in b) b[p.to] -= Number(p.amount)
  })
  return b
}

// Fewest payments that settle everyone.
export function settle(b) {
  const cr = [], db = []
  for (const k in b) {
    const v = Math.round(b[k] * 100) / 100
    if (v > 0.005) cr.push([k, v])
    else if (v < -0.005) db.push([k, -v])
  }
  cr.sort((a, b) => b[1] - a[1])
  db.sort((a, b) => b[1] - a[1])
  const out = []
  let i = 0, j = 0
  while (i < cr.length && j < db.length) {
    const m = Math.min(cr[i][1], db[j][1])
    out.push({ from: db[j][0], to: cr[i][0], amt: Math.round(m * 100) / 100 })
    cr[i][1] -= m
    db[j][1] -= m
    if (cr[i][1] < 0.005) i++
    if (db[j][1] < 0.005) j++
  }
  return out
}

// Indian mobile number -> 10 digits, or null if invalid. Accepts +91, 91, 0 prefixes and spaces.
export function normPhone(s) {
  let d = String(s || '').replace(/\D/g, '')
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2)
  if (d.length === 11 && d[0] === '0') d = d.slice(1)
  return /^[6-9]\d{9}$/.test(d) ? d : null
}
