# School Information & Logo Customization - Implementation Guide

## Summary of Changes

This guide documents all the fixes implemented to resolve the "School information not found" error and add school customization features.

### 🔧 Issues Fixed

1. **School Information Not Found Error**
   - Components were checking `profile?.school_name` but the field wasn't always populated
   - School lookup was failing because it was trying to find school by name instead of ID
   - The `school_id` field was added to profiles but wasn't being used in lookups

2. **Missing School Logo Support**
   - `logo_url` field already existed in schools table but wasn't being utilized
   - No UI to upload or change school logos
   - No display of school information with branding

## ✅ Fixes Implemented

### 1. **ClassCreationPanel.tsx** - Fixed School Lookup
**File:** `src/components/vindi-edu/src/components/ClassCreationPanel.tsx`

**Changes:**
- Now checks for both `profile?.school_id` and `profile?.school_name`
- Uses `school_id` directly when available (primary method)
- Falls back to school name lookup for backward compatibility
- Better error messages explaining the issue

**Before:**
```tsx
if (!profile?.school_name) {
  setError('School information not found');
  return;
}
const { data: schoolData } = await supabase
  .from('schools')
  .select('id')
  .eq('name', profile.school_name)  // Slow and unreliable
  .single();
```

**After:**
```tsx
if (!profile?.school_id && !profile?.school_name) {
  setError('School information not found. Please ensure your school is set up.');
  return;
}

let schoolId = profile.school_id;  // Use school_id first

// Fallback to school name lookup for backward compatibility
if (!schoolId && profile.school_name) {
  const { data: schoolData } = await supabase
    .from('schools')
    .select('id')
    .eq('name', profile.school_name)
    .single();
  schoolId = schoolData.id;
}
```

### 2. **InvitePanel.tsx** - Fixed School Lookup
**File:** `src/components/vindi-edu/src/components/InvitePanel.tsx`

**Changes:**
- Same improvements as ClassCreationPanel
- Ensures teachers, parents, and other invitees are linked to the correct school
- Improved error handling with clear messages

### 3. **AuthContext.tsx** - Profile Update After School Creation
**File:** `src/components/vindi-edu/src/contexts/AuthContext.tsx`

**Changes:**
- When admin creates a school, the `school_id` is now immediately written to their profile
- Profile reload happens automatically after school creation
- Ensures `profile.school_id` is always populated for admins

```tsx
// Create school record for admin users
if (meta.role === 'admin' && meta.school_name) {
  const { data: schoolData } = await supabase.from('schools').insert({
    name: meta.school_name,
    admin_id: data.user.id,
    created_at: new Date().toISOString(),
  }).select('id').single();
  
  // Update profile with school_id immediately
  if (schoolData) {
    await supabase.from('profiles').update({
      school_id: schoolData.id,
    }).eq('id', data.user.id);
  }
}
```

### 4. **SchoolSettingsPanel.tsx** - New Component ✨
**File:** `src/components/vindi-edu/src/components/SchoolSettingsPanel.tsx` (NEW)

**Features:**
- Admins can update school logo via URL or file upload
- Upload to Supabase Storage with automatic public URL generation
- Update school name, address, phone, and email
- Logo preview before saving
- Supports drag-and-drop file uploads (up to 5MB)
- Beautiful UI with error handling and success feedback

**Supported Image Types:**
- PNG, JPG, GIF, WebP (any image/* type)
- Maximum file size: 5MB
- Uploaded to: `school-assets/` bucket in Supabase Storage

**Usage:**
1. Click "School Settings" button in admin dashboard
2. Upload logo via file picker or paste URL
3. Update school information
4. Click "Save Changes"

### 5. **SchoolHeader.tsx** - New Component ✨
**File:** `src/components/vindi-edu/src/components/SchoolHeader.tsx` (NEW)

**Features:**
- Displays school name, logo, address, phone, and email
- Beautiful header banner with gradient background
- Responsive design (hidden on mobile for space)
- Falls back to icon if logo URL fails to load
- Shows school information prominently at top of admin dashboard

**Display:**
- School logo (with fallback icon)
- School name in large bold text
- Address, phone, email in smaller text
- "Powered by Vindi-Edu" badge

### 6. **SchoolAdmin.tsx Dashboard** - Integrated Components
**File:** `src/components/vindi-edu/src/components/dashboards/SchoolAdmin.tsx`

**Changes:**
- Added `SchoolHeader` component at the top
- Added `SchoolSettingsPanel` button in header
- Better organization with proper spacing
- All content now has consistent padding

### 7. **MessagingPanel.tsx** - Fixed School Reference
**File:** `src/components/vindi-edu/src/components/MessagingPanel.tsx`

**Changes:**
- Now uses `profile?.school_id` instead of `profile?.school_name`
- Fallback to school_name for backward compatibility

## 🗄️ Database Setup Requirements

The database migration (`0030_fix_announcements_and_notifications.sql`) includes:

1. **Add school_id to profiles table**
   ```sql
   ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS school_id UUID 
   REFERENCES public.schools(id) ON DELETE SET NULL;
   ```

2. **Trigger to auto-populate school_id when school is created**
   ```sql
   CREATE TRIGGER trigger_update_admin_profile_school
     AFTER INSERT ON public.schools
     FOR EACH ROW
     EXECUTE FUNCTION update_admin_profile_school_id();
   ```

3. **Indexes for performance**
   - `idx_profiles_school_id` on profiles(school_id)
   - Ensures fast lookups when filtering by school

## 🔐 Supabase Storage Setup

For logo uploads, you need to create a storage bucket:

### Step 1: Create Storage Bucket in Supabase
1. Go to Supabase Dashboard → Storage
2. Click "Create new bucket"
3. Name: `school-assets`
4. Make it **Public** (for automatic public URLs)
5. Click Create

### Step 2: Set Storage Policy (Optional for Security)
```sql
-- Allow authenticated users to upload their school's logo
CREATE POLICY "School admins can upload logos"
  ON storage.objects FOR INSERT
  WITH CHECK (
    auth.role() = 'authenticated' AND
    bucket_id = 'school-assets' AND
    (storage.foldername(name))[1] = (
      SELECT school_id::text FROM profiles WHERE id = auth.uid()
    )
  );

-- Allow public read access to logos
CREATE POLICY "Public read access to logos"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'school-assets');
```

## 📋 Testing Checklist

- [ ] Admin can create a school
- [ ] School name displays in header after creation
- [ ] Admin can upload school logo via file
- [ ] Admin can paste logo URL and it displays
- [ ] Logo updates when "Save Changes" is clicked
- [ ] Create class button works (no "School information not found")
- [ ] Invite teacher/parent works (no "School information not found")
- [ ] Create announcement works
- [ ] School header displays on admin dashboard
- [ ] School settings button appears next to other controls
- [ ] File upload error handling (>5MB file rejected)
- [ ] Invalid URL error handling

## 🚀 Migration Steps

1. **Run SQL Migration:**
   ```sql
   -- Execute the contents of 0030_fix_announcements_and_notifications.sql
   -- in your Supabase SQL Editor
   ```

2. **Create Storage Bucket:**
   - Follow the "Supabase Storage Setup" section above

3. **Deploy Updated Components:**
   - Replace the component files listed above
   - Rebuild/redeploy your application

4. **Clear Schema Cache (if needed):**
   - Go to Supabase Dashboard → Settings → Database
   - Find "Schema Cache" option and click "Clear Cache" if available

## 📝 Notes

- The `profile.school_id` field is now the primary method for all school lookups
- Backward compatibility maintained with `school_name` as fallback
- All profile creation after sign-up automatically sets `school_id` through triggers
- Enrollment triggers automatically populate `school_id` for students when they join classes
- Logo uploads are stored with timestamp and random suffix to prevent conflicts

## 🐛 Troubleshooting

**"School information not found" error still appears:**
1. Check that the migration was run successfully
2. Verify the `school_id` column exists in profiles table
3. Ensure the admin's profile has a `school_id` value (check database)
4. Try refreshing the page to reload profile data

**Logo not uploading:**
1. Verify `school-assets` bucket exists in Supabase Storage
2. Check that bucket is set to Public
3. Verify file is < 5MB
4. Check browser console for detailed error messages

**School settings button not appearing:**
1. Ensure you're logged in as admin
2. Ensure admin has a school created
3. Check that SchoolSettingsPanel is imported in SchoolAdmin.tsx

## 📞 Support

For additional issues or questions:
1. Check the Supabase logs for database errors
2. Check browser console for frontend errors
3. Verify all components are properly imported
4. Ensure all TypeScript types are correct
