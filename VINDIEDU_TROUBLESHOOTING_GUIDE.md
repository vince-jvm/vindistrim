# VindiEducation Development Troubleshooting Guide

## Common Issues & Solutions

## TypeScript Errors

### Error: "Cannot find module '@/types/vindiedu'"
**Cause:** TypeScript path alias not configured
**Solution:**
```json
// tsconfig.json
{
  "compilerOptions": {
    "paths": {
      "@/*": ["./src/*"]
    }
  }
}
```

### Error: "Property does not exist on type 'any'"
**Cause:** Missing type imports
**Solution:**
```typescript
// ✅ Correct
import type { StudentProfile, Attendance } from '@/types/vindiedu';

// ❌ Wrong
import { StudentProfile } from '@/types/vindiedu';
```

### Error: "useVindiEdu must be used inside VindiEduProvider"
**Cause:** Provider not wrapping component
**Solution:**
```typescript
// ✅ Correct - in Index.tsx
<VindiEduProvider>
  <AppLayout />
</VindiEduProvider>

// ❌ Wrong - provider missing
<AppLayout />
```

## Database Issues

### Error: "relation 'schools' does not exist"
**Cause:** Migration not deployed
**Solution:**
```bash
# Check migrations
supabase migration list

# Deploy migration
supabase db push

# Or manually:
# 1. Open Supabase SQL Editor
# 2. Copy contents of migration file
# 3. Execute query
```

### Error: "violates row-level security policy"
**Cause:** RLS policy blocking access
**Solution:**
```sql
-- Check RLS is enabled
SELECT schemaname, tablename, rowsecurity 
FROM pg_tables 
WHERE tablename = 'schools';

-- Verify policy exists
SELECT * FROM pg_policies 
WHERE tablename = 'schools';

-- If no policy, create one:
CREATE POLICY "schools_read_public" ON schools
  FOR SELECT USING (true);
```

### Error: "duplicate key value violates unique constraint"
**Cause:** Duplicate record already exists
**Solution:**
```typescript
// Check before inserting
const existing = await studentAPI.getStudentProfile(userId);
if (!existing) {
  await studentAPI.createStudentProfile(data);
}
```

### Error: "column does not exist"
**Cause:** Migration partially applied
**Solution:**
```bash
# Full reset (caution!)
supabase db reset

# Or check what's missing
\d schools  # PostgreSQL command
```

## API Service Issues

### Error: "TypeError: Cannot read property 'data' of undefined"
**Cause:** API response parsing
**Solution:**
```typescript
// ✅ Correct
const { data, error } = await supabase.from('schools').select();
if (error) throw error;
return data;

// ❌ Wrong
return await supabase.from('schools').select();
```

### Error: "401 Unauthorized"
**Cause:** Missing authentication
**Solution:**
```typescript
// ✅ Correct - behind ProtectedRoute
<ProtectedRoute>
  <MyComponent />
</ProtectedRoute>

// ❌ Wrong - not protected
<MyComponent />
```

### Error: "403 Forbidden"
**Cause:** RLS policy denying access
**Solution:**
```sql
-- Check user's role
SELECT * FROM public.profiles 
WHERE id = '<user-id>';

-- Add missing role
INSERT INTO public.profiles (id, role)
VALUES ('<user-id>', 'teacher');
```

## Component Issues

### Components Not Rendering
**Check:**
1. Is VindiEduProvider wrapping the component?
2. Are all imports present?
3. Are state variables initialized?
4. Check browser console for errors

**Solution:**
```typescript
// Add debugging
useEffect(() => {
  console.log('Component mounted', { schools, studentProfile });
}, [schools, studentProfile]);
```

### Infinite Re-renders
**Cause:** Missing useCallback or dependency array
**Solution:**
```typescript
// ✅ Correct
const handleAction = useCallback(async () => {
  // action
}, [dependencies]);

// ❌ Wrong - inline function
const handleAction = async () => {
  // re-created every render
};
```

### State Not Updating
**Cause:** Missing await or callback
**Solution:**
```typescript
// ✅ Correct
const { loadAttendance } = useVindiEdu();

useEffect(() => {
  loadAttendance(classId);
}, [classId, loadAttendance]);

// ❌ Wrong - function not called
const { loadAttendance } = useVindiEdu();
// Missing useEffect
```

## Context Issues

### useVindiEdu Returns Undefined
**Cause:** Context not initialized
**Solution:**
```typescript
// ✅ Correct
const context = useContext(VindiEduContext);
if (!context) {
  throw new Error('useVindiEdu must be used inside VindiEduProvider');
}

// Add in hook:
export function useVindiEdu() {
  const context = useContext(VindiEduContext);
  if (!context) {
    throw new Error('useVindiEdu must be used inside VindiEduProvider');
  }
  return context;
}
```

### Context Values Always Empty
**Cause:** Data not loaded
**Solution:**
```typescript
// ✅ Add loading check
const { schools, loadingSchools } = useVindiEdu();

if (loadingSchools) return <Skeleton />;
if (schools.length === 0) return <EmptyState />;

// ❌ Wrong - no check
schools.forEach(school => {...}); // crashes if empty
```

## Notification Issues

### Notifications Not Sending
**Check:**
1. Is notification service configured?
2. Is email service configured?
3. Are notification preferences enabled?

**Solution:**
```typescript
// Check notification preferences
const prefs = await notificationsAPI.getNotificationPreferences(userId);
console.log('Notification settings:', prefs);

// Update if disabled
if (!prefs.email_notifications) {
  await notificationsAPI.updateNotificationPreferences(userId, {
    email_notifications: true,
  });
}
```

### Notifications Appearing Twice
**Cause:** Subscriptions or duplicates
**Solution:**
```typescript
// Unsubscribe properly
useEffect(() => {
  const subscription = supabase
    .from('notifications')
    .on('*', payload => console.log(payload))
    .subscribe();

  return () => subscription.unsubscribe();
}, []);
```

## Messaging Issues

### Messages Not Appearing
**Check:**
1. Message thread created?
2. Both users linked?
3. RLS policy allows access?

**Solution:**
```typescript
// Create thread first
const thread = await messagingAPI.createMessageThread({
  participant_ids: [userId1, userId2],
});

// Then send message
await messagingAPI.sendMessage({
  thread_id: thread.id,
  content: 'Hello',
});
```

### Read Status Not Updating
**Cause:** Cache not invalidating
**Solution:**
```typescript
// ✅ Correct
await messagingAPI.markMessageAsRead(messageId);
// Refresh data
await loadMessages();

// ❌ Wrong - no refresh
await messagingAPI.markMessageAsRead(messageId);
// No refetch
```

## Attendance Issues

### Cannot Mark Attendance
**Check:**
1. Is class active?
2. Are students enrolled?
3. Is date valid?

**Solution:**
```typescript
// Verify prerequisites
const classExists = await classAPI.getClass(classId);
const students = await studentAPI.getStudentsByClass(classId);
const today = new Date().toISOString().split('T')[0];

if (classExists && students.length > 0) {
  await attendanceAPI.markAttendance({
    class_id: classId,
    attendance_date: today,
    students: students.map(s => ({
      student_id: s.id,
      status: 'present',
    })),
  });
}
```

### Attendance Report Empty
**Cause:** Wrong date range or no data
**Solution:**
```typescript
// Check data exists first
const attendance = await attendanceAPI.getStudentAttendance(
  studentId,
  classId
);
console.log('Raw attendance:', attendance);

// Verify date range
const startDate = '2026-01-01';
const endDate = '2026-06-17';
const filtered = attendance.filter(a => 
  a.attendance_date >= startDate && a.attendance_date <= endDate
);
```

## Results/Grades Issues

### Cannot Post Results
**Check:**
1. Assessment type exists?
2. Student enrolled in class?
3. Subject assigned?

**Solution:**
```typescript
// Verify prerequisites
const assessment = await gradesAPI.getAssessmentType(assessmentTypeId);
const student = await studentAPI.getStudentProfile(studentId);
const subject = await classAPI.getSubject(subjectId);

if (assessment && student && subject) {
  await gradesAPI.postResult({
    student_id: studentId,
    assessment_id: assessmentTypeId,
    score: 85,
    max_score: 100,
  });
}
```

### Report Card Not Generating
**Cause:** Not all results posted
**Solution:**
```typescript
// Check all subjects have results
const results = await gradesAPI.getStudentResults(studentId);
const subjects = await classAPI.getClassSubjects(classId);

const missingSubjects = subjects.filter(
  subject => !results.find(r => r.subject_id === subject.id)
);

if (missingSubjects.length === 0) {
  // All subjects have results
  await gradesAPI.createReportCard({
    student_id: studentId,
    class_id: classId,
    term_name: 'First Term',
  });
}
```

## Performance Issues

### Page Loading Slowly
**Solution:**
1. Check Network tab in DevTools
2. Enable pagination:
```typescript
// ✅ Paginate results
const limit = 20;
const offset = 0;
const results = data.slice(offset, offset + limit);

// ❌ Don't load all
const results = allData;
```

### Memory Leak Warning
**Solution:**
```typescript
// ✅ Clean up subscriptions
useEffect(() => {
  const subscription = supabase.from('table').on('*', cb).subscribe();
  return () => subscription.unsubscribe();
}, []);

// ✅ Abort requests
useEffect(() => {
  const controller = new AbortController();
  fetchData(controller.signal);
  return () => controller.abort();
}, []);
```

## Styling Issues

### Dark Mode Not Applied
**Cause:** Missing dark class
**Solution:**
```typescript
// ✅ Correct
<div className="dark">
  <Component />
</div>

// Or in Tailwind config
// Ensure darkMode is set to 'class'
```

### Icons Not Loading
**Cause:** Lucide React not imported
**Solution:**
```typescript
// ✅ Correct
import { Users, CheckCircle, Mail } from 'lucide-react';

// ✅ Use correctly
<Users className="w-5 h-5" />

// ❌ Wrong
import { User } from 'lucide-react'; // Icon name case-sensitive
<User /> // No size specified
```

## Deployment Issues

### Build Fails
**Solution:**
```bash
# Clean and rebuild
rm -rf node_modules package-lock.json
npm install
npm run build

# Check for errors
npm run lint
```

### Environment Variables Not Loading
**Solution:**
```
# .env file
VITE_SUPABASE_URL=your-url
VITE_SUPABASE_ANON_KEY=your-key

# Prefix with VITE_ for Vite
# Restart dev server after changing
npm run dev
```

### Routes Not Working After Deploy
**Cause:** Build output doesn't have routes
**Solution:**
```typescript
// Ensure routes are in AppLayout
const renderView = (view: string) => {
  switch (view) {
    case 'school-admin-dashboard':
      return <SchoolAdminDashboard />;
    // etc.
  }
};
```

## Debug Mode

### Enable Verbose Logging
```typescript
// In api.ts
const DEBUG = true;

export const schoolAPI = {
  async getAllSchools() {
    if (DEBUG) console.log('[API] Fetching schools...');
    const { data, error } = await supabase.from('schools').select();
    if (DEBUG) console.log('[API] Schools:', { data, error });
    if (error) throw error;
    return data;
  },
};
```

### Monitor Context Changes
```typescript
useEffect(() => {
  console.log('[Context] Schools updated:', schools);
}, [schools]);

useEffect(() => {
  console.log('[Context] Student profile updated:', studentProfile);
}, [studentProfile]);
```

### Check Browser Storage
```javascript
// In console
localStorage.getItem('auth.token');
sessionStorage.getItem('user');
```

## Getting Help

### Check These Resources:
1. **Integration Guide:** `VINDIEDU_INTEGRATION_GUIDE.md`
2. **Quick Reference:** `VINDIEDU_QUICK_REFERENCE.md`
3. **Component Source:** `src/components/vindiedu/`
4. **API Service:** `src/services/vindiedu/api.ts`
5. **Database Schema:** `supabase/migrations/0028_*`

### Use Browser DevTools:
1. Open DevTools (F12)
2. Check Console tab for errors
3. Check Network tab for API calls
4. Use React DevTools to inspect components
5. Use Redux DevTools to monitor state (if added)

### Testing in Isolation:
```typescript
// Test API function
const testAPI = async () => {
  try {
    const schools = await schoolAPI.getAllSchools();
    console.log('API works:', schools);
  } catch (error) {
    console.error('API failed:', error);
  }
};

testAPI();
```

---

**Last Updated:** 2026-06-17
**For Issues:** Check error messages in console, review code comments, consult documentation
