# Talent AI web app

The Next.js dashboard and public pages for Talent AI. The [project README](../../README.md) explains the product, and [`CLAUDE.md`](../../CLAUDE.md) has the conventions and design rules.

## Run it locally

1. Copy `.env.local.example` to `.env.local` and fill in the values.
2. Start the API from `apps/api`: `uvicorn app.main:app --reload --port 8010`
3. In this folder:

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

## Check it before you push

```bash
npx tsc --noEmit
npm run lint
npm run build
```

Vercel deploys a push to `main` on its own. Live-service notes are in [`docs/OPERATIONS.md`](../../docs/OPERATIONS.md).
