# Edge Function Setup Guide

## Overview

This guide explains how to set up and deploy the Supabase Edge Function for file uploads with OpenAI content generation.

---

## Prerequisites

- Supabase project set up
- Supabase CLI installed (`npm install -g supabase`)
- OpenAI API key
- Authenticated with Supabase (`supabase login`)

---

## File Structure

```
supabase/
└── functions/
    └── upload-file/
        └── index.ts          # Main edge function
```

---

## Setup Steps

### Step 1: Create Storage Bucket

You need to create a "files" storage bucket in Supabase:

1. Go to Supabase Dashboard
2. Select your project
3. Go to Storage in the left menu
4. Click "Create a new bucket"
5. Name it: `files`
6. Make it **public** so files can be downloaded
7. Click "Create bucket"

### Step 2: Set Environment Variables

Set up environment variables in your Supabase project:

```bash
# In Supabase Dashboard → Settings → Edge Functions

VITE_OPENAI_API_KEY=sk-your-openai-api-key-here
```

### Step 3: Create the Edge Function

The function is already created at `supabase/functions/upload-file/index.ts`

Deploy it using the Supabase CLI:

```bash
# Navigate to project root
cd vindi-edu

# Login to Supabase if not already logged in
supabase login

# Deploy the edge function
supabase functions deploy upload-file
```

### Step 4: Add Storage RLS Policies

You need to configure Row Level Security for the storage bucket:

1. Go to Supabase Dashboard
2. Storage → files bucket → Policies
3. Add policy for authenticated users to upload:

```sql
-- Allow authenticated users to upload files to their school folder
CREATE POLICY "Authenticated users can upload to school folder"
ON storage.objects
FOR INSERT
WITH CHECK (
  auth.role() = 'authenticated' AND
  bucket_id = 'files'
);

-- Allow authenticated users to download files
CREATE POLICY "Authenticated users can download files"
ON storage.objects
FOR SELECT
USING (
  auth.role() = 'authenticated' AND
  bucket_id = 'files'
);

-- Allow users to delete their own files
CREATE POLICY "Users can delete their own files"
ON storage.objects
FOR DELETE
USING (
  auth.role() = 'authenticated' AND
  bucket_id = 'files' AND
  owner = auth.uid()
);
```

---

## Usage

### In React Component

```tsx
import { useFileUpload } from '@/hooks/useFileUpload';

function MyComponent() {
  const { uploadFile, uploadProgress } = useFileUpload();

  const handleUpload = async (file: File) => {
    try {
      const result = await uploadFile(
        file,
        'syllabus', // file type
        'school-id-here',
        {
          description: 'Course syllabus',
          subject: 'Mathematics',
          gradeLevel: 'Grade 5',
        }
      );

      console.log('Upload successful:', result);
    } catch (error) {
      console.error('Upload failed:', error);
    }
  };

  return (
    <div>
      <input
        type="file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleUpload(file);
        }}
      />
      <p>Progress: {uploadProgress.progress}%</p>
    </div>
  );
}
```

---

## File Type Support

| Type | Description | Best For |
|------|-------------|----------|
| `syllabus` | Course syllabus | Course overviews |
| `curriculum` | Curriculum document | Grade-level curriculum |
| `textbook` | Textbook | Academic textbooks |
| `notes` | Course notes | Lecture notes |
| `lesson_plan` | Lesson plan | Individual lessons |
| `assignment` | Assignment | Homework/tests |
| `resource` | Learning resource | General resources |
| `other` | Other | Anything else |

---

## API Request Format

The edge function accepts POST requests with this format:

```typescript
{
  fileName: string;           // "syllabus.pdf"
  fileType: string;           // "syllabus"
  fileSize: number;           // 1024000
  schoolId: string;           // UUID of school
  description?: string;       // Optional description
  subject?: string;           // Optional subject
  gradeLevel?: string;        // Optional grade level
  base64Content: string;      // Base64 encoded file content
}
```

---

## API Response

Success response (200):
```json
{
  "success": true,
  "fileId": "uuid-here",
  "message": "File uploaded successfully. Content is being generated...",
  "file": {
    "id": "uuid",
    "school_id": "uuid",
    "uploaded_by": "uuid",
    "file_name": "syllabus.pdf",
    "status": "processing",
    "created_at": "2026-06-10T10:30:00Z"
  }
}
```

Error response (400/401/403):
```json
{
  "error": "Error message"
}
```

---

## Database Table Structure

The function creates records in the `files` table:

```sql
CREATE TABLE files (
  id UUID PRIMARY KEY,
  school_id UUID,
  uploaded_by UUID,
  file_name TEXT,
  file_type TEXT,
  file_size INTEGER,
  storage_path TEXT,
  description TEXT,
  subject TEXT,
  grade_level TEXT,
  status TEXT,                    -- 'processing', 'completed', 'error'
  generated_content TEXT,         -- AI-generated analysis
  generated_summary TEXT,         -- AI-generated summary
  key_topics TEXT[],             -- AI-extracted topics
  processing_error TEXT,         -- Error message if failed
  created_at TIMESTAMP,
  updated_at TIMESTAMP
)
```

---

## Content Generation Process

1. **File Upload** → Stored in Supabase Storage
2. **Database Record** → Created with `status: processing`
3. **Async Processing** → OpenAI analyzes file content
4. **Content Generation** → Summary, topics, and detailed analysis
5. **Database Update** → Record updated with `status: completed`
6. **Notification** → Available for teachers/admins to view

---

## Status Polling

To check file processing status:

```typescript
import { getFileStatus } from '@/hooks/useFileUpload';

const status = await getFileStatus(fileId);
// Returns: { status, generated_content, generated_summary, key_topics }
```

For continuous polling:

```typescript
import { watchFileStatus } from '@/hooks/useFileUpload';

const interval = watchFileStatus(fileId, (status, data) => {
  console.log('Status:', status);
  console.log('Data:', data);
});

// Stop polling when done
clearInterval(interval);
```

---

## Error Handling

The edge function handles several error scenarios:

| Error | Status | Cause | Solution |
|-------|--------|-------|----------|
| No auth header | 401 | User not authenticated | Login required |
| Unauthorized role | 403 | User is not teacher/admin | Must be teacher/admin |
| Missing fields | 400 | Invalid request body | Check all required fields |
| File upload failed | 400 | Storage error | Check file size (< 50MB) |
| OpenAI error | 500 | API key invalid/exhausted | Check API key, balance |

---

## Performance Considerations

- **Max file size**: 50MB
- **Processing time**: Usually 10-30 seconds depending on file size
- **Timeout**: Edge function has 600-second timeout
- **Concurrent uploads**: Limited by Supabase plan

---

## Security Notes

1. **Authentication**: Only authenticated users can upload
2. **Authorization**: Only teachers and admins can upload
3. **Storage path**: Files organized by school and user
4. **API keys**: Stored securely in Supabase environment variables
5. **RLS policies**: Row Level Security enforced on database

---

## Troubleshooting

### Edge Function Not Found
- Check deployment: `supabase functions list`
- Deploy again: `supabase functions deploy upload-file`

### 401 Unauthorized
- Ensure user is authenticated
- Check Auth token in Authorization header
- Verify Supabase session is active

### 403 Forbidden
- Check user role (must be teacher/admin/super)
- User must belong to school

### File Upload Failed
- Check file size (max 50MB)
- Verify storage bucket exists and is public
- Check storage RLS policies

### OpenAI Errors
- Verify API key is correct in environment variables
- Check OpenAI account has sufficient credits
- Check for rate limits

### Files Table Not Found
- Run `database.sql` to create tables
- Verify files table was created successfully

---

## Monitoring

Monitor your edge function using:

1. **Supabase Dashboard** → Functions → Logs
2. **View real-time logs** of function execution
3. **Check error messages** for debugging

---

## Examples

### Upload a Syllabus

```typescript
const file = document.querySelector('input[type="file"]').files[0];

const result = await uploadFile(
  file,
  'syllabus',
  schoolId,
  {
    subject: 'Mathematics',
    gradeLevel: 'Grade 5',
    description: 'Full year course syllabus',
  }
);

console.log('File ID:', result.fileId);
```

### Get Uploaded Files

```typescript
import { getSchoolFiles } from '@/hooks/useFileUpload';

const files = await getSchoolFiles(schoolId);

files.forEach(file => {
  console.log(file.file_name, file.status);
});
```

### Download File

```typescript
import { getFileDownloadUrl } from '@/hooks/useFileUpload';

const url = getFileDownloadUrl(storagePath);
// Use URL to download or embed
```

---

## Support

For issues or questions:

1. Check Supabase Function Logs
2. Review browser console for client errors
3. Check edge function code in `supabase/functions/upload-file/index.ts`
4. Verify database schema in `database.sql`

---

**Last Updated**: June 10, 2026  
**Status**: ✅ Ready for Deployment
