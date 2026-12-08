import { createClient } from '@supabase/supabase-js';
import { supabase } from './supabase';

const schoolSupabaseUrl = (
  import.meta.env.VITE_VINDI_EDU_SUPABASE_URL ||
  import.meta.env.NEXT_PUBLIC_SUPABASE_URL ||
  import.meta.env.VITE_SUPABASE_URL
)?.trim();

const schoolSupabaseKey = (
  import.meta.env.VITE_VINDI_EDU_SUPABASE_ANON_KEY ||
  import.meta.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY
)?.trim();

const mainUrl = (import.meta.env.VITE_SUPABASE_URL || import.meta.env.NEXT_PUBLIC_SUPABASE_URL)?.trim();
const mainKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)?.trim();

// Two clients on one project share a storage key and race to rotate the same refresh token, which signs users out.
export const schoolSupabase = (!schoolSupabaseUrl || !schoolSupabaseKey || (schoolSupabaseUrl === mainUrl && schoolSupabaseKey === mainKey))
  ? supabase
  : createClient(schoolSupabaseUrl, schoolSupabaseKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });

export default schoolSupabase;

