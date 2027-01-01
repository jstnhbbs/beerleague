# Beer League Almanac

Interactive fantasy football league history for Beer League — manager rankings, season standings, championships, dues tracking, and admin tools.

Built with Next.js, Drizzle ORM, and Turso.

## Features

- Manager rankings and career profiles
- Year-by-year season standings
- Championship history
- Playoff brackets, manager comparisons, luck and schedule strength
- Draft history with grades, keeper value, waiver pickups and trades
- Record book, annual awards and written season recaps
- Player and lineup records from ESPN’s weekly rosters (2018 on)
- Shareable rivalry and title images
- Dues tracker for active managers
- Admin dashboard for league updates
- Legacy Google Sheets archive (admin only)

## Getting Started

Install dependencies:

```bash
npm install
```

Copy environment variables:

```bash
cp .env.example .env
```

Fill in your Turso credentials and admin settings in `.env`, then push the schema:

```bash
npm run db:push
```

Import league history from the spreadsheet (optional):

```bash
npm run import
```

Run the dev server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment Variables

| Variable | Description |
|----------|-------------|
| `TURSO_DATABASE_URL` | Turso/libSQL database URL |
| `TURSO_AUTH_TOKEN` | Turso auth token |
| `ADMIN_SESSION_SECRET` | Secret for signing admin session cookies |
| `ADMIN_PASSWORD_PAUL` | Initial password for Paul (seed script only) |
| `ADMIN_PASSWORD_GARRETT` | Initial password for Garrett (seed script only) |
| `ADMIN_PASSWORD_JUSTIN` | Initial password for Justin (seed script only) |
| `SPREADSHEET_PATH` | Local path to import spreadsheet (import script only) |

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server |
| `npm run build` | Production build |
| `npm run db:push` | Sync schema to Turso |
| `npm run espn:sync` | Compare standings and matchups with ESPN (`-- --apply` saves) |
| `npm run espn:details` | Check drafts, transactions and weekly lineups from ESPN (`-- --apply` saves, `-- 2026` limits to one season) |
| `npm run migrate:dues` | Migrate legacy dues rows to the latest season |
| `npm run import` | Import spreadsheet data |
| `npm run seed:admins` | Create or reset commissioner admin accounts |
| `npm run seed:keepers` | Seed keeper tracker data |
| `npm run db:studio` | Open Drizzle Studio |

## ESPN review

For league 991537, configure ESPN_SWID and ESPN_S2 in the server environment only.
Keep the braces around SWID and the encoded cookie value intact. Restart the dev
server after changes. Signed-in admins can preview one season at /admin/espn.
No save action is exposed. The preview requires existing season entries and
reviewed team assignments in lib/espn.ts (2015 through 2026).

Run `npm run espn:rehearse` to test all years against a temporary local copy.
This reads season history and table definitions from the configured database.
The rehearsal excludes byes, retains undecided games with null scores, and
checks that repeating the preview produces no changes. It leaves existing
team names, playoff results, finishes and power ratings alone. Regular-season
changes adjust overall records by the same difference.

Run `npm run espn:sync` for a read-only summary. Differences from the
original screenshot matrix are historical comparisons, not pending changes.
Use `npm run espn:sync -- --apply` to back up the affected data under
`.espn-backups/`, apply the 12 reviewed seasons in a transaction and verify.
Head-to-head and manager profiles count all decided games including
consolation games, using ESPN's winner for postseason tiebreakers.
The deployment build runs db:push. ESPN credentials are only needed for
the admin preview and sync commands.

## Deployment (Vercel)

This app is deployed on Vercel. GitHub Pages is no longer used.

1. Connect the GitHub repo to Vercel.
2. Set the environment variables listed above in the Vercel project settings.
3. Deploy from `main`.

The `vercel-build` script runs `db:push` before `next build`, so schema changes are applied automatically on deploy.

### Disable GitHub Pages

If this repo previously used GitHub Pages, disable it in GitHub:

**Settings → Pages → Source → None**

That prevents the old static site from staying live at `https://<username>.github.io/beerleague/`.

## Project Structure

- `app/` — Next.js App Router pages and API routes
- `components/` — Shared UI components
- `lib/` — Database, queries, auth, and stats
- `scripts/` — Data import utilities
