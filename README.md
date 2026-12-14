# Regency Events Backstage

Installable web app (PWA) for Regency Events: jobs, events, portaloos, dry hire,
vehicles, equipment, crew, hours and H&S. Hosted on Netlify from the `main`
branch; data in Supabase (project "Regency Events App").

## Layout

| Path | What it is |
| --- | --- |
| `index.html` | The app shell and most of the app code |
| `*.js` (root) | Feature modules loaded at the end of `index.html` (dry hire, pay rates, QR labels, crew workflow, account approvals, …) |
| `sleek-ui.css` | Final styling layer (buttons, header icons) — loaded last |
| `sw.js` | Service worker: offline cache and push notifications |
| `crew-heads/` | Crew avatar images |
| `casual-induction.html` | Public part-time crew induction page |
| `supabase/migrations/` | Database changes, in order |
| `supabase/functions/` | Supabase Edge Functions (`hire-agreement`, `backstage-push`, `backstage-daily-briefing`) |
| `supabase/legacy-setup/` | Original setup SQL from before migrations were tracked (already applied) |

## Data and access

- Shared company data lives in `regency_state` (one JSON record).
- Only approved accounts can read or save it: a login linked to a crew profile
  (`backstage_crew_identity_links`) or a registered director
  (`regency_casual_hs_directors`).
- Directors approve new logins in **Crew Management → Account Approvals**.

## Deploying

Push to `main` and Netlify publishes automatically. When changing a feature
file, bump its `?v=` in `index.html` and the matching entry in `sw.js` so
phones pick up the new version.
