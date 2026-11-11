# QuitBuddy

QuitBuddy is an Expo/React Native recovery application backed by a Fastify API and Supabase Auth, PostgreSQL, Row Level Security, and private Storage.

## Requirements

- Node.js 22
- npm
- Expo Go for device testing, or a modern browser for the web build
- Access to Supabase project `yrhjkzipdzycjevqepaf`

## Configure

```bash
cp backend-node/.env.example backend-node/.env
cp frontend/.env.example frontend/.env
```

Set the Supabase URL and publishable key in both files. Never place the Supabase service-role key or Razorpay secret in `frontend/.env`; those values are server-only.

## Run

Terminal 1:

```bash
cd backend-node
npm install
npm run dev
```

Terminal 2:

```bash
cd frontend
npm install
npm run web
```

Open `http://localhost:8081`. The API health endpoints are `http://127.0.0.1:3000/healthz` and `/readyz`.

## Verify

```bash
cd backend-node && npm run typecheck && npm test && npm run build
cd ../frontend && npm run lint && npx tsc --noEmit && npx expo-doctor
```

Database migrations are in `supabase/migrations`. Architecture, route parity, security controls, deployment guidance, and remaining external configuration are documented in `docs/PRODUCTION_READINESS_REPORT.md`.
