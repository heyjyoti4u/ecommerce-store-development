'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import StoreHeader from '@/components/store-header'
import { useCart } from '@/components/storefront/cart-store'
import { formatPrice } from '@/lib/store-products'
import { getFirebaseAuth, sendFirebaseVerificationEmail } from '@/lib/firebase/client'
import { FREE_SHIPPING_FEE, FREE_SHIPPING_THRESHOLD } from '@/lib/promotions'

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void; on: (event: string, callback: (response: { error?: { description?: string } }) => void) => void }
  }
}

type CheckoutFields = { name: string; email: string; phone: string; address: string; address2: string; city: string; state: string; postal: string }
type RazorpayCheckoutResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
const emptyForm: CheckoutFields = { name: '', email: '', phone: '', address: '', address2: '', city: '', state: '', postal: '' }
const digitsOnly = (value: string) => value.replace(/\D/g, '').slice(-10)

type PostalLookupResponse = { Status?: string; Message?: string; PostOffice?: Array<{ Name?: string; District?: string; State?: string; Country?: string; DeliveryStatus?: string; Pincode?: string }> | null }



export default function CheckoutPage() {
  const router = useRouter()
  const { items, subtotal, clear, selectedGift } = useCart()
  const [form, setForm] = useState(emptyForm)
  const [user, setUser] = useState<any>(null)
  const [verificationPending, setVerificationPending] = useState(false)
  const [verificationMessage, setVerificationMessage] = useState('')
  const [authLoading, setAuthLoading] = useState(true)
  const [error, setError] = useState('')
  const [pinStatus, setPinStatus] = useState<'idle' | 'checking' | 'valid' | 'invalid' | 'unavailable'>('idle')
  const pinRequestId = useRef(0)
  const [saving, setSaving] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'upi'>('cod')
  const [cancelledOrderId, setCancelledOrderId] = useState('')
  const [releasingCancelledOrder, setReleasingCancelledOrder] = useState(false)
  const idempotencyKey = useRef<{ method: 'cod' | 'upi'; key: string } | null>(null)

  useEffect(() => {
    let active = true
    let unsubscribe: (() => void) | undefined
    void (async () => {
      try {
        const auth = await getFirebaseAuth()
        if (!active) return
        unsubscribe = auth.onAuthStateChanged(async (currentUser: any) => {
          if (!active) return
          setUser(currentUser)
          setVerificationPending(Boolean(currentUser?.email && !currentUser.emailVerified))
          const savedCheckout = sessionStorage.getItem('oro-checkout-details')
          if (savedCheckout) { try { setForm(JSON.parse(savedCheckout)); } catch { sessionStorage.removeItem('oro-checkout-details') } }
          const paymentWasCancelled = new URLSearchParams(window.location.search).get('payment') === 'cancelled'
          const cancelledOrder = new URLSearchParams(window.location.search).get('order')
          if (paymentWasCancelled) {
            setPaymentMethod('upi')
            setCancelledOrderId(cancelledOrder ?? '')
            setError('Your UPI payment was not completed. Your bag is still saved; release the pending order before retrying.')
          }
          if (!currentUser || !currentUser.emailVerified) { setAuthLoading(false); return }
          try {
            const token = await currentUser.getIdToken()
            const response = await fetch('/api/account/data', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
            const result = await response.json()
            if (!response.ok) throw new Error(result.error ?? 'Could not load your account.')
            if (!active) return
            const profile = result.profile
            setForm({ name: profile.full_name ?? '', email: currentUser.email ?? profile.email ?? '', phone: digitsOnly(profile.phone ?? ''), address: (profile.address ?? '').split('\n')[0] ?? '', address2: (profile.address ?? '').split('\n').slice(1).join('\n'), city: profile.city ?? '', state: profile.state ?? '', postal: profile.postal_code ?? '' })
          } catch (cause) {
            if (active) setError(cause instanceof Error ? cause.message : 'Could not load your account.')
          } finally {
            if (active) setAuthLoading(false)
          }
        })
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : 'Could not load your account.')
          setAuthLoading(false)
        }
      }
    })()
    return () => { active = false; unsubscribe?.() }
  }, [])

  async function lookupPin(rawPin: string) {
    const pin = rawPin.replace(/\D/g, '').slice(0, 6)
    const requestId = ++pinRequestId.current
    if (pin.length !== 6) {
      setPinStatus('idle')
      setForm((current) => ({ ...current, postal: pin, city: '', state: '' }))
      return
    }

    setForm((current) => ({ ...current, postal: pin, city: '', state: '' }))
    setPinStatus('checking')
    try {
      const response = await fetch(`https://api.postalpincode.in/pincode/${pin}`, { cache: 'no-store' })
      if (!response.ok) throw new Error('PIN lookup unavailable')
      const payload = await response.json() as PostalLookupResponse[]
      if (requestId !== pinRequestId.current) return
      const result = payload[0]
      const offices = result?.Status?.toLowerCase() === 'success' ? result.PostOffice ?? [] : []
      const deliveryOffice = offices.find((office) => office.DeliveryStatus?.toLowerCase() === 'delivery') ?? offices[0]
      if (!deliveryOffice?.State || !deliveryOffice?.District) {
        setPinStatus('invalid')
        return
      }
      setForm((current) => ({
        ...current,
        postal: pin,
        city: deliveryOffice.District ?? '',
        state: deliveryOffice.State ?? '',
      }))
      setPinStatus('valid')
    } catch {
      if (requestId === pinRequestId.current) setPinStatus('unavailable')
    }
  }

  function updatePostal(value: string) {
    const pin = value.replace(/\D/g, '').slice(0, 6)
    setForm((current) => ({ ...current, postal: pin, city: '', state: '' }))
    setPinStatus(pin.length === 6 ? 'checking' : 'idle')
    if (pin.length === 6) void lookupPin(pin)
    else pinRequestId.current += 1
  }

  const shipping = subtotal >= FREE_SHIPPING_THRESHOLD || subtotal === 0 ? 0 : FREE_SHIPPING_FEE

  useEffect(() => {
    if (!user?.email || user.emailVerified) return
    let active = true
    let checking = false
    const checkVerification = async () => {
      if (checking) return
      checking = true
      try {
        await user.reload()
        if (!active || !user.emailVerified) return
        await user.getIdToken(true)
        const token = await user.getIdToken()
        const response = await fetch('/api/account/data', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || 'Your customer profile could not be prepared.')
        if (!active) return
        setForm((current) => ({ ...current, name: current.name || result.profile.full_name || '', email: user.email || current.email, phone: digitsOnly(current.phone || result.profile.phone || '') }))
        setVerificationPending(false)
        setVerificationMessage('Email verified. Your checkout is ready.')
        sessionStorage.removeItem('oro-checkout-details')
      } catch (cause) {
        if (active && cause instanceof Error) setError(cause.message)
      } finally { checking = false }
    }
    const timer = window.setInterval(() => { void checkVerification() }, 3000)
    void checkVerification()
    return () => { active = false; window.clearInterval(timer) }
  }, [user?.uid, user?.emailVerified])


  async function releaseCancelledOrder() {
    if (!user || !cancelledOrderId || releasingCancelledOrder) return
    setReleasingCancelledOrder(true)
    try {
      const token = await user.getIdToken()
      if (!token) throw new Error('Sign in again to release the pending order.')
      const response = await fetch('/api/orders/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ orderId: cancelledOrderId, reason: 'UPI checkout was cancelled' }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Could not release the pending order.')
      setCancelledOrderId('')
      setError('Pending UPI order released. Your bag is saved; you can retry UPI or choose cash on delivery.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not release the pending order.')
    } finally {
      setReleasingCancelledOrder(false)
    }
  }

  async function placeOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!items.length || saving) return
    setError('')
    setSaving(true)
    try {
      let activeUser = user
      if (!activeUser) {
        const auth = await getFirebaseAuth()
        const email = form.email.trim().toLowerCase()
        if (!email) throw new Error('Enter your email address to continue.')
        sessionStorage.setItem('oro-checkout-details', JSON.stringify(form))
        const generatedPassword = crypto.randomUUID() + crypto.randomUUID() + '!'
        try {
          const credential = await auth.createUserWithEmailAndPassword(email, generatedPassword)
          if (form.name.trim()) await credential.user.updateProfile({ displayName: form.name.trim() })
          activeUser = credential.user
        } catch (cause) {
          if ((cause as { code?: string })?.code === 'auth/email-already-in-use') throw new Error('An ORO account already exists with this email. Please sign in using your existing account, then return to checkout.')
          throw cause
        }
        setUser(activeUser)
        await sendFirebaseVerificationEmail(activeUser, `${window.location.origin}/checkout?emailVerified=1`)
        setVerificationPending(true)
        setVerificationMessage('We sent a verification link to ' + email + '. Open it in this browser; checkout will continue automatically after verification.')
        return
      }
      if (!activeUser.emailVerified) {
        setVerificationPending(true)
        setVerificationMessage('Please verify ' + activeUser.email + ' using the link we sent. This page will continue automatically.')
        return
      }
      const token = await activeUser.getIdToken()
      if (!token) throw new Error('Please sign in again before placing the order.')
      if (!idempotencyKey.current || idempotencyKey.current.method !== paymentMethod) {
        idempotencyKey.current = { method: paymentMethod, key: crypto.randomUUID() }
      }
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          customer: { ...form, phone: digitsOnly(form.phone), address: [form.address.trim(), form.address2.trim()].filter(Boolean).join('\n') },
          paymentMethod,
          idempotencyKey: idempotencyKey.current.key,
          items: [
            ...items.map(({ product, size, color, quantity }) => ({ product_id: product.id, size, color, quantity })),
            ...(selectedGift ? [{ product_id: selectedGift.id, size: selectedGift.sizes[0], color: selectedGift.colors[0], quantity: 1 }] : []),
          ],
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'We could not save your order. Please try again.')
      if (paymentMethod === 'upi') {
        if (!result.keyId || !result.razorpayOrderId) throw new Error('Razorpay checkout is not configured. Please try COD or contact support.')
        const loadRazorpay = () => new Promise<void>((resolve, reject) => {
          if (window.Razorpay) return resolve()
          const existing = document.querySelector<HTMLScriptElement>('script[data-razorpay-checkout]')
          if (existing) {
            existing.addEventListener('load', () => resolve(), { once: true })
            existing.addEventListener('error', () => reject(new Error('Could not load Razorpay checkout.')), { once: true })
            return
          }
          const script = document.createElement('script')
          script.src = 'https://checkout.razorpay.com/v1/checkout.js'
          script.async = true
          script.dataset.razorpayCheckout = 'true'
          script.onload = () => resolve()
          script.onerror = () => reject(new Error('Could not load Razorpay checkout. Please check your connection.'))
          document.body.appendChild(script)
        })
        await loadRazorpay()
        if (!window.Razorpay) throw new Error('Razorpay checkout did not initialise.')
        const checkout = new window.Razorpay({
          key: result.keyId,
          order_id: result.razorpayOrderId,
          amount: result.amount,
          currency: 'INR',
          name: 'ORO',
          description: `Order ${result.orderNumber}`,
          prefill: { name: result.customer.name, email: result.customer.email, contact: result.customer.phone },
          notes: { order_number: result.orderNumber },
          theme: { color: '#24382f' },
          modal: { ondismiss: () => setError('Payment window closed. Your order is still pending; you can retry online payment or choose COD.') },
          handler: async (payment: RazorpayCheckoutResponse) => {
            try {
              const verify = await fetch('/api/checkout/confirm', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify(payment),
              })
              const verified = await verify.json()
              if (!verify.ok || verified.state !== 'paid') throw new Error(verified.error ?? verified.message ?? 'Payment verification is pending. Please check your order status.')
              idempotencyKey.current = null
              clear()
              router.push(`/order-confirmation?order=${encodeURIComponent(verified.orderNumber)}&total=${encodeURIComponent(String(verified.total))}&paid=1`)
            } catch (cause) {
              setError(cause instanceof Error ? cause.message : 'Payment was received but could not yet be verified. Please do not pay again; contact support.')
            }
          },
        })
        checkout.on('payment.failed', (failure) => setError(failure.error?.description ?? 'Payment failed. You can retry or choose cash on delivery.'))
        checkout.open()
        return
      }
      idempotencyKey.current = null
      clear()
      router.push(`/order-confirmation?order=${encodeURIComponent(result.orderNumber)}&total=${encodeURIComponent(String(result.total))}&cod=${paymentMethod === 'cod' ? '1' : '0'}`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Please try again.')
    } finally {
      setSaving(false)
    }
  }

  if (!items.length) return <><StoreHeader /><main className="store-page narrow-page checkout-page"><Link className="checkout-back-link" href="/products">← Back to products</Link><div className="store-page-heading"><span className="section-kicker">Checkout</span><h1 className="section-title">Your bag is empty.</h1><Link className="button-dark" href="/products">Back to products</Link></div></main></>

  return <><StoreHeader /><main className="store-page narrow-page checkout-page">
    <Link className="checkout-back-link" href="/products">← Back to products</Link>
    <div className="store-page-heading"><span className="section-kicker">SECURE CHECKOUT</span><h1 className="section-title">A few details.</h1><p className="section-intro">Confirm your delivery details and choose how you would like to pay.</p></div>
    {authLoading ? <p className="checkout-auth-prompt" role="status">Preparing secure checkout…</p> : <div className="checkout-layout">
      <form className="checkout-page-form" onSubmit={placeOrder}>
        <h2>Delivery address</h2>
        {!user && <><p className="detail-note">Enter your details. We’ll create your ORO customer account securely and verify your email—no password or signup form needed.</p><p className="detail-note">Already have an ORO account? <Link href="/account/signin?next=%2Fcheckout">Sign in</Link></p></>}
        {verificationMessage && <p className="checkout-auth-prompt" role="status">{verificationMessage}</p>}
        {verificationPending && <p className="checkout-auth-prompt" role="status">Waiting for email verification. Keep this checkout open.</p>}
        <div className="checkout-fields">
          {([['name', 'Full name', 'text', 'name'], ['email', 'Email address', 'email', 'email'], ['phone', 'Mobile number', 'tel', 'tel'], ['postal', 'PIN code', 'text', 'postal-code'], ['address', 'Address line 1', 'text', 'address-line1'], ['address2', 'Address line 2 (optional)', 'text', 'address-line2'], ['city', 'City / District', 'text', 'address-level2'], ['state', 'State', 'text', 'address-level1']] as const).map(([key, label, type, autocomplete]) => <label className={`form-field ${key === 'address' || key === 'address2' ? 'full' : ''}`} key={key}>{label}{key === 'phone' ? <span className="checkout-phone-input"><span className="checkout-phone-code">+91</span><input type="tel" autoComplete="tel-national" inputMode="numeric" required minLength={10} maxLength={10} pattern="[6-9][0-9]{9}" title="Enter a valid 10-digit Indian mobile number" placeholder="10-digit mobile number" value={form.phone} onChange={(event) => setForm({ ...form, phone: digitsOnly(event.target.value) })} /></span> : <input type={type} autoComplete={autocomplete} inputMode={key === 'postal' ? 'numeric' : undefined} required={key !== 'address2'} maxLength={key === 'postal' ? 6 : 240} value={form[key]} onChange={(event) => key === 'postal' ? updatePostal(event.target.value) : key === 'city' || key === 'state' ? undefined : setForm({ ...form, [key]: event.target.value })} readOnly={key === 'email' || key === 'city' || key === 'state'} />}</label>)}
          {pinStatus !== 'idle' && <p className={`checkout-pin-status ${pinStatus}`} role="status">{pinStatus === 'checking' ? 'Checking PIN code…' : pinStatus === 'valid' ? 'PIN code verified. City / district and state filled automatically.' : pinStatus === 'invalid' ? 'PIN code not found. Check the 6 digits and try again.' : 'PIN lookup is temporarily unavailable. Please retry in a moment.'}</p>}
        </div>
        <section className="payment-section" aria-labelledby="payment-heading"><h2 id="payment-heading">Payment</h2><label className={`payment-choice ${paymentMethod === 'cod' ? 'selected' : ''}`}><input type="radio" name="payment" value="cod" checked={paymentMethod === 'cod'} onChange={() => setPaymentMethod('cod')} /> <strong>Cash on delivery</strong><span>Pay in INR when your order arrives</span></label><label className={`payment-choice ${paymentMethod === 'upi' ? 'selected' : ''}`}><input type="radio" name="payment" value="upi" checked={paymentMethod === 'upi'} onChange={() => setPaymentMethod('upi')} /> <strong>UPI / online payment</strong><span className="payment-status">Secure Razorpay checkout</span></label>{paymentMethod === 'upi' && <p className="detail-note">Pay securely using Razorpay. UPI, cards and netbanking availability depends on your Razorpay account settings.</p>}{cancelledOrderId && user && <button className="verification-send" type="button" disabled={releasingCancelledOrder} onClick={() => void releaseCancelledOrder()}>{releasingCancelledOrder ? 'Releasing order…' : 'Release cancelled UPI order'}</button>}</section>
        {error && <p className="checkout-error" role="alert">{error}</p>}
        <button className="button-dark full-width checkout-submit" type="submit" disabled={saving || verificationPending || pinStatus === 'checking' || pinStatus === 'invalid' || (form.postal.length === 6 && pinStatus !== 'valid')}>{saving ? 'Please wait…' : verificationPending ? 'Waiting for email verification…' : !user ? `Verify email & continue · ${formatPrice(subtotal + shipping)}` : `Place order · ${formatPrice(subtotal + shipping)}`}</button>
        <p className="checkout-note">By placing your order, you agree to our terms and privacy policy.</p>
      </form>
      <aside className="cart-order-summary"><h2>Order summary</h2><div className="checkout-order-lines">{items.map((item) => <div key={`${item.product.id}-${item.size}-${item.color}`}><span>{item.product.name} × {item.quantity}</span><span>{formatPrice(item.product.price * item.quantity)}</span></div>)}</div>{selectedGift && <div><span>Complimentary gift · {selectedGift.name}</span><span>FREE</span></div>}<div><span>Shipping</span><span>{shipping ? formatPrice(shipping) : 'Complimentary'}</span></div><div className="cart-grand-total"><strong>Total</strong><strong>{formatPrice(subtotal + shipping)}</strong></div><p className="checkout-order-summary-note">Secure order placement · All prices in INR (₹).</p></aside>
    </div>}
  </main></>
}
