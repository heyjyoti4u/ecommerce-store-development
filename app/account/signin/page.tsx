'use client'
import Link from 'next/link'
import {useState,type FormEvent} from 'react'
import StoreHeader from '@/components/store-header'
import {getFirebaseAuth,getFirebaseEmailErrorMessage,sendFirebaseVerificationEmail} from '@/lib/firebase/client'

export default function SigninPage(){
 const [method,setMethod]=useState<'email'|'mobile'>('email'),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[phone,setPhone]=useState('+91'),[otp,setOtp]=useState('')
 const [confirmation,setConfirmation]=useState<any>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[verifier,setVerifier]=useState<any>(null)
 async function resetPassword(){
  const normalized=email.trim().toLowerCase()
  setError('');setMessage('')
  if(!normalized.includes('@') || !normalized.split('@')[1]?.includes('.')){setError('Enter a valid email address first.');return}
  setBusy(true)
  try{
   const auth=await getFirebaseAuth()
   await auth.sendPasswordResetEmail(normalized)
   setMessage('If an account exists for that email, Firebase has sent a password reset link.')
  }catch(cause){
   const code=(cause as {code?:string})?.code
   if(code==='auth/user-not-found')setMessage('If an account exists for that email, Firebase has sent a password reset link.')
   else setError(getFirebaseEmailErrorMessage(cause,'reset'))
  }finally{setBusy(false)}
 }
 async function emailSignin(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setError('');setMessage('')
  try{
   const auth=await getFirebaseAuth()
   const credential=await auth.signInWithEmailAndPassword(email.trim().toLowerCase(),password)
   if(!credential.user.emailVerified){
    let emailSendFailed=false
    try{await sendFirebaseVerificationEmail(credential.user)}
    catch{emailSendFailed=true}
    location.assign(emailSendFailed?'/account?verification=pending&emailSendFailed=1':'/account?verification=pending')
    return
   }
   const requestedNext=new URLSearchParams(location.search).get('next')
   const safeNext=requestedNext?.startsWith('/')&&!requestedNext.startsWith('//')?requestedNext:'/account'
   location.assign(safeNext)
  }catch(e){setError(e instanceof Error?e.message:'Could not sign in.')}
  finally{setBusy(false)}
 }
 async function sendOtp(){setBusy(true);setError('');try{const auth=await getFirebaseAuth(),normalized=phone.replace(/[\s()-]/g,'');if(!/^\+91[6-9]\d{9}$/.test(normalized))throw new Error('Enter a valid Indian mobile number with +91.');const appVerifier=verifier??new window.firebase!.auth.RecaptchaVerifier('oro-signin-recaptcha',{size:'invisible'});if(!verifier)setVerifier(appVerifier);setConfirmation(await auth.signInWithPhoneNumber(normalized,appVerifier));setMessage('OTP sent. Please check your phone.')}catch(e){setError(e instanceof Error?e.message:'Could not send OTP.')}finally{setBusy(false)}}
 async function verify(){if(!confirmation)return;setBusy(true);setError('');try{await confirmation.confirm(otp);location.assign('/account')}catch(e){setError(e instanceof Error?e.message:'Invalid OTP.')}finally{setBusy(false)}}
 return <><StoreHeader/><main className="store-page account-page"><div className="account-auth"><span className="section-kicker">Welcome back</span><h1>Sign in</h1><div className="account-auth-tabs"><button type="button" className={method==='email'?'active':''} onClick={()=>{setMethod('email');setError('')}}>Email</button><button type="button" className={method==='mobile'?'active':''} onClick={()=>{setMethod('mobile');setError('')}}>Mobile</button></div>
 {error&&<p className="account-alert account-error" role="alert">{error}</p>}{message&&<p className="account-alert" role="status">{message}</p>}
 {method==='email'?<form className="account-form" onSubmit={emailSignin}><label className="form-field">Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email"/></label><label className="form-field">Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required autoComplete="current-password"/></label><button className="button-dark full-width" disabled={busy}>{busy?'Signing in…':'Sign in'}</button><button type="button" className="verification-back" disabled={busy} onClick={()=>void resetPassword()}>Forgot password?</button></form>:<div className="account-form">{!confirmation?<><label className="form-field">Mobile number<input type="tel" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+91 9876543210" autoComplete="tel"/></label><div id="oro-signin-recaptcha"/><button className="button-dark full-width" disabled={busy||!phone.trim()} onClick={()=>void sendOtp()}>{busy?'Sending OTP…':'Send OTP'}</button></>:<><label className="form-field">Enter OTP<input inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={e=>setOtp(e.target.value)} maxLength={6}/></label><button className="button-dark full-width" disabled={busy||otp.length<6} onClick={()=>void verify()}>{busy?'Verifying…':'Verify and sign in'}</button></>}</div>}
 <p className="detail-note">New to ORO? <Link href="/account/signup">Create an account</Link></p></div></main></>
}
