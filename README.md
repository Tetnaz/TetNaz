# Tetnaz Grafix website redesign

A redesigned homepage for [tetnazgrafix.co.ke](https://tetnazgrafix.co.ke/), built with Next.js (App Router) and TypeScript. It replaces the WordPress site.

## Run locally

```bash
pnpm install
pnpm dev        # http://localhost:3000
pnpm build      # production build (fully static)
```

## Where things are

| Path | What |
| --- | --- |
| `lib/content.ts` | All copy: phone, email, address, services, portfolio, process, values |
| `app/page.tsx` | Homepage sections |
| `app/globals.css` | Design tokens (colours, radius) and all styles |
| `components/` | Header (mobile menu), Gallery (filter + lightbox), QuoteForm (sends to WhatsApp) |
| `public/work/` | Portfolio photos, taken from the current site |
| `public/clients/` | Client logos |

## Homepage sections

1. Hero with WhatsApp quote and "See our work" buttons
2. Scrolling client logos
3. Eight service cards, each with a WhatsApp quote link
4. Filterable portfolio (Signage / Apparel / Drinkware / Gifts / Print) with a lightbox
5. Four-step process
6. About and values
7. Quote form that opens WhatsApp with the request already filled in, plus contact details
8. Floating WhatsApp button

## Still needed from Tetnaz

- Confirm the WhatsApp number. The site lists +254 112 514527; their flyers show 0718 832 551.
- Real Facebook, Instagram and X profile URLs (placeholders in `lib/content.ts`).
- A high-resolution team or studio photo.
- Permission to show each client logo, and any testimonials or job counts to add.
