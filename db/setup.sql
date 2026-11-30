-- Database schema for the Tetnaz Grafix website (Neon Postgres).
--
-- The website runs this automatically the first time it connects (lib/schema.ts),
-- and again whenever the schema version changes. Every statement is safe to run
-- more than once: it only creates what is missing.
--
-- Admin, finance and inventory tables are ported from the Advanced Medical site.

-- gen_random_uuid() is built in (Postgres 13+).

-- Quote requests and contact messages from the website ----------------------------
create table if not exists public.inquiries (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('contact', 'quote')),
  name text not null,
  email text not null,
  phone text,
  organization text,
  message text,
  items jsonb not null default '[]'::jsonb,
  page text,
  user_agent text,
  status text not null default 'new' check (status in ('new', 'in_progress', 'quoted', 'closed'))
);

create index if not exists inquiries_created_at_idx on public.inquiries (created_at desc);


-- Admin accounts, finance and inventory --------------------------------------------
create table if not exists public.integrations (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- Admin accounts ---------------------------------------------------------------------

create table if not exists public.admin_users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  name text not null default '',
  password_hash text not null,
  -- Incremented on password change to sign out every existing session.
  session_version integer not null default 1,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  created_at timestamptz not null default now()
);

-- Forgot-password links (only used if email sending is configured).
create table if not exists public.admin_password_resets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.admin_users (id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists admin_password_resets_user_idx on public.admin_password_resets (user_id, created_at desc);

-- Roles: "owner" can manage other admins; "editor" manages products, posts and
-- enquiries. must_change_password forces a new password at the next login.
alter table public.admin_users add column if not exists role text not null default 'editor';
alter table public.admin_users add column if not exists must_change_password boolean not null default false;
do $$ begin
  alter table public.admin_users add constraint admin_users_role_check check (role in ('owner', 'editor'));
exception when duplicate_object then null;
end $$;



-- Finance: invoicing and bookkeeping (Admin → Finance) ------------------------------------
-- Owners always have access; other admins only when can_finance is true.
alter table public.admin_users add column if not exists can_finance boolean not null default false;

-- Customers and suppliers.
create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('customer', 'supplier')),
  name text not null,
  contact_person text not null default '',
  email text not null default '',
  phone text not null default '',
  kra_pin text not null default '',
  address text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- Where money is kept: bank accounts, M-Pesa, petty cash.
create table if not exists public.finance_accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null check (type in ('bank', 'mpesa', 'cash')),
  details text not null default '',
  opening_balance numeric(14, 2) not null default 0,
  opening_date date not null default current_date,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

-- Quotations and invoices. Amounts are in KES; line items are stored as JSON
-- and the totals are recalculated by the server on every save.
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('quote', 'invoice')),
  number text not null unique,
  customer_id uuid not null references public.contacts (id),
  issue_date date not null default current_date,
  due_date date,
  status text not null default 'draft' check (status in ('draft', 'sent', 'void', 'accepted', 'declined', 'converted')),
  lpo_number text not null default '',
  items jsonb not null default '[]'::jsonb,
  subtotal numeric(14, 2) not null default 0,
  discount numeric(14, 2) not null default 0,
  vat_total numeric(14, 2) not null default 0,
  total numeric(14, 2) not null default 0,
  amount_paid numeric(14, 2) not null default 0,
  notes text not null default '',
  terms text not null default '',
  etims_number text not null default '',
  etims_control_code text not null default '',
  converted_from uuid references public.invoices (id),
  created_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists invoices_customer_idx on public.invoices (customer_id, issue_date desc);
create index if not exists invoices_issue_idx on public.invoices (kind, issue_date desc);

-- Money received against invoices. Each payment gets a receipt number.
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  receipt_number text not null unique,
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  customer_id uuid not null references public.contacts (id),
  account_id uuid references public.finance_accounts (id),
  date date not null default current_date,
  amount numeric(14, 2) not null check (amount > 0),
  method text not null default 'bank' check (method in ('mpesa', 'bank', 'cash', 'cheque', 'card')),
  reference text not null default '',
  notes text not null default '',
  created_by text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists payments_date_idx on public.payments (date desc);

-- Money spent: paid expenses and unpaid supplier bills.
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  date date not null default current_date,
  supplier_id uuid references public.contacts (id),
  category text not null,
  description text not null default '',
  amount numeric(14, 2) not null check (amount > 0),
  vat_amount numeric(14, 2) not null default 0,
  status text not null default 'paid' check (status in ('paid', 'unpaid')),
  due_date date,
  account_id uuid references public.finance_accounts (id),
  reference text not null default '',
  created_by text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists expenses_date_idx on public.expenses (date desc);

-- Moving money between accounts (e.g. M-Pesa to bank).
create table if not exists public.account_transfers (
  id uuid primary key default gen_random_uuid(),
  date date not null default current_date,
  from_account uuid not null references public.finance_accounts (id),
  to_account uuid not null references public.finance_accounts (id),
  amount numeric(14, 2) not null check (amount > 0),
  reference text not null default '',
  created_by text not null default '',
  created_at timestamptz not null default now()
);

-- Gap-free numbering per year: QT-2026-0001, INV-2026-0001, RCT-2026-0001.
create table if not exists public.doc_sequences (
  kind text not null,
  year integer not null,
  last integer not null default 0,
  primary key (kind, year)
);

create or replace function public.next_doc_number(p_kind text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  y integer := extract(year from now() at time zone 'Africa/Nairobi')::integer;
  n integer;
  prefix text := case p_kind when 'quote' then 'QT' when 'receipt' then 'RCT' else 'INV' end;
begin
  insert into public.doc_sequences (kind, year, last) values (p_kind, y, 1)
  on conflict (kind, year) do update set last = public.doc_sequences.last + 1
  returning last into n;
  return prefix || '-' || y || '-' || lpad(n::text, 4, '0');
end;
$$;


-- Accounting phase 1 (Nov 2026): credit notes, VAT returns, KRA eTIMS, audit trail ------------

-- Credit notes live with invoices (kind 'credit_note') and point at the invoice they correct.
alter table public.invoices drop constraint if exists invoices_kind_check;
alter table public.invoices add constraint invoices_kind_check check (kind in ('quote', 'invoice', 'credit_note'));
alter table public.invoices add column if not exists credit_for uuid references public.invoices (id);
alter table public.invoices add column if not exists credit_reason text not null default '';
-- Total of issued credit notes against an invoice (kept up to date by the website).
alter table public.invoices add column if not exists amount_credited numeric(14, 2) not null default 0;
-- Latest KRA eTIMS result for the document: not_sent, sent, failed.
alter table public.invoices add column if not exists etims_status text not null default 'not_sent';
alter table public.invoices add column if not exists etims_data jsonb;
create index if not exists invoices_credit_for_idx on public.invoices (credit_for) where credit_for is not null;

create or replace function public.next_doc_number(p_kind text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  y integer := extract(year from now() at time zone 'Africa/Nairobi')::integer;
  n integer;
  prefix text := case p_kind when 'quote' then 'QT' when 'receipt' then 'RCT' when 'credit_note' then 'CN' else 'INV' end;
begin
  insert into public.doc_sequences (kind, year, last) values (p_kind, y, 1)
  on conflict (kind, year) do update set last = public.doc_sequences.last + 1
  returning last into n;
  return prefix || '-' || y || '-' || lpad(n::text, 4, '0');
end;
$$;

-- eTIMS needs a plain running number per branch that never resets.
create or replace function public.next_etims_number()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  insert into public.doc_sequences (kind, year, last) values ('etims', 0, 1)
  on conflict (kind, year) do update set last = public.doc_sequences.last + 1
  returning last into n;
  return n;
end;
$$;


-- Every request sent to KRA eTIMS and its answer, for troubleshooting and audit.
create table if not exists public.etims_submissions (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  kind text not null default 'sale',
  etims_invoice_no integer,
  status text not null check (status in ('success', 'failed')),
  request jsonb,
  response jsonb,
  error text not null default '',
  created_by text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists etims_submissions_invoice_idx on public.etims_submissions (invoice_id, created_at desc);

-- Filed VAT returns (one per month).
create table if not exists public.vat_returns (
  period text primary key check (period ~ '^\d{4}-\d{2}$'),
  output_vat numeric(14, 2) not null default 0,
  input_vat numeric(14, 2) not null default 0,
  credit_brought_forward numeric(14, 2) not null default 0,
  net_vat numeric(14, 2) not null default 0,
  acknowledgement text not null default '',
  filed_on date not null default current_date,
  filed_by text not null default '',
  summary jsonb,
  created_at timestamptz not null default now()
);

-- Who did what in Finance and Inventory.
create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor text not null default '',
  action text not null,
  entity text not null default '',
  entity_id text not null default '',
  summary text not null default ''
);

create index if not exists audit_log_at_idx on public.audit_log (at desc);

-- Accounting phase 2 (Nov 2026): bank statements, rules, recurring documents, emails, receipts --

-- Lines imported from bank and M-Pesa statements (amount: + money in, − money out).
create table if not exists public.bank_transactions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.finance_accounts (id) on delete cascade,
  date date not null,
  description text not null default '',
  reference text not null default '',
  amount numeric(14, 2) not null check (amount <> 0),
  balance numeric(14, 2),
  fingerprint text not null,
  status text not null default 'unmatched' check (status in ('unmatched', 'matched', 'ignored')),
  match_type text check (match_type in ('payment', 'expense', 'transfer')),
  match_id uuid,
  import_id uuid,
  created_at timestamptz not null default now(),
  unique (account_id, fingerprint)
);

create index if not exists bank_transactions_account_idx on public.bank_transactions (account_id, date desc);

create table if not exists public.bank_imports (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.finance_accounts (id) on delete cascade,
  file_name text not null default '',
  rows integer not null default 0,
  added integer not null default 0,
  skipped integer not null default 0,
  created_by text not null default '',
  created_at timestamptz not null default now()
);

-- "When the description contains … record it as …" rules for statement lines.
create table if not exists public.bank_rules (
  id uuid primary key default gen_random_uuid(),
  name text not null default '',
  match_text text not null,
  direction text not null default 'out' check (direction in ('in', 'out', 'any')),
  category text not null default '',
  supplier_id uuid references public.contacts (id) on delete set null,
  has_vat boolean not null default false,
  description text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- Invoices and expenses that repeat (rent, service contracts, subscriptions).
create table if not exists public.recurring_templates (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('invoice', 'expense')),
  name text not null default '',
  frequency text not null check (frequency in ('weekly', 'monthly', 'quarterly', 'yearly')),
  next_date date not null,
  end_date date,
  active boolean not null default true,
  mode text not null default 'draft' check (mode in ('draft', 'issue', 'email', 'unpaid', 'paid')),
  template jsonb not null,
  last_created date,
  created_count integer not null default 0,
  created_by text not null default '',
  created_at timestamptz not null default now()
);

alter table public.invoices add column if not exists recurring_id uuid references public.recurring_templates (id) on delete set null;
alter table public.invoices add column if not exists emailed_at timestamptz;
alter table public.invoices add column if not exists reminder_count integer not null default 0;
alter table public.invoices add column if not exists last_reminder_at timestamptz;
alter table public.expenses add column if not exists recurring_id uuid references public.recurring_templates (id) on delete set null;
-- Receipt or supplier invoice (photo or PDF) in the private finance-files bucket.
alter table public.expenses add column if not exists attachment text not null default '';

-- Inventory: items that can be picked on quotations and invoices (Admin → Inventory) ------
-- Owners always have access; other admins only when can_inventory is true. Prices are
-- KES excluding VAT. Stock on hand = opening stock + stock received ± adjustments,
-- minus the quantities on issued invoices (worked out by the website, so editing or
-- voiding an invoice always puts the stock right).
alter table public.admin_users add column if not exists can_inventory boolean not null default false;

create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  sku text not null default '',
  name text not null,
  description text not null default '',
  category text not null default '',
  unit text not null default 'pcs',
  unit_price numeric(14, 2) not null default 0 check (unit_price >= 0),
  cost_price numeric(14, 2) not null default 0 check (cost_price >= 0),
  vat text not null default 'standard' check (vat in ('standard', 'zero', 'exempt')),
  track_stock boolean not null default true,
  reorder_level numeric(14, 2) not null default 0,
  product_slug text not null default '',
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists inventory_items_sku_idx on public.inventory_items (lower(sku)) where sku <> '';

-- Stock coming in (opening stock, deliveries, customer returns) and corrections.
create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.inventory_items (id) on delete cascade,
  date date not null default current_date,
  quantity numeric(14, 2) not null check (quantity <> 0),
  reason text not null check (reason in ('opening', 'received', 'returned', 'adjustment')),
  supplier_id uuid references public.contacts (id),
  unit_cost numeric(14, 2),
  reference text not null default '',
  notes text not null default '',
  created_by text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists inventory_movements_item_idx on public.inventory_movements (item_id, date desc);

-- KRA eTIMS codes for inventory items (item classification, packaging and quantity units).
alter table public.inventory_items add column if not exists kra_item_class text not null default '';
alter table public.inventory_items add column if not exists kra_pkg_unit text not null default '';
alter table public.inventory_items add column if not exists kra_qty_unit text not null default '';


-- Product categories, edited in Admin → Categories ----------------------------------------


-- Tetnaz additions ------------------------------------------------------------------

-- Website quote requests: email is optional and the form asks for service details.
alter table public.inquiries alter column email set default '';
alter table public.inquiries add column if not exists service text not null default '';
alter table public.inquiries add column if not exists quantity text not null default '';
alter table public.inquiries add column if not exists needed_by date;
alter table public.inquiries add column if not exists notes text not null default '';

-- Copy requests saved by the first version of the site (quote_requests), once.
do $qr$
begin
  if to_regclass('public.quote_requests') is not null
     and not exists (select 1 from public.integrations where key = 'migration:quote-requests') then
    insert into public.inquiries (created_at, kind, name, email, phone, message, page, status, service, quantity, needed_by, notes)
    select created_at, 'quote', name, coalesce(email, ''), phone, coalesce(details, ''), source_page,
           case status when 'contacted' then 'in_progress' when 'quoted' then 'quoted' when 'won' then 'closed' when 'lost' then 'closed' else 'new' end,
           service, coalesce(quantity, ''), needed_by, coalesce(notes, '')
    from public.quote_requests;
    insert into public.integrations (key, value) values ('migration:quote-requests', '{"done": true}'::jsonb);
  end if;
end
$qr$;

-- Private files (expense receipts, customer artwork) stored in the database.
create table if not exists public.files (
  path text primary key,
  content_type text not null default 'application/octet-stream',
  size integer not null default 0,
  data bytea not null,
  created_at timestamptz not null default now()
);

-- Online store: products with instant pricing (Admin → Store).
create table if not exists public.store_products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  summary text not null default '',
  description text not null default '',
  image text not null default '',
  category text not null default '',
  turnaround text not null default '',
  config jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Store orders and their production progress.
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  status text not null default 'pending_payment'
    check (status in ('pending_payment', 'paid', 'in_design', 'printing', 'ready', 'completed', 'cancelled')),
  customer_name text not null,
  phone text not null,
  email text not null default '',
  fulfilment text not null default 'collect' check (fulfilment in ('collect', 'delivery')),
  delivery_address text not null default '',
  notes text not null default '',
  items jsonb not null default '[]'::jsonb,
  total numeric(14, 2) not null default 0,
  amount_paid numeric(14, 2) not null default 0,
  artwork jsonb not null default '[]'::jsonb,
  contact_id uuid references public.contacts (id),
  invoice_id uuid references public.invoices (id),
  production_notes text not null default '',
  due_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists orders_created_idx on public.orders (created_at desc);
create index if not exists orders_status_idx on public.orders (status);

create table if not exists public.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  at timestamptz not null default now(),
  status text not null default '',
  note text not null default '',
  actor text not null default ''
);

create index if not exists order_events_order_idx on public.order_events (order_id, at);

-- M-Pesa (Safaricom Daraja) ----------------------------------------------------------

-- Payment prompts sent to customers' phones (STK push).
create table if not exists public.mpesa_requests (
  id uuid primary key default gen_random_uuid(),
  checkout_request_id text unique,
  merchant_request_id text not null default '',
  phone text not null,
  amount numeric(14, 2) not null check (amount > 0),
  account_ref text not null default '',
  description text not null default '',
  order_id uuid references public.orders (id) on delete set null,
  invoice_id uuid references public.invoices (id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'cancelled')),
  result_code integer,
  result_desc text not null default '',
  receipt text not null default '',
  raw jsonb,
  created_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists mpesa_requests_created_idx on public.mpesa_requests (created_at desc);

-- Money actually received on the till: from STK push results and from customers who
-- pay the till directly (C2B confirmation).
create table if not exists public.mpesa_transactions (
  id uuid primary key default gen_random_uuid(),
  trans_id text not null unique,
  source text not null check (source in ('stk', 'c2b')),
  trans_time timestamptz not null default now(),
  amount numeric(14, 2) not null,
  phone text not null default '',
  payer_name text not null default '',
  bill_ref text not null default '',
  short_code text not null default '',
  matched_type text check (matched_type in ('order', 'invoice')),
  matched_id uuid,
  payment_id uuid references public.payments (id) on delete set null,
  raw jsonb,
  created_at timestamptz not null default now()
);

create index if not exists mpesa_transactions_time_idx on public.mpesa_transactions (trans_time desc);

-- Document numbers: add ORD- for store orders.
create or replace function public.next_doc_number(p_kind text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  y integer := extract(year from now() at time zone 'Africa/Nairobi')::integer;
  n integer;
  prefix text := case p_kind when 'quote' then 'QT' when 'receipt' then 'RCT' when 'credit_note' then 'CN' when 'order' then 'ORD' else 'INV' end;
begin
  insert into public.doc_sequences (kind, year, last) values (p_kind, y, 1)
  on conflict (kind, year) do update set last = public.doc_sequences.last + 1
  returning last into n;
  return prefix || '-' || y || '-' || lpad(n::text, 4, '0');
end;
$$;

-- One Finance payment per M-Pesa receipt, even if Safaricom sends a callback twice.
create unique index if not exists payments_mpesa_reference_idx on public.payments (reference) where method = 'mpesa' and reference <> '';
