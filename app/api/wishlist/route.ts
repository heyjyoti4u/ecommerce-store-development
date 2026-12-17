import { NextResponse } from 'next/server'
import { verifyFirebaseIdToken } from '@/lib/firebase/admin'
import { getSupabaseServiceClient } from '@/lib/razorpay-server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

async function getCustomer(request: Request) {
  const authorization = request.headers.get('authorization')
  if (!authorization?.startsWith('Bearer ')) return { error: json({ error: 'Sign in to use your wishlist.' }, 401) }
  try {
    const user = await verifyFirebaseIdToken(authorization.slice(7))
    if (!user.email || !user.email_verified) return { error: json({ error: 'Verify your email to use your wishlist.' }, 403) }
    const database = getSupabaseServiceClient()
    const { data: profile, error } = await database.from('customer_profiles')
      .select('user_id').eq('firebase_uid', user.uid).maybeSingle()
    if (error) throw error
    if (!profile?.user_id) return { error: json({ error: 'Your customer account is still being prepared. Please try again.' }, 409) }
    return { database, userId: profile.user_id }
  } catch (cause) {
    console.error('[wishlist] Authentication failed:', cause)
    return { error: json({ error: 'We could not verify your account. Please sign in again.' }, 401) }
  }
}

export async function GET(request: Request) {
  const customer = await getCustomer(request)
  if ('error' in customer) return customer.error
  const { data, error } = await customer.database.from('wishlist_items').select('product_id')
    .eq('user_id', customer.userId).order('created_at', { ascending: false })
  if (error) {
    console.error('[wishlist] Load failed:', error)
    return json({ error: 'Your wishlist could not be loaded. Please try again.' }, 500)
  }
  return json({ productIds: (data ?? []).map((row) => row.product_id) })
}

export async function POST(request: Request) {
  const customer = await getCustomer(request)
  if ('error' in customer) return customer.error
  try {
    const body = await request.json()
    const productId = typeof body?.productId === 'string' ? body.productId.trim() : ''
    if (!productId || productId.length > 160) return json({ error: 'Choose a valid product.' }, 400)
    const { data: product, error: productError } = await customer.database.from('products')
      .select('id').eq('id', productId).eq('active', true).maybeSingle()
    if (productError) throw productError
    if (!product) return json({ error: 'This product is no longer available.' }, 404)
    const { error } = await customer.database.from('wishlist_items')
      .upsert({ user_id: customer.userId, product_id: productId }, { onConflict: 'user_id,product_id', ignoreDuplicates: true })
    if (error) throw error
    return json({ saved: true })
  } catch (cause) {
    console.error('[wishlist] Save failed:', cause)
    return json({ error: 'We could not save this item. Please try again.' }, 500)
  }
}

export async function DELETE(request: Request) {
  const customer = await getCustomer(request)
  if ('error' in customer) return customer.error
  try {
    const body = await request.json()
    const productId = typeof body?.productId === 'string' ? body.productId.trim() : ''
    if (!productId || productId.length > 160) return json({ error: 'Choose a valid product.' }, 400)
    const { error } = await customer.database.from('wishlist_items')
      .delete().eq('user_id', customer.userId).eq('product_id', productId)
    if (error) throw error
    return json({ saved: false })
  } catch (cause) {
    console.error('[wishlist] Remove failed:', cause)
    return json({ error: 'We could not remove this item. Please try again.' }, 500)
  }
}
