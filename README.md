# BLM Camp Map (California)

Personal map of where dispersed camping is generally allowed on BLM land in California.
A planning aid only: boundaries are approximate, and the BLM field office has the final word.

Spec and plan: `PLAN.md`. Data findings: `docs/data-notes.md`.

Requires Node 22.18+, then `npm install`.

To start: `npm run dev`, then open http://localhost:5173.

## Data

`npm run data:download` fetches the BLM layers (about 30 seconds); `npm run data:process` rebuilds `public/data/index.json` (about a minute). A failed run leaves the existing files alone.
