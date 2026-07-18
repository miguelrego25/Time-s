# Setup — from a fresh clone to a running dev environment

> Keep this file in sync with reality. Whenever a setup step changes (new env var, new
> dependency, new `db:*` script, a gotcha that cost time), update this file in the same
> commit. Deep rationale/history lives in `HANDOVER_FASE4.md`; this file is only the
> checklist to go from "I have the repo" to "I can develop and test".

## 0. Prerequisites

- **Node.js** — no version is pinned in `package.json` (`engines` is not set). Verified
  working with Node 24.x and 25.x. Install from nodejs.org if missing.
- **Windows only**: Node may not be on the PATH inside agent/CI shells even if it's on
  your interactive PATH. If `node`/`npm` are not found, prefix the session:
  - Bash: `export PATH="/c/Program Files/nodejs:$PATH"`
  - PowerShell: `$env:PATH = "C:\Program Files\nodejs;$env:PATH"`
- **npm registry may be blocked** in some sandboxes (TLS reset on `registry.npmjs.org`).
  If `npm install` fails with `ECONNRESET`, retry against the Yarn mirror:
  `npm install <pkg> --registry https://registry.yarnpkg.com` (do **not** add
  `--legacy-peer-deps` silently — if peer deps actually conflict, stop and ask).
- No Docker/external DB service required for local dev — Prisma's bundled local
  Postgres (`prisma dev`, PGlite-backed) is used instead. See §2.

## 1. Install dependencies

```bash
cd web
npm install
```

All app code lives under `web/`; the repo root only holds docs/design assets.

## 2. Environment variables

Copy `web/.env` if you don't already have one (it is **gitignored** — every clone needs
it created manually; there is no `.env.example` yet, so use the list below).

- `DATABASE_URL` — **required.** Points at the local Prisma Dev Postgres, see §3. Standard
  TCP Postgres URL, works with `@prisma/adapter-pg`.
- `SHADOW_DATABASE_URL` — **required** (schema is present, but see the §3 caveat). Second
  local Prisma Dev port.
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` — not needed for dev. Leave empty — Clerk runs in
  **keyless mode** locally and auto-generates dev credentials. Only needed for production
  keys.
- `CLERK_SECRET_KEY` — not needed for dev. Same as above. Never commit a real value.
- `NEXT_PUBLIC_CLERK_SIGN_IN_URL` / `SIGN_UP_URL` / `SIGN_IN_FALLBACK_REDIRECT_URL` /
  `SIGN_UP_FALLBACK_REDIRECT_URL` — **required.** Static values already in `.env`, just
  copy them (`/sign-in`, `/sign-up`, `/`, `/`).
- `RESEND_API_KEY` — not needed for dev. Leave empty to run in **mock mode** — publish
  notifications are logged to the server console instead of sent. Set to a real `re_...`
  key only to test actual email delivery.
- `EMAIL_FROM` — required only if `RESEND_API_KEY` is set. Defaults to
  `onboarding@resend.dev`, which only delivers to your own Resend account email — fine
  for local testing without domain verification.

Minimal working `.env` for local dev = `DATABASE_URL` + `SHADOW_DATABASE_URL` (from §3)
+ the four Clerk URL vars, everything else can stay `""`.

## 3. Local database (Prisma Dev)

1. Start the local Postgres server (long-running process, run it in the background):
   ```bash
   npm run db:dev
   ```
   Serves on `localhost:51214` (main) and `localhost:51215` (shadow), credentials
   `postgres/postgres`, database `template1`. These ports are stable per machine and
   already match the URLs documented in §2 — if you generate a fresh `.env`, keep the
   ports/credentials as-is unless `prisma dev` prints different ones.
2. Push the schema (fresh DB has no tables):
   ```bash
   npm run db:push
   ```
   **Do not use `npm run db:migrate` / `prisma migrate dev` locally** — it fails with
   `P1017` against this server's shadow-database flow (Prisma CLI 7.8 quirk). There are
   no versioned migrations yet; `db:push` is the only supported local workflow. This
   doesn't affect app runtime.
3. Generate the Prisma client:
   ```bash
   npx prisma generate
   ```
   Required after every clone and after any `schema.prisma` change. The generated
   client lives at `web/src/generated/prisma` (gitignored) and is imported as
   `@/generated/prisma/client` — **never** `@prisma/client` directly.
4. Seed demo data:
   ```bash
   npm run db:seed
   ```
   Must run **after** `db:push`, or it fails with `P2021 TableDoesNotExist`. Seeds 2
   stores (Downtown, Westside), 6 employees, and 3 auth-role test users (see §5).

   Re-running `db:seed` resets the current week's schedule for Downtown only; it does
   not touch other weeks or Westside's schedule state.

## 4. Run the app

```bash
npm run dev
```

Opens on `http://localhost:3000`. If a dev server is already running on `:3000`
(Next 16 detects this and aborts a second instance), don't start another — it hot-reloads
both code and `.env` changes.

**Caveat**: after changing `schema.prisma` + regenerating the client, or after setting
`RESEND_API_KEY` for the first time, a running `next dev` may keep a stale Prisma client
or stale env in memory (singleton on `globalThis`, HMR doesn't refresh it). Symptom:
`PrismaClientValidationError: Unknown argument '<newField>'`, or notifications still in
mock mode after adding a Resend key. Fix: restart `next dev`.

## 5. Test accounts / auth

Clerk runs in keyless mode — sign up with any email through the app's `/sign-up` page,
no external configuration needed. Auth↔app-user linking is **lazy and by email**: a
Clerk account only unlocks the app if its email matches a pre-seeded `User.email` row;
otherwise you get an "Account not set up yet" screen.

Seeded users you can sign up with (from `web/prisma/seed.ts`):

| Email | Role | Store |
|---|---|---|
| `miguel.m.rego@gmail.com` | ADMIN | none (sees all stores) |
| `manager.downtown@artisanbakeworks.test` | MANAGER | Downtown |
| (6 staff emails, see `seed.ts`) | EMPLOYEE | Downtown / Westside |

To exercise a different role without a second sign-up, edit your own `User` row's
`role`/`homeStoreId` via `npm run db:studio`.

## 6. Verify the setup works

Run these from `web/`, in order:

```bash
npx tsc --noEmit   # type check
npm run lint       # ESLint
npm test           # vitest — 47 tests expected green, incl. 18 scheduling-engine scenarios
npm run build      # production build — catches server/client boundary errors dev doesn't
```

`npm run build` and `npm run dev` shouldn't run at the same time (`.next` directory
contention on Windows) — stop the dev server before building.

## 7. Known environment gotchas (don't re-discover these)

- **Delete `web/.next` if the repo was copied/imported rather than freshly cloned.**
  A `.next` directory carried over from another machine/path makes Turbopack panic at
  runtime with `FATAL: ... Failed to write app endpoint /page — Next.js package not
  found` (server starts fine, then crashes when compiling pages). `.next` is
  gitignored so a normal clone never has this; a wholesale directory copy does.
  Fix: stop the dev server, `rm -rf web/.next`, start it again.
- **Sandboxed shells block localhost networking/port binding.** If `prisma dev`,
  `next dev`, `npm install`, or `curl localhost:...` fail mysteriously in an agent
  shell, the sandbox needs to be disabled for that command.
- **`middleware.ts` is `web/src/proxy.ts` in this Next.js version (16.2.10).** If you
  go looking for route-protection middleware and don't find it under the usual name,
  this is why — a Next 16 breaking change.
- This Next.js version has other breaking changes vs. most models' training data.
  Docs are vendored at `web/node_modules/next/dist/docs/` — consult them before writing
  Server Action or caching code.
- **Windows: keep the project root path short.** Turbopack writes generated files under
  `web/.next/dev/server/chunks/...` with long auto-generated names; combined with a deep
  project root this can exceed Windows' 260-char `MAX_PATH`, crashing `next dev` right
  after "Ready" with `TurbopackInternalError: path length ... exceeds max length of
  filesystem` (distinct from the stale-`.next` gotcha above — deleting `.next` doesn't
  fix this one). A zip extracted via "Extract All" can double-nest if the zip's own
  top-level folder shares the extraction target's name — check for that first. Fix:
  shorten the root path (remove redundant nesting, or move the project closer to the
  drive root) so the total path stays well under 260 chars.

## 8. Deploying (production)

**Not yet finalized** — this is Fase 6.3 of the project roadmap and hasn't been done.
When it happens, this section needs at minimum:
- A managed Postgres (Neon/Supabase/etc.) replacing local Prisma Dev; first deploy needs
  a real migration baseline since none exist yet (see §3).
- Real Clerk production keys (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`)
  instead of keyless mode.
- A real `RESEND_API_KEY` + verified sending domain for `EMAIL_FROM` if email
  notifications should actually deliver (otherwise it silently stays mock/log-only).
- `prisma generate` wired into the build/deploy script (Vercel does not run this
  automatically for a custom setup).

Update this section for real once 6.3 ships — until then, treat any production
deployment as unverified.
