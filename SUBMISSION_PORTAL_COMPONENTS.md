# Assignment Submission & Grading Portal - Component Guide

## System Overview

The submission portal is a complete workflow for:
1. **Students** to submit assignments/tests/exams with files
2. **Teachers** to grade submissions and provide feedback
3. **Students** to view their grades with analytics
4. **Automatic Notifications** when submissions/grades occur

## Architecture

```
Student Dashboard (Student.tsx)
├── Submissions Tab → AssignmentSubmissionPortal
│   └── Loads assignments → Submit modal → File upload
├── Grades Tab → StudentGradesView
│   └── Displays grades → Filter → Detail modal
└── AI PROJECTS Tab → AIProjectAssistant
    └── Generate → Save → View history

Teacher Dashboard (Teacher.tsx) [To be created]
└── Grading Tab → TeacherGradingInterface
    └── Select assignment → Grade submissions → Auto-notify student
```

## Component Details

### 1. AssignmentSubmissionPortal.tsx

**Purpose:** Student interface to submit assignments, tests, and exams

**Location:** `src/components/vindi-edu/src/components/AssignmentSubmissionPortal.tsx`

**Key Features:**
- Lists all assignments from enrolled classes
- Shows submission status: "Not submitted", "Submitted", "Submitted Late", "Graded"
- Due date countdown with urgency indicators
- Submit modal with text input + file upload (max 50MB)
- Displays current grade if already graded
- Late submission auto-detection

**Key Code:**
```typescript
// Load assignments
const loadAssignments = async () => {
  const { data } = await supabase
    .from('assignments')
    .select(`
      id, title, description, assignment_type, total_marks,
      class_id (name), due_date, instructions
    `)
    .order('due_date', { ascending: true });
}

// Submit assignment
const handleSubmit = async () => {
  // 1. Upload file to Supabase Storage if present
  // 2. Create submissions table entry
  // 3. Check if submission is late
  // 4. Trigger notification to teacher
}
```

**Props:** None (uses useAuth context for student ID)

**Styling:** Tailwind CSS with:
- Red status for due soon/overdue
- Amber for due soon
- Green for submitted
- Blue for graded

### 2. TeacherGradingInterface.tsx

**Purpose:** Teacher interface to grade student submissions and assign marks

**Location:** `src/components/vindi-edu/src/components/TeacherGradingInterface.tsx`

**Key Features:**
- Assignment selector (only teacher's assignments)
- List of all submissions for selected assignment
- Student name, submission status, submission time
- Preview modal showing student answer and uploaded file
- Grading modal with:
  - Marks input (validated 0 to total_marks)
  - Feedback textarea
  - Auto-calculated percentage
  - Submit button
- Status indicators: "Pending Grading" vs "Already Graded"

**Key Code:**
```typescript
// Load assignments taught by this teacher
const loadAssignments = async () => {
  const { data } = await supabase
    .from('assignments')
    .select('*')
    .eq('teacher_id', user.id);
}

// Load submissions for assignment
const loadSubmissions = async (assignmentId) => {
  const { data } = await supabase
    .from('submissions')
    .select(`
      *, 
      users:student_id (email),
      grades (marks_obtained, status)
    `)
    .eq('assignment_id', assignmentId);
}

// Submit grade
const handleGradeSubmit = async () => {
  // 1. Calculate percentage
  // 2. Insert into grades table
  // 3. Update submission status to 'graded'
  // 4. Trigger notification to student
}
```

**Props:** None (uses useAuth context for teacher ID)

**Styling:** Tailwind CSS with:
- Dropdown for assignment selection
- Card list for submissions
- Modal dialogs for preview and grading
- Submit button with validation

### 3. StudentGradesView.tsx

**Purpose:** Student dashboard to view all grades with statistics and filtering

**Location:** `src/components/vindi-edu/src/components/StudentGradesView.tsx`

**Key Features:**
- Statistics cards showing:
  - Average score
  - Highest score
  - Lowest score
  - Total graded items
- Filter by type: All, Assignments, Tests, Exams
- Grade cards for each graded item displaying:
  - Title and assignment type
  - Marks obtained and percentage
  - Letter grade (A+, A, B, C, D, F)
  - Teacher name
  - Date graded
  - Teacher feedback preview
- Detail modal showing full grade information

**Key Code:**
```typescript
// Load all grades for student
const loadGrades = async () => {
  const { data } = await supabase
    .from('grades')
    .select(`
      *, 
      assignments (title, assignment_type),
      users:teacher_id (email)
    `)
    .eq('student_id', user.id)
    .eq('status', 'graded');
}

// Calculate statistics
const calculateStats = () => {
  const percentages = grades.map(g => g.percentage);
  return {
    average: percentages.reduce((a,b) => a+b) / percentages.length,
    highest: Math.max(...percentages),
    lowest: Math.min(...percentages)
  };
}

// Color-code based on percentage
const getGradeColor = (percentage) => {
  if (percentage >= 80) return emerald; // A
  if (percentage >= 70) return blue;    // B
  if (percentage >= 60) return amber;   // C
  return rose;                           // D/F
}
```

**Props:** None (uses useAuth context for student ID)

**Styling:** Tailwind CSS with:
- Gradient header cards for stats
- Color-coded grade cards based on percentage
- Progress bar visualization
- Modal dialog for detailed view

### 4. AIProjectAssistant.tsx (Pre-existing)

**Purpose:** AI-powered assignment and project generation helper

**Status:** Already implemented and fully functional

**Features:**
- Tab 1: Generate Project (AI generates content with follow-ups)
- Tab 2: My History (View and delete saved projects)
- Tab 3: My Classes (View enrolled classes)

---

## Database Schema

### assignments Table
```sql
CREATE TABLE assignments (
  id UUID PRIMARY KEY,
  class_id UUID,
  teacher_id UUID REFERENCES auth.users,
  title VARCHAR(255),
  description TEXT,
  assignment_type VARCHAR(50), -- 'assignment', 'test', 'exam'
  subject VARCHAR(100),
  due_date TIMESTAMP,
  total_marks INT DEFAULT 100,
  instructions TEXT,
  file_url VARCHAR(500),
  created_at TIMESTAMP,
  updated_at TIMESTAMP
);
```

### submissions Table
```sql
CREATE TABLE submissions (
  id UUID PRIMARY KEY,
  assignment_id UUID REFERENCES assignments,
  student_id UUID REFERENCES auth.users,
  submission_text TEXT,
  file_url VARCHAR(500),
  file_name VARCHAR(255),
  submission_time TIMESTAMP,
  status VARCHAR(50), -- 'submitted', 'graded', 'late'
  is_late BOOLEAN,
  created_at TIMESTAMP,
  updated_at TIMESTAMP
);
```

### grades Table
```sql
CREATE TABLE grades (
  id UUID PRIMARY KEY,
  submission_id UUID REFERENCES submissions,
  assignment_id UUID REFERENCES assignments,
  student_id UUID REFERENCES auth.users,
  teacher_id UUID REFERENCES auth.users,
  marks_obtained NUMERIC,
  total_marks NUMERIC,
  percentage NUMERIC,
  feedback TEXT,
  graded_at TIMESTAMP,
  status VARCHAR(50), -- 'pending', 'graded', 'reviewed'
  created_at TIMESTAMP,
  updated_at TIMESTAMP
);
```

### notifications Table
```sql
CREATE TABLE notifications (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES auth.users,
  sender_id UUID REFERENCES auth.users,
  type VARCHAR(50), -- 'submission', 'graded', 'feedback'
  title VARCHAR(255),
  message TEXT,
  related_submission_id UUID REFERENCES submissions,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP
);
```

---

## RLS Policies

### Assignments
- Teachers can create/update/delete their own assignments
- Students can view assignments in their enrolled classes

### Submissions
- Students can create submissions only for their own ID
- Students can view only their own submissions
- Teachers can view submissions for their assignments
- Students can only update submissions with status 'submitted' (before grading)

### Grades
- Teachers can create and update grades
- Students can only view their own grades

### Notifications
- Users can only view their own notifications
- Users can only update their own notifications
- System can create notifications (triggers)

---

## Automatic Triggers

### notify_teacher_on_submission()
- **Trigger:** AFTER INSERT on submissions
- **Action:** Inserts notification into notifications table
- **Content:** "New Assignment Submission - A student has submitted [title]"
- **Recipient:** Teacher of the assignment

### notify_student_on_grading()
- **Trigger:** AFTER INSERT on grades
- **Action:** Inserts notification into notifications table
- **Content:** "Assignment Graded - Your assignment has been graded: [marks]/[total]"
- **Recipient:** Student who submitted

---

## Usage Examples

### Student Submitting an Assignment

```typescript
// Component automatically:
1. Loads all assignments user is eligible for
2. Displays with submission status
3. On click "Submit":
   - Opens modal
   - User enters text/uploads file
   - Component validates file size
   - Uploads to Supabase Storage
   - Creates submissions table entry
   - Teacher receives notification
```

### Teacher Grading

```typescript
// Component automatically:
1. Shows teacher's assignments in dropdown
2. On selection:
   - Loads all submissions
   - Shows student names and submission time
3. On click "Grade":
   - Opens submission preview
   - Shows student answer + file
4. On click "Add Grade":
   - Opens grading modal
   - Validates marks (0 to total)
   - Calculates percentage
   - Teacher adds feedback
   - Submits → Student notification sent
```

### Student Viewing Grades

```typescript
// Component automatically:
1. Loads all graded submissions
2. Calculates stats (avg, highest, lowest)
3. Shows grade cards with:
   - Marks and percentage
   - Letter grade (color-coded)
   - Teacher feedback preview
4. Allows filtering by assignment type
5. Clicking card shows full details
```

---

## Integration Points

### In Student.tsx Dashboard
```typescript
import AssignmentSubmissionPortal from '../AssignmentSubmissionPortal';
import StudentGradesView from '../StudentGradesView';

// In render:
{tab === 'submissions' && <AssignmentSubmissionPortal />}
{tab === 'grades' && <StudentGradesView />}
```

### In Teacher.tsx Dashboard (To be created)
```typescript
import TeacherGradingInterface from '../TeacherGradingInterface';

// In render:
{tab === 'grading' && <TeacherGradingInterface />}
```

---

## File Upload Configuration

**Storage Bucket:** `assignments`

**File Path Structure:**
```
assignments/
  ├── submissions/
  │   ├── {assignment_id}/
  │   │   ├── {student_id}/
  │   │   │   └── {filename}
  │   │   └── {student_id}/
  │   │       └── {filename}
```

**Limits:**
- Maximum file size: 50MB per submission
- Supported: Any file type
- Deletion: When submission deleted, file auto-deleted via ON DELETE CASCADE

---

## Error Handling

### All Components Handle:
- Network errors during data loading
- File upload errors (size, format, network)
- Database transaction errors
- Authentication failures
- Missing data scenarios

### Error Display:
- Alert-style error messages at top of component
- User-friendly error text
- Retry buttons where applicable

---

## Performance Optimizations

### Indexes Created
- `idx_assignments_teacher_id` - For loading teacher's assignments
- `idx_submissions_student_id` - For loading student submissions
- `idx_submissions_status` - For filtering by status
- `idx_grades_student_id` - For loading student grades
- `idx_grades_teacher_id` - For loading teacher grades
- `idx_assignments_due_date` - For sorting by due date

### Query Patterns
- All components use joins to load related data efficiently
- Status filters use indexed columns
- Sorting optimized with indexes

---

## Deployment Checklist

- [x] Components created and coded
- [x] Components integrated into Student Dashboard
- [x] Database migration SQL created with proper schema
- [x] RLS policies implemented
- [x] Triggers for auto-notification created
- [ ] Execute migration in Supabase (manual step)
- [ ] Test student submission flow
- [ ] Test teacher grading flow
- [ ] Test notifications trigger
- [ ] Create Teacher Dashboard with grading interface
- [ ] Create assignment creation UI for teachers

---

## Troubleshooting

**Issue:** "Permission denied" when submitting
- Check: User is authenticated and student_id matches auth.uid()

**Issue:** Files not uploading
- Check: Supabase Storage bucket "assignments" exists
- Check: File size < 50MB
- Check: Browser storage permissions

**Issue:** Teacher not seeing submissions
- Check: Submissions exist for that assignment
- Check: Assignment belongs to this teacher

**Issue:** Grades not visible to students
- Check: RLS policy allows SELECT on grades for students
- Check: Grade status = 'graded'

---

## Future Enhancements

1. **Real-time Updates** - Add Supabase realtime subscriptions for live notifications
2. **Bulk Grading** - Grade multiple submissions at once
3. **Assignment Analytics** - Show class average, distribution of grades
4. **Extension Requests** - Students can request deadline extensions
5. **Grade Appeals** - Students can dispute grades with comments
6. **Assignment Templates** - Teachers save assignment templates for reuse
7. **Rubric-based Grading** - Detailed rubrics instead of single marks
8. **Peer Review** - Students review each other's work
9. **Plagiarism Detection** - Integrate with plagiarism checker API
10. **Mobile App** - React Native version of submission portal

---

**Last Updated:** Current session
**Status:** Ready for Supabase deployment
**Next Step:** Execute migration SQL following SUBMISSION_PORTAL_DEPLOYMENT_GUIDE.md
