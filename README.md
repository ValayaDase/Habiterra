# HABITERRA

HABITERRA is a campus productivity application for students. It combines task planning, focused study sessions, learning review, progress analytics, and a persistent reward world in one application.

live link: https://habiterra-platform.vercel.app/

## Problem

Students often manage assignments, study time, learning review, and personal routines across separate tools. It can be difficult to choose a useful next task, sustain a study routine, and understand whether planned work matches the time actually available.

## Solution

HABITERRA provides one account-based workspace for planning and tracking study activity. It helps students organize tasks, run focus sessions, review learning material, and reflect on productivity patterns. Completing work can earn in-app coins and progress in a customizable island world.

## Main Features

- Email and password registration, sign-in, and password reset.
- Onboarding for student goals and availability.
- Task creation, prioritization, postponement, completion, and AI-assisted task breakdown.
- Focus sessions linked to tasks, with pause, resume, completion, and progress tracking.
- Learning topics, flashcards, review scheduling, and quiz attempts.
- Consistency check-ins and recovery missions.
- Analytics for focus, task completion, workload, and productivity patterns.
- An accountability mentor and recommendations grounded in student activity.
- An in-app wallet, achievements, marketplace, inventory, and persistent world builder.

## Decision Logic and AI

The application uses server-side rules and analytics to calculate task priorities, focus and workload summaries, study recommendations, learning review timing, rewards, and city placement validity. Analytics include explainable rules and trend calculations based on stored student activity.

Gemini is used for selected features such as mentor responses, task breakdown, and narrative explanations of calculated metrics. These requests use `GEMINI_API_KEY` on the backend. Where a feature has a deterministic fallback, the application can return fallback results when the key is absent or the AI service is unavailable. AI responses do not directly change the wallet or world state; state-changing actions are handled through application APIs.

## Technology

- **Frontend:** Next.js App Router, React, TypeScript, Tailwind CSS, TanStack Query, React Hook Form, Zod, Framer Motion, and Recharts.
- **Backend:** Node.js, Express, TypeScript, Mongoose, and MongoDB.
- **Authentication:** Email and password with bcrypt password hashing and signed authentication cookies. Google sign-in is not implemented.
- **AI:** Google GenAI SDK with Gemini, configured through a server-side API key.

## Repository Structure

```text
frontend/
  src/app/             Application routes and pages
  src/components/      Shared UI and world canvas components
  src/lib/              API client, asset registry, and utilities
  public/assets/        Local visual assets
backend/
  src/controllers/      HTTP request handlers
  src/models/           Mongoose data models
  src/routes/           API route registration
  src/services/         Application, analytics, and AI logic
  src/validators/       Request validation schemas
  src/tests/            Backend integration tests
```

## Run Locally

### Requirements

- Node.js and npm
- MongoDB running locally, or an accessible MongoDB connection string

### Backend

In a terminal:

```bash
cd backend
npm install
```

Copy `backend/.env.example` to `backend/.env` and set the values for your environment. Then start the API:

```bash
npm run dev
```

By default, the API listens on `http://localhost:5000`, and its health endpoint is `http://localhost:5000/api/health`.

### Frontend

In another terminal:

```bash
cd frontend
npm install
```

Copy `frontend/.env.example` to `frontend/.env.local` if you need to change the API address. Then start the web application:

```bash
npm run dev
```

By default, open `http://localhost:3000`.

## Configuration

### Backend (`backend/.env`)

| Variable | Purpose | Default or requirement |
|---|---|---|
| `PORT` | API listening port | `5000` |
| `NODE_ENV` | Runtime environment | `development` |
| `MONGODB_URI` | MongoDB connection string | Local `habiterra` database |
| `JWT_SECRET` | Secret used to sign authentication tokens | Required in production; use a private random value |
| `JWT_EXPIRES_IN` | Token lifetime | `7d` |
| `FRONTEND_URL` | Allowed frontend origin for credentialed API requests | `http://localhost:3000` |
| `GEMINI_API_KEY` | Gemini API key for optional AI features | Optional; AI-backed features may use fallbacks |
| `COOKIE_SECURE` | Whether authentication cookies require HTTPS | `false` locally; enable for HTTPS deployment |

### Frontend (`frontend/.env.local`)

| Variable | Purpose | Default |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Backend API base URL | `http://localhost:5000/api` |

Do not commit `.env`, `.env.local`, or secret API keys. The example files contain placeholders only.

## Tests and Checks

From `backend/`:

```bash
npm run typecheck
npm test
```

The backend test suite contains API journey, intelligence, and reward integration tests. It expects MongoDB to be available at the test connection configured in the test files.

From `frontend/`:

```bash
npm run lint
npx tsc --noEmit
```

The world coordinate conversion regression cases are in `frontend/src/lib/worldCoordinates.test.ts`.

GitHub Actions runs the backend and frontend audits, type checks, tests, and production build on pushes and pull requests to `main`.

## Deployment Notes

The repository contains the application source and local-development instructions. A public deployment URL and hosting-provider configuration are not defined here. To deploy the application, provide a reachable MongoDB database, configure the backend environment variables, set `FRONTEND_URL` to the deployed web origin, set `NEXT_PUBLIC_API_URL` to the deployed API base URL, and use HTTPS with secure cookies. Keep all private keys on the backend.

## Assumptions and Scope

- HABITERRA is designed for individual student productivity workflows; institutional single sign-on and campus system integrations are not included.
- Email/password accounts are the supported authentication method.
- Password reset tokens are returned only in development. Production email delivery is not configured, so production password reset requires an email provider integration before it can deliver reset links.
- Productivity insights are based on activity recorded in HABITERRA and should be interpreted as planning aids, not academic or health assessments.
- AI features are optional and may use deterministic fallback behavior when Gemini is not configured or unavailable.
- In-app coins and world items are application rewards, not monetary currency.
