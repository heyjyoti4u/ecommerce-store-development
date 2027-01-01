'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import CheckoutHeader from '@/components/checkout-header'
import { useCart } from '@/components/storefront/cart-store'
import { formatPrice, getProductImages } from '@/lib/store-products'
import { getFirebaseAuth, getFirebaseEmailErrorMessage, sendFirebaseVerificationEmail } from '@/lib/firebase/client'
import { shippingFor } from '@/lib/promotions'
import ExistingAccountDialog from '@/components/existing-account-dialog'
import { confirmAction } from '@/lib/confirm'
import VerifyEmailDialog, { type VerifyState } from '@/components/verify-email-dialog'
import { FormSkeleton } from '@/components/skeleton'

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void; on: (event: string, callback: (response: { error?: { description?: string } }) => void) => void }
  }
}

type CheckoutFields = { name: string; email: string; phone: string; address: string; address2: string; city: string; state: string; postal: string }
type RazorpayCheckoutResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
const emptyForm: CheckoutFields = { name: '', email: '', phone: '', address: '', address2: '', city: '', state: '', postal: '' }
const digitsOnly = (value: string) => value.replace(/\D/g, '').slice(-10)

type Attempt = { signature: string; key: string; orderId?: string }
const ATTEMPT_KEY = 'oro-checkout-attempt'

function readAttempt(): Attempt | null {
  try { return JSON.parse(sessionStorage.getItem(ATTEMPT_KEY) ?? 'null') as Attempt | null } catch { return null }
}
function writeAttempt(attempt: Attempt | null) {
  try {
    if (attempt) sessionStorage.setItem(ATTEMPT_KEY, JSON.stringify(attempt))
    else sessionStorage.removeItem(ATTEMPT_KEY)
  } catch { /* storage may be disabled; the server still validates every order */ }
}

/** The order request remembered in an attempt's signature. */
function attemptContents(attempt: Attempt | null) {
  if (!attempt) return null
  try {
    const [paymentMethod, items] = JSON.parse(attempt.signature) as [string, Array<{ product_id: string; size: string; color: string; quantity: number }>]
    return { paymentMethod, items }
  } catch { return null }
}

/** Details typed before signing in, if they were typed for this email. */
function readTypedDetails(email: string | null): CheckoutFields | null {
  try {
    const typed = JSON.parse(sessionStorage.getItem('oro-checkout-details') ?? 'null') as CheckoutFields | null
    return typed && email && typed.email.trim().toLowerCase() === email.toLowerCase() ? typed : null
  } catch { return null }
}

function loadRazorpay() {
  return new Promise<void>((resolve, reject) => {
    if (window.Razorpay) return resolve()
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => { script.remove(); reject(new Error('Could not load Razorpay checkout. Please check your connection.')) }
    document.body.appendChild(script)
  })
}

type PostalLookupResponse = { Status?: string; Message?: string; PostOffice?: Array<{ Name?: string; District?: string; State?: string; Country?: string; DeliveryStatus?: string; Pincode?: string }> | null }

export default function CheckoutPage() {
  const router = useRouter()
  const { hydrated, items, subtotal, clear, remove, refresh, selectGift, selectedGift } = useCart()
  const [form, setForm] = useState(emptyForm)
  const [user, setUser] = useState<any>(null)
  const [verificationPending, setVerificationPending] = useState(false)
  const [verificationMessage, setVerificationMessage] = useState('')
  const [verifyDialog, setVerifyDialog] = useState<VerifyState | null>(null)
  const [resending, setResending] = useState(false)
  const [existingEmail, setExistingEmail] = useState('')
  const [authLoading, setAuthLoading] = useState(true)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof CheckoutFields, string>>>({})
  const [pinStatus, setPinStatus] = useState<'idle' | 'checking' | 'valid' | 'invalid' | 'unavailable'>('idle')
  const pinRequestId = useRef(0)
  const [saving, setSaving] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'upi'>('cod')
  // An online order that was saved but not paid yet. It holds stock until paid or cancelled.
  const [pendingOrderId, setPendingOrderId] = useState('')
  const [cancellingPending, setCancellingPending] = useState(false)

  const [resuming, setResuming] = useState(false)
  const [notice, setNotice] = useState('')
  const checkedPending = useRef(false)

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
          if (!currentUser || !currentUser.emailVerified) { setAuthLoading(false); return }
          try {
            const token = await currentUser.getIdToken()
            const response = await fetch('/api/account/data', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
            const result = await response.json()
            if (!response.ok) throw new Error(result.error ?? 'Could not load your account.')
            if (!active) return
            const profile = result.profile
            const saved = { name: profile.full_name ?? '', email: currentUser.email ?? profile.email ?? '', phone: digitsOnly(profile.phone ?? ''), address: (profile.address ?? '').split('\n')[0] ?? '', address2: (profile.address ?? '').split('\n').slice(1).join('\n'), city: profile.city ?? '', state: profile.state ?? '', postal: profile.postal_code ?? '' }
            const typed = readTypedDetails(currentUser.email)
            // A typed PIN brings its own city and state, so the address moves as one block.
            const address = typed?.postal ? typed : saved
            setForm({ name: typed?.name || saved.name, email: saved.email, phone: typed?.phone || saved.phone, address: address.address, address2: address.address2, city: address.city, state: address.state, postal: address.postal })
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

  const shipping = shippingFor(subtotal)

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
        setVerifyDialog('verified')
        sessionStorage.removeItem('oro-checkout-details')
      } catch (cause) {
        if (active && cause instanceof Error) { setError(cause.message); setVerifyDialog((current) => current && 'failed') }
      } finally { checking = false }
    }
    const timer = window.setInterval(() => { void checkVerification() }, 3000)
    void checkVerification()
    return () => { active = false; window.clearInterval(timer) }
  }, [user?.uid, user?.emailVerified])


  // Stop saying "waiting" if the link is never opened. Checking continues behind it.
  useEffect(() => {
    if (verifyDialog !== 'waiting') return
    const timer = window.setTimeout(() => setVerifyDialog('failed'), 3 * 60 * 1000)
    return () => window.clearTimeout(timer)
  }, [verifyDialog])

  async function sendVerification(target: any) {
    setVerifyDialog('waiting')
    try {
      await sendFirebaseVerificationEmail(target, `${window.location.origin}/checkout?emailVerified=1`)
    } catch (cause) {
      setVerifyDialog('failed')
      setError(getFirebaseEmailErrorMessage(cause, 'verification'))
    }
  }

  async function resendVerification() {
    if (!user || resending) return
    setResending(true); setError('')
    await sendVerification(user)
    setResending(false)
  }

  // A mistyped address can be corrected: drop the unconfirmed account and unlock the field.
  async function changeEmail() {
    setVerifyDialog(null); setError('')
    try {
      sessionStorage.setItem('oro-checkout-details', JSON.stringify(form))
      await (await getFirebaseAuth()).signOut()
      setUser(null); setVerificationPending(false); setVerificationMessage('')
    } catch {
      setError('Could not change the email. Please reload the page and try again.')
    }
  }

  // Forget a remembered order that was paid, and take what it covered out of the bag.
  function settlePaidAttempt(message: string) {
    for (const line of attemptContents(readAttempt())?.items ?? []) remove(`${line.product_id}:${line.size}:${line.color}`)
    selectGift(null)
    writeAttempt(null)
    setPendingOrderId('')
    setError('')
    setNotice(message)
  }

  // An order remembered from before a reload may since have been paid or cancelled.
  useEffect(() => {
    if (!hydrated || !user?.emailVerified || checkedPending.current) return
    checkedPending.current = true
    const orderId = readAttempt()?.orderId
    if (!orderId) return
    void (async () => {
      try {
        const response = await fetch(`/api/orders/pending?id=${encodeURIComponent(orderId)}`, { headers: { Authorization: `Bearer ${await user.getIdToken()}` }, cache: 'no-store' })
        const result = await response.json()
        // If the check fails, still offer the controls: the server refuses to cancel a paid order.
        if (!response.ok || result.state === 'unpaid') setPendingOrderId(orderId)
        else if (result.state === 'paid') settlePaidAttempt(`We received your payment for order ${result.orderNumber}.`)
        else { writeAttempt(null); setPendingOrderId('') }
      } catch {
        setPendingOrderId(orderId)
      }
    })()
  }, [hydrated, user])

  async function cancelPendingOrder() {
    if (!user || !pendingOrderId || cancellingPending) return
    setCancellingPending(true)
    try {
      const token = await user.getIdToken()
      const response = await fetch('/api/orders/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ orderId: pendingOrderId, reason: 'Online payment was not completed', onlyIfUnpaid: true }),
      })
      const result = await response.json()
      if (result.code === 'order_paid') return settlePaidAttempt(result.error)
      if (!response.ok) throw new Error(result.error ?? 'Could not cancel the pending order.')
      writeAttempt(null)
      setPendingOrderId('')
      setError(result.paymentStatus === 'refunded' || result.paymentStatus === 'refund_pending'
        ? 'That order had been paid, so it was cancelled and your money is being refunded.'
        : 'Pending order cancelled. Your bag is saved; you can order again.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not cancel the pending order.')
    } finally {
      setCancellingPending(false)
    }
  }

  async function openPayment(result: any, attempt: Attempt, activeUser: any) {
    if (!result.keyId || !result.razorpayOrderId) throw new Error('Online payment is not available right now. Please choose cash on delivery.')
    writeAttempt({ ...attempt, orderId: result.orderId })
    setPendingOrderId(result.orderId)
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
      theme: { color: '#111111' },
      modal: { ondismiss: () => setError('Payment window closed. Resume the payment or cancel the unpaid order below.') },
      handler: async (payment: RazorpayCheckoutResponse) => {
        try {
          const verify = await fetch('/api/checkout/confirm', {
            method: 'POST',
            // Fetched again: paying can outlast the token used to create the order.
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await activeUser.getIdToken()}` },
            body: JSON.stringify(payment),
          })
          const verified = await verify.json()
          if (!verify.ok || verified.state !== 'paid') throw new Error(verified.error ?? verified.message ?? 'Payment verification is pending. Please check your order status.')
          settlePaidAttempt('')
          router.push(`/order-confirmation?order=${encodeURIComponent(verified.orderNumber)}&total=${encodeURIComponent(String(verified.total))}&paid=1`)
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : 'Payment was received but could not yet be verified. Please do not pay again; check your order history.')
        }
      },
    })
    checkout.on('payment.failed', (failure) => setError(failure.error?.description ?? 'Payment failed. You can try again.'))
    checkout.open()
  }

  function deliveryDetails() {
    return { ...form, phone: digitsOnly(form.phone), address: [form.address.trim(), form.address2.trim()].filter(Boolean).join('\n') }
  }

  // Per-field checks shown under each input, so a wrong email / mobile / PIN is obvious at once.
  function validateForm(values: CheckoutFields): Partial<Record<keyof CheckoutFields, string>> {
    const errors: Partial<Record<keyof CheckoutFields, string>> = {}
    if (!values.name.trim()) errors.name = 'Please enter your full name.'
    const email = values.email.trim().toLowerCase()
    if (!email) errors.email = 'Please enter your email address.'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = 'This email looks incomplete — check for @ and the domain (for example name@gmail.com).'
    const phone = digitsOnly(values.phone)
    if (!phone) errors.phone = 'Please enter your 10-digit mobile number.'
    else if (!/^[6-9]\d{9}$/.test(phone)) errors.phone = 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8 or 9.'
    const pin = values.postal.replace(/\D/g, '')
    if (!pin) errors.postal = 'Please enter your 6-digit PIN code.'
    else if (pin.length !== 6) errors.postal = 'PIN code must be exactly 6 digits.'
    else if (pinStatus === 'invalid') errors.postal = 'PIN code not found. Please check the 6 digits.'
    if (!values.address.trim()) errors.address = 'Please enter your address (house/flat number and street).'
    if (pinStatus !== 'valid' && pin.length === 6) {
      if (!values.city.trim()) errors.city = 'Please enter your city / district.'
      if (!values.state.trim()) errors.state = 'Please enter your state.'
    }
    return errors
  }

  function updateField(key: keyof CheckoutFields, value: string) {
    setForm((current) => ({ ...current, [key]: value }))
    setFieldErrors((current) => (current[key] ? { ...current, [key]: undefined } : current))
  }

  // Sends the remembered request again, so it works even if the bag has since changed
  // (the order's own stock hold can remove its last units from the bag).
  async function resumePayment() {
    const attempt = readAttempt()
    const contents = attemptContents(attempt)
    if (!user || !attempt || !contents || resuming) return
    setResuming(true)
    setError('')
    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` },
        body: JSON.stringify({ customer: deliveryDetails(), paymentMethod: contents.paymentMethod, items: contents.items, idempotencyKey: attempt.key }),
      })
      const result = await response.json()
      if (result.code === 'order_paid') return settlePaidAttempt(result.error)
      if (result.code === 'order_cancelled') { writeAttempt(null); setPendingOrderId('') }
      if (!response.ok) throw new Error(result.error ?? 'Could not resume the payment.')
      await openPayment(result, attempt, user)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not resume the payment.')
    } finally {
      setResuming(false)
    }
  }

  async function placeOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!items.length || saving) return
    const validationErrors = validateForm(form)
    setFieldErrors(validationErrors)
    if (Object.keys(validationErrors).length) {
      setError('Please fix the highlighted fields and try again.')
      document.querySelector<HTMLElement>('.checkout-page-form .field-error')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    setError('')
    if (user?.emailVerified && !await confirmAction({ title: 'Place this order?', text: `${formatPrice(subtotal + shipping)} · ${paymentMethod === 'cod' ? 'Cash on delivery' : 'Online payment'}`, confirmLabel: paymentMethod === 'cod' ? 'Yes, place order' : 'Yes, pay now', cancelLabel: 'Not yet' })) return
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
          if ((cause as { code?: string })?.code === 'auth/email-already-in-use') { setExistingEmail(email); return }
          throw cause
        }
        setUser(activeUser)
        setVerificationPending(true)
        await sendVerification(activeUser)
        setVerificationMessage('We sent a verification link to ' + email + '. Open it in this browser; checkout will continue automatically after verification.')
        return
      }
      if (!activeUser.emailVerified) {
        setVerificationPending(true)
        setVerifyDialog('waiting')
        setVerificationMessage('Please verify ' + activeUser.email + ' using the link we sent. This page will continue automatically.')
        return
      }
      const token = await activeUser.getIdToken()
      if (!token) throw new Error('Please sign in again before placing the order.')
      const order = {
        customer: deliveryDetails(),
        paymentMethod,
        items: [
          ...items.map(({ product, size, color, quantity }) => ({ product_id: product.id, size, color, quantity })),
          ...(selectedGift ? [{ product_id: selectedGift.id, size: selectedGift.sizes[0], color: selectedGift.colors[0], quantity: 1 }] : []),
        ],
      }
      // The same request key is reused only for the same order, so a double submit
      // cannot create two orders and an edited bag is never charged the old amount.
      const signature = JSON.stringify([paymentMethod, order.items])
      let attempt = readAttempt()
      if (attempt?.orderId && attempt.signature !== signature) {
        setPendingOrderId(attempt.orderId)
        throw new Error('You have an unpaid online order. Cancel it below before placing a different one.')
      }
      if (!attempt || attempt.signature !== signature) attempt = { signature, key: crypto.randomUUID() }
      writeAttempt(attempt)
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ ...order, idempotencyKey: attempt.key, expectedTotal: subtotal + shipping }),
      })
      const result = await response.json()
      if (!response.ok) {
        if (result.code === 'order_cancelled') { writeAttempt(null); setPendingOrderId('') }
        if (result.code === 'order_paid') return settlePaidAttempt(result.error)
        if (result.code === 'price_changed') refresh()
        // The order can be saved even when the payment step fails; remember it.
        if (result.orderId) { writeAttempt({ ...attempt, orderId: result.orderId }); setPendingOrderId(result.orderId) }
        throw new Error(result.error ?? 'We could not save your order. Please try again.')
      }
      if (paymentMethod === 'upi') {
        await openPayment(result, attempt, activeUser)
        return
      }
      writeAttempt(null)
      try { sessionStorage.removeItem('oro-checkout-details') } catch { /* storage may be disabled */ }
      clear()
      router.push(`/order-confirmation?order=${encodeURIComponent(result.orderNumber)}&total=${encodeURIComponent(String(result.total))}&cod=${paymentMethod === 'cod' ? '1' : '0'}`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const pendingPanel = pendingOrderId && user ? <div className="checkout-pending">
    <p className="detail-note">You have an online order that is saved but not paid. It keeps those items reserved until you pay or cancel. To order something different or switch to cash on delivery, cancel it first.</p>
    <button type="button" className="button-dark" onClick={() => void resumePayment()} disabled={resuming || cancellingPending || authLoading}>{resuming ? 'Please wait…' : 'Resume payment'}</button>
    <button type="button" className="verification-send" onClick={async () => { if (await confirmAction({ title: 'Cancel your unpaid order?', text: 'Your bag stays as it is.', confirmLabel: 'Cancel order', cancelLabel: 'Keep order' })) void cancelPendingOrder() }} disabled={resuming || cancellingPending}>{cancellingPending ? 'Cancelling…' : 'Cancel my unpaid order'}</button>
  </div> : null

  if (!hydrated) return <><CheckoutHeader /><main className="store-page narrow-page checkout-page"><FormSkeleton label="Loading your bag" /></main></>

  if (!items.length) return <><CheckoutHeader /><main className="store-page narrow-page checkout-page"><div className="store-page-heading"><span className="section-kicker">Checkout</span><h1 className="section-title">Your bag is empty.</h1><Link className="button-dark" href="/products">Back to products</Link></div>{pendingPanel}{notice && <p className="checkout-auth-prompt" role="status">{notice}</p>}{error && <p className="checkout-error" role="alert">{error}</p>}</main></>

  return <><CheckoutHeader /><main className="store-page narrow-page checkout-page">
    <div className="store-page-heading"><span className="section-kicker">Checkout</span><h1 className="section-title">A few details.</h1><p className="section-intro">Confirm your delivery details and choose how you would like to pay.</p></div>
    {authLoading ? <FormSkeleton label="Preparing secure checkout" /> : <div className="checkout-layout">
      <form className="checkout-page-form" onSubmit={placeOrder} noValidate>
        <h2>Delivery address</h2>
        {!user && <><p className="detail-note">Enter your details. We’ll create your ORO customer account securely and verify your email—no password or signup form needed.</p><p className="detail-note">Already have an ORO account? <Link href="/account/signin?next=%2Fcheckout">Sign in</Link></p></>}
        {verificationMessage && <p className="checkout-auth-prompt" role="status">{verificationMessage}</p>}
        {verificationPending && <p className="checkout-auth-prompt" role="status">Waiting for email verification. Keep this checkout open. <button type="button" className="verify-change" onClick={() => void changeEmail()}>Wrong email? Change it</button></p>}
        <div className="checkout-fields">
          {([['name', 'Full name', 'text', 'name'], ['email', 'Email address', 'email', 'email'], ['phone', 'Mobile number', 'tel', 'tel'], ['postal', 'PIN code', 'text', 'postal-code'], ['address', 'Address line 1', 'text', 'address-line1'], ['address2', 'Address line 2 (optional)', 'text', 'address-line2'], ['city', 'City / District', 'text', 'address-level2'], ['state', 'State', 'text', 'address-level1']] as const).map(([key, label, type, autocomplete]) => <label className={`form-field ${key === 'address' || key === 'address2' ? 'full' : ''}`} key={key}>{label}{key === 'phone' ? <span className="checkout-phone-input"><span className="checkout-phone-code">+91</span><input type="tel" autoComplete="tel-national" inputMode="numeric" required minLength={10} maxLength={10} pattern="[6-9][0-9]{9}" title="Enter a valid 10-digit Indian mobile number" placeholder="10-digit mobile number" aria-invalid={Boolean(fieldErrors.phone)} aria-describedby={fieldErrors.phone ? `checkout-error-${key}` : undefined} value={form.phone} onChange={(event) => updateField('phone', digitsOnly(event.target.value))} onBlur={() => setFieldErrors((current) => ({ ...current, phone: validateForm({ ...form, phone: digitsOnly(form.phone) }).phone }))} /></span> : <input type={type} autoComplete={autocomplete} inputMode={key === 'postal' ? 'numeric' : undefined} required={key !== 'address2'} maxLength={key === 'postal' ? 6 : 240} aria-invalid={Boolean(fieldErrors[key])} aria-describedby={fieldErrors[key] ? `checkout-error-${key}` : undefined} value={form[key]} onChange={(event) => key === 'postal' ? (updatePostal(event.target.value), updateField('postal', event.target.value.replace(/\D/g, '').slice(0, 6))) : updateField(key, event.target.value)} onBlur={() => setFieldErrors((current) => ({ ...current, [key]: validateForm(form)[key] }))} readOnly={(key === 'email' && Boolean(user)) || ((key === 'city' || key === 'state') && pinStatus === 'valid')} />}{fieldErrors[key] && <span className="field-error" id={`checkout-error-${key}`} role="alert">{fieldErrors[key]}</span>}</label>)}
          {pinStatus !== 'idle' && <p className={`checkout-pin-status ${pinStatus}`} role="status">{pinStatus === 'checking' ? 'Checking PIN code…' : pinStatus === 'valid' ? 'PIN code verified. City / district and state filled automatically.' : pinStatus === 'invalid' ? 'PIN code not found. Check the 6 digits and try again.' : 'PIN lookup is unavailable right now. Please type your city and state.'}</p>}
        </div>
        <section className="payment-section" aria-labelledby="payment-heading"><h2 id="payment-heading">Payment</h2><label className={`payment-choice ${paymentMethod === 'cod' ? 'selected' : ''}`}><input type="radio" name="payment" value="cod" checked={paymentMethod === 'cod'} onChange={() => setPaymentMethod('cod')} /> <strong>Cash on delivery</strong><span>Pay in INR when your order arrives</span></label><label className={`payment-choice ${paymentMethod === 'upi' ? 'selected' : ''}`}><input type="radio" name="payment" value="upi" checked={paymentMethod === 'upi'} onChange={() => setPaymentMethod('upi')} /> <strong>UPI / online payment</strong><span className="payment-status">Secure Razorpay checkout</span></label>{paymentMethod === 'upi' && <p className="detail-note">Pay securely using Razorpay. UPI, cards and netbanking availability depends on your Razorpay account settings.</p>}</section>
        {pendingPanel}
        {notice && <p className="checkout-auth-prompt" role="status">{notice}</p>}
        {error && <p className="checkout-error" role="alert">{error}</p>}
        <button className="button-dark full-width checkout-submit progress-button" type="submit" aria-busy={saving} disabled={saving || pinStatus === 'checking' || pinStatus === 'invalid'}>{saving ? 'Please wait…' : verificationPending ? 'Check email verification' : !user ? `Verify email & continue · ${formatPrice(subtotal + shipping)}` : `Place order · ${formatPrice(subtotal + shipping)}`}</button>
        <p className="checkout-note">See our <Link href="/shipping">shipping and returns</Link> information.</p>
      </form>
      <aside className="cart-order-summary"><h2>Order summary</h2><div className="checkout-order-lines">{items.map((item) => <div className="order-line" key={`${item.product.id}-${item.size}-${item.color}`}><img src={getProductImages(item.product, item.color)[0] ?? item.product.image} alt="" /><p><strong>{item.product.name}</strong><span>{[item.color, item.size].filter(Boolean).join(' · ')} × {item.quantity}</span></p><span>{formatPrice(item.product.price * item.quantity)}</span></div>)}</div>{selectedGift && <div className="order-line"><img src={selectedGift.image} alt="" /><p><strong>{selectedGift.name}</strong><span>Complimentary gift</span></p><span>FREE</span></div>}<div><span>Shipping</span><span>{shipping ? formatPrice(shipping) : 'Complimentary'}</span></div><div className="cart-grand-total"><strong>Total</strong><strong>{formatPrice(subtotal + shipping)}</strong></div><p className="checkout-order-summary-note">Secure order placement · All prices in INR (₹).</p></aside>
    </div>}
    {existingEmail && <ExistingAccountDialog email={existingEmail} onClose={() => setExistingEmail('')} />}
    {verifyDialog && <VerifyEmailDialog state={verifyDialog} email={user?.email ?? form.email} resending={resending} onResend={() => void resendVerification()} onChangeEmail={() => void changeEmail()} onClose={() => setVerifyDialog(null)} />}
  </main></>
}
