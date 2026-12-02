# Vindi-Edu: Announcements & Messaging Features - Setup Guide

## Overview

This guide covers the new features added to Vindi-Edu:
1. **School Announcements** - School admins can post announcements visible to all school members
2. **Teacher-Parent Messaging** - Teachers can message parents, parents can respond

## Fixed Issues

### ✅ White Screen Bug Fixed
- **Issue**: App was rendering a white screen on startup
- **Cause**: Missing `.env.local` configuration  
- **Fix**: Created `.env.local` with proper Supabase and OpenAI configuration

## New Components

### 1. AnnouncementPanel (`src/components/AnnouncementPanel.tsx`)

**Features:**
- View all school announcements in real-time
- School admins can create new announcements
- Mark announcements as urgent
- Announcements visible to: Students, Teachers, Parents
- Clean, modern UI with Bell icon

**Usage:**
```tsx
import AnnouncementPanel from '@/components/AnnouncementPanel';

<AnnouncementPanel />
```

### 2. MessagingPanel (`src/components/MessagingPanel.tsx`)

**Features:**
- Thread-based conversations between teachers and parents
- Teachers can initiate new conversations
- Real-time message delivery
- Read/unread status tracking
- Message history preserved
- Responsive design with mobile support

**Usage:**
```tsx
import MessagingPanel from '@/components/MessagingPanel';

<MessagingPanel />
```

## Updated Dashboards

### School Admin Dashboard
- New AnnouncementPanel displayed prominently
- Can create, manage announcements for the school
- Announcements automatically visible to all members

### Teacher Dashboard  
- **New Tab: "Messages"** - Full messaging interface with parents
- **New Tab: "Announcements"** - View all school announcements
- Can initiate conversations with parents
- Receive and respond to parent messages

### Parent Dashboard
- **New Tab: "Messages"** - Conversation interface with teachers
- **New Tab: "Announcements"** - View school announcements
- Can respond to teacher messages
- Full conversation history maintained

### Student Dashboard
- **New Tab: "Announcements"** - View school announcements
- Read important updates and notices
- Clean, organized announcement feed

## Database Schema

The following tables were added to Supabase:

### 1. `announcements_extended`
Stores school announcements with visibility controls
```sql
- id: UUID (Primary Key)
- school_id: UUID (Foreign Key to schools)
- posted_by: UUID (Foreign Key to profiles)
- title: TEXT
- description: TEXT
- target_roles: TEXT[] (e.g., ['student', 'teacher', 'parent'])
- is_urgent: BOOLEAN
- image_url: TEXT (Optional)
- created_at, updated_at: TIMESTAMP
```

### 2. `message_threads`
Thread metadata for conversations
```sql
- id: UUID (Primary Key)
- school_id: UUID (Foreign Key to schools)
- initiator_id: UUID (Teacher who started conversation)
- recipient_id: UUID (Parent receiving messages)
- subject: TEXT
- last_message_at: TIMESTAMP
- last_message_by: UUID
- created_at, updated_at: TIMESTAMP
```

### 3. `thread_messages`
Individual messages within a thread
```sql
- id: UUID (Primary Key)
- thread_id: UUID (Foreign Key to message_threads)
- sender_id: UUID (Foreign Key to profiles)
- body: TEXT
- read: BOOLEAN
- read_at: TIMESTAMP
- created_at: TIMESTAMP
```

### 4. `messages` (Alternative direct messaging)
For simple point-to-point messages
```sql
- id: UUID (Primary Key)
- school_id: UUID (Foreign Key to schools)
- sender_id: UUID (Foreign Key to profiles)
- recipient_id: UUID (Foreign Key to profiles)
- subject: TEXT
- body: TEXT
- read: BOOLEAN
- read_at: TIMESTAMP
- created_at, updated_at: TIMESTAMP
```

## Setup Instructions

### Step 1: Create Database Tables

1. Go to [Supabase Dashboard](https://supabase.com)
2. Select your project: `rhmnqimurdtzpnhdsymi`
3. Navigate to **SQL Editor**
4. Create a new query
5. Copy content from `database_extensions.sql`
6. Run the query
7. Verify all tables are created

### Step 2: Verify Environment Variables

Check `.env.local` contains:
```
VITE_SUPABASE_URL=https://rhmnqimurdtzpnhdsymi.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
VITE_OPENAI_API_KEY=sk-proj-your-key-here
```

### Step 3: Test the Features

#### Test Announcements:
1. Log in as **School Admin**
2. Click **"New Announcement"** button
3. Fill in title and description
4. Submit announcement
5. Switch to **Student**, **Teacher**, or **Parent** role
6. Navigate to Announcements tab
7. Verify announcement appears

#### Test Messaging:
1. Log in as **Teacher**
2. Navigate to **Messages** tab
3. Click **"New"** button
4. Enter parent email address
5. Type a message and send
6. Log in as **Parent**
7. Navigate to **Messages** tab
8. Verify the conversation appears
9. Reply to the teacher

## Key Features

### Security
- Row-Level Security (RLS) policies protect data
- Users can only view their own messages
- School admins only can create announcements
- Announcements scoped to school

### Performance
- Indexes on frequently queried columns
- Efficient thread-based messaging
- Lazy-loading of conversations

### User Experience
- Real-time updates
- Intuitive tabbed interface
- Mobile-responsive design
- Visual feedback (read/unread status)

## Troubleshooting

### White Screen Still Appearing?
1. Check browser console for errors (F12)
2. Verify `.env.local` file exists and has correct values
3. Clear browser cache and reload
4. Check Supabase connection status

### Database Tables Not Found?
1. Verify you ran the SQL from `database_extensions.sql`
2. Check Supabase project is correct
3. Verify you're looking in the `public` schema

### Messages/Announcements Not Loading?
1. Check browser network tab for API errors
2. Verify RLS policies are enabled
3. Ensure users are authenticated
4. Check user roles are correct (admin, teacher, parent, student)

### Can't Create Announcements?
- Only users with role = 'admin' can create announcements
- Verify your profile has admin role in profiles table

### Messaging Not Working?
- Verify both users (teacher and parent) exist in profiles table
- Check they have roles 'teacher' and 'parent' respectively
- Ensure they're in the same school

## File Changes Summary

**New Files Created:**
- `src/components/AnnouncementPanel.tsx` - Announcement component
- `src/components/MessagingPanel.tsx` - Messaging component
- `database_extensions.sql` - Database schema extensions
- `.env.local` - Environment configuration (updated)

**Dashboard Files Updated:**
- `src/components/dashboards/SchoolAdmin.tsx` - Added AnnouncementPanel
- `src/components/dashboards/Teacher.tsx` - Added Messages & Announcements tabs
- `src/components/dashboards/Parent.tsx` - Added Messages & Announcements tabs
- `src/components/dashboards/Student.tsx` - Added Announcements tab

## Next Steps

1. **Deploy to Supabase**: Run database_extensions.sql in Supabase SQL Editor
2. **Test All Roles**: Create test accounts for each role and verify features
3. **Customize**: Modify colors, text, and layouts to match your branding
4. **Add Notifications**: Implement push notifications for new messages/announcements
5. **Scale Features**: Add attachment support, typing indicators, etc.

## Support

For issues or questions:
1. Check browser console for error messages
2. Review Supabase logs
3. Verify database setup is complete
4. Ensure all files were updated correctly

---

**Last Updated:** June 10, 2026
