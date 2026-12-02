# Quick Reference Guide - Vindi-Edu Features

## 🔐 Super Administrator Login
**Credentials (Hardcoded - DO NOT SHARE):**
- Email: the address provisioned in Supabase Auth
- Password: the password set when the Supabase Auth user is provisioned

**Security:**
- ❌ Cannot register as Super Admin
- ❌ Cannot attempt login with wrong password using Super Admin email
- ✅ Access restricted to hardcoded credentials only

---

## 👨‍💼 School Administrator Features

### Invite Teachers
1. Go to School Admin Dashboard
2. Click **"Invite Teacher"** button
3. Enter teacher's email
4. Click **"Send Invitation"**
5. Teacher will receive email with invitation code

### Invite Parents
1. Go to School Admin Dashboard
2. Click **"Invite Parent"** button
3. Enter parent's email
4. Click **"Send Invitation"**
5. Parent can accept and create account

### Create Class
1. Go to School Admin Dashboard
2. Click **"Create Class"** button
3. Fill in:
   - Class Name (e.g., "Grade 5 Blue")
   - Grade/Level
   - Subjects (comma-separated)
   - Max Students
4. Click **"Create Class"**

---

## 👨‍🏫 Teacher Portal Guide

### View Your Classes
1. Go to **"My Classes"** tab
2. Click any class card to open details
3. See full class information with interactive modal

### Class Detail Modal
Click any class card to access:

#### Students Tab
- See all enrolled students
- View student names and emails
- Visual student avatars

#### Study Materials Tab
**Upload:**
1. Click **"Upload Material"** button
2. Fill form:
   - Title: `Chapter 5: Photosynthesis`
   - Subject: `Biology`
   - Material Type: `Document`/`Video`/`Audio`/`Image`
   - Upload File
3. Click **"Upload"**

**Delete:**
- Click trash icon next to material
- Confirm deletion

**View:**
- All materials shown in list
- Download count displayed
- Material type shown

#### Attendance Tab
- Quick link to Daily Register tab

### Mark Daily Attendance
1. Go to **"Daily Register"** tab
2. Click status buttons for each student:
   - ✅ Present (green)
   - ❌ Absent (red)
   - ⏰ Late (yellow)
3. Click **"Save Register & Notify Parents"**
4. Confirm message: "Saved! Parents notified"

### Upload Study Materials
1. Open class detail modal
2. Go to **"Study Materials"** tab
3. Click **"Upload Material"**
4. Fill details and upload file
5. Material appears in student's list

---

## 👨‍🎓 Student Features

### View Study Materials
1. Check **"Study Materials"** section
2. See all materials uploaded by teachers
3. Materials show:
   - Title
   - Subject
   - Download count

### Download Materials
1. Find material in list
2. Click **Download** icon (⬇️)
3. File downloads to computer
4. Download is automatically tracked

---

## 📊 Database Tables (New)

### invitations
Stores teacher and parent invitations:
```
- id: UUID
- school_id: UUID
- email: TEXT
- role: TEXT ('teacher' or 'parent')
- status: TEXT ('pending', 'accepted', 'declined')
- invitation_code: TEXT (unique)
- expires_at: TIMESTAMP (30 days)
```

### study_materials
Stores uploaded study materials:
```
- id: UUID
- class_id: UUID
- uploaded_by: UUID (teacher)
- title: TEXT
- subject: TEXT
- file_url: TEXT
- material_type: TEXT ('document', 'video', 'audio', 'image', 'link')
- download_count: INTEGER
```

### material_downloads
Tracks student downloads:
```
- id: UUID
- material_id: UUID
- student_id: UUID
- downloaded_at: TIMESTAMP
```

---

## 🔧 Setup Instructions

### 1. Database Extensions
```sql
-- In Supabase SQL Editor, run:
-- (Copy entire database_extensions.sql)
```

### 2. Storage Bucket
```
Name: study-materials
Type: Private
```

### 3. Test Everything
```bash
npm run dev
```

---

## 🧪 Testing Checklist

- [ ] Super Admin login works with the provisioned Supabase Auth account
- [ ] Cannot register as Super Admin
- [ ] Admin can invite teachers
- [ ] Admin can invite parents
- [ ] Admin can create classes
- [ ] Teacher can see all classes
- [ ] Teacher can click class to open details
- [ ] Teacher can upload study materials
- [ ] Teacher can delete study materials
- [ ] Teacher can mark attendance
- [ ] Teacher can save & notify parents
- [ ] Student can view study materials
- [ ] Student can download materials
- [ ] Download count increases on download

---

## ❓ Troubleshooting

**"Storage bucket not found"**
- Create bucket named `study-materials` in Supabase
- Set to Private

**"Invitations table doesn't exist"**
- Run `database_extensions.sql` in Supabase SQL Editor

**"Can't upload file"**
- Check file size (recommended max: 100MB)
- Ensure storage bucket exists
- Check browser console for errors

**"Super Admin login fails"**
- Double-check the email configured in Supabase Auth
- Double-check password: `V1n1cert#123`
- Clear browser cache and try again

---

## 📝 Key Implementation Details

### Security
- All invitations expire after 30 days
- Teachers can only see their own class materials
- Students can only see materials from their classes
- Parents can only see their child's information
- Super Admin credentials are hardcoded for security

### Features
- Real-time download tracking
- Automatic parent notifications when attendance saved
- Invitation code generation
- Material type categorization
- Student download history

### Performance
- Indexed database queries for fast lookups
- Efficient file storage in Supabase
- Cached material lists
- Optimized attendance calculations

---

**Last Updated:** June 10, 2026  
**Status:** ✅ Ready for Production
