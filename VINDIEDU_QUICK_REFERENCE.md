# VindiEducation Quick Reference

## Quick Start

### 1. Access School Admin Dashboard
```typescript
// Navigate to: school-admin-dashboard
// Add to navigation/menu:
onClick={() => navigateTo('school-admin-dashboard')}

// Component file: src/components/vindiedu/SchoolAdminDashboard.tsx
// Features:
// - View school statistics
// - Manage administrators
// - Configure settings
// - Monitor system health
```

### 2. Access Parent Portal
```typescript
// Navigate to: parent-portal
// Component file: src/components/vindiedu/ParentPortal.tsx
// Features:
// - View child attendance
// - Check academic results
// - Read announcements
// - Message teachers
```

### 3. Access Teacher Dashboard
```typescript
// Navigate to: teacher-dashboard
// Component file: src/components/vindiedu/TeacherDashboard.tsx
// Features:
// - Post announcements
// - Mark attendance
// - Grade assignments
// - Message parents
```

### 4. Access Messaging System
```typescript
// Navigate to: messaging
// Component file: src/components/vindiedu/ParentTeacherMessaging.tsx
// Features:
// - Send/receive messages
// - View threads
// - Manage notifications
```

## Essential Imports

```typescript
// Context
import { useVindiEdu } from '@/contexts/VindiEduContext';

// Types
import type { 
  School, 
  StudentProfile, 
  ClassAnnouncement,
  StudentAssessmentResult,
  // ... more types
} from '@/types/vindiedu';

// API
import { 
  schoolAPI, 
  studentAPI,
  attendanceAPI,
  announcementAPI,
  gradesAPI,
  messagingAPI,
  notificationsAPI,
  bulkOperationsAPI,
} from '@/services/vindiedu/api';
```

## Common Tasks

### Get Student Profile
```typescript
const { studentProfile, loadStudentProfile } = useVindiEdu();

useEffect(() => {
  if (user) {
    loadStudentProfile(user.id);
  }
}, [user]);
```

### Mark Attendance
```typescript
const attendance = await attendanceAPI.markAttendance({
  class_id: classId,
  attendance_date: '2026-06-17',
  students: [
    { 
      student_id: 'uuid', 
      status: 'present', 
      remarks: 'Present' 
    },
  ],
});
```

### Post Results
```typescript
const result = await gradesAPI.postResult({
  assessment_id: assessmentId,
  class_id: classId,
  subject_id: subjectId,
  student_id: studentId,
  score: 85,
  max_score: 100,
  feedback: 'Good effort',
});
```

### Send Message
```typescript
await messagingAPI.sendMessage({
  recipient_id: teacherId,
  message_content: 'Hello, how is my child doing?',
  subject: 'Progress Update',
  message_type: 'inquiry',
});
```

### Send Notification
```typescript
await notificationsAPI.sendNotification({
  user_id: parentId,
  title: 'Attendance Alert',
  message: 'Your child has low attendance',
  notification_type: 'attendance',
  priority: 'high',
});
```

### Create Announcement
```typescript
await announcementAPI.createAnnouncement({
  class_id: classId,
  title: 'Holiday Notice',
  content: 'School will be closed on...',
  announcement_type: 'holiday',
  visibility: 'all',
});
```

## State Management

### Accessing Global State
```typescript
const {
  // Data
  schools,
  currentSchool,
  studentProfile,
  attendance,
  announcements,
  studentResults,
  messageThreads,
  notifications,
  
  // Loading states
  loadingSchools,
  loadingStudent,
  loadingAttendance,
  
  // Counts
  unreadMessageCount,
  unreadNotificationCount,
  
  // Actions
  loadSchools,
  loadAttendance,
  sendMessage,
  markNotificationAsRead,
} = useVindiEdu();
```

## Routes Configuration

```typescript
// In AppLayout.tsx renderView() switch statement:

case 'school-admin-dashboard':
  return (<ProtectedRoute requiredRole="admin"><SchoolAdminDashboard /></ProtectedRoute>);
  
case 'parent-portal':
  return (<ProtectedRoute><ParentPortal /></ProtectedRoute>);
  
case 'teacher-dashboard':
  return (<ProtectedRoute requiredRole="teacher"><TeacherDashboard /></ProtectedRoute>);
  
case 'messaging':
  return (<ProtectedRoute><ParentTeacherMessaging /></ProtectedRoute>);
```

## Enum Values

### Attendance Status
```typescript
'present' | 'absent' | 'late' | 'excused' | 'half_day'
```

### Announcement Type
```typescript
'general' | 'urgent' | 'holiday' | 'event' | 'assignment'
```

### Announcement Visibility
```typescript
'all' | 'teachers_only' | 'parents_only'
```

### Message Type
```typescript
'message' | 'concern' | 'feedback' | 'inquiry'
```

### Notification Type
```typescript
'attendance' | 'results' | 'announcement' | 'message' | 'system' | 'event'
```

### Priority
```typescript
'normal' | 'high' | 'urgent'
```

### Admin Role
```typescript
'admin' | 'super_admin' | 'principal'
```

### Relationship
```typescript
'mother' | 'father' | 'guardian' | 'other'
```

## Database Tables Reference

| Table | Purpose | Key Fields |
|-------|---------|-----------|
| `schools` | School info | name, email, status |
| `school_admins` | Admin accounts | school_id, user_id, role |
| `student_profiles` | Student info | user_id, school_id, roll_number |
| `student_parents` | Parent links | student_id, parent_user_id |
| `class_attendance` | Daily attendance | class_id, student_id, status |
| `class_announcements` | Class announcements | class_id, title, visibility |
| `student_assessment_results` | Grades | student_id, score, grade |
| `report_cards` | Term reports | student_id, term_name |
| `parent_teacher_messages` | Messages | sender_id, recipient_id, content |
| `user_notifications` | Notifications | user_id, title, type |
| `notification_preferences` | Preferences | user_id, email_notifications |

## SQL Query Examples

### Get Student Attendance
```sql
SELECT * FROM class_attendance 
WHERE student_id = 'uuid' 
AND attendance_date >= '2026-01-01'
ORDER BY attendance_date DESC;
```

### Get Class Grades
```sql
SELECT sar.*, st.name as subject_name
FROM student_assessment_results sar
JOIN class_subjects st ON sar.subject_id = st.id
WHERE sar.class_id = 'uuid'
ORDER BY sar.graded_at DESC;
```

### Get Unread Messages
```sql
SELECT * FROM parent_teacher_messages
WHERE recipient_id = 'uuid' AND is_read = false
ORDER BY created_at DESC;
```

### Get Pending Notifications
```sql
SELECT * FROM user_notifications
WHERE user_id = 'uuid' AND is_read = false
ORDER BY created_at DESC;
```

## Error Handling

```typescript
try {
  const result = await attendanceAPI.markAttendance(data);
  console.log('Success:', result);
} catch (error) {
  if (error.message.includes('UNIQUE constraint')) {
    console.error('Attendance already marked for this date');
  } else if (error.message.includes('permission denied')) {
    console.error('You do not have permission');
  } else {
    console.error('Error:', error.message);
  }
}
```

## Performance Tips

1. **Use pagination for large lists**
```typescript
const results = studentResults.slice(0, 10); // First 10
```

2. **Cache frequently accessed data**
```typescript
useEffect(() => {
  if (!studentProfile) {
    loadStudentProfile(user.id);
  }
}, []);
```

3. **Debounce search inputs**
```typescript
const [searchTerm, setSearchTerm] = useState('');
// Debounce before API call
```

4. **Lazy load notifications**
```typescript
const [notificationsLoaded, setNotificationsLoaded] = useState(false);
useEffect(() => {
  if (!notificationsLoaded) {
    loadNotifications();
    setNotificationsLoaded(true);
  }
}, []);
```

## Testing

### Unit Test Example
```typescript
import { renderHook, act } from '@testing-library/react';
import { useVindiEdu } from '@/contexts/VindiEduContext';
import { VindiEduProvider } from '@/contexts/VindiEduContext';

test('loads schools on mount', async () => {
  const { result } = renderHook(() => useVindiEdu(), {
    wrapper: VindiEduProvider,
  });
  
  await act(async () => {
    await result.current.loadSchools();
  });
  
  expect(result.current.schools.length).toBeGreaterThan(0);
});
```

## Common Patterns

### Loading & Error State
```typescript
const { data, loadingAttendance } = useVindiEdu();

if (loadingAttendance) return <Skeleton />;
if (!data) return <Error />;
return <Content data={data} />;
```

### Form Submission
```typescript
const [isLoading, setIsLoading] = useState(false);

const handleSubmit = async (e) => {
  e.preventDefault();
  setIsLoading(true);
  try {
    await attendanceAPI.markAttendance(formData);
    toast.success('Attendance marked');
  } catch (error) {
    toast.error(error.message);
  } finally {
    setIsLoading(false);
  }
};
```

### Real-time Updates
```typescript
useEffect(() => {
  const subscription = supabase
    .from('class_announcements')
    .on('*', payload => {
      setAnnouncements(prev => [payload.new, ...prev]);
    })
    .subscribe();
  
  return () => subscription.unsubscribe();
}, []);
```

## Deployment

1. Run migrations:
```bash
supabase migration up
```

2. Deploy code:
```bash
npm run build
npm run deploy
```

3. Verify in production:
   - Check school admin can login
   - Verify parent can see child's data
   - Test teacher can post announcements
   - Confirm notifications are sending

## Documentation Files

- `VINDIEDU_INTEGRATION_GUIDE.md` - Complete integration guide
- `src/types/vindiedu.ts` - Type definitions
- `src/services/vindiedu/api.ts` - API service implementation
- `src/contexts/VindiEduContext.tsx` - Context and state management
- `src/components/vindiedu/` - React components
- `supabase/migrations/0028_*` - Database schema

---

**Quick Links:**
- [Full Integration Guide](./VINDIEDU_INTEGRATION_GUIDE.md)
- [Type Definitions](./src/types/vindiedu.ts)
- [API Service](./src/services/vindiedu/api.ts)
- [Context Hook](./src/contexts/VindiEduContext.tsx)
