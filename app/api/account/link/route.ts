import { NextResponse } from 'next/server'
import { verifyFirebaseIdToken } from '@/lib/firebase/admin'
import { getSupabaseServiceClient } from '@/lib/razorpay-server'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  const header = request.headers.get('authorization')
  if (!header?.startsWith('Bearer ')) return NextResponse.json({error:'Sign in to continue.'},{status:401})
  let decoded: Awaited<ReturnType<typeof verifyFirebaseIdToken>>
  try { decoded = await verifyFirebaseIdToken(header.slice(7)) }
  catch { return NextResponse.json({error:'Your session expired. Sign in again.'},{status:401}) }
  if (!decoded.email || !decoded.email_verified) return NextResponse.json({error:'Verify your email before accessing your account.'},{status:403})

  const db = getSupabaseServiceClient()
  const { data: linked, error: linkedError } = await db.from('customer_profiles')
    .select('id,firebase_uid,user_id').eq('firebase_uid',decoded.uid).maybeSingle()
  if (linkedError) return NextResponse.json({error:'Could not load customer profile.'},{status:503})
  if (linked) return NextResponse.json({ok:true,profileId:linked.id})

  const email = decoded.email.toLowerCase()
  const { data: existing, error: lookupError } = await db.from('customer_profiles')
    .select('id,firebase_uid,user_id').eq('email',email).maybeSingle()
  if (lookupError) return NextResponse.json({error:'Could not look up existing customer profile.'},{status:503})
  if (existing?.firebase_uid && existing.firebase_uid !== decoded.uid) {
    return NextResponse.json({error:'This customer profile is linked to another Firebase account. Contact support.'},{status:409})
  }
  if (existing) {
    const { data, error } = await db.from('customer_profiles').update({
      firebase_uid:decoded.uid, user_id:existing.user_id ?? crypto.randomUUID()
    }).eq('id',existing.id).is('firebase_uid',null).select('id').maybeSingle()
    if (error || !data) return NextResponse.json({error:'Could not safely link your existing customer profile.'},{status:409})
    return NextResponse.json({ok:true,profileId:data.id,linkedExisting:true})
  }

  const { data, error } = await db.from('customer_profiles').insert({
    firebase_uid:decoded.uid, user_id:crypto.randomUUID(), email,
    full_name:typeof decoded.name==='string' ? decoded.name : email.split('@')[0],
    phone:'',address:'',city:'',state:'',postal_code:''
  }).select('id').single()
  if (error || !data) return NextResponse.json({error:'Could not create your customer profile.'},{status:503})
  return NextResponse.json({ok:true,profileId:data.id,created:true})
}
