# Tetnaz Grafix website

The website and business system for [Tetnaz Grafix](https://tetnazgrafix.co.ke/), a design, print and branding company in Nairobi.

- **Framework:** Next.js 16 (App Router, TypeScript)
- **Hosting:** Vercel, which redeploys on every push to `main`
- **Database:** Neon Postgres (connected through Vercel). The site creates and updates its own tables on first use.
- **Payments:** ready for M-Pesa through Safaricom's Daraja API (payment prompts and till payments), **switched off until a Daraja account is added**. Until then, staff record payments on each order.
- **Admin:** `/admin`: orders and production, enquiries, invoicing and accounting, inventory, M-Pesa, online store prices and staff accounts

The admin, invoicing, accounting and inventory modules are ported from the Advanced Medical website and run on Neon instead of Supabase.

## Public pages

| URL | Page |
| --- | --- |
| `/` | Home: hero slider, services, recent work, process, clients |
| `/services`, `/services/[slug]` | All services, and one page per service with a quote form |
| `/shop`, `/shop/[slug]` | Online store: pick options, see an instant price, add to the order |
| `/shop/checkout` | Customer details, artwork upload, pay with M-Pesa |
| `/order/[token]` | The customer's private order page: payment status and production progress |
| `/work`, `/about`, `/contact` | Portfolio, about, contact and quote form |

## How an online order works

1. The customer configures a product (for example book printing: size, pages, paper, cover, binding, quantity) and sees the price instantly.
2. At checkout they enter their details and upload artwork (up to 4 MB).
   - **Without M-Pesa connected (current setup):** the order is saved as *Awaiting payment* and the customer is told the team will contact them. When they pay, staff click **Record a payment** on the order (cash, bank or an M-Pesa code).
   - **With M-Pesa connected:** the customer gets an M-Pesa prompt on their phone instead.
3. When the payment is recorded (by staff, or automatically when Safaricom confirms it), the site:
   - finds or creates the customer in **Finance → Customers**
   - issues an **invoice** (INV-…) and records a **receipt** (RCT-…) in the "M-Pesa Till" account
   - moves the order to **Paid · new job** in **Orders & Jobs**
4. Staff move the job through **In design → Printing → Ready → Completed**. The customer's order page shows each step.

Prices are always recalculated on the server, so a customer can't change what they pay. If a prompt fails or is cancelled, the customer can resend it from their order page, or pay the till directly.

## Admin portal (`/admin`)

| Section | What it does |
| --- | --- |
| Dashboard | Jobs in production, new enquiries, unpaid invoices, M-Pesa received today |
| Orders & Jobs | Production board, order details, artwork downloads, status changes, history, M-Pesa prompts and manual payments |
| Enquiries | Quote requests from the website, with WhatsApp and email replies |
| Finance | Quotations, invoices, credit notes, receipts, recurring invoices and bills, expenses, customers and suppliers, bank / M-Pesa / cash accounts, statement import and reconciliation, cash flow, VAT return, reports, audit trail, settings, KRA eTIMS |
| M-Pesa | Connection status, payments received, matching till payments to orders or invoices, prompts sent |
| Inventory | Stock items (paper, ink, blanks) that can be picked on invoices |
| Online Store (owners) | Products, options and prices for the shop, with a live price check |
| Staff accounts (owners) | Add staff, reset passwords, give Finance or Inventory access |

### First sign-in

1. In Vercel → Project → Settings → Environment Variables, add `ADMIN_SETUP_KEY`: any secret of at least 8 characters.
2. Redeploy, open `/admin`, and fill in **Set up the admin** with that key, your name, email and a password. This creates the owner account. It only works while no admin exists.
3. Add other staff under **Staff accounts**. They get a temporary password and choose their own at first login.

### Store prices

The six starter products (book printing, business cards, flyers, roll-up banners, banners per m², T-shirts) are added **hidden, with sample prices**. For each one: **Online Store → Edit prices**, set the real prices, tick **Show in the online shop**, and save.

The price per item is: base price + the price of each chosen option + pages × per-page prices (× the page multiplier, e.g. A4 = 2 × A5) + m² × per-m² prices. Bulk discounts apply by quantity, and an optional one-off fee can be added per order line.

## Connect M-Pesa (later)

Nothing needs to change in the code: adding the variables below and redeploying switches on payment prompts at checkout, prompts from orders and invoices, and till payment tracking. Until then the M-Pesa parts stay hidden from customers.

1. Create a Daraja account for Tetnaz and an app on [developer.safaricom.co.ke](https://developer.safaricom.co.ke) and ask Safaricom to enable **Lipa na M-Pesa Online (STK push)** for your till. They give you the passkey and confirm the business (store) number.
2. Add these environment variables in Vercel and redeploy:

| Variable | Value |
| --- | --- |
| `MPESA_ENV` | `production` for real money (anything else uses the sandbox) |
| `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET` | From your Daraja app |
| `MPESA_SHORTCODE` | The business (store / head office) number of the till |
| `MPESA_TILL` | The Buy Goods till number customers pay (leave empty for a paybill) |
| `MPESA_PASSKEY` | The Lipa na M-Pesa Online passkey |
| `MPESA_CALLBACK_TOKEN` | Any long random text; it's part of the callback URLs so nobody else can post fake payments |
| `SITE_URL` | `https://tetnazgrafix.co.ke` (where Safaricom sends payment results) |

3. In **Admin → M-Pesa**, click **Register till payment URLs with Safaricom**. Payments customers make straight to the till then appear there, ready to match to an order or invoice. Paybill payments whose account number is an order or invoice number are matched automatically.

Staff can also send an M-Pesa prompt from any order or invoice.

## Environment variables

See `.env.example` for the full list. Only `DATABASE_URL` is required for the public site. `ADMIN_SETUP_KEY` is needed once, to create the owner account. The M-Pesa variables are needed to take payments, and `SMTP_USER` / `SMTP_PASS` to send emails: enquiry alerts, invoices, payment reminders and password resets. `CRON_SECRET` protects the daily job in `vercel.json`, which creates recurring invoices and bills and sends payment reminders.

## Run locally

```bash
pnpm install
cp .env.example .env.local   # then fill in the values
pnpm dev                     # http://localhost:3000
```

Locally, `DATABASE_URL` can point at a Postgres on your machine (for example `postgresql://postgres@127.0.0.1:5432/tetnaz`). The site uses the standard Postgres driver for local databases and Neon's serverless driver otherwise.

```bash
pnpm build && pnpm start     # production build
pnpm typecheck
```

## Project layout

```
app/(site)/          public pages: home, services, shop, checkout, order tracking, work, about, contact
app/admin/           admin portal: login and setup, dashboard, orders, store, M-Pesa, finance, inventory, staff
app/api/mpesa/       Safaricom callbacks (STK results, till payment confirmation and validation)
app/api/orders/      order status for the customer's order page
app/api/keepalive/   daily job: recurring invoices and bills, payment reminders
app/d/[token]/       customer view of an emailed quotation, invoice or credit note
db/setup.sql         database schema (applied automatically; see lib/schema.ts)
lib/content.ts       company details, services, portfolio, slider, FAQs
lib/pricing.ts       instant pricing for store products (shared by browser and server)
lib/store.ts         store products, orders, and what happens when an order is paid
lib/mpesa.ts         Daraja API: payment prompts, status checks, callback parsing
lib/payments.ts      links M-Pesa payments to orders and invoices
lib/pgrest.ts        database access on Neon
lib/finance.ts …     invoicing and accounting (ported from Advanced Medical)
```

## Still needed from Tetnaz

- Later: a Daraja account, till number and passkey to switch on M-Pesa (see **Connect M-Pesa (later)**).
- Real prices for the store products.
- Social media links, opening hours, payment terms and turnaround times for the website.
- A Gmail address and App Password if you want email alerts and emailed invoices.
- KRA PIN and VAT status (Finance → Settings). VAT is off by default: store prices are final prices.
