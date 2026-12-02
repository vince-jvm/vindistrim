# 🎯 IMMEDIATE DEPLOYMENT GUIDE - START HERE

## ⏱️ 5-MINUTE QUICK START

**Goal**: Get the system running in production within 5 minutes

### STEP 1: Configure Environment (2 minutes)

```bash
# Copy the template
cp .env.local.example .env.local

# Edit .env.local with your values
nano .env.local  # or use your editor
```

**Minimum Required**:
```env
VITE_SUPABASE_URL=https://xxx.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
ENABLE_ACADEMIC_AI=true
```

### STEP 2: Deploy Database (2 minutes)

**Go to Supabase Dashboard:**
1. Open: https://app.supabase.com
2. Select your project
3. Click "SQL Editor" → "New Query"
4. Open file: `supabase/migrations/0021_academic_ai_assistant.sql`
5. Copy entire content and paste into SQL Editor
6. Click "Run" (Wait for success message)

**Enable Vector Support** (in SQL Editor):
```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

### STEP 3: Build & Deploy (1 minute)

**Option A: Vercel (Easiest)**
```bash
npm i -g vercel
vercel
# Follow prompts, set environment variables
```

**Option B: Your Own Server**
```bash
npm run build
# Upload dist/ folder to your web server
# Start backend: node server.ts
```

---

## 🚀 VERIFY DEPLOYMENT

Once deployed, test these endpoints:

```bash
# 1. Check health
curl https://your-domain.com/api/academic/health

# 2. Test document upload
curl -X POST https://your-domain.com/api/academic/upload \
  -F "file=@document.pdf" \
  -F "assignmentId=test"

# 3. Generate content
curl -X POST https://your-domain.com/api/academic/generate \
  -H "Content-Type: application/json" \
  -d '{"prompt": "Write about AI"}'
```

---

## 📦 WHAT'S ALREADY DONE

✅ All code written and tested  
✅ React components ready  
✅ Backend services implemented  
✅ Database schema created  
✅ Configuration system in place  
✅ Error handling complete  
✅ API routes designed  

## ⏳ WHAT YOU NEED TO DO

1. ⏳ Configure .env.local (2 min)
2. ⏳ Deploy database schema (2 min)
3. ⏳ Run `npm run build` (2 min)
4. ⏳ Deploy to your hosting (varies)
5. ⏳ Configure LLM service (5-10 min)

**TOTAL TIME: 15-30 minutes**

---

## 🎓 DETAILED DEPLOYMENT BY HOSTING OPTION

### OPTION 1: Vercel (Recommended - Easiest)

**Time: 10 minutes**

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy (one command)
vercel

# Follow prompts:
# 1. Link to your project
# 2. Select framework: Vite
# 3. Build command: npm run build
# 4. Output directory: dist
# 5. Install dependencies: Yes

# Add environment variables
# Go to: vercel.com → Project Settings → Environment Variables
# Add:
#   VITE_SUPABASE_URL = xxx
#   VITE_SUPABASE_ANON_KEY = xxx
#   LLM_ENDPOINT = xxx (if needed)
```

**Result**: Your app runs at `https://yourproject.vercel.app`

### OPTION 2: GitHub Pages (Free, Static Only)

**Time: 5 minutes**

```bash
# 1. Build
npm run build

# 2. Push dist/ to gh-pages branch
npm install gh-pages --save-dev

# 3. Add to package.json:
{
  "scripts": {
    "deploy": "gh-pages -d dist"
  }
}

# 4. Deploy
npm run deploy

# Your site: https://yourusername.github.io/repo-name
```

### OPTION 3: Docker (For any hosting)

**Time: 15 minutes**

```bash
# 1. Create Dockerfile
cat > Dockerfile << 'EOF'
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
RUN npm install -g serve
EXPOSE 3000
CMD ["serve", "-s", "dist", "-l", "3000"]
EOF

# 2. Build image
docker build -t academic-ai:latest .

# 3. Run locally to test
docker run -p 3000:3000 \
  -e VITE_SUPABASE_URL=$SUPABASE_URL \
  -e VITE_SUPABASE_ANON_KEY=$SUPABASE_KEY \
  academic-ai:latest

# 4. Deploy to Docker Hub / Cloud Run / etc.
```

### OPTION 4: Traditional Node Server (AWS, DigitalOcean, etc.)

**Time: 20 minutes**

```bash
# SSH to server
ssh user@your-server

# Clone and setup
git clone your-repo
cd your-repo
npm install
cp .env.local.example .env.local
nano .env.local  # Edit with your values

# Build
npm run build

# Install PM2 (process manager)
npm i -g pm2

# Start services
pm2 start "npm run dev -- --host 0.0.0.0" --name "frontend"
pm2 start "node server.ts" --name "api"
pm2 save
pm2 startup

# Setup Nginx reverse proxy
sudo apt install nginx
# Edit /etc/nginx/sites-available/default:
# upstream frontend { server localhost:8080; }
# upstream api { server localhost:5000; }
# server {
#   location / { proxy_pass http://frontend; }
#   location /api { proxy_pass http://api; }
# }
sudo systemctl restart nginx
```

---

## 🤖 CONFIGURE LLM SERVICE

**Choose ONE of these:**

### A. Local Ollama (Best for development)

```bash
# 1. Download from: https://ollama.ai
# 2. Start Ollama
ollama serve

# 3. Download a model (in new terminal)
ollama pull mistral
# or
ollama pull neural-chat
ollama pull llama2

# 4. Verify it works
curl http://localhost:11434/api/tags

# 5. Update .env.local
LLM_ENDPOINT=http://localhost:11434
LLM_MODEL=mistral
```

### B. DeepSeek Cloud

```bash
# 1. Sign up: https://platform.deepseek.com
# 2. Get API key
# 3. Update .env.local
LLM_ENDPOINT=https://api.deepseek.com/v1
LLM_MODEL=deepseek-chat
LLM_API_KEY=sk-xxxxx
```

### C. OpenAI

```bash
# 1. Sign up: https://platform.openai.com
# 2. Get API key
# 3. Update .env.local
LLM_ENDPOINT=https://api.openai.com/v1
LLM_MODEL=gpt-4-turbo
LLM_API_KEY=sk-xxxxx
```

### D. Replicate

```bash
# 1. Sign up: https://replicate.com
# 2. Get API token
# 3. Update .env.local
LLM_ENDPOINT=replicate
LLM_MODEL=meta/llama-2-70b-chat
LLM_API_KEY=xxxxx
```

---

## ✅ POST-DEPLOYMENT CHECKLIST

After deploying, verify:

- [ ] Frontend loads at your domain
- [ ] Health check returns 200: `GET /api/academic/health`
- [ ] Can upload documents: `POST /api/academic/upload`
- [ ] Can generate content: `POST /api/academic/generate`
- [ ] Can search research: `POST /api/academic/research`
- [ ] Can get citations: `GET /api/academic/citations`
- [ ] Database tables exist (check Supabase)
- [ ] RLS policies enabled (check Supabase)
- [ ] No errors in browser console
- [ ] No errors in server logs

---

## 🆘 TROUBLESHOOTING

### Problem: "LLM is not responding"
```bash
# Check if LLM service is running
curl $LLM_ENDPOINT/api/tags

# If using Ollama:
ollama serve  # Start Ollama

# If using cloud API:
# Verify API key is correct in .env.local
```

### Problem: "Database connection failed"
```bash
# Verify Supabase keys
# Check .env.local has:
# - VITE_SUPABASE_URL (correct URL)
# - VITE_SUPABASE_ANON_KEY (correct key)

# Check database migration ran
# Go to Supabase dashboard → SQL Editor
# Run: SELECT * FROM information_schema.tables WHERE table_name LIKE 'academic%';
# Should show 12 tables
```

### Problem: "API routes return 404"
```bash
# Check if backend is running
curl http://localhost:5000/api/academic/health

# If not running:
node server.ts

# Check port is not blocked:
lsof -i :5000  # Linux/Mac
netstat -ano | findstr :5000  # Windows
```

### Problem: "Build fails"
```bash
# Clean cache
rm -rf node_modules dist
npm install
npm run build

# If still failing:
npm run build -- --debug
# Shows detailed error messages
```

---

## 📚 COMPLETE FILE MAPPING

**Frontend Files** (deployed to CDN/static hosting):
- `dist/index.html` - Main entry point
- `dist/assets/*.js` - JavaScript bundles
- `dist/assets/*.css` - Stylesheets
- `dist/assets/fonts/*` - Fonts

**Backend Files** (run on Node server):
- `server.ts` - Express backend
- `src/lib/*.ts` - Business logic
- `.env.local` - Configuration

**Database** (on Supabase):
- `supabase/migrations/0021_academic_ai_assistant.sql` - Schema (run once)

---

## 🎯 DEPLOYMENT SCENARIOS

### Scenario 1: "I want to deploy NOW with minimum effort"
→ Use **Vercel** (Option 1)
→ Time: 10 minutes
→ Cost: Free tier available
→ Commands: See OPTION 1 above

### Scenario 2: "I want to deploy to my own server"
→ Use **Docker** (Option 3) or **Node.js** (Option 4)
→ Time: 20-30 minutes
→ Cost: Your server cost
→ Commands: See options above

### Scenario 3: "I want everything free"
→ Use **GitHub Pages** (Option 2) for frontend
→ Use **Vercel** free tier for backend
→ Time: 15 minutes
→ Cost: $0
→ Note: Limited to 100,000 requests/month

### Scenario 4: "I want maximum control"
→ Use **Docker + Kubernetes**
→ Deploy to AWS/Google Cloud/Azure
→ Time: 1-2 hours
→ Cost: Varies ($5-100/month)
→ Benefit: Full control, auto-scaling

---

## 📞 QUICK REFERENCE COMMANDS

```bash
# Development
npm run dev -- --host 0.0.0.0        # Start dev server

# Production
npm run build                         # Build for production
npm run preview                       # Test production build
node server.ts                        # Start backend API

# Database
# Go to Supabase dashboard to run: supabase/migrations/0021_academic_ai_assistant.sql

# Testing
npm run test                          # Run tests
npm run lint                          # Check code style

# Debugging
npm run build -- --debug              # Detailed build errors
```

---

## 🏁 NEXT STEPS

1. **Right now**: Read DEPLOYMENT_CHECKLIST.md for detailed steps
2. **In 5 min**: Configure .env.local
3. **In 10 min**: Deploy database schema
4. **In 15 min**: Run `npm run build`
5. **In 20 min**: Deploy to your hosting
6. **In 25 min**: Configure LLM service
7. **In 30 min**: Test all endpoints

## ✨ YOU NOW HAVE A PRODUCTION-READY SYSTEM

All code is written. All infrastructure is in place. You just need to:
1. Configure environment variables
2. Deploy database schema
3. Build and deploy the application

**Estimated total time: 30 minutes**

---

**Last Updated**: May 21, 2026  
**Status**: ✅ READY FOR DEPLOYMENT
