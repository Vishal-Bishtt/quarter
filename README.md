# Quarter — Local Weekend Concierge

Quarter is a conversational local weekend concierge web application that helps you plan neighborhood restaurants, coffee spots, parks, markets, and full Saturday–Sunday itineraries tailored to your location, group size, timing window, and budget in Indian Rupees (`₹`–`₹₹₹₹`).

## Features

- **Welcome & Authentication Flow**: Opens with an animated **Welcome to Quarter** splash screen that transitions smoothly into a dedicated Sign In / Sign Up experience.
- **Google Auth & Email/Password Sign-In**: Supports one-click Google Sign-In (`signInWithPopup`) as well as email/password sign-up with email verification and password reset, backed by Firebase Authentication.
- **Server-Side Rate Limiting**:
  - **Concierge quota**: Enforces a verified per-user limit of **10 requests per hour** via Firebase ID token verification (`Authorization: Bearer <token>`), with a live remaining-request counter in the composer.
  - **Auth protection**: Server-side sliding-window throttling on sign-in, sign-up, Google auth, and password reset endpoints to mitigate brute-force attempts.
- **Last 5 Chat History & Quick New Chat**:
  - Top-bar **`+`** action starts a fresh conversation without clearing your saved history or pinned weekend itinerary.
  - Automatically stores and syncs each user's **last 5 conversations**, weekend preferences, and pinned itinerary in Cloud Firestore with owner-only security rules (`firestore.rules`).
- **Tailored Weekend Brief**: Configure neighborhood/city (including live GPS coordinates or quick presets), group size, `₹`–`₹₹₹₹` budget tiers, timing windows, interests, and practical notes.
- **Weekend Plan Builder**: Pin recommended places or add custom stops to Saturday and Sunday slots (`Morning`, `Afternoon`, `Evening`), reorder stops, add notes, and ask the concierge to optimize your route.
- **Groq-Powered Models**: Proxies requests server-side through the Groq Chat Completions API with an animated model selector.
- **Responsive Design & Theme Support**: Full Light and Dark themes with a responsive 1-pane mobile (+ bottom tab bar), 2-pane tablet/laptop, and 3-pane desktop workspace.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, `motion/react`, `lucide-react`, `react-markdown` + `remark-gfm`
- **Backend / Serverless API**: Express 4 (shared between local `server.ts` and Vercel Serverless entry `api/index.ts`), `firebase-admin/auth` token verification
- **Database & Auth**: Firebase Authentication & Cloud Firestore (`firebase-applet-config.json`, `firestore.rules`)
- **Inference API**: Groq Chat Completions API (`GROQ_API_KEY`)

## Project Structure

```text
├── api/
│   └── index.ts                 # Vercel Serverless entry point exporting Express API
├── server/
│   ├── app.ts                   # Shared Express API routes (/api/*)
│   ├── auth.ts                  # Firebase ID token & email_verified verification
│   ├── groq.ts                  # Groq Chat Completions client & prompt builder
│   └── rateLimiter.ts           # Sliding-window rate limiters (chat & auth)
├── server.ts                    # Local dev (Vite middleware) & Node production server
├── src/
│   ├── components/
│   │   ├── AuthPage.tsx         # Sign In / Sign Up & email verification gate
│   │   ├── BriefSidebar.tsx     # Recent 5 chats, Weekend Brief, account & theme
│   │   ├── ConciergeThread.tsx  # Chat thread, composer, quota indicator & mobile chats
│   │   ├── ErrorBoundary.tsx    # Top-level React error boundary
│   │   ├── GroundedPlaceList.tsx# Recommended place cards
│   │   ├── ItineraryPanel.tsx   # Saturday / Sunday plan builder
│   │   ├── ModelPicker.tsx      # Animated Groq model selector
│   │   ├── TopBar.tsx           # 3-zone header (+ new chat) & mobile bottom nav
│   │   └── WelcomeSplash.tsx    # Opening "Welcome to Quarter" transition
│   ├── data/presets.ts          # Neighborhood presets, Rupee budget tiers & prompts
│   ├── lib/
│   │   ├── firebase.ts          # Firebase Web SDK & Firestore initialization
│   │   └── firestoreStore.ts    # User workspace & last-5-chats persistence
│   ├── types/concierge.ts       # Shared TypeScript interfaces
│   ├── App.tsx                  # Auth flow, state hydration & responsive layout
│   ├── index.css                # Tailwind v4 theme tokens & typography
│   └── main.tsx                 # App entry wrapped in ErrorBoundary
├── firestore.rules              # Owner-isolated Cloud Firestore security rules
├── firebase-blueprint.json      # Firestore schema blueprint
├── vercel.json                  # Vercel build, SPA & /api/* rewrites config
└── .env.example                 # Required environment variable template
```

## Environment Variables

Copy `.env.example` to `.env` for local development and set the same variables in Vercel:

| Variable | Required | Description |
| --- | --- | --- |
| `GROQ_API_KEY` | Yes | Server-side Groq API key (never exposed to the browser) |
| `GROQ_MODEL` | No | Optional default Groq model ID override |
| `PORT` | No | Local server port (defaults to `3000`) |

## Running Locally

```bash
npm install
npm run dev
```

The app runs on `http://localhost:3000` with both the Vite frontend and Express `/api/*` routes served together.

To run type-checking and build a production bundle:

```bash
npm run lint
npm run build
```

## Deploying on Vercel via GitHub

This repository includes `vercel.json` and `api/index.ts` so both the Vite frontend and all `/api/*` endpoints deploy seamlessly on Vercel.

### 1. Push the project to GitHub

```bash
git init
git add .
git commit -m "Initial commit: Quarter weekend concierge"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

### 2. Import into Vercel

1. Go to [vercel.com/new](https://vercel.com/new) and sign in with GitHub.
2. Select your repository and click **Import**.
3. Vercel automatically detects `vercel.json`:
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. Open **Environment Variables** and add:
   - `GROQ_API_KEY` = your Groq API key
5. Click **Deploy**.

### 3. Configure Firebase for your Vercel Domain

1. Open the [Firebase Console](https://console.firebase.google.com/) for your project (`firebase-applet-config.json`).
2. Go to **Authentication → Settings → Authorized domains** and add your deployed Vercel domain (e.g., `your-app.vercel.app` and any custom domain) so Google Sign-In works in production.
3. Under **Authentication → Sign-in method**, ensure **Google** is enabled and enable **Email/Password** if you want email sign-ups.
4. Review and deploy `firestore.rules` before sharing your deployment broadly.

> **Note on Serverless Rate Limiting**: The built-in sliding-window rate limiter runs in-memory per Node.js serverless instance (`server/rateLimiter.ts`). For strict global rate limiting across high-traffic multi-region Vercel deployments, back the counters with an external store such as Upstash Redis or Vercel KV.
