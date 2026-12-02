import { createClient } from '@supabase/supabase-js';
import { supabase as mainSupabase } from '@/lib/supabase';

const supabaseUrl = (
  import.meta.env.VITE_VINDI_EDU_SUPABASE_URL ||
  import.meta.env.NEXT_PUBLIC_SUPABASE_URL ||
  import.meta.env.VITE_SUPABASE_URL
)?.trim();
const supabaseKey = (
  import.meta.env.VITE_VINDI_EDU_SUPABASE_ANON_KEY ||
  import.meta.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY
)?.trim();

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    'Missing Supabase config for vindi-edu. Set VITE_VINDI_EDU_SUPABASE_URL and VITE_VINDI_EDU_SUPABASE_ANON_KEY in .env.local.'
  );
}

// Embedded in the main app: reuse its client so there is one session, one token refresher, and no competing refresh calls.
export const supabase = mainSupabase;

// Account provisioning must not change the active admin session. This client
// keeps sign-up tokens in memory and has no auth event listener for the app.
export const supabaseProvisioning = createClient(supabaseUrl, supabaseKey, {
  auth: {
    storageKey: 'vindi-edu-provisioning',
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});

export default supabase;