'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { LogOut, Package, UserRound } from 'lucide-react'
import StoreHeader from '@/components/store-header'
import SignupPage from './signup/page'
import { getFirebaseAuth, getFirebaseEmailErrorMessage, sendFirebaseVerificationEmail } from '@/lib/firebase/client'
import { formatPrice } from '@/lib/store-products'

type Profile = { id: string; user_id: string | null; firebase_uid: string; email: string | null; full_name: string; phone: string; address: string; city: string; state: string; postal_code: string; avatar_url: string | null }
type OrderEvent = { id: number; old_status: string | null; new_status: string; note: string | null; created_at: string }
type Order = { id: string; order_number: string; total: number; status: string; payment_status: string; payment_method: string; tracking_number: string | null; courier_partner: string | null; cod_confirmed_at: string | null; created_at: string; order_items: { product_name: string; unit_price: number; size: string; color: string; quantity: number; line_total: number }[]; status_history: OrderEvent[] }

const blank = { full_name: '', phone: '', address: '', city: '', state: '', postal_code: '' }

function toFirebaseUserSnapshot(current: any | null) {
  return current ? {
    displayName: current.displayName ?? null,
    email: current.email ?? null,
    phoneNumber: current.phoneNumber ?? null,
    uid: current.uid,
    emailVerified: Boolean(current.emailVerified),
    getIdToken: current.getIdToken.bind(current),
  } : null
}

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
  const authStateRequest = useRef(0)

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
          const requestId = ++authStateRequest.current
          void (async () => {
            const returnedFromVerification = new URLSearchParams(window.location.search).get('emailVerified') === '1'
            if (current && returnedFromVerification) {
              try {
                await current.reload()
                await current.getIdToken(true)
              } catch {
                if (active) setError('We could not refresh your verification status. Try the check button again.')
              }
              if (!active || requestId !== authStateRequest.current) return
              if (current.emailVerified) window.history.replaceState(null, '', '/account')
            }
            if (!active || requestId !== authStateRequest.current) return
            setFirebaseUser(toFirebaseUserSnapshot(current))
            setFirebaseAuthReady(true)
            void loadAccount(current?.email && !current.emailVerified ? null : current)
          })()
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
    if (!firebaseUser?.email || firebaseUser.emailVerified) return
    let active = true
    let checking = false
    const checkVerification = async () => {
      if (checking) return
      checking = true
      try {
        const auth = await getFirebaseAuth()
        const current = auth.currentUser
        if (!current?.email || current.uid !== firebaseUser.uid) return
        await current.reload()
        if (!active || !current.emailVerified) return
        await current.getIdToken(true)
        if (!active) return
        window.history.replaceState(null, '', '/account')
        setFirebaseUser(toFirebaseUserSnapshot(current))
      } catch {
        // Keep the confirmation screen visible; the customer can retry manually.
      } finally {
        checking = false
      }
    }
    const interval = window.setInterval(() => { void checkVerification() }, 5000)
    return () => {
      active = false
      window.clearInterval(interval)
    }
  }, [firebaseUser?.uid, firebaseUser?.emailVerified])

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!user) return
    setSaving(true); setError(''); setMessage('')
    try {
      const auth = await getFirebaseAuth()
      const token = await auth.currentUser?.getIdToken()
      if (!token) throw new Error('Sign in again to save your profile.')
      const response = await fetch('/api/account/data', {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not save profile.')
      setProfile(result.profile as Profile); setIsEditingProfile(false); setMessage('Profile saved successfully.')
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
      const auth = await getFirebaseAuth()
      const token = await auth.currentUser?.getIdToken()
      if (!token) throw new Error('Sign in again to update your profile photo.')
      const body = new FormData()
      body.set('avatar', file)
      const response = await fetch('/api/account/data', {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
        body,
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Photo upload failed.')
      setProfile(result.profile as Profile); setMessage('Profile photo updated.')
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
      const automaticReturn = await sendFirebaseVerificationEmail(current)
      setMessage(automaticReturn
        ? 'Confirmation email sent. Open the link, confirm your address, then choose Continue to return to ORO.'
        : 'Confirmation email sent. After confirming, return here and check your email status.')
    } catch (cause) {
      setError(getFirebaseEmailErrorMessage(cause, 'verification'))
    } finally { setSaving(false) }
  }

  async function checkEmailVerification() {
    setSaving(true); setError(''); setMessage('')
    try {
      const auth = await getFirebaseAuth()
      const current = auth.currentUser
      if (!current?.email) throw new Error('Sign in again to check your email confirmation.')
      await current.reload()
      await current.getIdToken(true)
      if (!current.emailVerified) {
        setMessage('Your email is not confirmed yet. Open the link in your inbox, then check again.')
        return
      }
      window.history.replaceState(null, '', '/account')
      setFirebaseUser(toFirebaseUserSnapshot(current))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not check your email confirmation.')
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

  if (firebaseUser?.email && !firebaseUser.emailVerified) {
    const emailSendFailed = new URLSearchParams(window.location.search).get('emailSendFailed') === '1'
    return <><StoreHeader /><main className="store-page account-page"><section className="account-auth"><span className="section-kicker">One last step</span><h1>Waiting for your confirmation</h1><p>We’ll open your ORO account after you confirm <strong>{firebaseUser.email}</strong>.</p><div className="account-alert" role="status">{emailSendFailed ? 'Your account was created, but the confirmation email could not be sent. Use Resend confirmation email below.' : 'Confirmation is pending. Open the latest email from Firebase and tap the verification link. Keep this page open; it will not create another account.'}</div><p className="detail-note">Your Firebase sign-in record exists, but your ORO profile, saved details and order history remain locked until the email is verified. Once you confirm, this page can refresh the status and open your account.</p>{error && <p className="account-alert account-error" role="alert">{error}</p>}{message && <p className="account-alert" role="status">{message}</p>}<button className="button-dark full-width" type="button" disabled={saving} onClick={() => void checkEmailVerification()}>{saving ? 'Checking…' : "I've confirmed — open my account"}</button><button className="verification-back" type="button" disabled={saving} onClick={() => void sendEmailVerification()}>{saving ? 'Please wait…' : 'Resend confirmation email'}</button><button className="verification-back" type="button" onClick={() => void signOutFirebase()}>Use another account</button></section></main></>
  }

  const emailWasVerified = new URLSearchParams(window.location.search).get('emailVerified') === '1'
  if (emailWasVerified && !firebaseUser) {
    return <><StoreHeader /><main className="store-page account-page"><section className="account-auth"><span className="section-kicker">Email confirmed</span><h1>Your email is verified.</h1><p>Your email confirmation is complete. Sign in with the same email and password to securely open your ORO account on this browser.</p><Link className="button-dark full-width" href="/account/signin">Continue to sign in</Link><p className="detail-note">If you confirmed the email on a different device or browser, signing in here is required to establish your secure session.</p></section></main></>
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
      const token = await firebaseUser.getIdToken()
      const response = await fetch('/api/account/data', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not load your customer profile.')
      const row = result.profile
      setProfile(row)
      setForm({ full_name: row.full_name || firebaseUser.displayName || '', phone: row.phone || firebaseUser.phoneNumber || '', address: row.address || '', city: row.city || '', state: row.state || '', postal_code: row.postal_code || '' })
      setOrders(result.orders || [])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load your customer profile.')
    } finally { setLoading(false) }
  }

  useEffect(() => { void load() }, [firebaseUser.uid])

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

  const stages = ['confirmed','processing','shipped','delivered']
  const labels: Record<string,string> = { confirmed:'Order confirmed',processing:'Being prepared',shipped:'Shipped',delivered:'Delivered',cancelled:'Cancelled',pending_payment:'Awaiting payment' }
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
