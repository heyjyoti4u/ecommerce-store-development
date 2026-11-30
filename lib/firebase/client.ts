'use client'
import { getApp, getApps, initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
const config={apiKey:process.env.NEXT_PUBLIC_FIREBASE_API_KEY,authDomain:process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,projectId:process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,appId:process.env.NEXT_PUBLIC_FIREBASE_APP_ID}
export function getFirebaseAuth(){if(!config.apiKey||!config.authDomain||!config.projectId||!config.appId)throw new Error('Firebase web configuration is missing. Add the NEXT_PUBLIC_FIREBASE_* variables.');return getAuth(getApps().length?getApp():initializeApp(config))}
let dataClient:SupabaseClient|null=null
export function getFirebaseSupabaseClient(){const url=process.env.NEXT_PUBLIC_ECOMMERCE_STORE_SUPABASE_URL||process.env.NEXT_PUBLIC_SUPABASE_URL;const key=process.env.NEXT_PUBLIC_ECOMMERCE_STORE_SUPABASE_ANON_KEY||process.env.NEXT_PUBLIC_ECOMMERCE_STORE_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;if(!url||!key)throw new Error('Supabase database configuration is missing.');dataClient??=createClient(url,key,{accessToken:async()=>{const user=getFirebaseAuth().currentUser;return user?user.getIdToken():null},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});return dataClient}
