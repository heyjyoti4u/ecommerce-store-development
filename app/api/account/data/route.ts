import { NextResponse } from 'next/server'
import { verifyFirebaseIdToken } from '@/lib/firebase/admin'
import { getSupabaseServiceClient } from '@/lib/razorpay-server'

export const runtime = 'nodejs'

const profileColumns = 'id,user_id,firebase_uid,email,full_name,phone,address,city,state,postal_code,avatar_url'

function response(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  })
}

async function attachProfile(
  database: ReturnType<typeof getSupabaseServiceClient>,
  profile: { id: string; user_id: string | null; firebase_uid: string | null },
  firebaseUid: string,
) {
  if (profile.firebase_uid === firebaseUid) return
  if (profile.firebase_uid) throw new Error('This customer profile is linked to another account.')

  const { data, error } = await database
    .from('customer_profiles')
    .update({ firebase_uid: firebaseUid, user_id: profile.user_id ?? crypto.randomUUID() })
    .eq('id', profile.id)
    .is('firebase_uid', null)
    .select('id')
    .maybeSingle()

  if (error) throw error
  if (data) return

  const { data: concurrentLink } = await database
    .from('customer_profiles')
    .select('id')
    .eq('firebase_uid', firebaseUid)
    .maybeSingle()

  if (!concurrentLink) throw new Error('Could not safely link your customer profile.')
}

async function getOrCreateProfile(
  database: ReturnType<typeof getSupabaseServiceClient>,
  user: Awaited<ReturnType<typeof verifyFirebaseIdToken>>,
) {
  const { data: linkedProfile, error: linkedError } = await database
    .from('customer_profiles')
    .select(profileColumns)
    .eq('firebase_uid', user.uid)
    .maybeSingle()

  if (linkedError) throw linkedError
  if (linkedProfile) return linkedProfile

  let existingProfile: { id: string; user_id: string | null; firebase_uid: string | null } | null = null

  if (user.email && user.email_verified) {
    const { data, error } = await database
      .from('customer_profiles')
      .select('id,user_id,firebase_uid')
      .eq('email', user.email.toLowerCase())
      .maybeSingle()

    if (error) throw error
    existingProfile = data
  }

  if (!existingProfile && user.phone_number) {
    const { data, error } = await database
      .from('customer_profiles')
      .select('id,user_id,firebase_uid')
      .eq('phone', user.phone_number)
      .limit(2)

    if (error) throw error
    if (data?.length > 1) throw new Error('More than one customer profile uses this verified phone number.')
    existingProfile = data?.[0] ?? null
  }

  if (existingProfile) {
    await attachProfile(database, existingProfile, user.uid)
  } else {
    if (!user.phone_number && (!user.email || !user.email_verified)) {
      throw new Error('Verify your email before linking your customer account and order history.')
    }

    const email = user.email && user.email_verified ? user.email.toLowerCase() : null
    const { error } = await database.from('customer_profiles').insert({
      firebase_uid: user.uid,
      user_id: crypto.randomUUID(),
      email,
      full_name: typeof user.name === 'string' && user.name.trim()
        ? user.name.trim()
        : email?.split('@')[0] ?? 'ORO customer',
      phone: user.phone_number ?? '',
      address: '',
      city: '',
      state: '',
      postal_code: '',
    })

    if (error) {
      const { data: concurrentProfile } = await database
        .from('customer_profiles')
        .select('id')
        .eq('firebase_uid', user.uid)
        .maybeSingle()
      if (!concurrentProfile) throw error
    }
  }

  const { data: profile, error } = await database
    .from('customer_profiles')
    .select(profileColumns)
    .eq('firebase_uid', user.uid)
    .maybeSingle()

  if (error) throw error
  if (!profile) throw new Error('Customer profile could not be loaded.')
  return profile
}

export async function GET(request: Request) {
  const authorization = request.headers.get('authorization')
  if (!authorization?.startsWith('Bearer ')) {
    return response({ error: 'Sign in to view your account.' }, 401)
  }

  let user: Awaited<ReturnType<typeof verifyFirebaseIdToken>>
  try {
    user = await verifyFirebaseIdToken(authorization.slice(7))
  } catch {
    return response({ error: 'Your session expired. Sign in again.' }, 401)
  }

  try {
    const database = getSupabaseServiceClient()
    const profile = await getOrCreateProfile(database, user)
    const { data: orderRows, error: orderError } = await database
      .from('orders')
      .select('id,order_number,total,status,payment_status,payment_method,tracking_number,courier_partner,cod_confirmed_at,created_at,order_items(product_name,unit_price,size,color,quantity,line_total)')
      .eq('customer_id', profile.id)
      .order('created_at', { ascending: false })

    if (orderError) throw orderError

    const orderIds = (orderRows ?? []).map((order: { id: string }) => order.id)
    const { data: historyRows, error: historyError } = orderIds.length
      ? await database
          .from('order_status_history')
          .select('id,order_id,old_status,new_status,note,created_at')
          .in('order_id', orderIds)
          .order('created_at', { ascending: true })
      : { data: [], error: null }

    if (historyError) throw historyError

    type StatusEvent = { id: number; order_id: string; old_status: string | null; new_status: string; note: string | null; created_at: string }
    const historyByOrder = new Map<string, StatusEvent[]>()
    for (const event of (historyRows ?? []) as StatusEvent[]) {
      historyByOrder.set(event.order_id, [...(historyByOrder.get(event.order_id) ?? []), event])
    }

    const orders = (orderRows ?? []).map((order: { id: string }) => ({
      ...order,
      status_history: historyByOrder.get(order.id) ?? [],
    }))

    return response({ profile, orders })
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : ''
    const lowerMessage = message.toLowerCase()
    if (lowerMessage.includes('verify your email')) {
      return response({ error: 'Verify your email before linking your saved profile and order history.' }, 403)
    }
    if (lowerMessage.includes('another account') || lowerMessage.includes('more than one customer profile') || lowerMessage.includes('safely link')) {
      return response({ error: 'We could not safely link this customer profile. Please contact support.' }, 409)
    }
    console.error('[account] Account data request failed:', message || 'Unknown error')
    return response({ error: 'Could not load your account right now. Please try again shortly.' }, 503)
  }
}
