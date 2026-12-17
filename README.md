<<<<<<< HEAD
# FixLoop AI

The Self-Learning Troubleshooting Intelligence Platform built around Hindsight persistent memory by Vectorize.

## Project Structure

- `client/` — React + Vite + Tailwind CSS + React Router frontend
- `server/` — Node.js + Express API foundation

## Phase 1 Foundation Setup

### 1. Backend (`server/`)
```bash
cd server
cp .env.example .env
npm install
npm run dev
```

### 2. Frontend (`client/`)
```bash
cd client
cp .env.example .env
npm install
npm run dev
```

### Environment Variables
- Never commit `.env` files containing real keys.
- Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `client/.env` when enabling authentication.
- Hindsight integration is intentionally deferred to later phases.
=======
# Fixloop-AI
AI-powered incident investigation and engineering memory platform
>>>>>>> a5978a632a4d9570badf7cd60d88f17075c6380e
