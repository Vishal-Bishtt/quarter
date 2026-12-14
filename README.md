# Quarter — Local Weekend Concierge

**Live App:** [quarter-rho.vercel.app](https://quarter-rho.vercel.app)

Quarter is a conversational local weekend concierge web application for planning neighborhood restaurants, coffee spots, parks, markets, and Saturday–Sunday itineraries tailored to your location, group size, timing window, and budget in Indian Rupees (`₹`–`₹₹₹₹`).

## Features

- **Welcome & Authentication**: Animated opening splash screen leading into Sign In / Sign Up with Google OAuth (PKCE) and email/password authentication (email verification and password reset) via Supabase Auth.
- **Server-Side Rate Limiting**:
  - **Concierge quota**: Enforces 10 requests per hour per verified user (`Authorization: Bearer <token>` verified via Supabase Auth), with a live remaining-request counter in the composer.
  - **Auth protection**: Sliding-window throttling on sign-in, sign-up, Google OAuth, and password reset attempts.
- **Persistent Workspace & Last 5 Chats**:
  - Top-bar **`+`** action starts a new conversation without clearing saved history or your pinned itinerary.
  - Stores each user's weekend brief, pinned itinerary (up to 40 stops), and last 5 chat sessions (up to 60 messages each) in Supabase Postgres (`public.user_profiles`, `public.chat_sessions`) with owner-only Row Level Security (RLS).
- **Weekend Brief**: Configure neighborhood or city (including live GPS coordinates or presets), group size, `₹`–`₹₹₹₹` budget tiers, timing windows, focus areas, and practical notes.
- **Weekend Plan Builder**: Pin recommended places or add custom stops to Saturday and Sunday slots (`Morning`, `Afternoon`, `Evening`), reorder stops, add notes, and ask the concierge to optimize the route.
- **Groq Model Picker**: Proxies chat completions server-side through the Groq API with a model selector.
- **Responsive Light & Dark Themes**: 1-pane mobile layout with bottom navigation, 2-pane tablet/laptop layout, and 3-pane desktop workspace.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, `motion/react`, `lucide-react`, `react-markdown`, `remark-gfm`, `@supabase/supabase-js`
- **Backend / Serverless API**: Express 4 (`server.ts` locally, `api/index.ts` on Vercel), Supabase Auth token verification (`server/auth.ts`)
- **Database & Auth**: Supabase Postgres with RLS, Supabase Auth (Google OAuth & Email/Password)
- **Inference**: Groq Chat Completions API (`GROQ_API_KEY`)

## Project Structure

```text
├── api/
│   └── index.ts                 # Vercel Serverless entry point exporting Express API
├── server/
│   ├── app.ts                   # Shared Express API routes (/api/*)
│   ├── auth.ts                  # Supabase Auth token & email confirmation verification
│   ├── groq.ts                  # Groq Chat Completions client & prompt builder
│   └── rateLimiter.ts           # Sliding-window rate limiters (chat & auth)
├── server.ts                    # Local dev (Vite middleware) & Node server
├── src/
│   ├── components/
│   │   ├── AuthPage.tsx         # Sign In / Sign Up & email verification gate
│   │   ├── BriefSidebar.tsx     # Recent 5 chats, Weekend Brief, account & theme
│   │   ├── ConciergeThread.tsx  # Chat thread, composer, quota indicator & mobile chats
│   │   ├── ErrorBoundary.tsx    # Top-level React error boundary
│   │   ├── GroundedPlaceList.tsx# Recommended place cards
│   │   ├── ItineraryPanel.tsx   # Saturday / Sunday plan builder
│   │   ├── ModelPicker.tsx      # Groq model selector
│   │   ├── TopBar.tsx           # 3-zone header (+ new chat) & mobile bottom nav
│   │   └── WelcomeSplash.tsx    # Opening welcome transition
│   ├── data/presets.ts          # Neighborhood presets, Rupee budget tiers & prompts
│   ├── lib/
│   │   ├── supabase.ts          # Supabase client initialization & auth helpers
│   │   └── supabaseStore.ts     # User workspace & last-5-chats persistence
│   ├── types/concierge.ts       # Shared TypeScript interfaces
│   ├── App.tsx                  # Auth flow, state hydration & responsive layout
│   ├── index.css                # Tailwind v4 theme tokens & typography
│   └── main.tsx                 # App entry wrapped in ErrorBoundary
├── vercel.json                  # Vercel build, SPA & /api/* rewrites config
└── .env.example                 # Environment variable template
```

## Environment Variables

Copy `.env.example` to `.env` for local development and configure the same variables in Vercel:

| Variable | Required | Description |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Yes | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Yes | Supabase publishable (or anon) API key |
| `VITE_APP_URL` | No | Public app origin used for auth redirects (defaults to `https://quarter-rho.vercel.app`) |
| `GROQ_API_KEY` | Yes | Server-side Groq API key (never exposed to the browser) |
| `GROQ_MODEL` | No | Optional default Groq model ID override |
| `PORT` | No | Local server port (defaults to `3000`) |

## Running Locally

```bash
npm install
cp .env.example .env
npm run dev
```

The app runs on `http://localhost:3000` with both the Vite frontend and Express `/api/*` routes served together.

To type-check and build:

```bash
npm run lint
npm run build
```

## Deployment (Vercel + Supabase Auth)

1. **Vercel**: Connect the repository (`vercel.json` configures `npm run build`, `dist`, and `/api/*` rewrites) and add `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_APP_URL`, and `GROQ_API_KEY` under **Project Settings → Environment Variables**.
2. **Supabase Auth**:
   - Under **Authentication → URL Configuration**, set **Site URL** to `https://quarter-rho.vercel.app` and add `https://quarter-rho.vercel.app/**` to **Redirect URLs**.
   - Under **Authentication → Sign In / Providers → Google**, enable Google and set your Google OAuth **Client ID** and **Client Secret**.
3. **Google Cloud Console**:
   - Add `https://quarter-rho.vercel.app` and `https://<project-ref>.supabase.co` to **Authorized JavaScript origins**.
   - Add `https://<project-ref>.supabase.co/auth/v1/callback` to **Authorized redirect URIs**.
