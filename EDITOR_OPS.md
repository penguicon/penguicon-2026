# Editor ops

This repo includes a lightweight editor UI at `/edit-*` that submits changes to GitLab via Netlify Functions:

- YAML edits: `/.netlify/functions/edit-yaml` (`netlify/functions/edit-yaml.ts`)
- Page edits (Markdown body): `/.netlify/functions/edit-markdown` (`netlify/functions/edit-markdown.ts`)

## Environment variables

### Required

- `EDIT_SITE_TOKEN`
  - Shared secret required by both edit functions.
  - Editors paste this into the “Edit token” field.
- `GITLAB_TOKEN`
  - GitLab API token used to read/update files and (optionally) open merge requests.
- `GITLAB_PROJECT` or `GITLAB_PROJECT_ID`
  - GitLab project identifier used in API requests.

### Optional / defaults

- `EDIT_ALLOWED_ORIGINS`
  - Space- or comma-separated list of allowed `Origin` values for CORS.
  - `netlify.toml` sets this for deploys (`netlify.toml:8`).
- `GITLAB_API_BASE`
  - Defaults to `https://gitlab.com/api/v4`.
- `GITLAB_TARGET_BRANCH`
  - Defaults to `main`.
- `GITLAB_EDIT_FLOW`
  - When set to `commit` or `direct`, functions commit directly to `GITLAB_TARGET_BRANCH`.
  - Otherwise, functions create a branch + merge request.

### Netlify-provided (used for CORS allowlisting)

These are automatically considered allowed origins if present:

- `URL`
- `DEPLOY_URL`
- `DEPLOY_PRIME_URL`

### Local development

If `NETLIFY_DEV=true` (or `CONTEXT=dev`), the edit functions also allow:

- `http://localhost:8888`, `http://127.0.0.1:8888` (Netlify dev default)
- `http://localhost:8080`, `http://127.0.0.1:8080` (common local servers)

## Notes

- If the request `Origin` is not allowlisted, the function returns without CORS headers, so browser requests from that origin will fail.
- The editor can “remember” `EDIT_SITE_TOKEN` in `localStorage` when the checkbox is enabled.

## TypeScript type checking

`netlify/functions/` includes a scoped `tsconfig.json` with `strict: true` for the edit functions.

If you want CLI type checking, install `typescript` + `@types/node` and run:

`npx tsc -p netlify/functions/tsconfig.json --noEmit`

## Wouldattend ops

Suggested Sessions now supports anonymous `wouldattend` events with scheduled rollups:

- Submit event: `/.netlify/functions/wouldattend-submit`
- Read counts snapshot: `/.netlify/functions/wouldattend-bootstrap`
- Roll up events into snapshot (manual trigger): `/.netlify/functions/wouldattend-rollup`
- Scheduled rollup entrypoint: `wouldattend-rollup-scheduled` (`netlify/functions/wouldattend-rollup-scheduled.ts`, cron: `*/15 * * * *`)

No GitLab merge requests are involved in this flow. Events and snapshots are append-only Netlify form submissions.
Each rollup recomputes counts from the full event log, so approved changes do not depend on merge order.

Netlify form backends used by this feature:

- `wouldattend-events` (append-only event log)
- `wouldattend-snapshots` (periodic aggregated counts)

Hidden static forms live at:

- `/wouldattend-event/`
- `/wouldattend-snapshot/`

### Required environment variables

- `WOULDATTEND_HMAC_SECRET`
  - HMAC key used to hash voter cookies and sign events.
- `NETLIFY_ACCESS_TOKEN`
  - Required for `wouldattend-bootstrap` and `wouldattend-rollup` to read form submissions via Netlify API.
- `NETLIFY_SITE_ID`
  - Site identifier for Netlify API form lookup/read.

### Configuration in code

Wouldattend non-secret runtime settings now live in `netlify/functions/wouldattend-config.ts`:

- CORS allowlist
- Refresh interval (minutes)
- Bootstrap cache duration (ms)
- Scheduled rollup cron
- Fallback site base URL
