# 🎓 VindiEducation AI Setup Guide

## ✅ Prerequisites
- Node.js (v16+) installed
- npm or yarn
- OpenAI API key (from https://platform.openai.com/api-keys)

## 🚀 Quick Start (2 Steps)

### Step 1: Start the Backend Server
The backend server handles all AI API calls and proxies them to OpenAI (avoiding CORS issues).

```bash
# From the vindistream root directory
npm run server
```

**Expected output:**
```
🚀 Backend server running on port 5000
✅ All services validated successfully
```

If you see `ERROR: Failed to load environment variables`, make sure `.env.local` exists in the root directory.

### Step 2: Start the Frontend (in a new terminal)

```bash
# From the vindistream root directory
npm run dev
```

This starts the Vite dev server on `http://localhost:5000` (or another available port).

---

## 🔧 Configuration

### Backend URL
The frontend needs to know where the backend is running. This is configured in:
- **`src/components/vindi-edu/.env.local`** → `VITE_BACKEND_URL`

Default: `http://localhost:5000`

If your backend is on a different port or domain, update this value.

### OpenAI API Key
Both the main app and vindi-edu need the OpenAI API key:
- **`.env.local`** (root) → `VITE_OPENAI_API_KEY`
- **`src/components/vindi-edu/.env.local`** → `VITE_OPENAI_API_KEY`

Get your key from: https://platform.openai.com/api-keys

---

## 📝 Using AI Features

### AI Tutor (Teacher Dashboard)
1. Login with your teacher account
2. Go to "AI Tutor" tab
3. Ask any question
4. AI provides personalized tutoring

### AI ASSISTANCE (Student Dashboard)
1. Login with your student account
2. Go to "AI ASSISTANCE" tab
3. Enter assignment title/topic
4. Select assignment type (Essay, Research Paper, etc.)
5. (Optional) Add specific requirements
6. Click "Generate Assignment Ideas"
7. AI provides structured outline and content suggestions

### AI Test/Homework Generator (Teacher Dashboard)
1. Go to "AI Tutor" tab
2. Fill in: Subject, Grade, Topic, Difficulty
3. Click "Generate Content"
4. Copy and use the generated content

---

## 🐛 Troubleshooting

### Error: "Backend server not found"
**Cause:** Backend is not running  
**Solution:** 
1. Open a terminal
2. Run `npm run server` from the root directory
3. Verify output shows `🚀 Backend server running on port 5000`

### Error: "OpenAI API key is not configured"
**Cause:** Missing API key  
**Solution:**
1. Get key from https://platform.openai.com/api-keys
2. Add to `.env.local` (root): `VITE_OPENAI_API_KEY=sk-...`
3. Add to `src/components/vindi-edu/.env.local`: `VITE_OPENAI_API_KEY=sk-...`
4. Restart the backend server: `npm run server`

### Error: "Unexpected end of JSON input"
**Cause:** Response format issue  
**Solution:**
1. Check backend is running: `npm run server`
2. Check backend URL is correct in `src/components/vindi-edu/.env.local`
3. Check OpenAI API key is valid
4. Check server console for error messages

### AI features not working
1. ✅ Backend running on port 5000?
2. ✅ OpenAI API key valid?
3. ✅ Frontend can reach backend (check browser Network tab in DevTools)?
4. ✅ Frontend shows error message? Read it carefully

---

## 📊 Testing the Connection

### Test Backend is Running
```bash
curl http://localhost:5000/api/academic/health
```

Expected response: `{"status":"ok"}`

### Test OpenAI API Key
In the browser console (after login), try:
```javascript
const response = await fetch('http://localhost:5000/api/vindi-edu/generate', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    type: 'tutor',
    subject: 'Math',
    grade: '5',
    topic: 'What is 2+2?'
  })
});
const data = await response.json();
console.log(data);
```

---

## 📦 File Structure

```
vindistream/
├── server.ts                           # Backend Express server
├── api-handlers/
│   └── vindi-edu-generate.ts          # AI generation endpoint
├── .env.local                          # Main env config (OpenAI key, etc)
└── src/
    └── components/
        └── vindi-edu/
            ├── .env.local              # Vindi-Edu specific config
            └── src/
                ├── components/
                │   ├── AIPanel.tsx     # AI Tutor UI
                │   └── dashboards/
                │       └── Student.tsx # Student dashboard with AI ASSISTANCE
                └── lib/
                    └── openai.ts       # OpenAI integration
```

---

## 🚢 Deployment

When deploying to production:
1. Set backend on your server (e.g., `api.myapp.com`)
2. Update `VITE_BACKEND_URL` in env config
3. Store `VITE_OPENAI_API_KEY` as a secret/environment variable
4. Ensure backend and frontend are on same domain or CORS is configured

---

## ✨ Features Overview

| Feature | Location | User Type | Status |
|---------|----------|-----------|--------|
| AI Tutor | Teacher/Student Dashboard | All | ✅ Live |
| AI ASSISTANCE | Student Dashboard | Students | ✅ Live |
| AI Test Generator | Teacher Dashboard | Teachers | ✅ Live |
| AI Homework | Teacher Dashboard | Teachers | ✅ Live |
| AI Lesson Planner | Teacher Dashboard | Teachers | ✅ Live |

---

## 📞 Support

If you encounter issues:
1. Check the troubleshooting section above
2. Look at browser console (F12 → Console tab)
3. Look at backend console output (`npm run server`)
4. Verify all environment variables are set
5. Check OpenAI API dashboard for usage and errors

---

**Happy learning! 🎓**
