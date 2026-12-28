# Deploying TermX Dash Studio as a Free 24/7 Public Website

Your project is already pre-configured with `render.yaml`, `Dockerfile`, `Procfile`, and `requirements.txt` for **zero-config 2-click deployment** on **Render.com** (Free Tier) or **Railway.app**.

## Option A — Render.com (Free Forever, 24/7 HTTPS URL)

1. **Create a free GitHub repo** at https://github.com/new (name it `termx-dash-studio`, leave it Public, do **not** check "Add README").
2. **Push your local repo** (already initialized and committed!) from PowerShell:
   ```powershell
   cd "c:\Users\greg\OneDrive\Desktop\new app\termx-dash-studio"
   git remote add origin https://github.com/<YOUR-USERNAME>/termx-dash-studio.git
   git branch -M main
   git push -u origin main
   ```
3. **Deploy on Render.com (Free):**
   - Sign in at https://dashboard.render.com with your GitHub account.
   - Click **New + → Blueprint** (or **New + → Web Service**).
   - Select your `termx-dash-studio` repo and click **Apply / Create Web Service**.
   - Render reads `render.yaml`, installs Python packages, builds the WAGON Bomb Boot animation, and gives you a live HTTPS link like:
     `https://termx-dash-studio.onrender.com`
   - *(Note: Render's Free Tier sleeps after 15 minutes of inactivity and wakes back up automatically in ~25 seconds when you visit the link.)*

## Option B — Railway.app (Instant Wake / Docker)

1. Push the same GitHub repo above.
2. Go to https://railway.app → **New Project → Deploy from GitHub Repo** → select `termx-dash-studio`.
3. Railway automatically detects the `Dockerfile`, builds it, and gives you a public HTTPS domain under **Settings → Networking → Generate Domain**.
