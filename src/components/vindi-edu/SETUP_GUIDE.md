# Vindi-Edu Setup Guide

## Overview
This guide will help you set up the vindi-edu application with Supabase and OpenAI integration.

## Prerequisites
- Node.js 18+ and npm
- Supabase account (free tier available)
- OpenAI API account with API key

---

## 1. Supabase Setup

### Step 1: Connect to Supabase Project
Your Supabase project is already configured with these credentials:

**URL:** `https://rhmnqimurdtzpnhdsymi.supabase.co`

**Anon Key:** `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJobW5xaW11cmR0enBuaGRzeW1pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODEwODA5NTQsImV4cCI6MjA5NjY1Njk1NH0.JOYRxZw4jWG8AGdm0j8B-FbWwBuvzEdvS0AI92C3MLE`

These are already configured in `.env.local` file.

### Step 2: Create Database Tables
Follow these steps to create all required tables:

1. Go to [Supabase Dashboard](https://app.supabase.com)
2. Select your project: `rhmnqimurdtzpnhdsymi`
3. Navigate to **SQL Editor** in the left sidebar
4. Click **New Query**
5. Copy the entire contents of `database.sql` file from the project root
6. Paste it into the SQL editor
7. Click **Run**

The script will create:
- **profiles** - User profiles and roles
- **schools** - School information
- **classes** - Classroom information
- **class_enrollments** - Student enrollments
- **attendance** - Attendance records
- **assignments** - Homework and assignments
- **assignment_submissions** - Student submissions
- **grades** - Student grades and exam results
- **announcements** - School announcements
- **events** - School events
- **ai_interactions** - AI usage tracking
- **library_resources** - Digital library resources

All tables include Row Level Security (RLS) policies for data protection.

### Step 3: Enable Authentication
1. Go to **Authentication** in Supabase Dashboard
2. Click **Providers** in the left menu
3. Enable **Email** provider (should be enabled by default)
4. Go to **Email Templates** to customize confirmation emails if needed

---

## 2. OpenAI Integration

### Step 1: Get OpenAI API Key
1. Go to [OpenAI Platform](https://platform.openai.com)
2. Sign in or create an account
3. Navigate to **API Keys** section
4. Click **Create new secret key**
5. Copy the key (save it securely)

### Step 2: Configure API Key
Edit `.env.local` file in the project root:

```bash
VITE_SUPABASE_URL=https://rhmnqimurdtzpnhdsymi.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJobW5xaW11cmR0enBuaGRzeW1pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODEwODA5NTQsImV4cCI6MjA5NjY1Njk1NH0.JOYRxZw4jWG8AGdm0j8B-FbWwBuvzEdvS0AI92C3MLE
VITE_OPENAI_API_KEY=your-actual-openai-api-key-here
```

Replace `your-actual-openai-api-key-here` with your actual OpenAI API key.

⚠️ **Important:** Never commit `.env.local` to version control. It's already added to `.gitignore`.

### Step 3: Set Up OpenAI Billing
1. Go to [OpenAI Billing](https://platform.openai.com/account/billing/overview)
2. Set up a payment method
3. Set usage limits to prevent unexpected charges
4. Monitor your usage in the **Usage** section

---

## 3. Features & AI Capabilities

### AI Assistant Features
The application includes 4 AI-powered tools for teachers:

#### 1. **Test Generator**
- Creates custom tests/exams
- Adjustable difficulty levels (Easy, Medium, Hard)
- Configurable number of questions
- Auto-generates answer keys with explanations

#### 2. **Homework Generator**
- Creates homework assignments
- Subject and grade-specific
- Includes difficulty levels
- Teacher-customizable

#### 3. **Lesson Planner**
- Generates detailed lesson plans
- Includes learning objectives
- Suggests teaching strategies and activities
- Recommends assessments

#### 4. **Student Tutor**
- Answers student questions
- Adapts to grade level
- Explains concepts clearly
- Encourages learning

### Tracking AI Usage
All AI interactions are logged to the database:
- User who made the request
- Type of request (test, homework, lesson, tutor)
- Prompt and response
- Tokens used
- Timestamp

View usage statistics in your user profile.

---

## 4. Installation & Running

### Install Dependencies
```bash
npm install
```

### Run Development Server
```bash
npm run dev
```

The app will be available at `http://localhost:5173`

### Build for Production
```bash
npm run build
```

### Preview Production Build
```bash
npm run preview
```

---

## 5. User Roles

The system supports 5 different user roles:

| Role | Features |
|------|----------|
| **Super Admin** | Manage all schools and users across the platform |
| **School Admin** | Manage school settings, teachers, and students |
| **Teacher** | Create classes, assign homework, track attendance, use AI tools |
| **Student** | View assignments, submit work, access tutor, track grades |
| **Parent** | Track child's progress, view grades, pay fees |

### Creating Test Users
1. Navigate to Authentication in Supabase
2. Click **Users** tab
3. Click **Add user**
4. Enter email and password
5. Set custom metadata for role and school name

---

## 6. Environment Variables

The project uses the following environment variables:

```env
# Supabase Configuration
VITE_SUPABASE_URL=https://rhmnqimurdtzpnhdsymi.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key

# OpenAI Configuration
VITE_OPENAI_API_KEY=your-openai-api-key
```

All variables should be in `.env.local` (not committed to Git).

---

## 7. File Structure

```
vindi-edu/
├── src/
│   ├── components/
│   │   ├── AIPanel.tsx              # AI Assistant UI component
│   │   ├── dashboards/               # Role-specific dashboards
│   │   │   ├── Teacher.tsx          # Teacher dashboard with AI tools
│   │   │   ├── Student.tsx          # Student dashboard with tutor
│   │   │   ├── Parent.tsx           # Parent tracking dashboard
│   │   │   └── ...
│   │   └── ...
│   ├── contexts/
│   │   ├── AuthContext.tsx          # Authentication context
│   │   └── AppContext.tsx           # App state context
│   ├── lib/
│   │   ├── supabase.ts              # Supabase client
│   │   ├── openai.ts                # OpenAI integration ✨ NEW
│   │   ├── data.ts                  # Mock data (use database in production)
│   │   └── utils.ts                 # Utility functions
│   └── pages/
├── database.sql                      # Database schema & setup script
├── .env.local                        # Environment variables (not in git)
└── package.json
```

---

## 8. Database Schema

### Key Tables

**profiles**
- Extends Supabase auth.users
- Stores user profile information
- Includes role and school affiliation

**classes**
- Classroom information
- Teacher assignment
- Subject list per class

**attendance**
- Daily attendance records
- Status: present, absent, late, excused
- Marked by teachers

**assignments**
- Homework and assignment details
- Due dates and scoring
- Attachments support

**grades**
- Student exam/test scores
- Grade letters and percentages
- Multiple exam types supported

**ai_interactions**
- Logs all AI tool usage
- Tracks tokens and costs
- Enables usage analytics

---

## 9. Security Considerations

### Row Level Security (RLS)
- All tables have RLS enabled
- Users can only see their own data
- Teachers can see their students' data
- Admins have elevated permissions

### Best Practices
1. **Never share API keys** - Keep `.env.local` private
2. **Use strong passwords** - Enforce for user accounts
3. **Monitor API usage** - Check OpenAI costs regularly
4. **Regular backups** - Supabase provides automatic backups
5. **Update dependencies** - Keep npm packages up to date

---

## 10. Troubleshooting

### Issue: "OpenAI API key not configured"
**Solution:** Check that `VITE_OPENAI_API_KEY` is set in `.env.local`

### Issue: Database tables not created
**Solution:** 
1. Check Supabase connection in Dashboard
2. Verify SQL script ran without errors
3. Check SQL Editor for error messages

### Issue: Authentication not working
**Solution:**
1. Verify email/password in Supabase Users
2. Check browser console for errors
3. Ensure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are correct

### Issue: AI features returning errors
**Solution:**
1. Check OpenAI API key validity
2. Verify account has credit/payment method
3. Check OpenAI usage dashboard for rate limits
4. Review browser console for detailed error messages

---

## 11. Additional Resources

- [Supabase Documentation](https://supabase.com/docs)
- [OpenAI API Documentation](https://platform.openai.com/docs)
- [React Documentation](https://react.dev)
- [Vite Documentation](https://vitejs.dev)

---

## 12. Support

For issues or questions:
1. Check the troubleshooting section above
2. Review Supabase Dashboard logs
3. Check OpenAI API status page
4. Review browser developer console for errors

---

**Last Updated:** June 10, 2026  
**Status:** ✅ Fully Configured
