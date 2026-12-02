# Submission Portal Deployment Guide

## Overview
This guide walks through deploying the complete assignment submission, grading, and feedback system for VindiStream.

## Completed Components

### 1. Frontend Components ✅
All components are created and integrated into the Student Dashboard:

- **AssignmentSubmissionPortal.tsx** - Student interface to submit assignments/tests/exams
- **TeacherGradingInterface.tsx** - Teacher interface to grade submissions and assign marks
- **StudentGradesView.tsx** - Student dashboard to view all grades with analytics
- **AIProjectAssistant.tsx** - AI-powered project generation (already integrated)

### 2. Student Dashboard Integration ✅
The following tabs have been added to the Student Dashboard:
- ✅ "Submissions" - Opens AssignmentSubmissionPortal
- ✅ "Grades" - Opens StudentGradesView
- ✅ "AI PROJECTS" - Opens AIProjectAssistant
- ✅ "My Classes" - View enrolled classes

## Database Deployment Steps

### Step 1: Execute Migration SQL

1. Go to [Supabase Dashboard](https://app.supabase.com)
2. Select your VindiStream project
3. Navigate to **SQL Editor**
4. Click **New Query**
5. Copy the entire content from: `supabase/migrations/20260710_add_submission_portal.sql`
6. Paste into the SQL editor
7. Click **Run** (or press Ctrl+Enter)

**Tables Created:**
- `assignments` - Stores assignment/test/exam metadata
- `submissions` - Stores student submissions with files
- `grades` - Stores grades with marks and feedback
- `notifications` - Stores submission/grading notifications

**What the Migration Does:**
- Creates all 4 tables with proper relationships
- Sets up indexes for performance on frequently queried columns
- Enables Row Level Security (RLS) on all tables
- Creates RLS policies to restrict data access by user role
- Creates PostgreSQL triggers to auto-notify teachers on submission and students on grading

### Step 2: Verify Migration Success

After running the SQL, verify the following:

1. **Tables Created:**
   - Go to **Database** → **Tables**
   - You should see: `assignments`, `submissions`, `grades`, `notifications`

2. **Indexes Created:**
   - Go to each table and check the **Indexes** tab
   - Should have indexes on: class_id, teacher_id, student_id, status, due_date

3. **RLS Enabled:**
   - For each table, check **Row Level Security** is enabled (ON)
   - Verify policies exist in the **Policies** tab

4. **Triggers Created:**
   - Go to **Database** → **Functions**
   - Verify functions exist: `notify_teacher_on_submission()`, `notify_student_on_grading()`
   - Verify triggers exist in **Triggers** tab

### Step 3: Test Database Access

Run this test query in SQL Editor to verify RLS is working:

```sql
-- Should return nothing (RLS blocks non-students)
SELECT * FROM assignments LIMIT 1;

-- Insert a test assignment (replace with real teacher_id)
INSERT INTO assignments (class_id, teacher_id, title, assignment_type, due_date, total_marks)
VALUES (
  '550e8400-e29b-41d4-a716-446655440000'::uuid,
  '550e8400-e29b-41d4-a716-446655440001'::uuid,
  'Test Assignment',
  'assignment',
  NOW() + INTERVAL '7 days',
  100
);
```

## Feature Usage Guide

### For Students

#### Submitting Assignments
1. Go to Student Dashboard
2. Click **Submissions** tab
3. Find the assignment in the list
4. Click **Submit** button
5. In the modal:
   - Enter submission text (optional)
   - Upload file (optional, max 50MB)
   - Click **Submit**
6. Status changes to "Submitted" or "Submitted Late" based on due date

#### Viewing Grades
1. Go to Student Dashboard
2. Click **Grades** tab
3. View all your grades with:
   - Average score, highest, lowest
   - Grade letter (A+, A, B, C, D, F)
   - Percentage and marks obtained
   - Teacher feedback
4. Click any grade card to see full details and teacher feedback

#### AI Project Assistance
1. Go to Student Dashboard
2. Click **AI PROJECTS** tab
3. Tab 1 - Generate Project:
   - Enter project title
   - Select type
   - Specify subject and requirements
   - AI generates content and follow-ups available
4. Tab 2 - My History:
   - View all saved AI-generated projects
   - Delete or copy previous projects
5. Tab 3 - My Classes:
   - View all enrolled classes with instructor info

### For Teachers

#### Creating Assignments (Future Enhancement)
Teachers need a UI to create assignments. This requires:
1. New component: `TeacherAssignmentCreator.tsx`
2. Add to Teacher Dashboard with form for:
   - Title, description, type (assignment/test/exam)
   - Due date, total marks, instructions
   - Optional file upload

#### Grading Submissions
1. Go to Teacher Dashboard
2. Click **Grading** tab (opens TeacherGradingInterface)
3. Select assignment from dropdown
4. View all submissions list
5. Click **Grade** button on submission
6. In modal:
   - Enter marks obtained
   - Enter feedback
   - Percentage auto-calculates
   - Click **Submit Grade**
7. Student automatically notified
8. Student can see grade in "Grades" tab

#### Viewing Submissions
- Click **Preview** in submissions list to see:
  - Student's submission text
  - Uploaded file details
  - Submission timestamp
  - Late submission indicator

## File Upload Configuration

### Storage Bucket Setup
The system uses Supabase Storage with bucket name: `assignments`

1. Go to **Storage** in Supabase Dashboard
2. Click **Create a new bucket** (if not exists)
3. Name: `assignments`
4. Uncheck "Make it private" (or leave as configured)
5. Click **Create**

### File Upload Limits
- Maximum file size: 50MB per submission
- Supported formats: Any file type
- File is stored with structure: `submissions/{assignment_id}/{student_id}/{filename}`

## Notifications System

### How Notifications Work

**Teacher Notifications:**
- Triggered when student submits assignment
- Creates entry in `notifications` table
- Teacher sees notification count in dashboard

**Student Notifications:**
- Triggered when teacher submits grade
- Student sees "Grade Available" notification
- Clicking notification shows the grade

### Notification Status
- `is_read: false` - Unread notification
- `is_read: true` - Read notification
- Type: `submission`, `graded`, `feedback`

## Real-Time Updates (Optional Enhancement)

To add real-time notifications, subscribe to changes:

```typescript
// Example in a component
useEffect(() => {
  const subscription = supabase
    .from('notifications')
    .on('*', payload => {
      // Handle new notification
      console.log('New notification:', payload.new);
    })
    .subscribe();

  return () => subscription.unsubscribe();
}, []);
```

## Database Schema Relationships

```
assignments
  ├── teacher_id (FK) → auth.users
  ├── class_id → classes
  └── id ← submissions.assignment_id
          ← grades.assignment_id

submissions
  ├── assignment_id (FK) → assignments
  ├── student_id (FK) → auth.users
  └── id ← grades.submission_id

grades
  ├── submission_id (FK) → submissions
  ├── assignment_id (FK) → assignments
  ├── student_id (FK) → auth.users
  └── teacher_id (FK) → auth.users

notifications
  ├── user_id (FK) → auth.users
  ├── sender_id (FK) → auth.users
  └── related_submission_id (FK) → submissions
```

## Testing the Complete Flow

### Test Scenario: Student Submits → Teacher Grades → Student Views Grade

1. **Setup:**
   - Create test assignment in `assignments` table
   - Verify student is enrolled in that class

2. **Student Submits:**
   - Student goes to Submissions tab
   - Submits assignment with text/file
   - Verify entry created in `submissions` table
   - Verify teacher gets notification

3. **Teacher Grades:**
   - Teacher goes to Grading interface
   - Selects assignment
   - Views student submission
   - Enters marks and feedback
   - Submits grade
   - Verify entry created in `grades` table
   - Verify student gets notification

4. **Student Checks Grade:**
   - Student goes to Grades tab
   - Sees new graded item
   - Clicks to view full feedback
   - Stats updated (average, highest, lowest)

## Troubleshooting

### Issue: Permission Denied on Submission
**Solution:** Verify user authentication is working and student_id matches auth.uid()

### Issue: Files Not Uploading
**Ensure:**
- Supabase Storage bucket "assignments" exists and is accessible
- User has permission to upload (check storage policies)
- File size < 50MB

### Issue: Grades Not Visible to Students
**Solution:** Verify RLS policy on grades table allows SELECT for student_id

### Issue: Notifications Not Creating
**Solution:** Verify triggers are created:
```sql
SELECT * FROM information_schema.triggers 
WHERE trigger_name LIKE 'trigger_notify%';
```

### Issue: Late Submissions Not Marking as Late
**Check:** `is_late` field is auto-calculated when `submission_time > assignment.due_date`

## Next Steps for Complete Implementation

1. ✅ **Submission Portal Components** - COMPLETE
2. ✅ **Grading Interface Component** - COMPLETE
3. ✅ **Student Grades View Component** - COMPLETE
4. ✅ **Database Schema** - COMPLETE (Ready to deploy)
5. ✅ **Dashboard Integration** - COMPLETE
6. ⏳ **Deploy Migrations** - Next step (follow Step 1 above)
7. ⏳ **Test End-to-End Flow** - After migration deployment
8. ⏳ **Teacher Dashboard Tab** - Create dedicated Teacher.tsx with grading interface
9. ⏳ **Assignment Creation UI** - Create TeacherAssignmentCreator component
10. ⏳ **Real-time Notifications** - Add WebSocket subscriptions (optional)

## Quick Deployment Checklist

- [ ] Copy migration SQL from `supabase/migrations/20260710_add_submission_portal.sql`
- [ ] Execute in Supabase SQL Editor
- [ ] Verify all 4 tables created
- [ ] Verify RLS policies enabled
- [ ] Verify triggers created
- [ ] Test student submission
- [ ] Test teacher grading
- [ ] Test student viewing grades
- [ ] Test notifications appear
- [ ] Verify late submissions detected correctly
- [ ] Test file uploads work with 50MB limit

## Support

For issues or questions:
1. Check the Troubleshooting section above
2. Verify RLS policies in Supabase Dashboard
3. Check browser console for errors
4. Verify Supabase connection in `.env.local`

---

**Status:** Ready for Supabase deployment
**Components:** All frontend components complete and integrated
**Database:** Migration SQL ready to execute
