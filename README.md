# Regency Events Backstage

Installable web app (PWA) for Regency Events: jobs, events, portaloos, dry hire,
vehicles, equipment, crew, hours and H&S. Hosted on Netlify from the `main`
branch; data in Supabase (project "Regency Events App").

## Layout

| Path | What it is |
| --- | --- |
| `index.html` | The app shell and most of the app code |
| `*.js` (root) | Feature modules loaded at the end of `index.html` (dry hire, pay rates, QR labels, crew workflow, account approvals, …) |
| `cloud-records.js` | Per-record cloud sync, loaded in the page head |
| `quote-scan.js` | "Scan a quote" on New Event Job: reads a photo on the phone (free, no prices kept), fills the form, offers equipment matches |
| `ocr/` | Free open-source reader (tesseract.js + English data), loaded only when a quote is scanned; see ocr/README.md |
| `pdfjs/` | Free open-source PDF reader (pdf.js), loaded only when a PDF quote is chosen in the scanner; see pdfjs/README.md |
| `app-tutorials.js` + `tutorials/` | Built-in how-to guides (video + written steps) shown on the App Tutorials page. Add a guide by adding one entry in `app-tutorials.js` and its video in `tutorials/` |
| `quote-scan.js` (repeat quotes) | If a scanned quote has the same quote number as an existing booking, offers to update that booking (dates, quantities, new and dropped lines) instead of making a duplicate. |
| `quote-inbox.js` | Directors' Quotes inbox: quote PDFs emailed to a dedicated Gmail account (forwarded by a Google Apps Script to the `quote-inbox` function) wait here; opening one feeds it to the quote scanner. Also makes the setup code (only its hash is stored) |
| `crew-join.js` | Joining as new crew: QR invite screen, name/email/password sign-up, "waiting for approval" screen, director banner. Approving (account-approvals.js) creates the crew profile |
| `photo-storage.js` | Moves photos to Supabase Storage and resolves their links |
| `sleek-ui.css` | Final styling layer (buttons, header icons) — loaded last |
| `sw.js` | Service worker: offline cache and push notifications |
| `crew-heads/` | Crew avatar images |
| `casual-induction.html` | Public part-time crew induction page |
| `supabase/migrations/` | Database changes, in order |
| `supabase/functions/` | Supabase Edge Functions (`hire-agreement`, `backstage-push`, `backstage-daily-briefing`, `notify-new-signup`, `quote-inbox`) |
| `supabase/legacy-setup/` | Original setup SQL from before migrations were tracked (already applied) |

## Data and access

- Shared company data lives in `backstage_records`: one row per record (job, item,
  timesheet line, …) with a version number. Values that are not lists of records
  with text ids (settings, history, …) are rows in collection `_doc`.
- The app saves only changed records through `backstage_save_records()`; a record
  someone else changed first comes back as a conflict and their version is kept
  (yours is kept on the device under `regency_sync_conflicts_v1`).
- `cloud-records.js` does the sync. Each device keeps a baseline (versions and
  hashes) and fetches only rows changed since its last sync.
- `regency_state` is a read-only mirror rebuilt after every save, for the
  crew-request functions and the daily briefing.
- Photos are in the private `regency-photos` bucket (`photo-storage.js`).
- Only approved accounts can read or save it: a login linked to a crew profile
  (`backstage_crew_identity_links`) or a registered director
  (`regency_casual_hs_directors`).
- Directors approve new logins in **Crew Management → Account Approvals**.

## Deploying

Push to `main` and Netlify publishes automatically. When changing a feature
file, bump its `?v=` in `index.html` and the matching entry in `sw.js` so
phones pick up the new version.
