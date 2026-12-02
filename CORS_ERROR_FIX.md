# Quick Fix: CORS Error for OpenAI API

## The Problem

You're seeing this error:
```
Access to fetch at 'https://api.openai.com/v1/chat/completions' from origin 'http://localhost:8080' 
has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present
```

## The Solution (30 seconds)

### Run Both Frontend & Backend Together

**In your terminal:**
```bash
npm run dev:full
```

This starts:
1. ✅ Frontend development server (http://localhost:5173 or 8080)
2. ✅ Backend Express server (http://localhost:5000)

**That's it!** The error should disappear.

---

## Why This Happens

```
❌ BEFORE (with error):
Your Browser → tries to call OpenAI API directly → CORS blocks it ❌

✅ AFTER (no error):
Your Browser → calls Backend Server (same origin, no CORS) → Backend calls OpenAI (no CORS) ✅
```

---

## What's Happening Behind the Scenes

1. **Frontend** tries to call backend at `http://localhost:5000/api/vindi-edu/generate`
2. If backend doesn't respond, frontend falls back to calling OpenAI directly
3. Browser blocks the direct OpenAI call (CORS policy)
4. **The fix:** Keep the backend running so step 2 never happens!

---

## File Structure

```
server.ts                                    ← Express backend server
├── api-handlers/
│   └── vindi-edu-generate.ts               ← OpenAI proxy endpoint
└── (runs on port 5000)

src/lib/openai.ts                           ← Frontend tries backend first
└── Falls back to direct API if backend down
```

---

## Running the Backend Separately (If Needed)

**Terminal 1 - Frontend:**
```bash
npm run dev
```

**Terminal 2 - Backend:**
```bash
npm run server
```

---

## Verify It's Working

### In Browser Console (F12):
Should see:
```
📡 Attempting to reach backend at: http://localhost:5000
✅ Generated 250 tokens for test
```

Should NOT see CORS errors.

### In Terminal:
Backend should show:
```
📚 Vindi-Edu AI Generation Request: type=test, subject=Math, topic=Algebra
✅ Generated 250 tokens for test
```

---

## Environment Setup

✅ Already configured in `.env.local`:
- `VITE_OPENAI_API_KEY` - OpenAI credentials
- `VITE_BACKEND_URL` - Defaults to `http://localhost:5000` (no need to change)

---

## Quick Troubleshooting

| Problem | Solution |
|---------|----------|
| `Error: connect ECONNREFUSED` | Backend not running. Run `npm run dev:full` |
| `Cannot reach backend` | Port 5000 in use. Kill process or change port |
| Still seeing CORS errors | Clear browser cache (Ctrl+Shift+Delete) and refresh |
| Backend won't start | Check Node.js is installed: `node --version` |

---

## That's All!

Just run:
```bash
npm run dev:full
```

Everything else is already set up. The backend handles OpenAI securely and your frontend will work without CORS errors!
