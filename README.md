# CrestBid — Cricket Player Auction Management App

Full-featured Cricket Player Auction web application built with React, TypeScript, Vite, Tailwind CSS, and Firebase (Auth, Firestore, Storage).

## Features
- **Tournament Management**: Multi-tournament isolated setup with custom branding, dates, squad caps, currency, and starting purse.
- **Team & Purse Management**: Full franchise CRUD, team owner invites, **total purse pool & player spend summary**, bulk **Set All Teams Purse**, and per-team **Adjust Purse** (add, deduct, or set starting purse) with real-time remaining balance validation.
- **Player & Base Price Management**: Add/edit/bulk upload players (`.xlsx`/`.csv` + ZIP photos), **base price pool & spend vs base premium summary**, dedicated **Sold Price** column, bulk editing, and **inline click-to-edit base prices**.
- **Player Categories & Auction Rules**: Custom tiers with default base prices, bid increments, per-team caps, and one-click **Sync Starting Purse to All Teams**.
- **Live Auction Room, Team Owner Desk, Public Spectator & Broadcast Views**: Real-time bidding with atomic Firestore transactions, timer calibration (`/api/server-time`), undo support, LED display screen (`/auction/:id/display`), and OBS overlay (`/auction/:id/obs`).
- **Reports & Exports**: 14 downloadable Excel/CSV reports.

## Deploy from GitHub to Vercel

This project includes `vercel.json` (SPA routing + asset headers) and serverless endpoints (`/api/server-time.ts`, `/api/health.ts`), so deploying from GitHub to Vercel takes just a few clicks:

1. **Push this repository to GitHub** (using the GitHub sync button or `git push`).
2. **Import the repo in Vercel**:
   - Go to [vercel.com/new](https://vercel.com/new) and select your GitHub repository.
   - Vercel automatically detects Vite from `vercel.json`:
     - **Framework Preset**: `Vite`
     - **Build Command**: `npm run build`
     - **Output Directory**: `dist`
     - **Install Command**: `npm install`
   - Click **Deploy**.
3. **Add your Vercel domain to Firebase Auth (required for Google Sign-In)**:
   - Open [Firebase Console](https://console.firebase.google.com/) → select your project (`firebase-applet-config.json` → `projectId`).
   - Go to **Authentication → Settings → Authorized domains**.
   - Click **Add domain** and paste your Vercel domain (e.g., `your-app.vercel.app`).
4. **Deploy Firestore rules** (if deploying to a different Firebase project):
   ```bash
   npx firebase deploy --only firestore:rules
   ```

## Local Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```
