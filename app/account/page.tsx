'use client'

import Link from 'next/link'
import { useEffect, useState, type FormEvent } from 'react'
import { LogOut, Package, UserRound } from 'lucide-react'
import StoreHeader from '@/components/store-header'
import SignupPage from './signup/page'
import { getFirebaseAuth, getFirebaseEmailErrorMessage, sendFirebaseVerificationEmail } from '@/lib/firebase/client'
import { safeNextPath } from '@/lib/safe-redirect'
import { formatPrice } from '@/lib/store-products'
import { confirmAction } from '@/lib/confirm'
import StatusRing from '@/components/status-ring'
import { whatsappConfirmUrl } from '@/lib/whatsapp'
import Glide from '@/components/motion/glide'
import EmptyState from '@/components/empty-state'
import { LinesSkeleton } from '@/components/skeleton'

type Profile = { full_name: string; phone: string; address: string; city: string; state: string; postal_code: string; avatar_url: string | null }
type OrderEvent = { id: number; new_status: string; note: string | null; created_at: string }
type Order = { id: string; order_number: string; total: number; status: string; payment_status: string; payment_method: string; cod_whatsapp_status: string; tracking_number: string | null; courier_partner: string | null; created_at: string; order_items: { product_name: string; size: string; color: string; quantity: number; image?: string | null }[]; status_history: OrderEvent[] }

const stages = ['confirmed', 'processing', 'shipped', 'delivered']
const orderStatusLabels: Record<string, string> = {
  confirmed: 'Order confirmed',
  processing: 'Being prepared',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  pending_payment: 'Awaiting payment',
}
const paymentLabels: Record<string, string> = { pending: 'Due', paid: 'Paid', failed: 'Not paid', refund_pending: 'Refund processing', refunded: 'Refunded' }

/** A plain copy, so React re-renders when Firebase mutates its user object in place. */
function snapshot(current: any) {
  return current ? {
    displayName: current.displayName ?? null,
    email: current.email ?? null,
    phoneNumber: current.phoneNumber ?? null,
    uid: current.uid as string,
    emailVerified: Boolean(current.emailVerified),
    getIdToken: current.getIdToken.bind(current),
  } : null
}

/** After verification, continue to wherever the customer was heading. */
function finishVerification() {
  const next = safeNextPath(new URLSearchParams(window.location.search).get('next'))
  if (next !== '/account') window.location.assign(next)
  else window.history.replaceState(null, '', '/account')
}

export default function AccountPage() {
  const [user, setUser] = useState<any>(null)
  const [ready, setReady] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    let unsubscribe: (() => void) | undefined
    getFirebaseAuth()
      .then((auth) => {
        if (!active) return
        unsubscribe = auth.onAuthStateChanged(async (current: any) => {
          if (current && new URLSearchParams(window.location.search).get('emailVerified') === '1') {
            try {
              await current.reload()
              await current.getIdToken(true)
              if (current.emailVerified) finishVerification()
            } catch {
              if (active) setError('We could not refresh your verification status. Try the check button again.')
            }
          }
          if (!active) return
          setUser(snapshot(current))
          setReady(true)
        })
      })
      .catch(() => {
        if (!active) return
        setReady(true)
        setError('Sign-in could not be started. Please try again.')
      })
    return () => { active = false; unsubscribe?.() }
  }, [])

  const waiting = Boolean(user?.email && !user.emailVerified)

  async function checkEmailVerification(quiet = false) {
    if (!quiet) { setSaving(true); setError(''); setMessage('') }
    try {
      const auth = await getFirebaseAuth()
      const current = auth.currentUser
      if (!current?.email) throw new Error('Sign in again to check your email confirmation.')
      await current.reload()
      if (!current.emailVerified) {
        if (!quiet) setMessage('Your email is not confirmed yet. Open the link in your inbox, then check again.')
        return
      }
      await current.getIdToken(true)
      finishVerification()
      setUser(snapshot(current))
    } catch (cause) {
      if (!quiet) setError(cause instanceof Error ? cause.message : 'Could not check your email confirmation.')
    } finally { if (!quiet) setSaving(false) }
  }

  useEffect(() => {
    if (!waiting) return
    const interval = window.setInterval(() => { void checkEmailVerification(true) }, 5000)
    return () => window.clearInterval(interval)
  }, [waiting, user?.uid])

  async function sendEmailVerification() {
    setSaving(true); setError(''); setMessage('')
    try {
      const auth = await getFirebaseAuth()
      if (!auth.currentUser?.email) throw new Error('An email address is not available for this account.')
      await sendFirebaseVerificationEmail(auth.currentUser)
      setMessage('Confirmation email sent. After confirming, return here.')
    } catch (cause) {
      setError(getFirebaseEmailErrorMessage(cause, 'verification'))
    } finally { setSaving(false) }
  }

  async function signOut() {
    if (!await confirmAction({ title: 'Sign out?', text: 'Are you sure you want to sign out?', confirmLabel: 'Sign out', cancelLabel: 'Stay signed in' })) return
    await (await getFirebaseAuth()).signOut()
    try { window.sessionStorage.clear() } catch { /* storage may be disabled */ }
    setUser(null)
  }

  // Leaving an unconfirmed account loses nothing, so this does not ask first.
  async function leaveTo(path: string) {
    try { await (await getFirebaseAuth()).signOut() } catch { /* leave the page anyway */ }
    window.location.assign(path)
  }

  if (!ready) {
    return <><StoreHeader /><main className="store-page account-page"><div className="page-loader"><StatusRing label="Checking your sign-in" /></div></main></>
  }

  if (waiting) {
    const emailSendFailed = new URLSearchParams(window.location.search).get('emailSendFailed') === '1'
    return <><StoreHeader /><main className="store-page account-page"><section className="account-auth"><span className="section-kicker">One last step</span><h1>Waiting for your confirmation</h1><p>We’ll open your ORO account after you confirm <strong>{user.email}</strong>.</p><div className="account-alert" role="status">{emailSendFailed ? 'Your account was created, but the confirmation email could not be sent. Use Resend confirmation email below.' : 'Open the latest confirmation email and tap the link. This page updates by itself.'}</div>{error && <p className="account-alert account-error" role="alert">{error}</p>}{message && <p className="account-alert" role="status">{message}</p>}<button className="button-dark full-width" type="button" disabled={saving} onClick={() => void checkEmailVerification()}>{saving ? 'Checking…' : "I've confirmed — open my account"}</button><button className="verification-back" type="button" disabled={saving} onClick={() => void sendEmailVerification()}>{saving ? 'Please wait…' : 'Resend confirmation email'}</button><div className="account-exits"><p>Wrong email, or not getting the mail?</p><button type="button" onClick={() => void leaveTo('/account/signup')}>Change email / Sign up again</button><button type="button" onClick={() => void leaveTo('/account/signin')}>Back to sign in</button><Link href="/products">Continue shopping</Link></div></section></main></>
  }

  if (!user && new URLSearchParams(window.location.search).get('emailVerified') === '1') {
    return <><StoreHeader /><main className="store-page account-page"><section className="account-auth"><span className="section-kicker">Email confirmed</span><h1>Your email is verified.</h1><p>Sign in with your email and password to open your ORO account on this browser.</p><Link className="button-dark full-width" href="/account/signin">Continue to sign in</Link></section></main></>
  }

  return user ? <AccountDashboard firebaseUser={user} onSignOut={signOut} /> : <SignupPage />
}

function AccountDashboard({ firebaseUser, onSignOut }: { firebaseUser: any; onSignOut: () => Promise<void> }) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [orders, setOrders] = useState<Order[]>([])
  const [cancellingOrder, setCancellingOrder] = useState('')
  const [orderTab, setOrderTab] = useState('waiting')
  const [hasMoreOrders, setHasMoreOrders] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [form, setForm] = useState({ full_name: firebaseUser.displayName || '', phone: firebaseUser.phoneNumber || '', address: '', city: '', state: '', postal_code: '' })
  const [editing, setEditing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function load() {
    setLoading(true); setError('')
    try {
      const token = await firebaseUser.getIdToken()
      // A reload keeps as many orders on screen as were already there.
      const response = await fetch(`/api/account/data?limit=${Math.max(10, orders.length)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not load your customer profile.')
      const row = result.profile
      setProfile(row)
      setForm({ full_name: row.full_name || firebaseUser.displayName || '', phone: row.phone || firebaseUser.phoneNumber || '', address: row.address || '', city: row.city || '', state: row.state || '', postal_code: row.postal_code || '' })
      setOrders(result.orders || [])
      setHasMoreOrders(Boolean(result.hasMoreOrders))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load your customer profile.')
    } finally { setLoading(false) }
  }

  useEffect(() => { void load() }, [firebaseUser.uid])

  async function loadMore() {
    setLoadingMore(true); setError('')
    try {
      const token = await firebaseUser.getIdToken()
      const response = await fetch(`/api/account/data?offset=${orders.length}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not load older orders.')
      setOrders((current) => [...current, ...(result.orders as Order[]).filter((order) => !current.some((shown) => shown.id === order.id))])
      setHasMoreOrders(Boolean(result.hasMoreOrders))
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not load older orders.') }
    finally { setLoadingMore(false) }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!profile) return
    setSaving(true); setError(''); setMessage('')
    try {
      const token = await firebaseUser.getIdToken()
      const response = await fetch('/api/account/data', {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not save your details.')
      setProfile(result.profile); setEditing(false); setMessage('Your details have been saved.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save your details.') }
    finally { setSaving(false) }
  }

  async function upload(file?: File) {
    if (!file || !profile) return
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 3*1024*1024) { setError('Choose a JPG, PNG or WEBP image under 3 MB.'); return }
    setSaving(true); setError('')
    try {
      const token = await firebaseUser.getIdToken()
      const body = new FormData()
      body.set('avatar', file)
      const response = await fetch('/api/account/data', {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
        body,
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not upload profile photo.')
      setProfile(result.profile); setMessage('Profile photo updated.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not upload profile photo.') }
    finally { setSaving(false) }
  }

  async function cancelOrder(order: Order) {
    if (cancellingOrder) return
    if (order.status !== 'cancelled' && !await confirmAction({ title: 'Cancel this order?', text: `${order.order_number} · ${formatPrice(Number(order.total))}. ${order.payment_status === 'paid' ? 'Your payment will be refunded to your original payment method.' : 'You have not been charged for this order.'}`, confirmLabel: 'Cancel order', cancelLabel: 'Keep order' })) return
    setCancellingOrder(order.id); setError(''); setMessage('')
    try {
      const token = await firebaseUser.getIdToken()
      const response = await fetch('/api/orders/cancel', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: order.id, reason: 'Customer requested cancellation' }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not cancel this order.')
      await load()
      setMessage(result.paymentStatus === 'refund_pending' ? 'Order cancelled. Your refund is processing.' : result.paymentStatus === 'refunded' ? 'Order cancelled and your payment has been refunded.' : 'Order cancelled.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not cancel this order.') }
    finally { setCancellingOrder('') }
  }

  const openOrders = orders.filter((order) => order.status !== 'cancelled')
  const cancelledOrders = orders.filter((order) => order.status === 'cancelled')
  // A shipped or delivered order has evidently been accepted, even if nobody marked it.
  const isApproved = (order: Order) => order.cod_whatsapp_status === 'confirmed' || ['shipped', 'delivered'].includes(order.status)
  const orderTabs = [
    { key: 'waiting', label: 'Not approved', empty: 'No orders are waiting for approval.', list: openOrders.filter((order) => !isApproved(order)) },
    { key: 'approved', label: 'Approved', empty: 'No approved orders yet.', list: openOrders.filter(isApproved) },
    { key: 'cancelled', label: 'Cancelled', empty: 'No cancelled orders.', list: cancelledOrders },
  ]
  const activeTab = orderTabs.find((tab) => tab.key === orderTab) ?? orderTabs[0]
  const renderOrder = (order: Order) => <article className="account-order" key={order.id}>
          <div className="account-order-top"><div><strong>{order.order_number}</strong><span>Ordered on {new Date(order.created_at).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}</span></div><strong>{formatPrice(Number(order.total))}</strong></div>
          <div className="status-badges">
            <span className={`status-badge tone-${order.status === 'cancelled' ? 'bad' : order.status === 'delivered' ? 'good' : order.status === 'pending_payment' ? 'wait' : 'info'}`}>{orderStatusLabels[order.status] || order.status}</span>
            <span className={`status-badge tone-${order.payment_status === 'paid' ? 'good' : order.payment_status === 'failed' ? 'bad' : 'wait'}`}>Payment: {paymentLabels[order.payment_status] || order.payment_status}</span>
            {order.status !== 'cancelled' && <span className={`status-badge tone-${isApproved(order) ? 'good' : 'wait'}`}>{isApproved(order) ? 'Approved' : 'Approval pending'}</span>}
          </div>
          {order.status !== 'cancelled' && order.status !== 'pending_payment' && <div className="account-tracking"><div className="account-tracking-rail"><span style={{width:`${Math.max(0,stages.indexOf(order.status))*100/3}%`}}/></div><ol className="account-tracking-steps">{['Order confirmed','Processing','Shipped','Delivered'].map((label:string,i:number)=><li key={label} className={stages.indexOf(order.status)>=i?'complete':''}><span className="account-tracking-dot"/><span>{label}</span></li>)}</ol></div>}
          {['confirmed','processing'].includes(order.status) && !isApproved(order) && <div className="order-wa"><p>Send us a WhatsApp message to confirm this order.</p><a className="button-dark" href={whatsappConfirmUrl(order.order_number, order.payment_method === 'cod')} target="_blank" rel="noreferrer">Confirm order on WhatsApp</a></div>}
          {order.tracking_number && <p className="account-order-note">Tracking ID · <strong>{order.tracking_number}</strong>{order.courier_partner ? ` · ${order.courier_partner}` : ''}</p>}
          <div className="account-order-items">{(order.order_items||[]).map((item,i)=><div className="order-line" key={i}>{item.image ? <img src={item.image} alt="" loading="lazy" /> : <span className="order-line-blank" />}<p><strong>{item.product_name}</strong><span>{[item.color, item.size].filter(Boolean).join(' · ')} × {item.quantity}</span></p></div>)}</div>
          {(order.status_history||[]).length>0 && <ol className="account-order-timeline">{order.status_history.map((event)=><li key={event.id}><span>{orderStatusLabels[event.new_status]||event.new_status}</span><time>{new Date(event.created_at).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})}</time>{event.note&&<small>{event.note}</small>}</li>)}</ol>}
          {['pending_payment','confirmed','processing'].includes(order.status) && <button className="verification-back" type="button" disabled={Boolean(cancellingOrder)} onClick={()=>void cancelOrder(order)}>{cancellingOrder === order.id ? 'Cancelling…' : 'Cancel order'}</button>}
          {order.status === 'cancelled' && ['paid','refund_pending'].includes(order.payment_status) && <button className="verification-back" type="button" disabled={Boolean(cancellingOrder)} onClick={()=>void cancelOrder(order)}>{cancellingOrder === order.id ? 'Checking…' : 'Check refund status'}</button>}
        </article>

  return <><StoreHeader /><main className="store-page account-page">
    <div className="store-breadcrumb"><Link href="/">Home</Link><span>/</span> My account</div>
    <div className="store-page-heading"><span className="section-kicker">Your ORO account</span><h1 className="section-title">A little more you.</h1><p className="section-intro">Your details, delivery address and every order in one place.</p></div>
    {error && <p className="account-alert account-error" role="alert">{error}</p>}
    {message && <p className="account-alert" role="status">{message}</p>}
    <div className="account-layout">
      <section className="account-profile">
        <div className="account-profile-heading"><div className="account-avatar">{profile?.avatar_url ? <img src={profile.avatar_url} alt="Your profile" /> : <UserRound size={30}/>}</div><div><span className="section-kicker">Account details</span><h2>{profile?.full_name || firebaseUser.displayName || 'Welcome to ORO'}</h2><p>{firebaseUser.email || firebaseUser.phoneNumber || 'Verified Firebase account'}</p></div></div>
        <label className="account-upload"><span>{saving ? 'Uploading…' : 'Change profile photo'}</span><input type="file" accept="image/png,image/jpeg,image/webp" disabled={saving || loading} onChange={e=>{const f=e.target.files?.[0];if(f)void upload(f);e.currentTarget.value=''}}/></label>
        <p className="account-photo-hint">JPG, PNG or WEBP · maximum 3 MB</p>
        <form className="account-form account-details-form" onSubmit={save}>
          <div className="account-details-heading"><div className="account-details-copy"><h2>Personal & delivery details</h2><p>Keep your contact and delivery details up to date for a smoother checkout.</p></div>{!editing && <button className="button-dark account-edit-button" type="button" disabled={loading || !profile} onClick={()=>setEditing(true)}>Edit profile</button>}</div>
          {([['full_name','Full name'],['phone','Mobile number'],['address','Street address'],['city','City'],['state','State'],['postal_code','PIN code']] as const).map(([key,label])=><label className="form-field" key={key}>{label}{key === 'address' ? <textarea rows={2} disabled={!editing || saving || loading} maxLength={481} value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})}/> : <input required={key === 'full_name' || key === 'phone'} disabled={!editing || saving || loading} inputMode={key === 'phone' || key === 'postal_code' ? 'numeric' : undefined} maxLength={120} value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})}/>}</label>)}
          {editing && <div className="account-edit-actions"><button className="button-dark full-width" disabled={saving}>{saving?'Saving…':'Save changes'}</button><button type="button" className="verification-back" disabled={saving} onClick={()=>{setEditing(false);void load()}}>Cancel</button></div>}
          {loading && <p>Loading your saved customer details…</p>}
        </form>
        <button className="account-signout" type="button" onClick={()=>void onSignOut()}><LogOut size={15}/> Sign out</button>
      </section>
      <section className="account-orders"><div className="account-orders-heading"><Package size={20}/><h2>Order history</h2></div>
        {loading ? <LinesSkeleton label="Loading your orders" /> : !orders.length ? <EmptyState icon={<Package size={22} />} title="No orders yet" text="Your orders and their tracking will appear here." action={{ label: 'Start shopping', href: '/products' }} /> : <>
          <Glide className="order-tabs" active={activeTab.key}>{orderTabs.map((tab) => <button type="button" key={tab.key} aria-pressed={tab === activeTab} onClick={() => setOrderTab(tab.key)}>{tab.label} <span>{tab.list.length}</span></button>)}</Glide>
          <div className="handoff" key={activeTab.key}>{activeTab.list.length ? activeTab.list.map(renderOrder) : <p className="account-order-empty">{activeTab.empty}</p>}</div>
        </>}
        {!loading && hasMoreOrders && <button className="verification-back" type="button" disabled={loadingMore} onClick={()=>void loadMore()}>{loadingMore ? 'Loading…' : 'Show older orders'}</button>}
      </section>
    </div>
  </main></>
}
