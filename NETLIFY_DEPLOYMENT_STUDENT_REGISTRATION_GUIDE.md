# Netlify Deployment + Student Registration + Attendance + Online Classes Setup

## Part 1: Netlify Deployment & OpenAI Configuration

### Step 1: Create Netlify Functions Directory
Already done! The function is at: `netlify/functions/vindi-edu-generate.ts`

### Step 2: Configure Netlify Environment Variables
1. Go to your **Netlify Dashboard** → **Settings** → **Build & Deploy** → **Environment**
2. Add these variables:
   ```
   VITE_OPENAI_API_KEY=sk-proj-YOUR_OPENAI_KEY_HERE
   VITE_BACKEND_URL=/.netlify/functions (optional, auto-detected)
   ```

### Step 3: Update Build Settings
1. In Netlify → **Settings** → **Build & Deploy** → **Build settings**
2. Ensure build command: `npm run build`
3. Publish directory: `dist`

### Step 4: Deploy
```bash
# Option 1: Direct deployment via Netlify CLI
npm install -g netlify-cli
netlify deploy

# Option 2: Connect GitHub
# 1. Push to GitHub
# 2. Go to netlify.com
# 3. Click "New site from Git"
# 4. Connect GitHub and select repository
# 5. Netlify auto-deploys on push
```

### Step 5: Test OpenAI on Netlify
1. After deployment, navigate to `/` your deployed URL
2. Try generating content in SchoolAdmin
3. Check browser console (F12) - should show:
   ```
   📡 Attempting to reach backend at: /.netlify/functions/vindi-edu-generate (Netlify Functions)
   ✅ Generated 250 tokens...
   ```

---

## Part 2: Database Migrations for Student Registration

### Step 1: Run Migration 0036
This creates tables for:
- `class_enrollments` - Student enrollment management
- `class_attendance` - Attendance/register tracking
- `class_sessions` - Online class sessions
- `class_session_participants` - Who joined each session

**In Supabase Dashboard:**
1. Go to **SQL Editor**
2. Create new query
3. Copy contents of: `0036_student_enrollment_attendance_classes.sql`
4. **Run Query**
5. **Clear Schema Cache**: Settings → Database → Schema Cache → Clear Cache

### Step 2: Verify Migration Succeeded
Run this in SQL Editor to verify tables exist:
```sql
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('class_enrollments', 'class_attendance', 'class_sessions', 'class_session_participants');
```

Should return 4 rows (all tables created).

---

## Part 3: Add Student Registration UI

### Step 1: Create Register Panel Component
File: `src/components/vindi-edu/src/components/ClassRegisterPanel.tsx`

**Features:**
- ✅ Add students by email to class
- ✅ View enrolled students in class
- ✅ Mark attendance (Present/Absent/Late/Excused)
- ✅ Start online classes
- ✅ Remove students from class

```typescript
// Embedded in the component:
// 1. loadStudents() - fetches from class_enrollments
// 2. addStudent() - adds new student to class
// 3. markAttendance() - marks attendance for selected date
// 4. startOnlineClass() - creates class_sessions record
// 5. removeStudent() - marks enrollment as inactive
```

### Step 2: Integrate into SchoolAdmin or ClassCard
Add to each class card in `ClassManagementPanel.tsx`:

```tsx
<Button onClick={() => setShowRegisterModal(true)}>
  <Users className="w-4 h-4 mr-2" />
  Class Register
</Button>

{showRegisterModal && (
  <ClassRegisterPanel 
    classId={class.id}
    className={class.name}
  />
)}
```

### Step 3: Access in Teacher Dashboard
Teachers navigate to their class → Click "Class Register" button →Can add/manage students and mark attendance.

---

## Part 4: Online Class Integration with Chat

### Step 1: Create Class Session Component
File: `src/components/vindi-edu/src/components/ClassSessionChat.tsx`

**Features:**
- ✅ Join existing online class session
- ✅ Real-time chat messaging
- ✅ Video/audio support (optional - LiveKit integration)
- ✅ Screen sharing (optional)
- ✅ Recording (optional)

### Step 2: Create Session Routes
```typescript
// New route: /class/:classId/session/:sessionId
// Shows:
// 1. Participants list (who's online)
// 2. Chat messages
// 3. Teacher controls (mute all, end class, record)
// 4. Student chat and reactions
```

### Step 3: Implement Chat with Supabase Realtime
```typescript
// Listen for new messages in real-time
supabase
  .channel(`class-session:${sessionId}`)
  .on(
    'postgres_changes',
    {
      event: 'INSERT',
      schema: 'public',
      table: 'class_session_messages',
    },
    (payload) => {
      // Add new message to chat
    }
  )
  .subscribe();
```

### Step 4: Create Messages Table
```sql
CREATE TABLE public.class_session_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.class_sessions(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES auth.users(id),
  message TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE public.class_session_messages ENABLE ROW LEVEL SECURITY;

-- Anyone in the session can read/write messages
CREATE POLICY "session_messages_read" ON public.class_session_messages FOR SELECT
  USING (
    session_id IN (
      SELECT id FROM public.class_sessions 
      WHERE status = 'live' OR status = 'completed'
    )
  );

CREATE POLICY "session_messages_insert" ON public.class_session_messages FOR INSERT
  WITH CHECK (sender_id = auth.uid());
```

---

## Part 5: RLS Error Fix for Study Material Upload

### What Was Fixed
The error "new row violates row-level security policy" when uploading study material was caused by:

1. **Old policies** used `auth.users` table directly (requires service_role)
2. **New migration 0036** replaced with `public.profiles` (safe for authenticated users)
3. **school_id column** added to `class_material_files` for better RLS

### Verify the Fix
```sql
-- Run in Supabase SQL Editor
SELECT * FROM pg_policies 
WHERE tablename = 'class_material_files'
ORDER BY policyname;
```

Should show policies WITHOUT any `auth.users` references - all using `public.profiles`.

---

## Part 6: Complete Feature Workflow

### Teacher adds students to class:
```
1. Navigate to Class Details
2. Click "Class Register"
3. Click "Add Student"
4. Enter student email (must exist in system)
5. Student appears in register table
```

### Teacher marks attendance:
```
1. Class Register panel
2. Select date from calendar
3. For each student, click: ✅ (Present) | ❌ (Absent) | L (Late)
4. Records saved automatically to class_attendance table
```

### Teacher starts online class:
```
1. Class Register panel
2. Click "Start Online Class"
3. System creates class_sessions record
4. Teacher redirected to chat room
5. Students see "Join Class" button in their class view
6. Click join → real-time chat
```

### Student joins online class:
```
1. Navigate to their class
2. If class session is "live", see "Join Online Class" button
3. Click to enter chat room
4. Real-time messaging with teacher and classmates
5. Teacher can end session anytime
```

---

## Part 7: Environment Variables for Production

### `.env.production` (Netlify)
```
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your_anon_key
VITE_OPENAI_API_KEY=sk-proj-YOUR_KEY
```

### Local Development (`.env.local`)
```
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your_anon_key
VITE_OPENAI_API_KEY=sk-proj-YOUR_KEY
VITE_BACKEND_URL=http://localhost:5000
```

---

## Part 8: Troubleshooting

### "Permission denied for table users" on Upload
✅ **Fixed by migration 0036** - all RLS policies now use `public.profiles`

**If still seeing error:**
1. Run migration 0035 first (auth.users cleanup)
2. Run migration 0036 (student enrollment setup)
3. Clear schema cache
4. Log out and log back in

### "Student not found" when adding
✅ Student must be registered in system first
1. Go to Supabase → SQL Editor
2. Run: `SELECT * FROM public.profiles WHERE email = 'student@example.com'`
3. If no results, student account doesn't exist yet
4. Student must sign up first or admin creates account

### Online class chat not showing messages
✅ Check WebSocket connection:
1. Open DevTools (F12) → Network tab
2. Look for WebSocket connection to `your-project.supabase.co`
3. If no WebSocket, message not realtime
4. Page refresh should show messages

### Attendance not saving
✅ Check permissions in Supabase:
1. Verify teacher profile has role='teacher'
2. Verify class has teacher_id set to current user
3. Run migration 0036 to fix RLS policies
4. Clear schema cache

---

## Part 9: Testing Checklist

- [ ] Deploy to Netlify
- [ ] OpenAI calls work on Netlify (no CORS errors)
- [ ] Run all 3 migrations (0034, 0035, 0036) in order
- [ ] Clear schema cache after migrations
- [ ] Test: Teacher adds student to class
- [ ] Test: Student appears in class register
- [ ] Test: Teacher marks attendance
- [ ] Test: Teacher starts online class
- [ ] Test: Student joins online class
- [ ] Test: Chat messages appear in real-time
- [ ] Test: Attendance records saved to database

---

## Part 10: Next Steps

1. ✅ Deploy to Netlify with OpenAI function
2. ✅ Run database migrations
3. ⏳ Create ClassRegisterPanel component
4. ⏳ Create ClassSessionChat component  
5. ⏳ Add messages table and RLS policies
6. ⏳ Test full workflow
7. ⏳ Deploy to production

Need help with any specific step? Let me know!
