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

async function getOrCreateSupabaseAuthUser(
  database: ReturnType<typeof getSupabaseServiceClient>,
  email: string,
  fullName: string,
) {
  const normalizedEmail = email.toLowerCase()
  const { data: usersPage, error: listError } = await database.auth.admin.listUsers({ page: 1, perPage: 1000 })
  if (listError) throw listError
  const existing = usersPage.users.find((candidate) => candidate.email?.toLowerCase() === normalizedEmail)
  if (existing) return existing.id

  const { data, error } = await database.auth.admin.createUser({
    email: normalizedEmail,
    password: `${crypto.randomUUID()}-${crypto.randomUUID()}!`,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  })
  if (error) {
    const { data: refreshed, error: refreshError } = await database.auth.admin.listUsers({ page: 1, perPage: 1000 })
    const concurrent = refreshed?.users.find((candidate) => candidate.email?.toLowerCase() === normalizedEmail)
    if (refreshError || !concurrent) throw error
    return concurrent.id
  }
  return data.user.id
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
    if (!user.email || !user.email_verified) throw new Error('Verify your email before linking your customer account.')
    const fullName = typeof user.name === 'string' && user.name.trim() ? user.name.trim() : user.email.split('@')[0]
    await attachProfile(database, existingProfile, user.uid, user.email, fullName)
  } else {
    if (!user.phone_number && (!user.email || !user.email_verified)) {
      throw new Error('Verify your email before linking your customer account and order history.')
    }

    if (!user.email || !user.email_verified) throw new Error('Verify your email before creating your customer account.')
    const email = user.email.toLowerCase()
    const fullName = typeof user.name === 'string' && user.name.trim() ? user.name.trim() : email.split('@')[0]
    const userId = await getOrCreateSupabaseAuthUser(database, email, fullName)
    const { data: createdProfile, error } = await database
      .from('customer_profiles')
      .update({ firebase_uid: user.uid, email, full_name: fullName, phone: user.phone_number ?? '' })
      .eq('user_id', userId)
      .select('id')
      .maybeSingle()

    if (error) throw error
    if (!createdProfile) {
      const { data: existingByEmail, error: profileError } = await database
        .from('customer_profiles')
        .select('id,user_id,firebase_uid')
        .eq('email', email)
        .maybeSingle()
      if (profileError || !existingByEmail) throw profileError ?? new Error('Customer profile could not be created.')
      await attachProfile(database, existingByEmail, user.uid, email, fullName)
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
    console.error('FIREBASE_VERIFY_FAILED', code, message)

    if (message.toLowerCase().includes('verify your email')) {
      return { user: null, error: response({ error: 'Verify your email before accessing your customer profile.' }, 403) }
    }
    // Sirf asli token problems (expired, revoked, invalid) ko 401 kaho
    if (code.startsWith('auth/') && code !== 'auth/internal-error') {
      return { user: null, error: response({ error: 'Your session expired. Sign in again.' }, 401) }
    }
    // Baaki sab server ki problem hai, user ki nahi
    return { user: null, error: response({ error: 'We could not load your account right now. Please try again shortly.' }, 500) }
  }
}

export async function GET(request: Request) {
  const { user, error: authError } = await getFirebaseUser(request)
  if (authError) return authError
  if (!user) return response({ error: 'Sign in to view your account.' }, 401)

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

export async function PATCH(request: Request) {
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
      address: 250,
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
    console.error('[account] Profile update failed:', message || 'Unknown error')
    return response({ error: 'Could not save your profile right now. Please try again.' }, 500)
  }
}
