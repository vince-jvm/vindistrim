# VindiEdu Database Schema Documentation

## Overview
This document contains the complete database schema for the VindiEdu education management system. The schema is stored in Supabase PostgreSQL and includes tables for schools, classes, teachers (through classes), students, parents, and attendance tracking.

**Source Files:**
- `supabase/migrations/0034_clean_slate_vindiedu.sql` (Latest comprehensive schema)
- `supabase/migrations/0028_vindi_edu_complete_integration.sql` (Integration details)

---

## Core Tables

### 1. PROFILES TABLE
**Purpose:** Stores user profile information for all authenticated users

```sql
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL UNIQUE,
  full_name VARCHAR(255),
  name VARCHAR(255),
  phone VARCHAR(20),
  role VARCHAR(50),
  avatar_url VARCHAR(500),
  occupation VARCHAR(100),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

**Columns:**
| Column | Type | Description |
|--------|------|-------------|
| id | UUID (PK) | References auth.users(id), auto-deleted |
| email | VARCHAR(255) | Unique email address |
| full_name | VARCHAR(255) | User's full name |
| name | VARCHAR(255) | User's display name |
| phone | VARCHAR(20) | Phone number |
| role | VARCHAR(50) | User role (admin, teacher, student, parent, etc.) |
| avatar_url | VARCHAR(500) | Profile picture URL |
| occupation | VARCHAR(100) | User's occupation |
| created_at | TIMESTAMP | Creation timestamp |
| updated_at | TIMESTAMP | Last update timestamp |

**Indexes:**
- idx_profiles_id (id)
- idx_profiles_email (email)
- idx_profiles_role (role)

---

### 2. SCHOOLS TABLE
**Purpose:** Stores information about schools/educational institutions

```sql
CREATE TABLE schools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  name VARCHAR(255) NOT NULL UNIQUE,
  email VARCHAR(255) UNIQUE,
  phone VARCHAR(20),
  address TEXT,
  city VARCHAR(100),
  state VARCHAR(100),
  country VARCHAR(100),
  postal_code VARCHAR(20),
  location TEXT,
  logo_url VARCHAR(500),
  rep_name VARCHAR(255),
  rep_contact VARCHAR(255),
  website VARCHAR(500),
  description TEXT,
  established_year INT,
  principal_name VARCHAR(255),
  principal_email VARCHAR(255),
  status VARCHAR(50) DEFAULT 'active',
  subscription_plan VARCHAR(50) DEFAULT 'basic',
  max_students INT DEFAULT 500,
  max_classes INT DEFAULT 50,
  max_teachers INT DEFAULT 100,
  invite_code VARCHAR(50) UNIQUE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

**Columns:**
| Column | Type | Description |
|--------|------|-------------|
| id | UUID (PK) | Unique school identifier |
| owner_user_id | UUID (FK) | References auth.users(id) - school owner |
| name | VARCHAR(255) | School name (unique) |
| email | VARCHAR(255) | School email address (unique) |
| phone | VARCHAR(20) | School phone number |
| address | TEXT | Full street address |
| city | VARCHAR(100) | City name |
| state | VARCHAR(100) | State/Province |
| country | VARCHAR(100) | Country |
| postal_code | VARCHAR(20) | Postal/ZIP code |
| location | TEXT | Additional location details |
| logo_url | VARCHAR(500) | School logo URL |
| rep_name | VARCHAR(255) | Representative name |
| rep_contact | VARCHAR(255) | Representative contact info |
| website | VARCHAR(500) | School website URL |
| description | TEXT | School description |
| established_year | INT | Year school was established |
| principal_name | VARCHAR(255) | Principal's name |
| principal_email | VARCHAR(255) | Principal's email |
| status | VARCHAR(50) | School status (active, inactive) |
| subscription_plan | VARCHAR(50) | Subscription tier (basic, premium, enterprise) |
| max_students | INT | Maximum students allowed (default 500) |
| max_classes | INT | Maximum classes allowed (default 50) |
| max_teachers | INT | Maximum teachers allowed (default 100) |
| invite_code | VARCHAR(50) | Unique code for joining school |
| created_at | TIMESTAMP | Creation timestamp |
| updated_at | TIMESTAMP | Last update timestamp |

**Indexes:**
- idx_schools_id (id)
- idx_schools_name (name)
- idx_schools_email (email)
- idx_schools_address (address)
- idx_schools_status (status)
- idx_schools_subscription_plan (subscription_plan)
- idx_schools_invite_code (invite_code)

**Relationships:**
- owner_user_id → auth.users(id) - School is owned by a user
- One school has many school_admins, classes, and student_profiles

---

### 3. SCHOOL_ADMINS TABLE
**Purpose:** Manages school administrators and their permissions

```sql
CREATE TABLE school_admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role VARCHAR(50) NOT NULL DEFAULT 'admin',
  permissions JSONB DEFAULT '["read", "write", "delete"]'::jsonb,
  is_active BOOLEAN DEFAULT TRUE,
  invited_by UUID REFERENCES auth.users(id),
  invitation_token VARCHAR(255) UNIQUE,
  invitation_expires_at TIMESTAMP,
  joined_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_school_admin UNIQUE(school_id, user_id)
);
```

**Columns:**
| Column | Type | Description |
|--------|------|-------------|
| id | UUID (PK) | Unique admin record identifier |
| school_id | UUID (FK) | References schools(id) |
| user_id | UUID (FK) | References auth.users(id) - the admin user |
| role | VARCHAR(50) | Admin role (admin, super_admin, principal) |
| permissions | JSONB | Array of permissions (read, write, delete) |
| is_active | BOOLEAN | Whether admin is currently active |
| invited_by | UUID (FK) | References auth.users(id) - who invited this admin |
| invitation_token | VARCHAR(255) | Token for acceptance of invitation |
| invitation_expires_at | TIMESTAMP | When invitation expires |
| joined_at | TIMESTAMP | When admin joined the school |
| created_at | TIMESTAMP | Creation timestamp |
| updated_at | TIMESTAMP | Last update timestamp |

**Constraint:**
- Unique(school_id, user_id) - One admin per school per user

**Indexes:**
- idx_school_admins_id (id)
- idx_school_admins_school_id (school_id)
- idx_school_admins_user_id (user_id)
- idx_school_admins_is_active (is_active)

**Relationships:**
- school_id → schools(id)
- user_id → auth.users(id)
- invited_by → auth.users(id)

---

### 4. CLASSES TABLE
**Purpose:** Stores classroom/section information

```sql
CREATE TABLE classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  teacher_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  status VARCHAR(50) DEFAULT 'active',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

**Columns:**
| Column | Type | Description |
|--------|------|-------------|
| id | UUID (PK) | Unique class identifier |
| school_id | UUID (FK) | References schools(id) |
| name | VARCHAR(255) | Class/section name (e.g., "Class 10-A") |
| description | TEXT | Class description/details |
| teacher_id | UUID (FK) | References auth.users(id) - class teacher |
| status | VARCHAR(50) | Class status (active, inactive, archived) |
| created_at | TIMESTAMP | Creation timestamp |
| updated_at | TIMESTAMP | Last update timestamp |

**Indexes:**
- idx_classes_id (id)
- idx_classes_school_id (school_id)
- idx_classes_teacher_id (teacher_id)

**Relationships:**
- school_id → schools(id)
- teacher_id → auth.users(id) - The teacher assigned to this class

---

### 5. STUDENT_PROFILES TABLE
**Purpose:** Stores student-specific information and details

```sql
CREATE TABLE student_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  roll_number VARCHAR(50),
  date_of_birth DATE,
  gender VARCHAR(20),
  blood_group VARCHAR(10),
  address TEXT,
  phone VARCHAR(20),
  emergency_contact_name VARCHAR(255),
  emergency_contact_phone VARCHAR(20),
  medical_information TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

**Columns:**
| Column | Type | Description |
|--------|------|-------------|
| id | UUID (PK) | Unique student profile identifier |
| user_id | UUID (FK) | References auth.users(id) - the student user (UNIQUE) |
| school_id | UUID (FK) | References schools(id) - student's school |
| roll_number | VARCHAR(50) | Student's roll/registration number |
| date_of_birth | DATE | Student's date of birth |
| gender | VARCHAR(20) | Gender (M/F/Other) |
| blood_group | VARCHAR(10) | Blood group (A+, B-, etc.) |
| address | TEXT | Student's residential address |
| phone | VARCHAR(20) | Student's phone number |
| emergency_contact_name | VARCHAR(255) | Emergency contact person name |
| emergency_contact_phone | VARCHAR(20) | Emergency contact phone number |
| medical_information | TEXT | Medical conditions/allergies |
| created_at | TIMESTAMP | Creation timestamp |
| updated_at | TIMESTAMP | Last update timestamp |

**Indexes:**
- idx_student_profiles_id (id)
- idx_student_profiles_user_id (user_id)
- idx_student_profiles_school_id (school_id)

**Relationships:**
- user_id → auth.users(id) (UNIQUE - one student per auth user)
- school_id → schools(id)

---

### 6. STUDENT_PARENTS TABLE
**Purpose:** Links students with their parent(s)/guardian(s) and defines permissions

```sql
CREATE TABLE student_parents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
  parent_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  relationship VARCHAR(50) NOT NULL,
  is_primary_contact BOOLEAN DEFAULT FALSE,
  can_view_attendance BOOLEAN DEFAULT TRUE,
  can_view_results BOOLEAN DEFAULT TRUE,
  can_view_announcements BOOLEAN DEFAULT TRUE,
  can_message_teacher BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_student_parent UNIQUE(student_id, parent_user_id)
);
```

**Columns:**
| Column | Type | Description |
|--------|------|-------------|
| id | UUID (PK) | Unique relationship identifier |
| student_id | UUID (FK) | References student_profiles(id) |
| parent_user_id | UUID (FK) | References auth.users(id) - the parent user |
| relationship | VARCHAR(50) | Relationship to student (mother, father, guardian, other) |
| is_primary_contact | BOOLEAN | Whether this is primary contact for school |
| can_view_attendance | BOOLEAN | Permission to view attendance records |
| can_view_results | BOOLEAN | Permission to view grades/results |
| can_view_announcements | BOOLEAN | Permission to view class announcements |
| can_message_teacher | BOOLEAN | Permission to message teachers |
| created_at | TIMESTAMP | Creation timestamp |
| updated_at | TIMESTAMP | Last update timestamp |

**Constraint:**
- Unique(student_id, parent_user_id) - One parent per relationship

**Indexes:**
- idx_student_parents_id (id)
- idx_student_parents_student_id (student_id)
- idx_student_parents_parent_user_id (parent_user_id)

**Relationships:**
- student_id → student_profiles(id)
- parent_user_id → auth.users(id)

---

## Attendance Tracking Tables

### 7. CLASS_ATTENDANCE TABLE
**Purpose:** Records daily attendance of students in classes

```sql
CREATE TABLE class_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  status VARCHAR(50) NOT NULL,
  marked_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  remarks TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_attendance UNIQUE(class_id, student_id, attendance_date)
);
```

**Columns:**
| Column | Type | Description |
|--------|------|-------------|
| id | UUID (PK) | Unique attendance record identifier |
| class_id | UUID (FK) | References classes(id) - the class |
| student_id | UUID (FK) | References auth.users(id) - the student |
| attendance_date | DATE | Date of attendance mark |
| status | VARCHAR(50) | Attendance status: present, absent, late, excused, half_day |
| marked_by | UUID (FK) | References auth.users(id) - teacher who marked attendance |
| remarks | TEXT | Additional remarks/notes |
| created_at | TIMESTAMP | Creation timestamp |
| updated_at | TIMESTAMP | Last update timestamp |

**Constraint:**
- Unique(class_id, student_id, attendance_date) - One record per student per class per day

**Relationships:**
- class_id → classes(id)
- student_id → auth.users(id)
- marked_by → auth.users(id)

---

### 8. ATTENDANCE_REPORTS TABLE
**Purpose:** Stores pre-calculated attendance summaries (monthly/semester)

```sql
CREATE TABLE attendance_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  total_days INT DEFAULT 0,
  present_days INT DEFAULT 0,
  absent_days INT DEFAULT 0,
  late_days INT DEFAULT 0,
  excused_days INT DEFAULT 0,
  half_days INT DEFAULT 0,
  attendance_percentage NUMERIC(5, 2) DEFAULT 0.00,
  generated_at TIMESTAMP DEFAULT NOW(),
  created_at TIMESTAMP DEFAULT NOW()
);
```

**Columns:**
| Column | Type | Description |
|--------|------|-------------|
| id | UUID (PK) | Unique report identifier |
| student_id | UUID (FK) | References auth.users(id) |
| class_id | UUID (FK) | References classes(id) |
| period_start | DATE | Report period start date |
| period_end | DATE | Report period end date |
| total_days | INT | Total school days in period |
| present_days | INT | Number of present days |
| absent_days | INT | Number of absent days |
| late_days | INT | Number of late days |
| excused_days | INT | Number of excused days |
| half_days | INT | Number of half-day attendances |
| attendance_percentage | NUMERIC(5,2) | Calculated percentage (0.00 - 100.00) |
| generated_at | TIMESTAMP | When report was generated |
| created_at | TIMESTAMP | Creation timestamp |

**Relationships:**
- student_id → auth.users(id)
- class_id → classes(id)

---

## Database Relationships Diagram

```
auth.users (Supabase Auth)
    ├── 1:1 → profiles
    ├── 1:N → schools (owner_user_id)
    ├── 1:N → school_admins (user_id)
    ├── 1:N → classes (teacher_id)
    ├── 1:1 → student_profiles (user_id - unique)
    ├── 1:N → student_parents (parent_user_id)
    ├── 1:N → class_attendance (student_id & marked_by)
    └── 1:N → attendance_reports (student_id)

schools
    ├── 1:N → school_admins
    ├── 1:N → classes
    └── 1:N → student_profiles

classes
    ├── N:1 → schools
    ├── N:1 → users (teacher_id)
    ├── 1:N → class_attendance
    └── 1:N → attendance_reports

student_profiles
    ├── N:1 → schools
    ├── 1:1 → users (user_id)
    └── 1:N → student_parents

student_parents
    ├── N:1 → student_profiles
    ├── N:1 → users (parent_user_id)
```

---

## Data Types Used

| Type | Description | Examples |
|------|-------------|----------|
| UUID | Universally unique identifier | 550e8400-e29b-41d4-a716-446655440000 |
| VARCHAR(n) | Variable-length string with max length n | VARCHAR(255) for names |
| TEXT | Unlimited-length text | For descriptions, remarks |
| DATE | Date without time | YYYY-MM-DD |
| TIMESTAMP | Date and time with timezone | 2024-06-22 10:30:00 |
| INT | Integer number | For counts, years |
| BOOLEAN | True/False | For flags, permissions |
| NUMERIC(p,s) | Decimal number with p total digits, s decimals | NUMERIC(5,2) for percentages |
| JSONB | JSON binary format | For storing arrays/objects |

---

## Key Constraints & Rules

### Foreign Keys
- **Cascade Delete**: If a parent record is deleted, dependent records are automatically deleted
  - schools → school_admins, classes, student_profiles
  - student_profiles → student_parents
  - classes → class_attendance, attendance_reports

- **Set NULL on Delete**: Keeps records but clears the reference
  - schools.owner_user_id
  - classes.teacher_id

- **Restrict Delete**: Prevents deletion if dependent records exist
  - class_attendance.marked_by (teacher cannot be deleted if attendance records exist)

### Unique Constraints
- profiles.email - One email per profile
- schools.name - One school name
- schools.email - One school email
- schools.invite_code - Unique invite codes
- school_admins (school_id, user_id) - One admin per school per user
- student_profiles.user_id - One profile per auth user
- student_parents (student_id, parent_user_id) - One parent per student
- class_attendance (class_id, student_id, attendance_date) - One attendance mark per student per class per day

### Row Level Security (RLS)
- Currently DISABLED on most tables for testing purposes
- Can be re-enabled with appropriate policies for production

---

## Indexes for Performance

### By Table:
**profiles:**
- idx_profiles_id
- idx_profiles_email
- idx_profiles_role

**schools:**
- idx_schools_id
- idx_schools_name
- idx_schools_email
- idx_schools_address
- idx_schools_status
- idx_schools_subscription_plan
- idx_schools_invite_code

**school_admins:**
- idx_school_admins_id
- idx_school_admins_school_id
- idx_school_admins_user_id
- idx_school_admins_is_active

**classes:**
- idx_classes_id
- idx_classes_school_id
- idx_classes_teacher_id

**student_profiles:**
- idx_student_profiles_id
- idx_student_profiles_user_id
- idx_student_profiles_school_id

**student_parents:**
- idx_student_parents_id
- idx_student_parents_student_id
- idx_student_parents_parent_user_id

---

## Migration Files

The schema was created through the following migration files (in order):
1. `0001_initial_schema.sql` - Initial tables
2. `0020_school_management_extensions.sql` - School management
3. `0028_vindi_edu_complete_integration.sql` - Full integration with attendance & announcements
4. `0030_recreate_schools_with_complete_schema.sql` - Schema refinement
5. `0033_complete_vindiedu_setup.sql` - Complete setup
6. `0034_clean_slate_vindiedu.sql` - Latest clean slate (current active schema)

---

## Common Queries

### Get all students in a school:
```sql
SELECT sp.*, u.email, p.full_name
FROM student_profiles sp
JOIN auth.users u ON sp.user_id = u.id
JOIN profiles p ON u.id = p.id
WHERE sp.school_id = 'school-uuid';
```

### Get attendance for a specific class:
```sql
SELECT ca.*, u.email, p.full_name
FROM class_attendance ca
JOIN auth.users u ON ca.student_id = u.id
JOIN profiles p ON u.id = p.id
WHERE ca.class_id = 'class-uuid'
ORDER BY ca.attendance_date DESC;
```

### Get attendance percentage for a student:
```sql
SELECT attendance_percentage, period_start, period_end
FROM attendance_reports
WHERE student_id = 'student-uuid'
ORDER BY period_end DESC
LIMIT 1;
```

### Get parents of a student:
```sql
SELECT sp.*, u.email, p.full_name, sp_rel.relationship
FROM student_parents sp_rel
JOIN auth.users u ON sp_rel.parent_user_id = u.id
JOIN profiles p ON u.id = p.id
JOIN student_profiles sp ON sp_rel.student_id = sp.id
WHERE sp.user_id = 'student-uuid';
```

### Get all teachers in a school:
```sql
SELECT DISTINCT c.teacher_id, u.email, p.full_name
FROM classes c
JOIN auth.users u ON c.teacher_id = u.id
JOIN profiles p ON u.id = p.id
WHERE c.school_id = 'school-uuid'
AND c.teacher_id IS NOT NULL;
```

---

## Notes

- Teachers are managed through the `classes` table with `teacher_id` field, not a separate table
- All user IDs reference Supabase's `auth.users` table
- Current schema has RLS disabled for testing - enable in production
- Attendance tracking supports multiple status types: present, absent, late, excused, half_day
- Student-parent relationships support granular permission controls
- Schools have configurable limits: max_students, max_classes, max_teachers
- Subscription plans can be: basic, premium, enterprise
