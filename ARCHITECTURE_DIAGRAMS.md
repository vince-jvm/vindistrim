# 🏗️ Architecture & Flow Diagrams

## School Information Flow

### Creation Flow
```
┌─────────────────────────────────────────────────────────────┐
│ Admin Sign-Up & School Creation                              │
└─────────────────────────────────────────────────────────────┘

1. Admin fills signup form:
   - Email: admin@school.com
   - Password: ****
   - Full Name: John Smith
   - Role: admin
   - School Name: Springfield Elementary

2. SignUp called with metadata:
   AuthContext.signUp(email, password, {
     full_name: "John Smith",
     role: "admin",
     school_name: "Springfield Elementary"
   })

3. Database Triggers Activate:
   
   a) Create Profile:
      INSERT INTO profiles (id, email, full_name, role, school_name)
      VALUES (user_id, ...)
   
   b) Create School:
      INSERT INTO schools (name, admin_id, ...)
      VALUES ("Springfield Elementary", user_id)
      RETURNS: school_id = "uuid-123"
   
   c) Trigger fires (AFTER INSERT ON schools):
      UPDATE profiles 
      SET school_id = "uuid-123"
      WHERE id = user_id
   
4. AuthContext Updates Profile:
   profile = {
     id: "user-id",
     email: "admin@school.com",
     full_name: "John Smith",
     role: "admin",
     school_name: "Springfield Elementary",
     school_id: "uuid-123"  ← SET HERE!
   }

5. Dashboard Loads:
   ✅ SchoolHeader shows school name
   ✅ SchoolSettingsPanel button appears
   ✅ Profile has school_id for all operations
```

### Logo Upload Flow
```
┌─────────────────────────────────────────────────────────────┐
│ School Logo Upload & Customization                            │
└─────────────────────────────────────────────────────────────┘

1. Admin clicks "School Settings":
   ↓ SchoolSettingsPanel opens

2. Admin uploads/pastes logo:
   
   FILE UPLOAD PATH:
   └─ Select file: logo.png (2MB)
      └─ Validate: ✅ PNG file, ✅ < 5MB
      └─ Generate filename: school-logos/uuid-123/1719076800-abc123.png
      └─ Upload to Supabase Storage (school-assets bucket)
      └─ Get public URL: https://bucket.supabase.co/.../logo.png
      └─ Update settings.logo_url
      └─ Show preview in modal
   
   OR
   
   URL PASTE PATH:
   └─ Paste URL: https://example.com/my-logo.png
      └─ Update settings.logo_url
      └─ Show preview in modal

3. Admin clicks "Save Changes":
   ↓ UPDATE schools:
      SET logo_url = "https://...",
          name = "...",
          address = "...",
          phone = "...",
          email = "..."
      WHERE id = "uuid-123"
   
   ↓ Reload school context
   
   ↓ loadSchoolForAdmin() updates:
      school = {
        id: "uuid-123",
        name: "Springfield Elementary",
        logo_url: "https://...",
        address: "...",
        phone: "...",
        email: "..."
      }

4. SchoolHeader Re-renders:
   ✅ Logo displays in header
   ✅ Shows school name
   ✅ Shows address, phone, email
```

### Class Creation Flow (FIXED)
```
┌─────────────────────────────────────────────────────────────┐
│ Create Class - BEFORE & AFTER FIX                            │
└─────────────────────────────────────────────────────────────┘

BEFORE (Broken):
  Admin clicks "Create Class"
     ↓
  Check: if (!profile?.school_name) → Error if empty! ❌
     ↓
  Lookup: SELECT id FROM schools WHERE name = profile.school_name
     ↓ (Slow, name not unique, can fail)
  Result: "School information not found" ❌

AFTER (Fixed):
  Admin clicks "Create Class"
     ↓
  Check: if (!profile?.school_id && !profile?.school_name)
     ↓ ✅ Both exist after creation
  Use: school_id = profile.school_id (Direct, indexed lookup!)
     ↓
  If missing, Fallback: SELECT id FROM schools WHERE name = ...
     ↓ (Only if school_id missing - rare)
  Result: Create class successfully ✅
     ↓
  INSERT INTO classes (
    school_id,  ← Direct reference!
    name,
    grade,
    teacher_id,
    max_students,
    subjects
  )
```

## Database Schema Updates

### Before
```sql
profiles:
  ├── id (PK)
  ├── email
  ├── full_name
  ├── role
  └── school_name  ← String, not indexed by school

schools:
  ├── id (PK)
  ├── name (UNIQUE)
  ├── admin_id (FK → profiles.id)
  └── logo_url
```

### After
```sql
profiles:
  ├── id (PK)
  ├── email
  ├── full_name
  ├── role
  ├── school_name  ← Kept for display
  ├── school_id (FK → schools.id)  ← NEW! PRIMARY FOR LOOKUPS
  └── [INDEX: school_id]  ← For fast queries

schools:
  ├── id (PK)
  ├── name (UNIQUE)
  ├── admin_id (FK → profiles.id)
  ├── logo_url  ← Now used!
  ├── address
  ├── phone
  ├── email
  └── [INDEX: admin_id]

TRIGGERS:
  ├── trigger_update_admin_profile_school
  │   └─ On INSERT schools → UPDATE profiles set school_id
  ├── trigger_update_student_school_id
  │   └─ On INSERT class_enrollments → UPDATE profiles set school_id
  └── trigger_notify_parents_attendance
      └─ On INSERT/UPDATE attendance → INSERT notifications
```

## Component Architecture

### Before
```
AppLayout
  ├─ SchoolAdmin
  │   ├─ SchoolCreationPanel
  │   ├─ ClassCreationPanel ❌ Broken (uses school_name)
  │   ├─ InvitePanel ❌ Broken (uses school_name)
  │   └─ AnnouncementPanel
  └─ Other dashboards
```

### After
```
AppLayout
  ├─ SchoolAdmin
  │   ├─ SchoolHeader ✅ NEW (displays logo & info)
  │   ├─ SchoolSettingsPanel ✅ NEW (upload logo)
  │   ├─ SchoolCreationPanel
  │   ├─ ClassCreationPanel ✅ FIXED (uses school_id)
  │   ├─ InvitePanel ✅ FIXED (uses school_id)
  │   ├─ AnnouncementPanel
  │   └─ Stats & other panels
  └─ Other dashboards
```

## Data Flow - School Lookup Methods

### Method 1: Primary (school_id)
```
Component needs school info
  ↓
Get profile.school_id
  ↓
Use directly in WHERE clause:
  SELECT * FROM schools WHERE id = profile.school_id
  ↓
Result: ⚡ FAST (indexed query)
```

### Method 2: Fallback (school_name)
```
If profile.school_id is NULL
  ↓
Get profile.school_name
  ↓
Use in WHERE clause:
  SELECT id FROM schools WHERE name = profile.school_name
  ↓
Result: 🐢 SLOW (full table scan)
        Used only if school_id missing (shouldn't happen)
```

## Storage Architecture

### Supabase Storage Structure
```
storage/school-assets/ (PUBLIC BUCKET)
  ├─ school-logos/
  │   ├─ uuid-school-1/
  │   │   ├─ 1719076800-abc123.png
  │   │   ├─ 1719076900-def456.jpg
  │   │   └─ ...
  │   ├─ uuid-school-2/
  │   │   ├─ 1719076850-ghi789.png
  │   │   └─ ...
  │   └─ ...
  └─ ...

File naming: {timestamp}-{random}.{ext}
Access: Public URL auto-generated by Supabase
CDN: All files cached globally for fast delivery
```

## API Calls Flow - Class Creation

```
User Action: Click "Create Class"
  ↓
ClassCreationPanel.handleCreateClass()
  ↓
1. Validate:
   if (!profile.school_id && !profile.school_name)
     → Show error & stop
  ↓
2. Get school_id:
   schoolId = profile.school_id
   OR if (!schoolId && profile.school_name):
     await supabase.from('schools')
       .select('id')
       .eq('name', profile.school_name)
       .single() → schoolId = result.id
  ↓
3. Prepare data:
   subjectsArray = subjects.split(',')
   ↓
4. Insert class:
   await supabase.from('classes').insert({
     school_id: schoolId,  ← Using school_id!
     name: className,
     grade: grade,
     teacher_id: profile.id,
     max_students: parseInt(maxStudents),
     subjects: subjectsArray
   })
  ↓
5. Get result:
   .select('id, name, grade')
   ↓
6. Show success:
   setSuccess(`Class "${className}" created successfully!`)
   ↓
7. Reload classes:
   if (onClassCreated) onClassCreated()
```

## Error Handling Flow

```
Any Operation Fails
  ↓
Catch error
  ↓
Determine error type:
  ├─ Network error → "Connection failed. Please try again."
  ├─ Missing school_id → "School information not found..."
  ├─ Validation error → "Please fill in all fields"
  ├─ Permission error → "You don't have permission..."
  └─ Other error → Show error.message
  ↓
Display in error box
  ├─ Red background
  ├─ Alert icon
  └─ Clear, helpful message
  ↓
Log to console for debugging
```

## Performance Optimizations

```
Query Performance:
  Before: SELECT * FROM schools WHERE name = 'Name'
            └─ Full table scan: 📈 O(n)
  After:  SELECT * FROM schools WHERE id = 'uuid'
            └─ Index lookup: ⚡ O(1)

Profile Lookup:
  Before: Multiple queries, no school_id
  After:  Single profile load, school_id included

Triggers:
  Before: Manual school_id updates needed
  After:  Automatic via triggers
          └─ No application logic needed

Storage:
  Before: N/A
  After:  CDN-cached public URLs
          └─ Logo delivered from nearest edge
```

## Security Flow

```
Admin uploads logo
  ↓
Validate on client:
  ├─ File type check (only images)
  └─ File size check (< 5MB)
  ↓
Upload to Supabase:
  ├─ Authenticated (require login)
  ├─ Authorization check (your school only)
  └─ Virus scan (if enabled)
  ↓
Store in public bucket:
  ├─ Accessible via public URL
  ├─ No sensitive data exposed
  └─ Served from CDN for performance
  ↓
Display in header:
  ├─ HTTPS only
  ├─ CSP (Content Security Policy) enforced
  └─ Image sandbox
```

## Deployment Timeline

```
TIME: 0 min
  └─ Current state: Broken system ❌

TIME: 0-5 min
  └─ Run migration in Supabase SQL Editor
     Results: Database updated with school_id support ✅

TIME: 5-8 min
  └─ Create storage bucket in Supabase Storage
     Results: school-assets bucket ready ✅

TIME: 8-20 min
  └─ Deploy code to production
     Results: New components available ✅

TIME: 20-25 min
  └─ Test all features
     Results: Everything working! ✅

TIME: 25+ min
  └─ Monitor for issues
     Results: System stable, users can customize schools 🎉
```

## Summary

```
BEFORE: ❌
  - Broken lookups (school_name)
  - No school_id in profiles
  - No logo support
  - No school display
  - Slow queries
  - Errors when creating classes/inviting

AFTER: ✅
  - Fast lookups (school_id)
  - school_id auto-populated
  - Full logo support
  - Professional school header
  - Indexed queries
  - All features working
  - Beautiful customization UI
  - Better user experience
```
