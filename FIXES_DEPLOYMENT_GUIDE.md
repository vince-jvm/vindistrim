# Fixes Deployment Guide - May 28, 2026

This guide documents the fixes applied to resolve console errors and missing functionality.

## Issues Fixed

### 1. ✅ Authentication Lock Issue (React Strict Mode)
**Problem**: `Lock "lock:sb-ngtqohakobqgyezyxxyh-auth-token" was not released within 5000ms`

**Root Cause**: React Strict Mode was causing auth effects to run twice, leading to lock contention in Supabase's gotrue-js library.

**Fix Applied**:
- Updated `src/lib/supabase.ts` with improved client configuration
- Updated `src/contexts/AuthContext.tsx` with AbortController support
- Added 50ms initialization delay to prevent lock contention
- Improved cleanup in useEffect to properly abort pending operations

**File Changes**:
- [src/lib/supabase.ts](src/lib/supabase.ts) - Enhanced client config
- [src/contexts/AuthContext.tsx](src/contexts/AuthContext.tsx) - Fixed auth initialization

### 2. ✅ Authentication Initialization Error
**Problem**: `Session refresh failed: Error: Not authenticated. Please sign in.`

**Root Cause**: The `ensureFreshSession()` was throwing errors for unauthenticated users instead of gracefully returning null.

**Fix Applied**:
- Modified `ensureFreshSession()` to accept `silent` parameter for unauthenticated users
- Better error handling for session refresh failures
- Changed from throwing errors to returning null for unauthenticated users

**File Changes**:
- [src/lib/supabase.ts](src/lib/supabase.ts) - Line 23 - `ensureFreshSession()` function

### 3. ✅ CORS Issues on Edge Functions
**Problem**: 
- `Failed to load resource: the server responded with a status of 404`
- `Access to fetch at 'https://ngtqohakobqgyezyxxyh.supabase.co/functions/v1/livekit-token' from origin 'https://vindistream.com' has been blocked by CORS policy`

**Root Cause**: 
- Edge Functions might not be deployed or CORS headers not properly configured
- Preflight (OPTIONS) requests were not returning proper CORS headers

**Fix Applied**:
- Added complete CORS headers to both livekit-token and get-livekit-token functions
- Added proper OPTIONS request handling with correct headers
- Added console logging for environment variable validation
- Improved error responses with proper CORS headers

**File Changes**:
- [supabase/functions/livekit-token/index.ts](supabase/functions/livekit-token/index.ts)
- [supabase/functions/get-livekit-token/index.ts](supabase/functions/get-livekit-token/index.ts)

### 4. ✅ Visitor Tracking Table Issue
**Problem**: `Visitor tracking disabled: site_visitor_events endpoint/table is not available.`

**Root Cause**: 
- The migration (0010_site_visitor_analytics.sql) might not have been applied to production
- RLS policy might be too restrictive or missing

**Fix Applied**:
- Improved visitor tracking error handling to distinguish between missing table and auth errors
- Added better logging to diagnose issues
- Made visitor tracking gracefully degrade instead of throwing errors

**File Changes**:
- [src/lib/site-visitor-tracking.ts](src/lib/site-visitor-tracking.ts)

## Deployment Checklist

### Step 1: Deploy Edge Functions
Run these commands in your terminal:

```bash
# Set LiveKit environment variables in Supabase
# First, go to your Supabase Project Dashboard > Settings > Edge Functions > Environment Variables
# Add these environment variables:
# - LIVEKIT_URL: Your LiveKit server URL
# - LIVEKIT_API_KEY: Your LiveKit API key
# - LIVEKIT_API_SECRET: Your LiveKit API secret

# Then deploy the functions:
supabase functions deploy livekit-token --no-verify-jwt
supabase functions deploy get-livekit-token --no-verify-jwt
```

### Step 2: Apply Database Migrations
Run the migration to create the visitor tracking table:

**Option A: Using Supabase CLI**
```bash
supabase migration up
```

**Option B: Using Supabase Dashboard**
1. Go to Supabase Dashboard > SQL Editor
2. Create a new query
3. Copy and paste the contents of `supabase/migrations/0010_site_visitor_analytics.sql`
4. Click "Run"

**Option C: Verify Migration was Applied**
Go to Supabase Dashboard > SQL Editor and run:
```sql
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name = 'site_visitor_events';
```

If no results, the table doesn't exist and you need to apply the migration.

### Step 3: Build and Deploy Frontend
```bash
# Build the project
npm run build

# The build artifacts will be in the dist/ folder
# Deploy to your hosting service (Netlify, Vercel, etc.)
```

### Step 4: Verify Fixes

After deployment, check the browser console for:
1. ✅ No "auth lock" warnings
2. ✅ No "Session refresh failed" errors
3. ✅ No CORS errors from livekit-token endpoints
4. ✅ Visitor tracking either working or gracefully disabled

If you still see errors, debug using:

**Check 1: Auth Status**
```javascript
// In browser console:
const { data: { session } } = await supabase.auth.getSession()
console.log('Session:', session)
```

**Check 2: LiveKit Function Status**
```javascript
// In browser console:
fetch('https://ngtqohakobqgyezyxxyh.supabase.co/functions/v1/livekit-token', {
  method: 'OPTIONS',
  headers: { 'apikey': 'your_supabase_anon_key' }
}).then(r => console.log('Status:', r.status, 'CORS:', r.headers.get('Access-Control-Allow-Origin')))
```

**Check 3: Visitor Tracking Table**
```javascript
// In browser console:
const { data, error } = await supabase.from('site_visitor_events').select('count()').single()
console.log('Table exists:', !error, error?.message)
```

## Environment Variables Required

Make sure these are set in your Supabase Edge Functions:

```
LIVEKIT_URL=<your-livekit-url>
LIVEKIT_API_KEY=<your-livekit-api-key>
LIVEKIT_API_SECRET=<your-livekit-api-secret>
```

## Troubleshooting

### Still seeing "Not authenticated" errors?
- This is expected for unauthenticated users
- The app now handles this gracefully instead of throwing errors
- Users will still be able to access the app without logging in

### Still seeing CORS errors?
- Functions might not be deployed. Run: `supabase functions deploy livekit-token --no-verify-jwt`
- Check that environment variables are set in Supabase Dashboard
- Verify the function endpoint is accessible

### Visitor tracking still disabled?
- Apply the migration from `supabase/migrations/0010_site_visitor_analytics.sql`
- Check that the table exists using the verification SQL above
- Ensure RLS is enabled on the table

## Next Steps

1. ✅ Merge these changes to your main branch
2. ✅ Deploy Edge Functions with environment variables
3. ✅ Apply database migrations
4. ✅ Deploy frontend
5. ✅ Test in production and verify console is clean

For additional support, check:
- [Supabase Documentation](https://supabase.com/docs)
- [LiveKit Documentation](https://docs.livekit.io)
- [React Strict Mode Documentation](https://react.dev/reference/react/StrictMode)
