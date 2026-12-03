# VindiEducation Deployment Checklist

## Pre-Deployment Verification

### Code Quality
- [ ] All TypeScript compiles without errors
- [ ] No ESLint warnings in new files
- [ ] No console errors in browser
- [ ] All imports are correct
- [ ] No unused imports or variables

### Database
- [ ] Migration file is valid SQL syntax
- [ ] All table names match throughout code
- [ ] All column names match API service
- [ ] Foreign keys are properly defined
- [ ] Indexes are created for performance
- [ ] RLS policies are comprehensive

### Context & State
- [ ] VindiEduProvider wraps AppLayout
- [ ] useVindiEdu hook is exported
- [ ] All state variables are initialized
- [ ] All callbacks are memoized
- [ ] useEffect dependencies are correct

### Components
- [ ] SchoolAdminDashboard renders
- [ ] ParentPortal renders
- [ ] TeacherDashboard renders
- [ ] ParentTeacherMessaging renders
- [ ] All icons load correctly
- [ ] Styling is consistent
- [ ] Responsive design works on mobile

### API Service
- [ ] All endpoints are implemented
- [ ] Error handling in place
- [ ] Supabase client initialized
- [ ] Types imported correctly
- [ ] All functions have JSDoc comments

## Database Deployment

### Step 1: Backup Current Database
```bash
# Create backup
supabase db push --dry-run
```

### Step 2: Deploy Migration
```bash
# Deploy the migration
supabase db push

# Or manually:
# 1. Open Supabase dashboard
# 2. Go to SQL Editor
# 3. Create new query
# 4. Paste contents of 0028_vindi_edu_complete_integration.sql
# 5. Execute query
```

### Step 3: Verify Tables Created
```sql
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' AND table_name LIKE '%class_%' OR table_name LIKE '%attendance%' OR table_name LIKE '%announcement%';
```

### Step 4: Enable RLS
```sql
-- Verify RLS is enabled
SELECT schemaname, tablename, rowsecurity 
FROM pg_tables 
WHERE schemaname = 'public' 
AND tablename IN (
  'schools', 'student_profiles', 'class_attendance', 
  'class_announcements', 'parent_teacher_messages'
);
```

### Step 5: Create Initial Admin User
```sql
-- Create school
INSERT INTO public.schools (name, email, phone, address, status, subscription_plan, max_students, max_classes, max_teachers, created_by)
VALUES (
  'Test School',
  'admin@testschool.com',
  '+1234567890',
  '123 School St',
  'active',
  'pro',
  500,
  50,
  50,
  '<your-user-id>'
);

-- Get school ID from above

-- Add admin
INSERT INTO public.school_admins (school_id, user_id, role, is_active)
VALUES ('<school-id>', '<your-user-id>', 'admin', true);
```

## Frontend Deployment

### Step 1: Install Dependencies
```bash
npm install
```

### Step 2: Build Project
```bash
npm run build
```

### Step 3: Test Build Locally
```bash
npm run dev
```

### Step 4: Verify Routes Work
- [ ] Navigate to `school-admin-dashboard`
- [ ] Navigate to `parent-portal`
- [ ] Navigate to `teacher-dashboard`
- [ ] Navigate to `messaging`
- [ ] Check browser console for errors

### Step 5: Deploy to Production
```bash
# Option 1: Vercel
vercel deploy

# Option 2: Netlify
netlify deploy --prod

# Option 3: Your hosting provider
# Follow their deployment instructions
```

## Environment Configuration

### Required Environment Variables
```
VITE_SUPABASE_URL=<your-supabase-url>
VITE_SUPABASE_ANON_KEY=<your-supabase-anon-key>
```

### Optional Environment Variables
```
VITE_API_BASE_URL=<your-api-url>
VITE_FILE_UPLOAD_URL=<your-storage-url>
VITE_EMAIL_SERVICE_URL=<your-email-service>
VITE_SMS_SERVICE_URL=<your-sms-service>
```

## Email/Notification Setup

### Email Service Configuration
```
Provider Options:
- SendGrid
- Mailgun
- AWS SES
- Firebase Cloud Messaging

Configuration File: server.ts or backend service
```

### Mobile Permanent-Room Alerts

Live-room alerts are sent only to native-app push tokens. Before deploying:

1. Enable Firebase Cloud Messaging for the Android app (`com.vindistream.app`) and place its `google-services.json` at `android/app/google-services.json`. Do not commit this file.
2. Enable the Firebase Cloud Messaging API for the Firebase project and create a service account with permission to send FCM messages.
3. Store the service account JSON as the Supabase Edge Function secret `FCM_SERVICE_ACCOUNT_JSON`. Never add the service-account key to source control or client environment variables.
4. Apply the `20261203190000_permanent_room_mobile_notifications.sql` and `20261203223000_room_chat_prayer_subscriptions.sql` migrations. Deploy both `notify-permanent-room-subscribers` and `notify-room-activity-subscribers` Edge Functions.
5. Run `npx cap sync android` and rebuild the Android app. Android 13+ will prompt users for notification permission when the app registers for push notifications.

The functions expect the service-account JSON to contain `project_id`, `client_email`, and `private_key`. Room subscriptions are managed in Account Settings; subscribers receive mobile alerts for live starts, new chat messages, and new room prayer requests. Delivery cannot work until Firebase and Supabase are configured. An iOS app additionally requires its own APNs/Firebase configuration.

### SMS Service Configuration (Optional)
```
Provider Options:
- Twilio
- AWS SNS
- Firebase Cloud Messaging

Configuration File: backend service
```

## File Storage Setup

### Supabase Storage Configuration
```bash
# Create buckets
supabase storage create-bucket class_materials
supabase storage create-bucket student_submissions
supabase storage create-bucket announcement_attachments

# Set policies
# (Configure in Supabase dashboard)
```

## Security Configuration

### API Keys & Secrets
- [ ] Supabase URL configured
- [ ] Supabase anon key configured
- [ ] No secrets in frontend code
- [ ] All secrets in environment variables
- [ ] Secrets added to production environment

### CORS Configuration
```
Allowed Origins:
- localhost:5173 (development)
- yourdomain.com (production)
```

### Rate Limiting
```
Configure per endpoint:
- Authentication: 5 requests/minute
- File uploads: 10 requests/hour
- Messages: 100 requests/hour
```

## Testing Procedures

### Test School Admin Workflow
1. [ ] Create school account
2. [ ] Create admin user
3. [ ] Login as admin
4. [ ] Navigate to school-admin-dashboard
5. [ ] Add new admin user
6. [ ] Modify school settings
7. [ ] View statistics

### Test Parent Workflow
1. [ ] Create parent account
2. [ ] Create student account
3. [ ] Link parent to student
4. [ ] Login as parent
5. [ ] Navigate to parent-portal
6. [ ] View child attendance
7. [ ] View child results
8. [ ] Read announcements

### Test Teacher Workflow
1. [ ] Create teacher account
2. [ ] Create class
3. [ ] Add students to class
4. [ ] Login as teacher
5. [ ] Navigate to teacher-dashboard
6. [ ] Post announcement
7. [ ] Mark attendance
8. [ ] Post grades

### Test Messaging Workflow
1. [ ] Send message from teacher to parent
2. [ ] Receive message as parent
3. [ ] Reply to message
4. [ ] Check unread count
5. [ ] Navigate to messaging page
6. [ ] View message threads

### Test Notifications
1. [ ] Trigger attendance notification
2. [ ] Trigger result notification
3. [ ] Trigger announcement notification
4. [ ] Check notification count
5. [ ] Mark notification as read

### Test RLS Policies
1. [ ] Student cannot view other students' data
2. [ ] Parent cannot view other parents' data
3. [ ] Teacher cannot view other classes
4. [ ] Admin can view school data
5. [ ] Non-admin cannot modify settings

## Performance Verification

### Database Performance
```sql
-- Check slow queries
SELECT * FROM pg_stat_statements 
WHERE query LIKE '%class_%' 
ORDER BY mean_exec_time DESC 
LIMIT 10;

-- Check missing indexes
SELECT * FROM pg_stat_user_indexes 
WHERE schemaname = 'public'
ORDER BY idx_scan;
```

### Frontend Performance
- [ ] Page load time < 3 seconds
- [ ] React DevTools shows no unnecessary re-renders
- [ ] Network tab shows no large payloads
- [ ] Lighthouse score > 80

### API Response Times
- [ ] List endpoints < 500ms
- [ ] Detail endpoints < 200ms
- [ ] Create/update endpoints < 1000ms
- [ ] Delete endpoints < 500ms

## Monitoring Setup

### Error Tracking
- [ ] Sentry configured (optional)
- [ ] Error logging enabled
- [ ] Crash reporting enabled

### Analytics
- [ ] Google Analytics configured
- [ ] User tracking enabled
- [ ] Event tracking enabled

### Logs
- [ ] Application logs aggregated
- [ ] Database logs monitored
- [ ] API logs tracked

## Post-Deployment Verification

### Access All Routes
- [ ] `/school-admin-dashboard` loads
- [ ] `/parent-portal` loads
- [ ] `/teacher-dashboard` loads
- [ ] `/messaging` loads
- [ ] Protected routes require authentication

### Create Sample Data
1. [ ] Create test school
2. [ ] Create test admin
3. [ ] Create test teacher
4. [ ] Create test student
5. [ ] Create test parent
6. [ ] Link parent to student

### Test All Features
1. [ ] Mark attendance
2. [ ] Post grades
3. [ ] Create announcement
4. [ ] Send message
5. [ ] Generate report
6. [ ] Send notification

### Verify Emails (if configured)
- [ ] Admin invitation email sends
- [ ] Notification emails send
- [ ] Message notifications send
- [ ] Report card emails send

### Check Data Persistence
- [ ] Data saved after page reload
- [ ] Data visible across users
- [ ] Attachments persist
- [ ] Images load correctly

## Rollback Plan

### If Database Migration Fails
```bash
# Rollback latest migration
supabase migration down

# Or manually delete tables (careful!)
DROP TABLE IF EXISTS parent_teacher_messages CASCADE;
DROP TABLE IF EXISTS class_announcements CASCADE;
DROP TABLE IF EXISTS class_attendance CASCADE;
-- etc.
```

### If Deployment Fails
```bash
# Revert to previous commit
git revert HEAD
npm run build
npm run deploy

# Or redeploy from previous tag
git checkout v1.0.0
npm run build
npm run deploy
```

## Success Criteria

- [ ] All migrations applied successfully
- [ ] All routes accessible
- [ ] All components render without errors
- [ ] Database has sample data
- [ ] Users can authenticate
- [ ] RLS policies working
- [ ] API responses correct
- [ ] UI responsive on all devices
- [ ] Performance metrics acceptable
- [ ] No errors in logs

## Support & Documentation

### For Issues:
1. Check browser console for errors
2. Check Supabase logs in dashboard
3. Review `VINDIEDU_INTEGRATION_GUIDE.md`
4. Check `VINDIEDU_QUICK_REFERENCE.md`
5. Review component source code

### Key Files to Review:
- `src/types/vindiedu.ts` - Data types
- `src/services/vindiedu/api.ts` - API functions
- `src/contexts/VindiEduContext.tsx` - State management
- `supabase/migrations/0028_*` - Database schema

### Contact Information:
- Documentation: See VINDIEDU_INTEGRATION_GUIDE.md
- Issues: Check error logs and browser console
- Features: See FEATURES_VISUAL_REFERENCE.md

---

**Deployment Status:** Ready for Production
**Last Updated:** 2026-06-17
**Version:** 1.0.0
