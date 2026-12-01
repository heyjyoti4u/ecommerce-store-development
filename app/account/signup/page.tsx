'use client'
import Link from 'next/link'
import {useState,type FormEvent} from 'react'
import StoreHeader from '@/components/store-header'
import {getFirebaseAuth,getFirebaseEmailErrorMessage} from '@/lib/firebase/client'

export default function SignupPage(){
 const [method,setMethod]=useState<'mobile'|'email'>('mobile')
 const [phone,setPhone]=useState('+91'),[otp,setOtp]=useState(''),[name,setName]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState('')
 const [confirmation,setConfirmation]=useState<any>(null),[verified,setVerified]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[verifier,setVerifier]=useState<any>(null)
 async function sendOtp(){
  setBusy(true);setError('');setMessage('')
  try{const auth=await getFirebaseAuth();const normalized=phone.replace(/[\s()-]/g,'');if(!/^\+91[6-9]\d{9}$/.test(normalized))throw new Error('Enter a valid Indian mobile number with +91.')
   const appVerifier=verifier??new window.firebase!.auth.RecaptchaVerifier('oro-signup-recaptcha',{size:'invisible'});if(!verifier)setVerifier(appVerifier)
   setConfirmation(await auth.signInWithPhoneNumber(normalized,appVerifier));setMessage('OTP sent. Please check your phone.')
  }catch(e){setError(e instanceof Error?e.message:'Could not send OTP.')}
  finally{setBusy(false)}
 }
 async function verifyOtp(){if(!confirmation)return;setBusy(true);setError('');try{await confirmation.confirm(otp);setVerified(true);setMessage('Mobile number verified. Your account is ready.')}catch(e){setError(e instanceof Error?e.message:'Invalid OTP.')}finally{setBusy(false)}}
 async function finishPhone(){setBusy(true);setError('');try{const auth=await getFirebaseAuth(),user=auth.currentUser;if(!user)throw new Error('Verify your mobile number first.');if(name.trim())await user.updateProfile({displayName:name.trim()});location.assign('/account')}catch(e){setError(e instanceof Error?e.message:'Could not save your details.')}finally{setBusy(false)}}
 async function emailSignup(e:FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setError('');setMessage('');try{const auth=await getFirebaseAuth(),credential=await auth.createUserWithEmailAndPassword(email.trim().toLowerCase(),password);if(name.trim())await credential.user.updateProfile({displayName:name.trim()});try{await credential.user.sendEmailVerification()}catch(cause){await auth.signOut();setError(getFirebaseEmailErrorMessage(cause,'verification'));return}await auth.signOut();setMessage('Firebase created a pending account and sent a verification link. Verify your email before signing in or accessing your profile and orders.');setPassword('')}catch(e){setError(e instanceof Error?e.message:'Could not create account.')}finally{setBusy(false)}}
 return <><StoreHeader/><main className="store-page account-page"><div className="account-auth"><span className="section-kicker">Your ORO account</span><h1>Create account</h1>
 <div className="account-auth-tabs"><button type="button" className={method==='mobile'?'active':''} onClick={()=>{setMethod('mobile');setError('');setMessage('')}}>Mobile</button><button type="button" className={method==='email'?'active':''} onClick={()=>{setMethod('email');setError('');setMessage('')}}>Email</button></div>
 {error&&<p className="account-alert account-error" role="alert">{error}</p>}{message&&<p className="account-alert" role="status">{message}</p>}
 {method==='email'?<form className="account-form" onSubmit={emailSignup}><label className="form-field">Full name<input value={name} onChange={e=>setName(e.target.value)} required autoComplete="name"/></label><label className="form-field">Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email"/></label><label className="form-field">Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={8} autoComplete="new-password"/></label><button className="button-dark full-width" disabled={busy}>{busy?'Creating…':'Create account'}</button></form>:<div className="account-form">
 {!verified?(!confirmation?<><label className="form-field">Mobile number<input type="tel" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+91 9876543210" autoComplete="tel"/></label><div id="oro-signup-recaptcha"/><button className="button-dark full-width" disabled={busy||!phone.trim()} onClick={()=>void sendOtp()}>{busy?'Sending OTP…':'Send OTP'}</button></>:<><label className="form-field">Enter OTP<input inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={e=>setOtp(e.target.value)} maxLength={6}/></label><button className="button-dark full-width" disabled={busy||otp.length<6} onClick={()=>void verifyOtp()}>{busy?'Verifying…':'Verify OTP'}</button></>):<><p>Your verified mobile account is created. Details are optional and can be added later.</p><label className="form-field">Full name (optional)<input value={name} onChange={e=>setName(e.target.value)} autoComplete="name"/></label><button className="button-dark full-width" disabled={busy} onClick={()=>void finishPhone()}>{busy?'Saving…':'Continue'}</button><button type="button" className="verification-back" onClick={()=>void finishPhone()}>Skip for now</button></>}
 </div>}
 <p className="detail-note auth-switch-note">Have an account? <Link className="auth-switch-link" href="/account/signin">Sign in</Link></p></div></main></>
}
