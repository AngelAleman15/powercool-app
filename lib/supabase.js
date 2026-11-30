import { createClient } from '@supabase/supabase-js'
import { validateSupabaseConfig } from './supabaseConfig'

const config = validateSupabaseConfig(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
export const supabase = createClient(config.url, config.key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})
