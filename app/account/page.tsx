'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { LogOut, Package, UserRound } from 'lucide-react'
import StoreHeader from '@/components/store-header'
import SignupPage from './signup/page'
import { getSupabaseBrowserClient, getFirebaseSupabaseClient } from '@/lib/supabase/client'
import { getFirebaseAuth } from '@/lib/firebase/client'
import { formatPrice } from '@/lib/store-products'

type Profile = { id: string; user_id: string | null; firebase_uid: string; email: string | null; full_name: string; phone: string; address: string; city: string; state: string; postal_code: string; avatar_url: string | null }
type OrderEvent = { id: number; old_status: string | null; new_status: string; note: string | null; created_at: string }
type Order = { id: string; order_number: string; total: number; status: string; payment_status: string; payment_method: string; tracking_number: string | null; courier_partner: string | null; cod_confirmed_at: string | null; created_at: string; order_items: { product_name: string; unit_price: number; size: string; color: string; quantity: number; line_total: number }[]; status_history: OrderEvent[] }

const blank = { full_name: '', phone: '', address: '', city: '', state: '', postal_code: '' }

const deliveryStages = ['confirmed', 'processing', 'shipped', 'delivered'] as const
const deliveryStageLabels = ['Order confirmed', 'Processing', 'Shipped', 'Delivered']
function getEstimatedDelivery(createdAt: string) {
  const date = new Date(createdAt)
  date.setDate(date.getDate() + 7)
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}
function getDeliveryProgress(status: string) {
  if (status === 'cancelled' || status === 'pending_payment') return status === 'cancelled' ? -1 : 0
  return Math.max(0, deliveryStages.indexOf(status as typeof deliveryStages[number]))
}

const orderStatusLabels: Record<string, string> = {
  confirmed: 'Order confirmed',
  processing: 'Being prepared',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  pending_payment: 'Awaiting UPI payment',
}

export default function AccountPage() {
  const [user, setUser] = useState<{ id: string; email: string } | null>(null)
  const [firebaseUser, setFirebaseUser] = useState<any>(null)
  const [firebaseAuthReady, setFirebaseAuthReady] = useState(false)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [form, setForm] = useState(blank)
  const [orders, setOrders] = useState<Order[]>([])
  const [busy, setBusy] = useState(true)
  const [saving, setSaving] = useState(false)
  const [isEditingProfile, setIsEditingProfile] = useState(false)
  const [cancellingOrder, setCancellingOrder] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const loadRequest = useRef(0)

  async function loadAccount(current: any | null) {
    const requestId = ++loadRequest.current
    if (!current) {
      setUser(null)
      setProfile(null)
      setForm(blank)
      setOrders([])
      setBusy(false)
      return
    }

    setBusy(true)
    setError('')
    setProfile(null)
    setOrders([])
    setForm(blank)
    setUser({ id: current.uid, email: current.email ?? '' })

    try {
      const token = await current.getIdToken()
      const response = await fetch('/api/account/data', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Could not load your account.')
      if (requestId !== loadRequest.current) return

      const profileRow = result.profile as Profile
      setProfile(profileRow)
      setForm({
        full_name: profileRow.full_name ?? '',
        phone: profileRow.phone ?? '',
        address: profileRow.address ?? '',
        city: profileRow.city ?? '',
        state: profileRow.state ?? '',
        postal_code: profileRow.postal_code ?? '',
      })
      setOrders((result.orders ?? []) as Order[])
    } catch (cause) {
      if (requestId === loadRequest.current) {
        setError(cause instanceof Error ? cause.message : 'Could not load your account.')
      }
    } finally {
      if (requestId === loadRequest.current) setBusy(false)
    }
  }

  useEffect(() => {
    let active = true
    let unsubscribe = () => {}

    getFirebaseAuth()
      .then((auth) => {
        const stopListening = auth.onAuthStateChanged((current: any | null) => {
          if (!active) return
          setFirebaseUser(current ? {
            displayName: current.displayName ?? null,
            email: current.email ?? null,
            phoneNumber: current.phoneNumber ?? null,
            uid: current.uid,
            emailVerified: Boolean(current.emailVerified),
            getIdToken: current.getIdToken.bind(current),
          } : null)
          setFirebaseAuthReady(true)
          void loadAccount(current)
        })
        if (active) unsubscribe = stopListening
        else stopListening()
      })
      .catch(() => {
        if (active) {
          setFirebaseAuthReady(true)
          setBusy(false)
          setError('Firebase Authentication could not be initialized. Please try again.')
        }
      })

    return () => {
      active = false
      loadRequest.current += 1
      unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!profile?.id || !user) return
    const supabase = getSupabaseBrowserClient()
    const refreshAccount = () => {
      void getFirebaseAuth().then((auth) => loadAccount(auth.currentUser))
    }
    const channel = supabase
      .channel(`customer-orders-${profile.id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders', filter: `customer_id=eq.${profile.id}` }, refreshAccount)
      .subscribe()
    const refresh = window.setInterval(refreshAccount, 15000)
    return () => { window.clearInterval(refresh); void supabase.removeChannel(channel) }
  }, [profile?.id, user?.id])

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!user) return
    setSaving(true); setError(''); setMessage('')
    try {
      const supabase = getSupabaseBrowserClient()
      const { data, error: saveError } = await supabase.from('customer_profiles').update({ ...form, updated_at: new Date().toISOString() }).eq('firebase_uid', user.id).select('id,user_id,firebase_uid,email,full_name,phone,address,city,state,postal_code,avatar_url').single()
      if (saveError) throw saveError
      setProfile(data as Profile); setIsEditingProfile(false); setMessage('Profile saved successfully.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save profile.') }
    finally { setSaving(false) }
  }

  async function uploadAvatar(file?: File) {
    if (!file || !user) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 3 * 1024 * 1024) {
      setError('Choose a JPG, PNG or WEBP image under 3 MB.'); return
    }
    setSaving(true); setError('')
    try {
      const supabase = getSupabaseBrowserClient()
      const path = `${user.id}/avatar-${Date.now()}`
      const { error: uploadError } = await supabase.storage.from('avatars').upload(path, file, { upsert: true, contentType: file.type })
      if (uploadError) throw uploadError
      const { data } = supabase.storage.from('avatars').getPublicUrl(path)
      const { data: saved, error: saveError } = await supabase.from('customer_profiles').update({ avatar_url: data.publicUrl, updated_at: new Date().toISOString() }).eq('firebase_uid', user.id).select('id,user_id,firebase_uid,email,full_name,phone,address,city,state,postal_code,avatar_url').single()
      if (saveError) throw saveError
      setProfile(saved as Profile); setMessage('Profile photo updated.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Photo upload failed.') }
    finally { setSaving(false) }
  }

  async function cancelOrder(orderId: string, refreshRefund = false) {
    if (!user || cancellingOrder || (!refreshRefund && !window.confirm('Cancel this order? If it has been paid, Razorpay will process the refund to your original payment method.'))) return
    setCancellingOrder(orderId); setError(''); setMessage('')
    try {
      const auth = await getFirebaseAuth()
      const token = await auth.currentUser?.getIdToken()
      if (!token) throw new Error('Sign in again to cancel this order.')
      const response = await fetch('/api/orders/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ orderId, reason: 'Customer requested cancellation' }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Could not cancel this order.')
      setMessage(result.paymentStatus === 'refund_pending' ? refreshRefund ? 'Your refund is still processing with Razorpay.' : 'Order cancelled. Your refund is processing with Razorpay.' : result.paymentStatus === 'refunded' ? refreshRefund ? 'Your refund is complete.' : 'Order cancelled and refund issued through Razorpay.' : 'Order cancelled successfully.')
      await loadAccount(auth.currentUser)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not cancel this order.')
    } finally {
      setCancellingOrder('')
    }
  }

  async function sendEmailVerification() {
    setSaving(true); setError(''); setMessage('')
    try {
      const auth = await getFirebaseAuth()
      const current = auth.currentUser
      if (!current?.email) throw new Error('An email address is not available for this account.')
      await current.sendEmailVerification({ url: `${window.location.origin}/account` })
      setMessage('Verification link sent. Verify your email, then return here to load your existing account and orders.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not send the verification email.')
    } finally { setSaving(false) }
  }

  async function signOut() {
    const auth = await getFirebaseAuth()
    await auth.signOut()
    setMessage('You have signed out.')
  }

  async function signOutFirebase() {
    await (await getFirebaseAuth()).signOut()
    setFirebaseUser(null)
  }

  if (!firebaseAuthReady) {
    return <><StoreHeader /><main className="store-page account-page"><p role="status">Checking your sign-in…</p></main></>
  }

  if (firebaseUser) {
    return <FirebaseAccountDashboard firebaseUser={firebaseUser} onSignOut={signOutFirebase} />
  }

  return <SignupPage />

}


function FirebaseAccountDashboard({ firebaseUser, onSignOut }: { firebaseUser: any; onSignOut: () => Promise<void> }) {
  const [profile, setProfile] = useState<any>(null)
  const [orders, setOrders] = useState<any[]>([])
  const [form, setForm] = useState({ full_name: firebaseUser.displayName || '', phone: firebaseUser.phoneNumber || '', address: '', city: '', state: '', postal_code: '' })
  const [editing, setEditing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function load() {
    setLoading(true); setError('')
    try {
      const supabase = getFirebaseSupabaseClient(firebaseUser)
      let { data: row, error: profileError } = await supabase.from('customer_profiles')
        .select('id,firebase_uid,email,full_name,phone,address,city,state,postal_code,avatar_url')
        .eq('firebase_uid', firebaseUser.uid).maybeSingle()
      if (profileError) throw profileError

      // Link an existing customer record only when Firebase confirms ownership of that email.
      if (!row && firebaseUser.email && firebaseUser.emailVerified) {
        const { data: legacy, error: legacyError } = await supabase.from('customer_profiles')
          .select('id,firebase_uid,email,full_name,phone,address,city,state,postal_code,avatar_url')
          .ilike('email', firebaseUser.email).maybeSingle()
        if (legacyError) throw legacyError
        if (legacy && !legacy.firebase_uid) {
          const { data: linked, error: linkError } = await supabase.from('customer_profiles')
            .update({ firebase_uid: firebaseUser.uid, updated_at: new Date().toISOString() })
            .eq('id', legacy.id).is('firebase_uid', null)
            .select('id,firebase_uid,email,full_name,phone,address,city,state,postal_code,avatar_url').maybeSingle()
          if (linkError) throw linkError
          row = linked
        }
      }

      if (!row) {
        const { data: created, error: createError } = await supabase.from('customer_profiles').insert({
          firebase_uid: firebaseUser.uid,
          email: firebaseUser.email || '',
          full_name: firebaseUser.displayName || '',
          phone: firebaseUser.phoneNumber || '',
          address: '', city: '', state: '', postal_code: '',
        }).select('id,firebase_uid,email,full_name,phone,address,city,state,postal_code,avatar_url').single()
        if (createError) throw createError
        row = created
      }
      setProfile(row)
      setForm({ full_name: row.full_name || firebaseUser.displayName || '', phone: row.phone || firebaseUser.phoneNumber || '', address: row.address || '', city: row.city || '', state: row.state || '', postal_code: row.postal_code || '' })
      const { data: orderRows, error: orderError } = await supabase.from('orders')
        .select('id,order_number,total,status,payment_status,payment_method,tracking_number,courier_partner,cod_confirmed_at,created_at,order_items(product_name,unit_price,size,color,quantity,line_total)')
        .eq('customer_id', row.id).order('created_at', { ascending: false })
      if (orderError) throw orderError
      const ids = (orderRows || []).map((order: any) => order.id)
      const { data: events, error: historyError } = ids.length
        ? await supabase.from('order_status_history').select('id,order_id,old_status,new_status,note,created_at').in('order_id', ids).order('created_at', { ascending: true })
        : { data: [], error: null }
      if (historyError) throw historyError
      const byOrder = new Map<string, any[]>()
      for (const event of events || []) byOrder.set(event.order_id, [...(byOrder.get(event.order_id) || []), event])
      setOrders((orderRows || []).map((order: any) => ({ ...order, status_history: byOrder.get(order.id) || [] })))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load your customer profile.')
    } finally { setLoading(false) }
  }

  useEffect(() => { void load() }, [firebaseUser.uid])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!profile) return
    setSaving(true); setError(''); setMessage('')
    try {
      const supabase = getFirebaseSupabaseClient(firebaseUser)
      const { data, error: saveError } = await supabase.from('customer_profiles')
        .update({ ...form, email: firebaseUser.email || profile.email || '', updated_at: new Date().toISOString() })
        .eq('id', profile.id).eq('firebase_uid', firebaseUser.uid)
        .select('id,firebase_uid,email,full_name,phone,address,city,state,postal_code,avatar_url').single()
      if (saveError) throw saveError
      setProfile(data); setEditing(false); setMessage('Your details have been saved.')
      if (form.full_name && form.full_name !== firebaseUser.displayName) {
        const auth = await getFirebaseAuth()
        await auth.currentUser?.updateProfile({ displayName: form.full_name })
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save your details.') }
    finally { setSaving(false) }
  }

  async function upload(file?: File) {
    if (!file || !profile) return
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 3*1024*1024) { setError('Choose a JPG, PNG or WEBP image under 3 MB.'); return }
    setSaving(true); setError('')
    try {
      const supabase = getFirebaseSupabaseClient(firebaseUser)
      const path = `${firebaseUser.uid}/avatar-${Date.now()}`
      const { error: uploadError } = await supabase.storage.from('avatars').upload(path,file,{upsert:true,contentType:file.type})
      if (uploadError) throw uploadError
      const { data: publicUrl } = supabase.storage.from('avatars').getPublicUrl(path)
      const { data, error: updateError } = await supabase.from('customer_profiles').update({ avatar_url: publicUrl.publicUrl, updated_at: new Date().toISOString() }).eq('id',profile.id).eq('firebase_uid',firebaseUser.uid).select('id,firebase_uid,email,full_name,phone,address,city,state,postal_code,avatar_url').single()
      if (updateError) throw updateError
      setProfile(data); setMessage('Profile photo updated.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not upload profile photo.') }
    finally { setSaving(false) }
  }

  const stages = ['confirmed','processing','shipped','delivered']
  const labels: Record<string,string> = { confirmed:'Order confirmed',processing:'Being prepared',shipped:'Shipped',delivered:'Delivered',cancelled:'Cancelled',pending_payment:'Awaiting payment' }
  return <><StoreHeader /><main className="store-page account-page">
    <div className="store-breadcrumb"><Link href="/">Home</Link><span>/</span> My account</div>
    <div className="store-page-heading"><span className="section-kicker">Your ORO account</span><h1 className="section-title">A little more you.</h1><p className="section-intro">Your details, delivery address and every order in one place.</p></div>
    {error && <p className="account-alert account-error" role="alert">{error}</p>}
    {message && <p className="account-alert" role="status">{message}</p>}
    {busy ? <p>Loading your account…</p> : !profile ? <section className="account-auth account-verification">
      <span className="section-kicker">Your ORO account</span>
      <h2>We couldn&apos;t load your customer profile yet.</h2>
      <p>If this is an existing email account, verify your email so we can safely match it to your saved delivery details and order history.</p>
      {error.toLowerCase().includes('verify') && user.email && <button className="button-dark full-width" type="button" disabled={saving} onClick={() => void sendEmailVerification()}>{saving ? 'Sending…' : 'Send verification email'}</button>}
      <button className="verification-back" type="button" onClick={() => void signOut()}>Sign out</button>
    </section> : <div className="account-layout">
      <section className="account-profile">
        <div className="account-profile-heading"><div className="account-avatar">{profile?.avatar_url ? <img src={profile.avatar_url} alt="Your profile" /> : <UserRound size={30}/>}</div><div><span className="section-kicker">Account details</span><h2>{profile?.full_name || firebaseUser.displayName || 'Welcome to ORO'}</h2><p>{firebaseUser.email || firebaseUser.phoneNumber || 'Verified Firebase account'}</p></div></div>
        <label className="account-upload"><span>{saving ? 'Uploading…' : 'Change profile photo'}</span><input type="file" accept="image/png,image/jpeg,image/webp" disabled={saving || loading} onChange={e=>{const f=e.target.files?.[0];if(f)void upload(f);e.currentTarget.value=''}}/></label>
        <p className="account-photo-hint">JPG, PNG or WEBP · maximum 3 MB</p>
        <form className="account-form account-details-form" onSubmit={save}>
          <div className="account-details-heading"><div className="account-details-copy"><h2>Personal & delivery details</h2><p>Keep your contact and delivery details up to date for a smoother checkout.</p></div>{!editing && <button className="button-dark account-edit-button" type="button" disabled={loading || !profile} onClick={()=>setEditing(true)}>Edit profile</button>}</div>
          {([['full_name','Full name'],['phone','Mobile number'],['address','Street address'],['city','City'],['state','State'],['postal_code','PIN code']] as const).map(([key,label])=><label className="form-field" key={key}>{label}<input required disabled={!editing || saving || loading} value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})}/></label>)}
          {editing && <div className="account-edit-actions"><button className="button-dark full-width" disabled={saving}>{saving?'Saving…':'Save changes'}</button><button type="button" className="verification-back" disabled={saving} onClick={()=>{setEditing(false);void load()}}>Cancel</button></div>}
          {loading && <p>Loading your saved customer details…</p>}
        </form>
        <button className="account-signout" type="button" onClick={()=>void onSignOut()}><LogOut size={15}/> Sign out</button>
      </section>
      <section className="account-orders"><div className="account-orders-heading"><Package size={20}/><h2>Order history</h2></div>
        {loading ? <p className="account-no-orders">Loading your orders…</p> : !orders.length ? <div className="account-no-orders"><p>No previous orders are linked to this account yet.</p><Link className="text-link" href="/products">Explore the collection ↗</Link></div> : <div className="account-orders-list">{orders.map((order:any)=><article className="account-order" key={order.id}>
          <div className="account-order-top"><div><strong>{order.order_number}</strong><span>Ordered on {new Date(order.created_at).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}</span></div><strong>{formatPrice(Number(order.total))}</strong></div>
          <span className="account-order-status">{labels[order.status] || order.status} · Payment: {order.payment_status}</span>
          {order.status !== 'cancelled' && <div className="account-tracking"><div className="account-tracking-rail"><span style={{width:`${Math.max(0,stages.indexOf(order.status))*100/3}%`}}/></div><ol className="account-tracking-steps">{['Order confirmed','Processing','Shipped','Delivered'].map((label:string,i:number)=><li key={label} className={stages.indexOf(order.status)>=i?'complete':''}><span className="account-tracking-dot"/><span>{label}</span></li>)}</ol></div>}
          {order.tracking_number && <p className="account-order-note">Tracking ID · <strong>{order.tracking_number}</strong></p>}
          <div className="account-order-items">{(order.order_items||[]).map((item:any,i:number)=><p key={i}>{item.product_name} · {item.color} / {item.size} × {item.quantity}</p>)}</div>
          {(order.status_history||[]).length>0 && <ol className="account-order-timeline">{order.status_history.map((event:any)=><li key={event.id}><span>{labels[event.new_status]||event.new_status}</span><time>{new Date(event.created_at).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})}</time>{event.note&&<small>{event.note}</small>}</li>)}</ol>}
        </article>)}</div>}
      </section>
    </div>
  </main></>
}
