import { optimizedImage } from '@/lib/images'
import { NextResponse } from 'next/server'
import { verifyFirebaseIdToken } from '@/lib/firebase/admin'
import { getSupabaseServiceClient } from '@/lib/razorpay-server'
import { api } from '@/lib/api'
import { log } from '@/lib/logger'

export const runtime = 'nodejs'

const profileColumns = 'id,user_id,firebase_uid,email,full_name,phone,address,city,state,postal_code,avatar_url'

function response(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  })
}

async function findAuthUserId(database: ReturnType<typeof getSupabaseServiceClient>, email: string) {
  // The admin API has no lookup by email, so walk every page rather than only the first.
  for (let page = 1; ; page += 1) {
    const { data, error } = await database.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw error
    const match = data.users.find((candidate) => candidate.email?.toLowerCase() === email)
    if (match) return match.id
    if (data.users.length < 1000) return null
  }
}

async function getOrCreateSupabaseAuthUser(
  database: ReturnType<typeof getSupabaseServiceClient>,
  email: string,
  fullName: string,
) {
  const normalizedEmail = email.toLowerCase()
  // Create first: it is one request for a new customer, the common case.
  const { data, error } = await database.auth.admin.createUser({
    email: normalizedEmail,
    password: `${crypto.randomUUID()}-${crypto.randomUUID()}!`.slice(0, 72),
    email_confirm: true,
    user_metadata: { full_name: fullName },
  })
  if (!error) return data.user.id
  const existing = await findAuthUserId(database, normalizedEmail)
  if (!existing) throw error
  return existing
}

async function attachProfile(
  database: ReturnType<typeof getSupabaseServiceClient>,
  profile: { id: string; user_id: string | null; firebase_uid: string | null },
  firebaseUid: string,
  email: string,
  fullName: string,
) {
  if (profile.firebase_uid === firebaseUid) return
  if (profile.firebase_uid) throw new Error('This customer profile is linked to another account.')

  const userId = profile.user_id ?? await getOrCreateSupabaseAuthUser(database, email, fullName)
  const { data, error } = await database
    .from('customer_profiles')
    .update({ firebase_uid: firebaseUid, user_id: userId })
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
  if (linkedProfile?.user_id) return linkedProfile
  if (linkedProfile) {
    // Older rows were linked without an internal identity, which wishlist and orders need.
    if (!user.email || !user.email_verified) return linkedProfile
    const userId = await getOrCreateSupabaseAuthUser(database, user.email.toLowerCase(), linkedProfile.full_name)
    const { error: repairError } = await database.from('customer_profiles').update({ user_id: userId }).eq('id', linkedProfile.id)
    if (repairError) throw repairError
    return { ...linkedProfile, user_id: userId }
  }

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

  // Profiles are linked by verified email only. A phone number typed into a profile proves nothing.
  if (!user.email || !user.email_verified) throw new Error('Verify your email before linking your customer account and order history.')
  const email = user.email.toLowerCase()
  const fullName = typeof user.name === 'string' && user.name.trim() ? user.name.trim() : email.split('@')[0]

  if (existingProfile) {
    await attachProfile(database, existingProfile, user.uid, email, fullName)
  } else {
    const userId = await getOrCreateSupabaseAuthUser(database, email, fullName)
    // The auth trigger may already have made the row; "ignoreDuplicates" covers both cases.
    const { error: insertError } = await database.from('customer_profiles').upsert(
      { email, full_name: fullName, phone: '', address: '', city: '', state: '', postal_code: '', user_id: userId },
      { onConflict: 'email', ignoreDuplicates: true },
    )
    if (insertError) throw insertError
    const { data: created, error: createdError } = await database
      .from('customer_profiles')
      .select('id,user_id,firebase_uid')
      .eq('email', email)
      .maybeSingle()
    if (createdError || !created) throw createdError ?? new Error('Customer profile could not be created.')
    await attachProfile(database, created, user.uid, email, fullName)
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

async function getFirebaseUser(request: Request) {
  const authorization = request.headers.get('authorization')
  if (!authorization?.startsWith('Bearer ')) {
    return { user: null, error: response({ error: 'Sign in to view your account.' }, 401) }
  }

  try {
    return { user: await verifyFirebaseIdToken(authorization.slice(7)), error: null }
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : ''
    const code = (cause as { code?: string } | null)?.code ?? ''
    log.warn('auth.verify_failed', message, { code })

    if (message.toLowerCase().includes('verify your email')) {
      return { user: null, error: response({ error: 'Verify your email before accessing your customer profile.' }, 403) }
    }
    // Only real token problems (expired, revoked, invalid) are a 401.
    if (code.startsWith('auth/') && code !== 'auth/internal-error') {
      return { user: null, error: response({ error: 'Your session expired. Sign in again.' }, 401) }
    }
    // Everything else is a server problem, not the customer's.
    return { user: null, error: response({ error: 'We could not load your account right now. Please try again shortly.' }, 500) }
  }
}

export const GET = api('account.read', { limit: 120, windowSeconds: 60 }, async (request) => {
  const { user, error: authError } = await getFirebaseUser(request)
  if (authError) return authError
  if (!user) return response({ error: 'Sign in to view your account.' }, 401)

  const query = new URL(request.url).searchParams
  const offset = Math.max(0, Math.floor(Number(query.get('offset')) || 0))
  const limit = Math.min(100, Math.max(1, Math.floor(Number(query.get('limit')) || 10)))

  try {
    const database = getSupabaseServiceClient()
    const profile = await getOrCreateProfile(database, user)
    const { data: orderRows, error: orderError } = await database
      .from('orders')
      .select('id,order_number,total,status,payment_status,payment_method,cod_whatsapp_status,tracking_number,courier_partner,cod_confirmed_at,created_at,order_items(product_id,product_name,unit_price,size,color,quantity,line_total)')
      .eq('customer_id', profile.id)
      .order('created_at', { ascending: false })
      .order('id')
      .range(offset, offset + limit) // one extra row tells whether older orders exist

    if (orderError) throw orderError
    const hasMoreOrders = (orderRows ?? []).length > limit
    const page = (orderRows ?? []).slice(0, limit)

    const orderIds = page.map((order: { id: string }) => order.id)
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

    // Photos for the order lines. A missing one only hides the thumbnail.
    type Line = { product_id: string | null; color: string }
    const productIds = [...new Set(page.flatMap((order: { order_items?: Line[] }) => (order.order_items ?? []).map((item) => item.product_id)).filter(Boolean))]
    const { data: productRows } = productIds.length
      ? await database.from('products').select('id,image,variant_images').in('id', productIds)
      : { data: [] }
    const photos = new Map((productRows ?? []).map((row: { id: string; image: string; variant_images: Record<string, unknown> | null }) => [row.id, row]))
    const photoFor = (item: Line) => {
      const row = photos.get(item.product_id ?? '')
      const variant = row?.variant_images?.[item.color]
      const first = Array.isArray(variant) ? variant[0] : undefined
      return optimizedImage(typeof first === 'string' ? first : row?.image ?? '') || null
    }

    const orders = page.map((order: { id: string; order_items?: Line[] }) => ({
      ...order,
      order_items: (order.order_items ?? []).map((item) => ({ ...item, image: photoFor(item) })),
      status_history: historyByOrder.get(order.id) ?? [],
    }))

    return response({ profile, orders, hasMoreOrders })
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : ''
    const lowerMessage = message.toLowerCase()
    if (lowerMessage.includes('verify your email')) {
      return response({ error: 'Verify your email before linking your saved profile and order history.' }, 403)
    }
    if (lowerMessage.includes('another account') || lowerMessage.includes('more than one customer profile') || lowerMessage.includes('safely link')) {
      return response({ error: 'We could not safely link this customer profile. Please contact support.' }, 409)
    }
    log.error('account.load_failed', cause)
    return response({ error: 'Could not load your account right now. Please try again shortly.' }, 503)
  }
})

export const PATCH = api('account.update', { limit: 30, windowSeconds: 60 }, async (request) => {
  const { user, error: authError } = await getFirebaseUser(request)
  if (authError) return authError
  if (!user) return response({ error: 'Sign in to update your account.' }, 401)

  try {
    const database = getSupabaseServiceClient()
    const profile = await getOrCreateProfile(database, user)

    if (request.headers.get('content-type')?.includes('multipart/form-data')) {
      const formData = await request.formData()
      const avatar = formData.get('avatar')
      if (!(avatar instanceof File)) return response({ error: 'Choose a profile photo to upload.' }, 400)
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(avatar.type) || avatar.size > 3 * 1024 * 1024) {
        return response({ error: 'Choose a JPG, PNG or WEBP image under 3 MB.' }, 400)
      }

      const path = `${user.uid}/avatar-${Date.now()}`
      const { error: uploadError } = await database.storage.from('avatars').upload(path, avatar, {
        upsert: true,
        contentType: avatar.type,
      })
      if (uploadError) throw uploadError

      const { data: publicUrl } = database.storage.from('avatars').getPublicUrl(path)
      const { data, error } = await database
        .from('customer_profiles')
        .update({ avatar_url: publicUrl.publicUrl, updated_at: new Date().toISOString() })
        .eq('id', profile.id)
        .eq('firebase_uid', user.uid)
        .select(profileColumns)
        .single()
      if (error) throw error
      return response({ profile: data })
    }

    const input = await request.json()
    const fields = ['full_name', 'phone', 'address', 'city', 'state', 'postal_code'] as const
    const limits: Record<(typeof fields)[number], number> = {
      full_name: 120,
      phone: 40,
      address: 481, // checkout stores two 240-character lines
      city: 100,
      state: 100,
      postal_code: 20,
    }
    const updates: Record<string, string> = {}
    for (const field of fields) {
      const value = input?.[field]
      if (typeof value !== 'string' || value.trim().length > limits[field]) {
        return response({ error: 'Check your profile details and try again.' }, 400)
      }
      updates[field] = value.trim()
    }
    if (!updates.full_name || !updates.phone) {
      return response({ error: 'Full name and mobile number are required.' }, 400)
    }

    const { data, error } = await database
      .from('customer_profiles')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', profile.id)
      .eq('firebase_uid', user.uid)
      .select(profileColumns)
      .single()
    if (error) throw error
    return response({ profile: data })
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : ''
    log.error('account.update_failed', cause)
    return response({ error: 'Could not save your profile right now. Please try again.' }, 500)
  }
})
