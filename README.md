# FOMO — Social Decision App
A mobile-first React + Vite prototype for A/B community polls.

## Current state
- Responsive dark UI
- English, Hindi and Marathi interface strings
- Poll feed, category filter, create-poll dialog, one vote per poll in browser
- Browser-only localStorage persistence
- No production authentication, remote database, uploads, comments, admin moderation or server-side voting yet

## Run
`npm install`
`npm run dev`

## Build
`npm run build`

## Deploy on Cloudflare Pages
- Framework preset: Vite
- Build command: `npm run build`
- Build output directory: `dist`
- Root directory: `/`

This is a preview, not ready for public production use. Demo vote counts are illustrative, and current votes are local to one browser. Add Supabase Auth, secure server-side vote validation, RLS, rate limiting, reporting and moderation before a public launch.
