import React, { useCallback, useEffect, useRef, useState } from 'react'
import { api, configured } from './api.js'
import { balances, inr, normPhone, parseAmt, settle, total } from './calc.js'
import { play } from './sound.js'

const APP_NAME = 'Paisa Split Karo Re 💸'

// Put your real repo here so friends can download the app from the share message.
const APP_URL = 'https://github.com/subodh0212/Splite_Money/releases/latest'

const loadMe = () => { try { return JSON.parse(localStorage.getItem('me') || 'null') } catch { return null } }

function Avatar({ name }) {
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360
  return <i className="av" style={{ background: `hsl(${h} 62% 46%)` }}>{(name[0] || '?').toUpperCase()}</i>
}

function useToast() {
  const [msg, setMsg] = useState('')
  const t = useRef()
  const show = m => { setMsg(m); clearTimeout(t.current); t.current = setTimeout(() => setMsg(''), 3500) }
  return [msg ? <div id="toast">{msg}</div> : null, show]
}

async function share(text, toast) {
  try {
    if (navigator.share) { await navigator.share({ text }); return }
    await navigator.clipboard.writeText(text)
    toast('Copied')
  } catch { toast('Couldn’t share') }
}

export default function App() {
  const [me, setMe] = useState(loadMe)
  const [open, setOpen] = useState(null)
  const [toast, show] = useToast()
  if (!configured) return <main><div className="card">Supabase isn’t configured. Copy <b>.env.example</b> to <b>.env</b> and fill in your project URL and anon key.</div></main>
  const out = <>{toast}</>
  if (!me) return <><Login onDone={m => { localStorage.setItem('me', JSON.stringify(m)); setMe(m) }} toast={show} />{out}</>
  const logout = () => { localStorage.removeItem('me'); setMe(null); setOpen(null) }
  if (open) return <><Trip tripId={open.id} me={me} onBack={() => setOpen(null)} toast={show} />{out}</>
  return <><Home me={me} onOpen={setOpen} onLogout={logout} toast={show} />{out}</>
}

function Login({ onDone, toast }) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const go = () => {
    const p = normPhone(phone)
    if (!name.trim()) return toast('Enter your name')
    if (!p) return toast('Enter a valid 10-digit mobile number')
    onDone({ name: name.trim(), phone: p })
  }
  return <main>
    <h1>{APP_NAME}</h1>
    <div className="card">
      <h2>Sign in</h2>
      <div className="sub" style={{ marginBottom: 10 }}>Use the mobile number your friends will add you with. Trips you’re added to show up automatically.</div>
      <div className="row"><input value={name} onChange={e => setName(e.target.value)} placeholder="Your name" /></div>
      <div className="row"><input value={phone} onChange={e => setPhone(e.target.value)} placeholder="Mobile number" inputMode="tel" /></div>
      <button style={{ width: '100%', padding: 13 }} onClick={go}>Continue</button>
    </div>
  </main>
}

function Home({ me, onOpen, onLogout, toast }) {
  const [trips, setTrips] = useState(null)
  const [name, setName] = useState('')
  const refresh = useCallback(async () => { try { setTrips(await api.myTrips(me.phone)) } catch { /* offline */ } }, [me.phone])
  useEffect(() => { refresh(); const i = setInterval(refresh, 8000); return () => clearInterval(i) }, [refresh])
  const create = async () => {
    const n = name.trim()
    if (!n) return
    try { const id = await api.createTrip(n, me.phone, me.name); setName(''); onOpen({ id }) } catch (e) { toast(e.message || 'Couldn’t create trip') }
  }
  return <main>
    <div className="top"><h1>{APP_NAME}</h1><button className="ghost" onClick={onLogout}>Sign out</button></div>
    <div className="sub" style={{ marginBottom: 12 }}>Signed in as {me.name} · {me.phone}</div>
    <div className="card">
      <h2>New trip</h2>
      <div className="row">
        <input value={name} onChange={e => setName(e.target.value)} placeholder="Trip name (Goa 2026…)" />
        <button onClick={create}>Create</button>
      </div>
    </div>
    <div className="card">
      <h2>Your trips</h2>
      {trips === null ? <div className="empty">Loading…</div> : trips.length ? trips.map(t => <div className="item" key={t.id}>
        <a className="link" onClick={() => onOpen(t)}>{t.name}</a>
        <span className="sub">{t.is_owner ? 'You created' : 'Added by a friend'}</span>
      </div>) : <div className="empty">No trips yet. Create one, or ask a friend to add your number.</div>}
    </div>
  </main>
}

function Trip({ tripId, me, onBack, toast }) {
  const [trip, setTrip] = useState(null)
  const [pname, setPname] = useState('')
  const [pphone, setPphone] = useState('')
  const [pupi, setPupi] = useState('')
  const [desc, setDesc] = useState('')
  const [paid, setPaid] = useState({})
  const [off, setOff] = useState({})
  const [pay, setPay] = useState(null)
  const [remind, setRemind] = useState(null)
  const [myUpi, setMyUpi] = useState(null)

  const refresh = useCallback(async () => {
    try {
      const t = await api.getTrip(tripId, me.phone)
      if (!t) return toast('Trip not found')
      // Money received? Play the happy sound once per new payment to me.
      const m = t.people.find(p => p.phone === me.phone)
      if (m) {
        const k = 'seen_' + tripId
        let seen = null
        try { seen = JSON.parse(localStorage.getItem(k)) } catch {}
        const ids = (t.payments || []).filter(x => x.to === m.id).map(x => x.id)
        if (seen === null) localStorage.setItem(k, JSON.stringify(ids))
        else if (ids.some(i => !seen.includes(i))) { localStorage.setItem(k, JSON.stringify(ids)); play('happy'); toast('You received money! 🎉') }
      }
      setTrip(t)
    } catch { /* offline: keep last data */ }
  }, [tripId, me.phone])
  useEffect(() => { refresh(); const i = setInterval(refresh, 5000); return () => clearInterval(i) }, [refresh])
  const run = async fn => { try { await fn(); await refresh() } catch (e) { toast(e.message || 'Couldn’t save') } }

  if (!trip) return <main><div className="top"><h1>Trip</h1><button className="ghost" onClick={onBack}>← Back</button></div><div className="empty">Loading…</div></main>

  const { people, expenses, can_edit: edit } = trip
  const payments = trip.payments || []
  const nm = id => people.find(p => p.id === id)?.name ?? '?'
  const mine = people.find(p => p.phone === me.phone)
  const bal = balances(people, expenses, payments)
  const owes = settle(bal)
  const grand = expenses.reduce((a, e) => a + total(e), 0)
  const sum = people.reduce((a, p) => a + parseAmt(paid[p.id]), 0)
  const sharing = people.filter(p => !off[p.id]).length
  const myPay = mine ? owes.filter(x => x.from === mine.id) : []
  const myGet = mine ? owes.filter(x => x.to === mine.id) : []

  const paidNow = (to, amt) => run(async () => {
    await api.addPayment(tripId, me.phone, mine.id, to, amt)
    play(amt > 100 ? 'aaa' : 'ghee')
    setPay(null)
  })
  const addPerson = () => {
    const n = pname.trim(), ph = normPhone(pphone)
    if (!n) return toast('Enter the friend’s name')
    if (!ph) return toast('Enter a valid 10-digit mobile number')
    run(async () => { await api.addPerson(tripId, me.phone, n, ph, pupi.trim()); setPname(''); setPphone(''); setPupi('') })
  }
  const addExpense = () => {
    const p = {}
    people.forEach(x => { const v = parseAmt(paid[x.id]); if (v > 0) p[x.id] = v })
    const among = people.filter(x => !off[x.id]).map(x => x.id)
    if (!Object.keys(p).length || !among.length) return toast('Enter who paid and tick who shares.')
    setPaid({}); setDesc('')
    run(() => api.addExpense(tripId, me.phone, desc.trim() || 'Expense', p, among))
  }
  const removePerson = id => {
    if (expenses.some(e => (e.among || []).includes(id) || id in (e.paid || {})) || payments.some(x => x.from === id || x.to === id)) return toast('Delete their expenses and payments first.')
    run(() => api.removePerson(tripId, me.phone, id))
  }

  return <main>
    <div className="top"><h1>{trip.name}</h1><button className="ghost" onClick={onBack}>← All trips</button></div>
    {!edit && <div className="note">👁 View only: you can see this trip and pay your share, but only the trip owner can change it.</div>}

    {mine && <div className="card">
      <h2>Your summary</h2>
      {!myPay.length && !myGet.length && <div className="empty">You’re all settled.</div>}
      {myPay.map((x, i) => <div className="item" key={'p' + i}>
        <span>You pay <b>{nm(x.to)}</b></span>
        <span className="who2"><span className="neg">{inr(x.amt)}</span><button className="small" onClick={() => setPay({ to: x.to, amt: x.amt })}>Pay</button></span>
      </div>)}
      {myGet.map((x, i) => <div className="item" key={'g' + i}>
        <span><b>{nm(x.from)}</b> pays you</span>
        <span className="who2"><span className="pos">{inr(x.amt)}</span><button className="small" onClick={() => setRemind({ to: x.from, amt: x.amt })}>Remind 😡</button></span>
      </div>)}
      {myGet.length > 0 && <>
        <div className="sub" style={{ margin: '10px 0 6px' }}>Your UPI ID, so friends can pay you</div>
        <div className="row">
          <input value={myUpi ?? mine.upi ?? ''} onChange={e => setMyUpi(e.target.value)} placeholder="name@bank" autoCapitalize="off" />
          <button onClick={() => run(async () => { await api.setUpi(tripId, me.phone, mine.id, (myUpi ?? mine.upi ?? '').trim()); toast('UPI ID saved') })}>Save</button>
        </div>
      </>}
    </div>}

    <div className="stats">
      <div><b>{inr(grand)}</b><span>Total spent</span></div>
      <div><b>{people.length}</b><span>Friends</span></div>
      <div><b>{expenses.length}</b><span>Expenses</span></div>
    </div>

    <div className="card">
      <h2>Friends</h2>
      <div className="chips">
        {people.map(p => <span className="chip" key={p.id}><Avatar name={p.name} />{p.name}{edit && p.phone !== me.phone && <button onClick={() => removePerson(p.id)}>×</button>}</span>)}
      </div>
      {edit && <>
        <div className="row"><input value={pname} onChange={e => setPname(e.target.value)} placeholder="Friend’s name" /></div>
        <div className="row">
          <input value={pphone} onChange={e => setPphone(e.target.value)} placeholder="Mobile number" inputMode="tel" />
          <input value={pupi} onChange={e => setPupi(e.target.value)} placeholder="UPI ID (optional)" autoCapitalize="off" />
        </div>
        <button style={{ width: '100%' }} onClick={addPerson}>Add friend</button>
        <div className="sub" style={{ marginTop: 8 }}>Each mobile number can be added only once per trip.</div>
        <button className="ghost" style={{ marginTop: 10 }} onClick={() => share(`I added you to “${trip.name}” on ${APP_NAME}. Install the app: ${APP_URL} — then sign in with your mobile number to see what you owe and pay it.`, toast)}>Tell friends to open the trip</button>
      </>}
    </div>

    {edit && <div className="card">
      <h2>Add expense</h2>
      <div className="row"><input value={desc} onChange={e => setDesc(e.target.value)} placeholder="What for? (Dinner, Fuel…)" /></div>
      <div className="sub">Enter what each person paid (you can type 20+10). Tick everyone who shares the cost.</div>
      {people.map(p => <div className="paidrow" key={p.id}>
        <label><input type="checkbox" checked={!off[p.id]} onChange={e => setOff({ ...off, [p.id]: !e.target.checked })} />{p.name}</label>
        <input type="text" inputMode="decimal" placeholder="Enter ₹" value={paid[p.id] || ''} onChange={e => setPaid({ ...paid, [p.id]: e.target.value })} />
      </div>)}
      <div className="sub" style={{ margin: '8px 0' }}>Total {inr(sum)}{sharing ? ` · each share ${inr(sum / sharing)}` : ''}</div>
      <button style={{ width: '100%', padding: 13 }} onClick={addExpense}>Add expense</button>
    </div>}

    <div className="card">
      <h2>Who pays whom</h2>
      {owes.length ? owes.map((x, i) => <div className="item" key={i}>
        <span className="who2"><Avatar name={nm(x.from)} />{nm(x.from)}<span className="sub">→</span><Avatar name={nm(x.to)} />{nm(x.to)}</span>
        <span className="pos">{inr(x.amt)}</span>
      </div>) : <div className="empty">Nothing to settle.</div>}
    </div>

    <div className="card">
      <h2>Balances</h2>
      {people.map(p => {
        const r = Math.round((bal[p.id] || 0) * 100) / 100
        return <div className="item" key={p.id}>
          <span className="who2"><Avatar name={p.name} />{p.name}</span>
          <span className={r > 0 ? 'pos' : r < 0 ? 'neg' : 'sub'}>{r > 0 ? 'gets ' + inr(r) : r < 0 ? 'owes ' + inr(-r) : 'settled'}</span>
        </div>
      })}
    </div>

    <div className="card">
      <h2>Expenses</h2>
      {expenses.length ? expenses.slice().reverse().map(e => {
        const t = total(e), n = (e.among || []).length
        return <div className="item" key={e.id}>
          <div>
            <div>{e.description} · {inr(t)}</div>
            <div className="sub">{Object.entries(e.paid).map(([k, v]) => `${nm(k)} ${inr(Number(v))}`).join(', ')} paid · split {n} way{n > 1 ? 's' : ''}, {inr(t / Math.max(1, n))} each</div>
          </div>
          {edit && <button className="ghost" onClick={() => run(() => api.deleteExpense(tripId, me.phone, e.id))}>Delete</button>}
        </div>
      }) : <div className="empty">No expenses yet.</div>}
    </div>

    <div className="card">
      <h2>Payments made</h2>
      {payments.length ? payments.slice().reverse().map(x => <div className="item" key={x.id}>
        <span>{nm(x.from)} paid {nm(x.to)} <b>{inr(Number(x.amount))}</b></span>
        {edit && <button className="ghost" onClick={() => run(() => api.deletePayment(tripId, me.phone, x.id))}>Undo</button>}
      </div>) : <div className="empty">No payments yet.</div>}
    </div>

    {remind && <RemindSheet person={people.find(p => p.id === remind.to)} amt={remind.amt} trip={trip.name} onClose={() => setRemind(null)} />}

    {pay && <PaySheet person={people.find(p => p.id === pay.to)} amt={pay.amt} onClose={() => setPay(null)} toast={toast} onPaid={mine ? () => paidNow(pay.to, pay.amt) : null} />}
  </main>
}

function PaySheet({ person, amt, onClose, toast, onPaid }) {
  const [upi, setUpi] = useState(person?.upi || '')
  if (!person) return null
  const q = `pa=${encodeURIComponent(upi.trim()).replace('%40', '@')}&pn=${encodeURIComponent(person.name)}&am=${amt.toFixed(2)}&cu=INR&tn=PaisaSplit`
  const apps = [['Google Pay', 'tez://upi/pay?'], ['PhonePe', 'phonepe://pay?'], ['Paytm', 'paytmmp://pay?'], ['super.money, BHIM & other UPI apps', 'upi://pay?']]
  return <div className="sheet" onClick={e => e.target === e.currentTarget && onClose()}>
    <div>
      <div className="top"><h2 style={{ margin: 0 }}>Pay {person.name} {inr(amt)}</h2><button className="ghost" onClick={onClose}>Close</button></div>
      <div className="sub" style={{ margin: '8px 0' }}>{person.upi ? 'Pick an app. The amount is filled in for you.' : `${person.name} hasn’t added a UPI ID yet. Enter it below, or ask them to add it.`}</div>
      <input value={upi} onChange={e => setUpi(e.target.value)} placeholder="name@bank" autoCapitalize="off" />
      <div style={{ margin: '8px 0' }}>
        {upi.trim() ? apps.map(([label, scheme]) => <a className="app" key={label} href={scheme + q}>{label}</a>) : <div className="empty">Enter the receiver’s UPI ID to continue.</div>}
      </div>
      {onPaid && <button style={{ width: '100%', padding: 13, marginBottom: 8 }} onClick={onPaid}>✅ I’ve paid {inr(amt)}</button>}
      <button className="ghost" onClick={async () => { try { await navigator.clipboard.writeText(upi.trim()); toast('UPI ID copied') } catch { toast('Couldn’t copy') } }}>Copy UPI ID</button>
    </div>
  </div>
}

const REMINDER = 'paisa khatam hogaya hai mera jaldi bhej 😡'

function RemindSheet({ person, amt, trip, onClose }) {
  if (!person) return null
  const text = `${REMINDER}\n${inr(amt)} – ${trip}`
  const t = encodeURIComponent(text)
  return <div className="sheet" onClick={e => e.target === e.currentTarget && onClose()}>
    <div>
      <div className="top"><h2 style={{ margin: 0 }}>Remind {person.name}</h2><button className="ghost" onClick={onClose}>Close</button></div>
      <div className="note" style={{ margin: '10px 0', whiteSpace: 'pre-line' }}>{text}</div>
      <a className="app" href={`https://wa.me/91${person.phone}?text=${t}`}>WhatsApp</a>
      <a className="app" href={`sms:+91${person.phone}?body=${t}`}>SMS</a>
    </div>
  </div>
}
