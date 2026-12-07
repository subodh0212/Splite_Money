import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY
export const configured = !!(url && anon)
const sb = configured ? createClient(url, anon) : null

async function rpc(fn, args) {
  const { data, error } = await sb.rpc(fn, args)
  if (error) throw error
  return data
}

export const api = {
  myTrips: ph => rpc('my_trips', { p_phone: ph }),
  createTrip: (name, ph, owner) => rpc('create_trip', { p_name: name, p_phone: ph, p_owner_name: owner }),
  getTrip: (id, ph) => rpc('get_trip', { p_trip: id, p_phone: ph }),
  addPerson: (id, ph, name, pph, upi) => rpc('add_person', { p_trip: id, p_actor: ph, p_name: name, p_phone: pph, p_upi: upi }),
  setUpi: (id, ph, pid, upi) => rpc('set_upi', { p_trip: id, p_actor: ph, p_person: pid, p_upi: upi }),
  removePerson: (id, ph, pid) => rpc('remove_person', { p_trip: id, p_actor: ph, p_person: pid }),
  addExpense: (id, ph, desc, paid, among) => rpc('add_expense', { p_trip: id, p_actor: ph, p_desc: desc, p_paid: paid, p_among: among }),
  addPayment: (id, ph, from, to, amt) => rpc('add_payment', { p_trip: id, p_actor: ph, p_from: from, p_to: to, p_amount: amt }),
  deletePayment: (id, ph, pid) => rpc('delete_payment', { p_trip: id, p_actor: ph, p_payment: pid }),
  deleteExpense: (id, ph, eid) => rpc('delete_expense', { p_trip: id, p_actor: ph, p_expense: eid })
}
