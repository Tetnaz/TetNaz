# Tetnaz Grafix website

The website for [Tetnaz Grafix](https://tetnazgrafix.co.ke/), a design, print and branding company in Nairobi. Built with Next.js 16 (App Router) and TypeScript, deployed on Vercel, with quote requests stored in Neon Postgres.

## Pages

| URL | Page |
| --- | --- |
| `/` | Home: hero, clients, services, recent work, process, why us |
| `/services` | All eight services, process and FAQ |
| `/services/[slug]` | One page per service: what we offer, related work, FAQ and quote form |
| `/work` | Full portfolio with filters and a lightbox |
| `/about` | Story, values, clients and process |
| `/contact` | Quote form, contact options, map and FAQ |
| `/admin` | Password-protected inbox of quote requests |

The site also includes `sitemap.xml`, `robots.txt`, a social share image, LocalBusiness structured data, a custom 404, and redirects from the old WordPress URLs (for example `/sevices` → `/services`).

## Quote requests

The quote form saves each request to the `quote_requests` table in Neon, gives the customer a reference such as `TG-0001`, and offers a button to send the same request on WhatsApp. If the database is unavailable, the customer can still send it on WhatsApp.

The table is created automatically on the first request. `db/schema.sql` has the same definition if you prefer to run it by hand.

View and manage requests at `/admin`: filter by status (new, contacted, quoted, won, lost), add notes, and call, WhatsApp or email the customer in one click.

## Environment variables

Set these in Vercel → Project → Settings → Environment Variables (see `.env.example`):

| Variable | Needed for |
| --- | --- |
| `DATABASE_URL` | Saving quotes. The Vercel–Neon integration sets it automatically. |
| `ADMIN_PASSWORD` | Turning on `/admin`. Without it, `/admin` is disabled. Username is `admin` unless `ADMIN_USER` is set. |
| `NEXT_PUBLIC_SITE_URL` | Optional. Defaults to `https://tetnazgrafix.co.ke`. |

## Run locally

```bash
pnpm install
cp .env.example .env.local   # then fill in the values
pnpm dev                     # http://localhost:3000
```

```bash
pnpm build && pnpm start     # production build
pnpm typecheck
```

## Editing content

All text, contact details, services, portfolio items and FAQs are in `lib/content.ts`. Photos are in `public/work/` and client logos in `public/clients/`. Styles and brand colours are in `app/globals.css`.

## Still needed from Tetnaz

- Real Facebook, Instagram and X profile URLs (add them to `business.socials` in `lib/content.ts`; empty ones are hidden).
- Confirm opening hours, payment methods and typical turnaround times shown on the site.
- A high-resolution team or studio photo.
- Permission to show each client logo, and any testimonials.
