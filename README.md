# IMPRES Field Performance Hub

A web app for district sales managers to record and track performance ratings from field visits with their sales representatives, and to coach them between visits.

Design: [docs/DESIGN.md](docs/DESIGN.md).

## Stack

Next.js (App Router) and TypeScript, PostgreSQL on Supabase, Tailwind CSS with shadcn/ui components, Recharts, zod, and the Anthropic SDK for the AI coaching assistant.

## Run it locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and fill in the values:
   - `DATABASE_URL`: Supabase → Connect → "Transaction pooler" (port 6543). Put it in double quotes if the password contains `#`. Leave it empty to run on browser storage only.
   - `SESSION_SECRET`: any random string of 32+ characters (the command is in `.env.example`).
   - `ANTHROPIC_API_KEY` (optional): enables the AI coach; without it the app uses rule-based suggestions.
3. Create the tables: open Supabase → SQL Editor, paste [supabase/schema.sql](supabase/schema.sql), and run it. It is safe to run again.
4. Start the app:
   ```bash
   npm run dev
   ```
   Open http://localhost:3000. The demo data loads by itself the first time.

## Demo accounts

Every account uses the password `Impres2026` (testing only).

| Role | Email | Sees |
|---|---|---|
| Manager | alex@impres.demo | Their team; records, edits, finalises and archives visits |
| Rep | sarah@impres.demo | Only their own finalised visits, no private notes |
| Director | jordan@impres.demo | The whole region, read-only |

The other reps sign in as their first name (`marcus@`, `priya@`, `david@`, `emilie@`, `james@`, `aisha@`, `ryan@impres.demo`). The accounts and demo data are defined in [src/lib/demo-data.ts](src/lib/demo-data.ts).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Production build |
| `npm start` | Run the production build |
| `npm run lint` | Lint |
