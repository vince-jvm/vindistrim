# VindiEducation Role-Based Home & Setup Flow

## Overview

A role-based setup system for VindiEducation that uses the shared VindiStream account. Signed-in VindiStream users enter the Student portal automatically; they do not need a second login.

## Navigation Flow

```
User signs in to VindiStream
    ↓
Opens "VindiEducation" in the shared navigation
    ↓
Vindi-Edu creates or loads their profile as a student
    ↓
Student portal, with an option to set up a Teacher, Parent, or School Administrator portal
```

The student profile is provisioned for existing accounts when they first open Vindi-Edu and for new accounts by the Vindi-Edu auth-user trigger. A teacher selects a school and requests access; the school administrator must approve before the account becomes a teacher. A school administrator upgrade requires a school name and creates a school owned by that user. Role changes operate only on the signed-in user's own student profile and cannot grant access to an existing school's account.

Apply `src/components/vindi-edu/supabase/migrations/0051_shared_vindistream_education_accounts.sql` to the Supabase database before deploying this flow.

## Component Overview

### 1. VindiEduHome.tsx
**Location:** `src/components/vindiedu/VindiEduHome.tsx`

**Purpose:** Shows role selection interface with descriptions

**Features:**
- 4 role cards with descriptions and features
- Icon and gradient background for each role
- Info boxes explaining platform features
- Getting Started guide
- Current profile information display

**Routes Created:**
- `vindi-edu-home` - Main VindiEducation home page

**User Journey:**
1. User sees 4 role options
2. Clicks on desired role
3. Navigates to corresponding setup page

---

### 2. SchoolHeadSetup.tsx
**Location:** `src/components/vindiedu/SchoolHeadSetup.tsx`

**Purpose:** School Administrator account creation and school setup

**Features:**
- Welcome page with options to create or join school
- Create new school form:
  - School name (required)
  - School email (optional)
  - School phone
  - School address
  - Subscription plan selection (Basic, Pro, Enterprise)
- Join existing school form:
  - Invitation code input
- Auto-updates user role to `school-admin`
- Creates `school_admins` record

**Routes Created:**
- `school-head-setup` - School head setup wizard

**Data Saved:**
- `schools` table: New school record
- `school_admins` table: Admin record with role='admin'
- `profiles` table: Updates user role to 'school-admin'

**Success Flow:**
- Shows success message with spinner
- Redirects to `school-admin-dashboard` after 2 seconds

---

### 3. TeacherSetup.tsx
**Location:** `src/components/vindiedu/TeacherSetup.tsx`

**Purpose:** Teacher profile creation

**Features:**
- Welcome page
- Teacher information form:
  - Full name (required)
  - Phone number (optional)
  - Teaching subjects (multi-select from 14 common subjects)
  - Qualifications (textarea)
  - Bio (textarea)
- Updates user role to `teacher`

**Routes Created:**
- `teacher-setup` - Teacher setup wizard

**Data Saved:**
- `profiles` table: Updates user role and name/phone

**Success Flow:**
- Shows success message with spinner
- Redirects to `teacher-dashboard` after 2 seconds

**Available Subjects:**
- Mathematics
- English
- Science
- Physics
- Chemistry
- Biology
- History
- Geography
- Computer Science
- Art
- Music
- Physical Education
- Social Studies
- Language Arts

---

### 4. ParentStudentSetup.tsx
**Location:** `src/components/vindiedu/ParentStudentSetup.tsx`

**Purpose:** Parent/Guardian and Student profile creation

**Features - Parent Mode:**
- Welcome page
- Parent information form:
  - Full name (required)
  - Phone number (optional)
  - Occupation (optional)
  - Children's names (dynamic list - optional)
  - Add more children button
- Updates user role to `parent`

**Features - Student Mode:**
- Welcome page
- Student information form:
  - Full name (required)
  - Date of birth (optional)
  - Roll number / ID (optional)
  - Parent/Guardian email (optional)
- Updates user role to `student`
- Creates `student_profiles` record if roll number provided

**Routes Created:**
- `parent-setup` - Parent setup wizard
- `student-setup` - Student setup wizard

**Data Saved:**
- `profiles` table: Updates role, name
- `student_profiles` table (student only): Creates profile if roll number provided

**Success Flow:**
- Shows success message with spinner
- Redirects to `parent-portal` after 2 seconds

---

## Navbar Integration

**File Updated:** `src/components/mas/Navbar.tsx`

**Changes:**
- VindiEducation now navigates to `vindi-edu-home` instead of `parent-portal`
- Updated topNavItems array
- Updated handleTopNavClick to point to new route

**Result:**
- Authenticated users clicking VindiEducation → VindiEduHome role selector
- Unregistered users → Auth Modal (sign up prompt)

---

## AppLayout Integration

**File Updated:** `src/components/AppLayout.tsx`

**New Imports:**
```typescript
import VindiEduHome from '@/components/vindiedu/VindiEduHome';
import SchoolHeadSetup from '@/components/vindiedu/SchoolHeadSetup';
import TeacherSetup from '@/components/vindiedu/TeacherSetup';
import ParentStudentSetup from '@/components/vindiedu/ParentStudentSetup';
```

**New Routes in renderView():**
```typescript
case 'vindi-edu-home':
  return (<ProtectedRoute><VindiEduHome /></ProtectedRoute>);
case 'school-head-setup':
  return (<ProtectedRoute><SchoolHeadSetup /></ProtectedRoute>);
case 'teacher-setup':
  return (<ProtectedRoute><TeacherSetup /></ProtectedRoute>);
case 'parent-setup':
  return (<ProtectedRoute><ParentStudentSetup role="parent" /></ProtectedRoute>);
case 'student-setup':
  return (<ProtectedRoute><ParentStudentSetup role="student" /></ProtectedRoute>);
// Existing routes remain...
case 'school-admin-dashboard':
  return (<ProtectedRoute requiredRole="admin"><SchoolAdminDashboard /></ProtectedRoute>);
case 'parent-portal':
  return (<ProtectedRoute><ParentPortal /></ProtectedRoute>);
case 'teacher-dashboard':
  return (<ProtectedRoute requiredRole="teacher"><TeacherDashboard /></ProtectedRoute>);
case 'messaging':
  return (<ProtectedRoute><ParentTeacherMessaging /></ProtectedRoute>);
```

---

## Type System Updates Needed

### ViewType Union
Add to type definitions (likely in `src/contexts/AppContext.ts`):

```typescript
type ViewType = 
  | ... (existing types)
  | 'vindi-edu-home'
  | 'school-head-setup'
  | 'teacher-setup'
  | 'parent-setup'
  | 'student-setup';
```

### User Role Types
Update profile role enum to include:
- `school-admin`
- `teacher`
- `student`
- `parent`

---

## Database Schema Requirements

### Existing Tables Used:
- `profiles` - User profiles (role, name, phone updated)
- `schools` - School creation (new records inserted)
- `school_admins` - Admin assignment (new records inserted)
- `student_profiles` - Student data (optional new records)

### Required Columns:
```sql
-- In profiles table
- role VARCHAR (enum: 'school-admin', 'teacher', 'student', 'parent', 'admin', 'broadcaster', etc.)
- name VARCHAR
- phone VARCHAR

-- In schools table
- name VARCHAR
- email VARCHAR
- phone VARCHAR
- address VARCHAR
- status VARCHAR
- subscription_plan VARCHAR (enum: 'basic', 'pro', 'enterprise')
- max_students INT
- max_classes INT
- max_teachers INT
- created_by UUID

-- In school_admins table
- school_id UUID
- user_id UUID
- role VARCHAR (enum: 'admin', 'super_admin', 'principal')
- is_active BOOLEAN

-- In student_profiles table
- user_id UUID
- roll_number VARCHAR
- date_of_birth DATE
```

---

## User Experience Examples

### Example 1: School Administrator Flow
```
1. Admin logs in
2. Clicks "VindiEducation" in navbar
3. Sees VindiEduHome with 4 roles
4. Clicks "School Administrator" card
5. Chooses "Create a New School"
6. Fills in school details
7. Selects "Pro" plan
8. Clicks "Create School"
9. Success screen shows
10. Redirected to School Admin Dashboard
```

### Example 2: Teacher Flow
```
1. Teacher logs in
2. Clicks "VindiEducation" in navbar
3. Sees VindiEduHome with 4 roles
4. Clicks "Teacher" card
5. Fills in teacher information
6. Selects teaching subjects (Math, Science)
7. Adds qualifications
8. Clicks "Complete Setup"
9. Success screen shows
10. Redirected to Teacher Dashboard
```

### Example 3: Parent Flow
```
1. Parent logs in
2. Clicks "VindiEducation" in navbar
3. Sees VindiEduHome with 4 roles
4. Clicks "Parent/Guardian" card
5. Fills in parent name and phone
6. Adds children's names (optional)
7. Clicks "Complete Setup"
8. Success screen shows
9. Redirected to Parent Portal
```

---

## Error Handling

### Validation Checks:
- Required fields: name, email, etc.
- Unique constraints: School names, student rolls
- RLS policy checks
- Supabase connection errors

### Error Messages:
- Clear toast notifications
- Back button to retry
- No data loss on error

---

## Features Implemented

✅ VindiEducation home page with role selection
✅ School head setup with create/join options
✅ Teacher setup with subject selection
✅ Parent/Student setup with dynamic forms
✅ Role-based user profile updates
✅ Database record creation
✅ Success screens with redirects
✅ Error handling and toast notifications
✅ Responsive design for all screen sizes
✅ Accessibility support

---

## Future Enhancements

1. **Smart Role Detection:**
   - Detect if user has existing role
   - Skip setup if already configured
   - Show "Update Profile" instead of "Create"

2. **Email Verification:**
   - Send verification emails for school creation
   - Confirm email before proceeding

3. **School Invite Codes:**
   - Generate unique invite codes
   - Share codes with teachers/admins
   - Track invite code usage

4. **Data Import:**
   - Bulk import students from CSV
   - Import class lists
   - Import previous grades

5. **Onboarding Tours:**
   - Guide new users through features
   - Interactive walkthroughs
   - Video tutorials

6. **Profile Completion Status:**
   - Show progress toward complete profile
   - Suggest missing information
   - Rewards for completed profiles

---

## Testing Checklist

- [ ] VindiEducation appears in top navbar
- [ ] Unregistered users see auth modal
- [ ] Registered users see VindiEduHome
- [ ] All 4 roles display correctly
- [ ] School head can create school
- [ ] School head can join school
- [ ] Teacher can set up profile
- [ ] Parent can set up profile
- [ ] Student can set up profile
- [ ] User role updates correctly in database
- [ ] Redirects work after setup
- [ ] Error handling works
- [ ] Forms validate correctly
- [ ] Responsive design works
- [ ] No console errors

---

## Deployment Notes

**Files Modified:**
1. `src/components/mas/Navbar.tsx` - Updated navigation
2. `src/components/AppLayout.tsx` - Added new routes and imports

**Files Created:**
1. `src/components/vindiedu/VindiEduHome.tsx`
2. `src/components/vindiedu/SchoolHeadSetup.tsx`
3. `src/components/vindiedu/TeacherSetup.tsx`
4. `src/components/vindiedu/ParentStudentSetup.tsx`

**Database Migrations:**
- No new migrations needed
- Uses existing tables
- Ensure all required columns exist in `profiles`, `schools`, `school_admins`, `student_profiles`

**Environment Variables:**
- No new environment variables needed
- Uses existing Supabase configuration

**Breaking Changes:**
- None

**Build Check:**
```bash
npm run build
```

---

## Support & Troubleshooting

### Issue: Setup page shows blank
**Solution:** Check that all imports are correct in AppLayout

### Issue: User role not updating
**Solution:** Check RLS policies on profiles table

### Issue: School creation fails
**Solution:** Verify schools table has all required columns

### Issue: Redirect not working
**Solution:** Check setCurrentView is being called correctly

---

**Status:** ✅ Implementation Complete
**Version:** 1.0.0
**Last Updated:** 2026-06-17
