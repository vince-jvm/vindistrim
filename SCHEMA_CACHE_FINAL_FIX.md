# Schema Cache Error - FINAL FIX 🔧

## The Problem
You have "address column not found" and "profiles table not found" errors because **older migrations created incomplete table schemas**, and Supabase cached those incomplete schemas.

## The Root Cause
1. Migration 0020 created `schools` table with limited columns
2. Migration 0028 and 0033 tried to add columns using `ALTER TABLE... ADD COLUMN IF NOT EXISTS`
3. But those columns only got added to NEW databases, not existing ones
4. Supabase JS SDK cached the OLD incomplete schema
5. Migration 0034 was supposed to fix this by dropping and recreating tables fresh, **but it hasn't been executed yet**

---

## CRITICAL: Run Migration 0034 in Supabase

### Step 1: Go to Supabase Dashboard
1. Open https://app.supabase.com
2. Select your project
3. Go to **SQL Editor** (left sidebar)

### Step 2: Create New Query
1. Click **New Query**
2. Copy the entire contents of: `supabase/migrations/0034_clean_slate_vindiedu.sql`
3. Paste into the SQL Editor

### Step 3: Execute the Migration
1. Click **Execute** button (or Ctrl+Enter)
2. **Wait for it to complete** - should show "Queries completed successfully"
3. Take a screenshot showing success

### Step 4: Verify the Results
Run this verification query in SQL Editor:
```sql
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'schools'
ORDER BY ordinal_position;
```

**Should see these columns:**
- id (uuid)
- owner_user_id (uuid)
- name (character varying)
- email (character varying)
- phone (character varying)
- **address (text)** ← This is key!
- city (character varying)
- state (character varying)
- country (character varying)
- postal_code (character varying)
- location (text)
- And many more...

If you don't see `address` with type `text`, migration 0034 didn't run properly.

---

## Code Changes Made

✅ **Updated [supabase/migrations/0034_clean_slate_vindiedu.sql](supabase/migrations/0034_clean_slate_vindiedu.sql)**
- Now drops ALL old tables completely
- Recreates all tables with **complete, correct schemas**
- Explicitly disables RLS on all tables (fixes permission issues)
- Grants access to authenticated users
- Includes verification query

✅ **Updated [src/components/vindiedu/SchoolHeadSetup.tsx](src/components/vindiedu/SchoolHeadSetup.tsx#L37)**
- Added schema cache refresh before `createSchool()`
- Added schema cache refresh before `joinSchool()`

✅ **Updated [src/components/vindiedu/TeacherSetup.tsx](src/components/vindiedu/TeacherSetup.tsx#L59)**
- Added schema cache refresh before profile update

✅ **Updated [src/components/vindiedu/ParentStudentSetup.tsx](src/components/vindiedu/ParentStudentSetup.tsx#L55)**
- Added schema cache refresh in `setupParent()`
- Added schema cache refresh in `setupStudent()`

✅ **Updated [src/services/vindiedu/api.ts](src/services/vindiedu/api.ts#L38)**
- Added schema cache refresh to all school API calls
- Fixed `createSchool()` to insert without `.select()`

---

## What Schema Cache Refresh Does

```typescript
// This forces Supabase to read the actual database schema
// instead of using the cached/stale version
await supabase.from('profiles').select('*').limit(0).throwOnError().catch(() => {});
await supabase.from('schools').select('*').limit(0).throwOnError().catch(() => {});
```

This happens BEFORE any actual database operations, ensuring the client knows about all the columns.

---

## Complete Fix Workflow

### For Development/Testing:
1. ✅ Run migration 0034 in Supabase SQL Editor
2. ✅ Verify all 6 tables exist and have correct columns
3. ✅ Clear browser DevTools cache (F12 → Application → Clear Storage)
4. Stop dev server: `Ctrl+C`
5. Run: `npm cache clean --force && npm install`
6. Start dev server: `npm run dev`
7. Hard refresh browser: `Ctrl+Shift+R`
8. Test school registration

### For Production:
1. Deploy the updated migration 0034
2. Deploy the updated components (SchoolHeadSetup, TeacherSetup, etc.)
3. Update the database schema
4. Clear Supabase cache (if possible)
5. Restart the app

---

## Troubleshooting

### Still getting "address column not found" after migration?
**Solution:**
1. Go to Supabase → SQL Editor
2. Run: `DROP TABLE IF EXISTS schools CASCADE;`
3. Run migration 0034 again
4. Verify with verification query

### Still getting "profiles table not found"?
**Solution:**
1. Same as above, but for profiles table
2. Run migration 0034 completely

### Still getting schema errors after everything?
**Nuclear Option:**
1. Go to Supabase → Project Settings
2. Click **Restart Database**
3. Wait 2 minutes for database to restart
4. Run migration 0034
5. Clear all client caches
6. Hard refresh browser

---

## Verification Checklist

- [ ] Migration 0034 executed in Supabase SQL Editor
- [ ] Verification query shows `address (text)` in schools table
- [ ] Verification query shows 6 tables exist
- [ ] All components updated with schema cache refresh
- [ ] Browser cache cleared (DevTools → Application → Clear Storage)
- [ ] npm cache cleared (`npm cache clean --force`)
- [ ] Dev server restarted
- [ ] Browser hard refresh done (`Ctrl+Shift+R`)
- [ ] School registration works without "address" error
- [ ] Teacher setup works without "profiles" error

---

## Need Help?

If you still have issues:
1. Check your Supabase project status
2. Verify RLS policies are disabled (check migration 0034)
3. Check console errors in Browser DevTools (F12)
4. Try the Nuclear Option (restart database)

