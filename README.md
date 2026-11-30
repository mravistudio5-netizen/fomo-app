# FOMO — Social Decision App

React + Vite social decision platform prototype.

## Supabase setup
1. Open the Supabase project SQL Editor.
2. Run the complete SQL in `supabase/schema.sql`.
3. In Cloudflare Worker settings, add build-time environment variables:
   - `VITE_SUPABASE_URL` = your project URL
   - `VITE_SUPABASE_ANON_KEY` = your Supabase publishable key
4. Trigger a new deployment.

The publishable/anon key is intended for browser use. Never use a Supabase secret or service_role key in frontend code.

## Current feature status
- Existing demo frontend: poll cards, category filters, create-poll preview, browser-only demo votes.
- Supabase client and secure database schema are added in this version.
- The UI is not yet wired to Supabase auth/database; that is the next code milestone.
- Run SQL before enabling the database-backed client.
