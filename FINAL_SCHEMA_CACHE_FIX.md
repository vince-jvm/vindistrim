# Schema Cache Error - Complete Fix Guide

## Problem
The Supabase JavaScript SDK has cached the old schema. Even though columns exist in the database, the client SDK doesn't see them.

**Errors:**
- `Could not find the 'address' column of 'schools' in the schema cache`
- `Could not find the table 'public.profiles' in the schema cache`

## Root Cause
Supabase JS SDK automatically introspects the database schema and caches it. When you run migrations that add/remove tables/columns, the cache isn't automatically invalidated.

## Complete Fix (Step by Step)

### STEP 1: Deploy Migration 0034 (Clean Slate)
This migration completely drops and recreates all tables fresh.

**In Supabase SQL Editor:**
1. Copy entire content of `0034_clean_slate_vindiedu.sql`
2. Paste into SQL Editor
3. Click **Execute** and wait for success
4. Take a screenshot - you need to verify this ran successfully

### STEP 2: Verify Tables Exist in Supabase Dashboard

**In Supabase Dashboard:**
1. Go to **SQL Editor**
2. Run this verification query:
```sql
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('profiles', 'schools', 'school_admins', 'classes', 'student_profiles', 'student_parents')
ORDER BY table_name;
```

**Expected Result:** 6 rows
```
- classes
- profiles
- school_admins
- schools
- student_parents
- student_profiles
```

If you don't see all 6, run migration 0034 again.

### STEP 3: Verify Schools Table Has Address Column

**In SQL Editor:**
```sql
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'schools'
ORDER BY ordinal_position;
```

**Should include:**
- address (text)
- subscription_plan (character varying)
- max_students (integer)
- max_classes (integer)
- max_teachers (integer)
- invite_code (character varying)

### STEP 4: Clear ALL Client Caches

**In Terminal (where your dev server is running):**
```bash
# Stop the dev server
Ctrl+C

# Clear node_modules cache
rm -rf node_modules/.vite
# or on Windows:
# rmdir /s /q node_modules\.vite

# Clear npm cache
npm cache clean --force

# Delete lock file and node_modules
rm -rf node_modules package-lock.json
# or on Windows:
# rmdir /s /q node_modules
# del package-lock.json

# Reinstall
npm install

# Start dev server fresh
npm run dev
```

### STEP 5: Clear Browser Cache

**In Browser:**
1. Open DevTools (F12 or Ctrl+Shift+I)
2. Go to **Application** tab
3. **Clear Storage:**
   - Local Storage - Clear all
   - Session Storage - Clear all
   - Cookies - Clear all
4. Close DevTools
5. **Hard Refresh:** Ctrl+Shift+R (or Cmd+Shift+R on Mac)

### STEP 6: Test One Component at a Time

**Test School Admin Creation:**
1. Go to your app
2. Click VindiEducation
3. Select School Administrator
4. Click "Create a New School"
5. Fill in form:
   - School Name: "Test School"
   - Email: "test@school.edu"
   - Phone: "123-456-7890"
   - Address: "123 Main Street"
   - Plan: "Basic"
6. Click "Create School"
7. **Check result:** If it works, you should see success screen

**If it works, test other roles:**
- Teacher
- Parent
- Student

---

## If Still Getting Errors

### Troubleshooting Checklist

#### 1. Verify Migration Ran
```sql
-- Check if migration metadata exists
SELECT version, description, installed_on, success
FROM schema_migrations
WHERE version LIKE '0034%';
```

#### 2. Clear Supabase Client in Code
Edit your component and add cache clearing:

**In SchoolHeadSetup.tsx before insert:**
```typescript
// Force refresh Supabase schema cache
await supabase.from('schools').select('*').limit(0);

// Then do your insert
const { error } = await supabase.from('schools').insert({...});
```

#### 3. Check Network Tab
Open DevTools → Network tab before submitting form:
1. Submit form
2. Look for failed requests
3. Check the response for actual error message
4. Share the full error response

#### 4. Restart Supabase Project
**Nuclear Option (only if nothing else works):**
1. Go to Supabase Dashboard
2. Project Settings → Restart Database
3. Wait 2 minutes
4. Run migration 0034 again
5. Hard refresh browser
6. Test

#### 5. Check RLS Policies
```sql
-- Verify RLS is disabled for testing
SELECT schemaname, tablename, policyname
FROM pg_policies
WHERE tablename IN ('profiles', 'schools', 'school_admins');
-- Should return 0 rows (RLS disabled)
```

---

## Verification Workflow

After each step, verify:

| Step | Command | Expected |
|------|---------|----------|
| 1 | Run migration 0034 | ✅ Success message |
| 2 | Check tables exist | ✅ 6 tables |
| 3 | Check address column | ✅ address (text) found |
| 4 | Clear caches | ✅ Done |
| 5 | Hard refresh | ✅ New dev server output |
| 6 | Test school creation | ✅ No schema error |

---

## Final Test

Once all steps complete:

```typescript
// This should work without schema errors:
await supabase
  .from('schools')
  .insert({
    name: 'Test School',
    email: 'test@school.edu',
    phone: '123-456-7890',
    address: '123 Main St',  // Should not throw schema error
    status: 'active',
    subscription_plan: 'basic'
  });
```

---

## If Still Failing

1. **Screenshot the SQL error** from Supabase dashboard
2. **Screenshot the browser console error** (DevTools → Console)
3. **Run and screenshot these queries:**
   ```sql
   SELECT * FROM information_schema.tables WHERE table_name = 'schools';
   SELECT * FROM information_schema.columns WHERE table_name = 'schools';
   SELECT * FROM information_schema.tables WHERE table_name = 'profiles';
   ```

---

## Quick Reference

| Issue | Solution |
|-------|----------|
| Tables don't exist | Run migration 0034 |
| Column missing | Run migration 0034 |
| Cache errors | Clear caches (Steps 4-5) |
| Still errors after cache clear | Restart dev server: `npm run dev` |
| Hard to debug | Open Network tab in DevTools |
| Still stuck | Check browser console for actual error |

---

**Status:** Ready to deploy
**Next Action:** Run migration 0034 in Supabase SQL Editor
