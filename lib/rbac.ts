// Role-based access control. Customers have no row in admin_users; staff roles are
// granted only by inserting a row there from the Supabase SQL editor.
import { NextResponse } from 'next/server'
import { verifyFirebaseIdToken } from './firebase/admin.ts'
import { getSupabaseServiceClient } from './razorpay-server.ts'
import { log } from './logger.ts'

import { can, type Permission, type Role } from './rbac-roles.ts'

/** Returns an error response unless the signed-in user holds the permission. */
export async function requirePermission(request: Request, permission: Permission): Promise<Response | null> {
  const deny = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } })
  const authorization = request.headers.get('authorization')
  if (!authorization?.startsWith('Bearer ')) return deny('Sign in first.', 401)
  let uid: string
  try {
    const user = await verifyFirebaseIdToken(authorization.slice(7))
    if (!user.email_verified) return deny('Verify your email first.', 403)
    uid = user.uid
  } catch { return deny('Sign in again.', 401) }
  const database = getSupabaseServiceClient()
  const { data: profile, error: profileError } = await database.from('customer_profiles').select('user_id').eq('firebase_uid', uid).maybeSingle()
  const { data: staff, error: staffError } = profile?.user_id
    ? await database.from('admin_users').select('role').eq('user_id', profile.user_id).maybeSingle()
    : { data: null, error: null }
  if (profileError || staffError) { log.error('rbac.lookup_failed', profileError ?? staffError); return deny('Could not check your access.', 503) }
  return can((staff?.role as Role | undefined) ?? 'customer', permission) ? null : deny('You do not have access to this.', 403)
}
