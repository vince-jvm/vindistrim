# QUICK START: Deploy & Activate All Features

**Time to completion: ~15 minutes**

---

## 🚀 STEP 1: Run Database Migrations (5 min)

Go to **Supabase Dashboard** → **SQL Editor** → Create new query

**Query 1:** Copy contents of `0034_fix_school_tv_channels_rls.sql` → Run
**Query 2:** Copy contents of `0035_remove_auth_users_access.sql` → Run  
**Query 3:** Copy contents of `0036_student_enrollment_attendance_classes.sql` → Run

Then: **Settings** → **Database** → **Schema Cache** → **Clear Cache**

✅ Wait for cache to rebuild (1-2 minutes)

---

## 🌐 STEP 2: Deploy to Netlify (5 min)

### Option A: Via GitHub (Recommended)
```bash
# In terminal:
git add .
git commit -m "Add student registration, attendance, online classes"
git push origin main
```

Then go to **app.netlify.com**:
1. Click **"New site from Git"**
2. Connect GitHub
3. Select your repository  
4. Netlify auto-deploys!

### Option B: Via CLI
```bash
npm install -g netlify-cli
netlify deploy
```

---

## 🔑 STEP 3: Set Environment Variables (2 min)

In **Netlify Dashboard** → **Settings** → **Build & deploy** → **Environment**

Add these variables:
```
VITE_OPENAI_API_KEY=sk-proj-YOUR_OPENAI_API_KEY_HERE
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
```

(Get these values from Supabase project settings)

✅ Netlify will auto-rebuild and redeploy

---

## 📚 STEP 4: Add Component to Your App (2 min)

In your teacher dashboard or class detail view, add:

```tsx
import StudentRegisterPanel from '@/components/vindi-edu/src/components/StudentRegisterPanel';

// Inside your JSX:
<StudentRegisterPanel 
  classId={classId}
  className={className}
  schoolId={schoolId}
/>
```

---

## ✅ VERIFY IT WORKS

1. **Test Netlify Deployment**
   - Visit your deployed URL
   - Open browser console (F12)
   - Should see: `📡 Attempting to reach backend at: /.netlify/functions/vindi-edu-generate`
   - Try generating content → should work!

2. **Test Student Registration**
   - Log in as teacher
   - Open class details
   - Should see: "Add Student" button
   - Click it → enter student email
   - Click "Add Student" → should add successfully

3. **Test Attendance Marking**
   - In Student Register panel
   - Select date from calendar
   - Click ✅ (present) for a student
   - Attendance should save automatically

4. **Test Online Class**
   - Click "Start Online Class"
   - Should create session and open chat room

---

## 🐛 If Something Doesn't Work

### Migrations didn't run properly?
```sql
-- Verify tables exist:
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('class_enrollments', 'class_attendance', 'class_sessions');
```

Should return 3 rows.

### Still seeing CORS errors?
- Hard refresh browser: `Ctrl+Shift+Delete` (or `Cmd+Shift+Delete`)
- Clear browser cache completely
- Close and reopen browser
- Check console - should see Netlify function path

### "Permission denied" errors on upload?
- Make sure all 3 migrations ran
- Cleared schema cache? (Important!)
- Log out and log back in
- Verify admin profile has role='admin'

### Component not showing?
- Import path correct? Should be: `@/components/vindi-edu/src/components/StudentRegisterPanel`
- Pass all 3 props: classId, className, schoolId
- Check browser console for React errors

---

## 📊 What You Can Now Do

### Teachers:
- ✅ Add students to class by email
- ✅ View complete class roster
- ✅ Mark attendance by date
- ✅ See which students are present/absent/late
- ✅ Remove students from class
- ✅ Start online class sessions
- ✅ Host live chat with students

### Students:
- ✅ See which classes they're enrolled in
- ✅ See their attendance record
- ✅ Join online classes
- ✅ Chat with teacher and classmates in real-time

### Admins:
- ✅ All teacher features
- ✅ Audit all enrollments
- ✅ View all attendance records
- ✅ Manage entire system

---

## 📁 Files You Can Ignore (Already Set Up)

- `netlify/functions/vindi-edu-generate.ts` ← Serverless function (already created)
- `netlify.toml` ← Build config (already created)
- All migrations files ← Just copy & paste into SQL Editor
- `StudentRegisterPanel.tsx` ← Component (ready to use)

---

## 🎯 Before Going Live

1. ✅ Test on Netlify deployment (not localhost)
2. ✅ Test adding 5+ students to a class
3. ✅ Test marking attendance for multiple days
4. ✅ Test starting an online class
5. ✅ Test student joining the class
6. ✅ Clear schema cache one more time
7. ✅ Log out and log back in to refresh auth

---

## 💬 Feature Preview

**Teacher Dashboard - New Buttons:**
- 📚 "Add Student" → Modal to add students by email
- 📅 "Class Register" → Attendance marking table
- ▶️ "Start Online Class" → Live chat room

**New UI Elements:**
- Calendar date picker for attendance
- Student roster table with ✅ ❌ L buttons
- Attendance status indicators
- Real-time updates

---

## 🎓 User Guide (Share with Teachers)

### Adding a Student
```
1. Open class details
2. Click "Add Student"
3. Enter their email (they must be signed up)
4. Click "Add Student"
5. They appear in the roster immediately
```

### Marking Attendance
```
1. In Class Register panel
2. Pick today's date from calendar
3. For each student:
   - ✅ Click for Present
   - ❌ Click for Absent  
   - L Click for Late
4. Marks save automatically
```

### Starting Online Class
```
1. Click "Start Online Class"
2. You're in the chat room
3. Students can join from their class view
4. Everyone can chat in real-time
5. Close or end session anytime
```

---

## 📞 Still Have Questions?

See these guides for detailed info:
- `COMPLETE_IMPLEMENTATION_SUMMARY.md` - Full technical overview
- `NETLIFY_DEPLOYMENT_STUDENT_REGISTRATION_GUIDE.md` - Detailed setup guide
- `PERMISSION_DENIED_FIX.md` - RLS error troubleshooting
- `CORS_ERROR_FIX.md` - CORS problem solutions

---

## ✨ You're All Set!

That's all! Everything else is already built and configured. Just follow the 4 steps above and you're live.

**Questions? Check the documentation files above!**
