# CRITICAL FIX: Permission Denied for Table Users

## Problem Summary

The error **"permission denied for table users"** occurs when RLS policies try to access the `auth.users` table directly. This is forbidden because:

1. The `auth.users` table is in the `auth` schema (Supabase internal)
2. Only the `service_role` key (server-side only) can access `auth.users`
3. Regular authenticated users cannot access this table from the frontend
4. Policies that reference `auth.users` fail with permission errors

## Root Cause

Previous migrations (0031, 0032) had RLS policies with subqueries like:

```sql
-- BROKEN - uses auth.users (requires service_role permission)
WHERE school_id = (SELECT school_id FROM auth.users WHERE id = auth.uid())
```

This is a critical security and functionality issue because:
- The logged-in user is `authenticated` role, not `service_role`
- They cannot query `auth.users` directly
- RLS policy evaluation fails and denies access

## Solution

Created two new migrations to completely eliminate `auth.users` access:

### Migration 0034: `fix_school_tv_channels_rls.sql`
- Removes old unsafe policies
- Creates new profile-based RLS policies
- Provides safe functions for profile management
- Cleans up any problematic triggers

### Migration 0035: `remove_auth_users_access.sql`
- **Comprehensive fix** for ALL tables using auth.users
- Tables fixed:
  - `school_tv_channels`
  - `school_fees`
  - `student_fee_payments`
  - `tv_channel_views`
- Disables and re-enables RLS (clean slate)
- Recreates all policies using ONLY `public.profiles`

## Key Change Pattern

```sql
-- BEFORE (broken):
WHERE school_id = (SELECT school_id FROM auth.users WHERE id = auth.uid())

-- AFTER (safe):
WHERE school_id IN (
  SELECT DISTINCT school_id FROM public.profiles 
  WHERE id = auth.uid() AND school_id IS NOT NULL
)
```

## How to Apply the Fix

### Step 1: Run Migrations in Supabase

1. Go to your Supabase Dashboard
2. Navigate to **SQL Editor**
3. Create a new query
4. Copy and paste the contents of:
   - `0034_fix_school_tv_channels_rls.sql`
   - `0035_remove_auth_users_access.sql`
5. Run them **in order** (0034 first, then 0035)

**Or use the migrations automatically:**
- If you have Supabase CLI configured, run: `supabase db push`

### Step 2: Clear Supabase Schema Cache

This is **CRITICAL**:

1. Go to Supabase Dashboard
2. Click **Settings** (bottom left)
3. Click **Database**
4. Scroll to **Schema Cache**
5. Click **Clear Cache**
6. Wait 10 seconds for the cache to rebuild

**Without clearing the cache, RLS changes won't take effect!**

### Step 3: Verify the Fix

In Supabase SQL Editor, run:

```sql
-- Check your admin profile has school_id set
SELECT id, email, role, school_id 
FROM public.profiles 
WHERE role = 'admin' 
LIMIT 1;
```

**Expected result**: All columns have values, especially `school_id` is NOT NULL

If `school_id` is NULL:
- Manual fix (temporary): 
  ```sql
  UPDATE public.profiles 
  SET school_id = (SELECT id FROM public.schools LIMIT 1) 
  WHERE role = 'admin' 
  LIMIT 1;
  ```
- Or log out completely and log back in (AuthContext will set it automatically)

### Step 4: Test in Your Application

1. **Clear browser cache**: Ctrl+Shift+Delete (or Cmd+Shift+Delete on Mac)
2. **Log out** of your application completely
3. **Close the browser tab** completely
4. **Open a new tab** and navigate back to your app
5. **Log in** with your admin account
6. **Navigate to SchoolAdmin dashboard**
7. **Try to:**
   - Create a new class
   - Assign a TV channel to a class
   - View the list of TV channels

All should work **without permission errors**.

## Troubleshooting

### If You Still See "Permission Denied" Errors

1. **Check browser console** (F12 → Console tab):
   - Look for specific error message
   - Note which table is causing the issue

2. **Verify RLS policies are applied:**
   ```sql
   -- Run in Supabase SQL Editor
   SELECT * FROM pg_policies 
   WHERE tablename IN ('school_tv_channels', 'school_fees', 'student_fee_payments', 'tv_channel_views')
   ORDER BY tablename;
   ```

3. **Check user's profile:**
   ```sql
   SELECT id, email, role, school_id, created_at 
   FROM public.profiles 
   WHERE email = 'your_email@example.com';
   ```

4. **Verify table grants:**
   ```sql
   SELECT * FROM information_schema.table_privileges 
   WHERE table_name = 'school_tv_channels';
   ```

### If Migrations Failed to Run

1. Check Supabase logs: **Settings** → **Logs**
2. Look for errors starting 5 minutes ago
3. Run each SQL file separately to identify which one failed
4. Common fixes:
   - Ensure table exists: `\d school_tv_channels` in SQL Editor
   - Check for conflicting policies: See the troubleshooting query above
   - Retry with cache cleared

### If Profile School ID is Still NULL After Login

1. Add debug logging to `AuthContext.tsx`:
   ```typescript
   console.log('Setting profile.school_id:', school?.id);
   console.log('Profile object:', profile);
   ```

2. Check if school is loading: `window.location.href` should include school parameter

3. Manually set it via SQL (temporary fix):
   ```sql
   UPDATE public.profiles 
   SET school_id = '<your_school_uuid>'
   WHERE id = auth.uid();
   ```

## What Changed in Frontend

No frontend changes are needed! The component code is already correct:

- `ClassManagementPanel.tsx` calls `supabase.from('school_tv_channels').select()` ✓
- `TeacherJoinManagementPanel.tsx` uses `public.profiles` for lookups ✓
- `SchoolAdmin.tsx` displays announcements correctly ✓

The backend RLS policies now allow these queries to work without permission errors.

## After Applying the Fix

- Admin can create/view/edit TV channels ✓
- Admin can assign channels to classes ✓
- Teachers can see their assigned channels ✓
- Students cannot see channels they shouldn't have access to ✓
- No more "permission denied for table users" errors ✓

## Long-Term Prevention

To prevent similar issues in the future:

1. **Never access `auth.users` in RLS policies** - Use `public.profiles` instead
2. **Use `IN (SELECT ...)` not `= (SELECT ...)` for subqueries** - Handles NULL safely
3. **Always add `AND school_id IS NOT NULL` checks** - Prevents NULL comparisons
4. **Test RLS by logging in as different roles** - Admin, teacher, student
5. **Clear schema cache** after every RLS policy change

## Files Modified

- `0034_fix_school_tv_channels_rls.sql` - Enhanced with comprehensive policy fixes
- `0035_remove_auth_users_access.sql` - New migration (comprehensive fix)

## Questions?

If you encounter issues:
1. Check browser console (F12)
2. Check Supabase logs for database errors
3. Run the troubleshooting SQL queries above
4. Verify schema cache was cleared
5. Try logging out and back in completely
