# Tetnaz Grafix website

The website for [Tetnaz Grafix](https://tetnazgrafix.co.ke/), a design, print and branding company in Nairobi. Built with Next.js 16 (App Router) and TypeScript, deployed on Vercel, with quote requests stored in Neon Postgres.

## Pages

| URL | Page |
| --- | --- |
| `/` | Home: hero slider, services, recent work, process, why us, clients |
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

## Homepage slider

The slides are in `heroSlides` in `lib/content.ts`. They autoplay every 6 seconds and pause on hover, focus or a hidden tab. Visitors can use the arrows, the dots, the keyboard arrow keys or a swipe on phones, and autoplay is off for anyone who has asked their device to reduce motion. The three slide images come from the original site's slider; the wording has been rewritten. The "Business Growth" image is cropped to remove an outdated phone number and email printed on the original flyer.

## Still needed from Tetnaz

- Social media links (Facebook and Instagram currently use the profiles linked from the original site).
- Opening hours, payment methods and typical turnaround times. They aren't on the original site, so the new site doesn't state them.
- A higher-resolution team photo (the current cut-out is 410×491).
- Permission to show each client logo, and any testimonials.
