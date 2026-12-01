'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { LogOut, Package, UserRound } from 'lucide-react'
import StoreHeader from '@/components/store-header'
import SignupPage from './signup/page'
import { getSupabaseBrowserClient } from '@/lib/supabase/client'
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

  if (!firebaseAuthReady) return <><StoreHeader /><main className="store-page account-page"><p role="status">Checking your sign-in…</p></main></>
  if (!user) return <SignupPage />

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
        <div className="account-profile-heading">
          <div className="account-avatar">{profile?.avatar_url ? <img src={profile.avatar_url} alt="Your profile" /> : <UserRound size={30} />}</div>
          <div><h2>{profile?.full_name || user.email}</h2><p>{user.email}</p></div>
        </div>
        <label className="account-upload"><span>{saving ? 'Uploading…' : 'Change profile photo'}</span><input type="file" accept="image/png,image/jpeg,image/webp" disabled={saving} onChange={(e) => { const file = e.target.files?.[0]; if (file) void uploadAvatar(file); e.currentTarget.value = '' }} /></label>
        <p className="account-photo-hint">JPG, PNG or WEBP · maximum 3 MB</p>
        <form className="account-form account-details-form" onSubmit={saveProfile}>
          <div className="account-details-heading">
            <div className="account-details-copy">
              <h2>Personal & delivery details</h2>
              <p>Keep your details up to date for a smoother checkout and accurate delivery. Your saved information stays securely linked to your ORO account.</p>
            </div>
            {!isEditingProfile && <button className="button-dark account-edit-button" type="button" onClick={() => { setForm({ full_name: profile?.full_name ?? '', phone: profile?.phone ?? '', address: profile?.address ?? '', city: profile?.city ?? '', state: profile?.state ?? '', postal_code: profile?.postal_code ?? '' }); setIsEditingProfile(true); setMessage(''); setError('') }}>Edit profile</button>}
          </div>
          {([['full_name','Full name','name'],['phone','Mobile number','tel'],['address','Street address','street-address'],['city','City','address-level2'],['state','State','address-level1'],['postal_code','PIN code','postal-code']] as const).map(([key,label,autocomplete]) => <label className="form-field" key={key}>{label}<input required disabled={!isEditingProfile || saving} autoComplete={autocomplete} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></label>)}
          {isEditingProfile && <div className="account-edit-actions">
            <button className="button-dark full-width" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
            <button className="verification-back" type="button" disabled={saving} onClick={() => { setForm({ full_name: profile?.full_name ?? '', phone: profile?.phone ?? '', address: profile?.address ?? '', city: profile?.city ?? '', state: profile?.state ?? '', postal_code: profile?.postal_code ?? '' }); setIsEditingProfile(false); setError(''); setMessage('') }}>Cancel</button>
          </div>}
        </form>
        <button className="account-signout" type="button" onClick={() => void signOut()}><LogOut size={15} /> Sign out</button>
      </section>
      <section className="account-orders">
        <div className="account-orders-heading"><Package size={20} /><h2>Order history</h2></div>
        {!orders.length ? <div className="account-no-orders"><p>Your past orders will appear here.</p><Link className="text-link" href="/products">Explore the collection ↗</Link></div> : <div className="account-orders-list">{orders.map((order) => <article className="account-order" key={order.id}>
          <div className="account-order-top"><div><strong>{order.order_number}</strong><span>Ordered on {new Date(order.created_at).toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' })}</span></div><strong>{formatPrice(Number(order.total))}</strong></div>
          <span className="account-order-status">{orderStatusLabels[order.status] ?? order.status} · Payment: {order.payment_status === 'refund_pending' ? 'refund processing' : order.payment_status}</span>
          {order.status !== 'cancelled' && <p className="account-delivery-estimate">Estimated delivery: <strong>{getEstimatedDelivery(order.created_at)}</strong></p>}
          {order.status === 'cancelled' ? <p className="account-order-cancelled-state">This order was cancelled.</p> : order.status !== 'pending_payment' && <div className="account-tracking" aria-label={`Delivery progress for ${order.order_number}`}>
            <div className="account-tracking-rail"><span style={{ width: `${Math.max(0, getDeliveryProgress(order.status)) / 3 * 100}%` }} /></div>
            <ol className="account-tracking-steps">{deliveryStageLabels.map((label, index) => <li key={label} className={getDeliveryProgress(order.status) >= index ? 'complete' : ''}><span className="account-tracking-dot" /><span>{label}</span></li>)}</ol>
          </div>}
          {order.payment_method === 'cod' && order.cod_confirmed_at && <p className="account-order-note">Cash on delivery confirmed · {new Date(order.cod_confirmed_at).toLocaleDateString('en-IN', { day:'numeric', month:'short' })}</p>}
          {order.tracking_number && <p className="account-order-note">Tracking ID · <strong>{order.tracking_number}</strong></p>}
          <div className="account-order-items">{(order.order_items ?? []).map((item, index) => <p key={index}>{item.product_name} · {item.color} / {item.size} × {item.quantity}</p>)}</div>
          {order.status_history.length > 0 && <ol className="account-order-timeline" aria-label={`Status history for ${order.order_number}`}>{order.status_history.map((event) => <li key={event.id}><span>{orderStatusLabels[event.new_status] ?? event.new_status}</span><time dateTime={event.created_at}>{new Date(event.created_at).toLocaleString('en-IN', { dateStyle:'medium', timeStyle:'short' })}</time>{event.note && <small>{event.note}</small>}</li>)}</ol>}
          {['pending_payment', 'confirmed', 'processing'].includes(order.status) && <button className="account-order-cancel" type="button" disabled={Boolean(cancellingOrder)} onClick={() => void cancelOrder(order.id)}>{cancellingOrder === order.id ? 'Cancelling…' : 'Cancel order'}</button>}
          {order.status === 'cancelled' && order.payment_status === 'refund_pending' && <button className="account-order-cancel" type="button" disabled={Boolean(cancellingOrder)} onClick={() => void cancelOrder(order.id, true)}>{cancellingOrder === order.id ? 'Checking…' : 'Check refund status'}</button>}
        </article>)}</div>}
      </section>
    </div>}
  </main></>
}
