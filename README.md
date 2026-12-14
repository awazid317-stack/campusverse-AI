# CAMPUSVERSE AI

**Learn Smarter. Compete Better. Grow Together.**

CAMPUSVERSE AI is a full-stack intelligent student learning ecosystem built with **React + TypeScript**, **Tailwind CSS v4**, **Express**, **Firebase (Firestore + Auth)**, **Recharts**, and verified **Google Gemma 4** integration via the official `@google/genai` SDK.

## Key Modules

1. **Personalized Dashboard** — XP & level progress, learning streaks, completed challenges, average quiz score, weekly activity graph, weak topics needing attention, recommended challenges, and recent activity.
2. **AI Exam Arena** — Generate MCQs, coding prompts, short-answer, conceptual, numerical, and mixed assessments validated against strict Zod JSON schemas. Includes countdown timers, automatic & rubric grading, detailed explanations, retry incorrect flow, and saved exam history.
3. **Adaptive Learning Engine** — Deterministic performance rules (`<58%` Beginner reinforcement, `58%–81%` Intermediate practice, `82%+` across `2+` attempts Advanced escalation) paired with personalized study recommendations.
4. **AI Coding Lab** — Practice Python, C++, and Java problems with constraints, I/O examples, progressive hints (1–3), complexity estimates, and **safe static dry-run review** (arbitrary student code is never executed on the server).
5. **Campus AI Assistant** — Strictly grounded Q&A backed by admin-uploaded verified college documents in Firestore. Never fabricates dates, fees, contact details, or policies; declines unverified queries transparently.
6. **Gamification Hub** — Persistent Firestore leaderboard (all-time & weekly), daily learning challenges, achievement badges, and head-to-head Quiz Battle mode.
7. **Analytics Dashboard** — Subject-wise accuracy bars, score trend lines, study-time distribution, strong vs weak topics, and filterable quiz history.
8. **Profile & API Diagnostics** — Student identity editor, Google / Email auth management, and live server-side Gemma 4 endpoint verification probe.

## Official Gemma 4 API Verification

CAMPUSVERSE AI uses the official hosted Google AI Studio model IDs:
- `gemma-4-31b-it` (Dense 31B instruction-tuned — default)
- `gemma-4-26b-a4b-it` (Mixture-of-Experts 26B / 4B active — fast variant)

### Availability & Transparent Demo Mode
- On startup (and whenever you click **Verify API**), `/api/ai/status` explicitly probes `models/gemma-4-31b-it` and `models/gemma-4-26b-a4b-it` via `ai.models.get(...)`.
- The app **never silently substitutes another model**.
- If `GEMINI_API_KEY` is missing or the Gemma 4 endpoints are unavailable in your project/tier, the app switches cleanly to a clearly labelled **Demo Mode** banner explaining why live inference is offline.

## Installation & Local Setup

```bash
npm install
cp .env.example .env
```

Set the server-side variables in `.env` (or AI Studio **Settings → Secrets**):
```env
GEMINI_API_KEY="YOUR_GOOGLE_AI_STUDIO_KEY"
GEMMA_MODEL_ID="gemma-4-31b-it"
```

Start the full-stack dev server (Express API + Vite middleware on port 3000):
```bash
npm run dev
```

## Firebase Configuration & Security

- Firebase web config is loaded from `firebase-applet-config.json` with the explicit named Firestore database ID (`firestoreDatabaseId`).
- Security rules live in `/firestore.rules` (enforcing owner-scoped reads/writes, strict PII isolation between `/userProfiles` and `/leaderboard`, bounded payload limits, and verified admin-only writes to `/campusDocs`).
- **Google Sign-In** works out of the box. To also enable Email/Password registration, turn on *Email/Password* under **Firebase Console → Authentication → Sign-in method**.
- **Admin Knowledge Base:** The configured verified admin email in `firestore.rules` can publish/delete verified campus documents; students view verified records in read-only mode.

Please review and harden `firestore.rules` before sharing broadly in production.

## Production Build & Deployment

```bash
npm run build
NODE_ENV=production npm start
```
