// Stands in for Google's token check: only the literal token "good-token" is a user.
export async function verifyFirebaseIdToken(token) {
  if (token !== 'good-token') throw new Error('Invalid Firebase ID token.')
  return { uid: 'u1', email: 'a@b.co', email_verified: true }
}
