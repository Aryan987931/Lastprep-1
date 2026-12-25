# LastPrep
Last-minute exam study app: syllabus, Indian video finder, tracker, AI notes, recap tests and dashboard.

## Files
`index.html`, `style.css`, `app.js` (frontend), `api/index.js` (backend), `package.json`, `.gitignore`

## 1. Get free keys
- **Gemini:** create an API key in Google AI Studio (aistudio.google.com).
- **YouTube:** in console.cloud.google.com, create a project, enable *YouTube Data API v3*, create an API key.
- **Redis:** at upstash.com, create a Redis database and copy its REST URL and REST token.

Never write these keys in any file you upload.

## 2. Upload to GitHub
1. Sign in at github.com, click **+ > New repository**, name it `lastprep`, create it.
2. Click **uploading an existing file**.
3. Unzip the download, open the `lastprep` folder, select everything inside (including the `api` folder) and drag it in.
4. Click **Commit changes**. Check that `api/index.js` sits inside `api`. `.gitignore` may be hidden on your computer; add it with **Add file** if missing.

## 3. Publish with Vercel
GitHub Pages only serves static files, so it cannot run the backend or Redis. Vercel does, straight from your GitHub repo.
1. Sign in at vercel.com with GitHub.
2. **Add New > Project**, import `lastprep`, keep preset **Other**.
3. Add environment variables: `GEMINI_API_KEY`, `YOUTUBE_API_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (optional: `GEMINI_MODEL`).
4. Click **Deploy**. Your site is live. Every GitHub commit redeploys it.

## Good to know
- Data is saved in the user's browser. The name screen is not a secure login, and data does not sync between devices.
- "Indian" means the channel's country on YouTube is set to India, so there may be fewer than 5 results.
- YouTube's free quota allows roughly 99 new searches a day; cached repeats are free.
- Check AI notes and answers against your textbook.
