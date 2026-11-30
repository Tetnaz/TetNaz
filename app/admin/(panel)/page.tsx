import Link from "next/link";
import Icon from "@/components/Icon";
import { requireAdmin } from "@/lib/admin/auth";
import { formatKes } from "@/lib/finance";
import { mpesaMissing } from "@/lib/mpesa";
import { query } from "@/lib/pgrest";
import { ORDER_STATUSES, type Order } from "@/lib/store";

export const metadata = { title: "Dashboard" };

const greeting = () => {
  const h = Number(new Date().toLocaleString("en-KE", { hour: "numeric", hour12: false, timeZone: "Africa/Nairobi" }));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

const ago = (iso: string) => {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 60) return `${Math.max(1, mins)} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} h ago`;
  const days = Math.round(hrs / 24);
  return days < 30 ? `${days} d ago` : new Date(iso).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" });
};

type Counts = { new_enquiries: number; jobs_open: number; awaiting_payment: number; unpaid_invoices: number; unpaid_total: number; mpesa_today: number; mpesa_unmatched: number };

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const admin = await requireAdmin();
  const { welcome } = await searchParams;
  const [counts] = await query<Counts>(
    `select
       (select count(*) from inquiries where status = 'new')::int as new_enquiries,
       (select count(*) from orders where status in ('paid', 'in_design', 'printing', 'ready'))::int as jobs_open,
       (select count(*) from orders where status = 'pending_payment' and created_at > now() - interval '7 days')::int as awaiting_payment,
       (select count(*) from invoices where kind = 'invoice' and status = 'sent' and total - amount_paid - amount_credited > 0.009)::int as unpaid_invoices,
       (select coalesce(sum(total - amount_paid - amount_credited), 0) from invoices where kind = 'invoice' and status = 'sent' and total - amount_paid - amount_credited > 0.009)::float as unpaid_total,
       (select coalesce(sum(amount), 0) from mpesa_transactions where trans_time >= date_trunc('day', now() at time zone 'Africa/Nairobi') at time zone 'Africa/Nairobi')::float as mpesa_today,
       (select count(*) from mpesa_transactions where payment_id is null)::int as mpesa_unmatched`,
  );
  const jobs = await query<Order>(
    "select * from orders where status in ('paid', 'in_design', 'printing', 'ready') order by coalesce(due_date, created_at::date), created_at limit 8",
  );
  const firstName = admin.name ? admin.name.split(" ")[0] : "";
  const today = new Date().toLocaleDateString("en-KE", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Nairobi" });
  const mpesaOff = mpesaMissing().length > 0;

  const stats = [
    { href: "/admin/orders", icon: "box", value: counts.jobs_open, label: "Jobs in production", note: `${counts.awaiting_payment} awaiting payment`, alert: false },
    { href: "/admin/enquiries", icon: "inbox", value: counts.new_enquiries, label: "New enquiries", note: "waiting for a reply", alert: counts.new_enquiries > 0 },
    ...(admin.finance
      ? [
          { href: "/admin/finance/invoices?kind=invoice", icon: "wallet", value: counts.unpaid_invoices, label: "Unpaid invoices", note: formatKes(counts.unpaid_total), alert: false },
          { href: "/admin/mpesa", icon: "phone", value: formatKes(counts.mpesa_today, false), label: "M-Pesa today", note: counts.mpesa_unmatched ? `${counts.mpesa_unmatched} to match` : "all matched", alert: counts.mpesa_unmatched > 0 },
        ]
      : []),
  ];
  const actions = [
    ...(admin.finance ? [{ href: "/admin/finance/invoices/new?kind=invoice", icon: "wallet", title: "Create an invoice", text: "Or a quotation for a customer" }] : []),
    ...(admin.finance ? [{ href: "/admin/finance/expenses", icon: "file", title: "Record an expense", text: "Paper, ink, rent, salaries" }] : []),
    { href: "/admin/orders", icon: "box", title: "Production board", text: "Move jobs from design to ready" },
    ...(admin.role === "owner" ? [{ href: "/admin/store", icon: "tag", title: "Store prices", text: "Book printing and other products" }] : []),
  ];

  return (
    <>
      <section className="dash-hero">
        <div>
          <span className="dash-date">{today}</span>
          <h1>
            {greeting()}
            {firstName ? `, ${firstName}` : ""}
          </h1>
          <p>
            {counts.jobs_open > 0
              ? `${counts.jobs_open} job${counts.jobs_open === 1 ? " is" : "s are"} in production.`
              : "No jobs in production right now."}{" "}
            {counts.new_enquiries > 0 && `${counts.new_enquiries} new ${counts.new_enquiries === 1 ? "enquiry" : "enquiries"} to answer.`}
          </p>
        </div>
        <div className="dash-hero-actions">
          <Link href="/admin/orders" className="btn btn-aqua">
            <Icon name="box" size={18} /> Orders & Jobs
          </Link>
          <a href="/" target="_blank" className="btn btn-white">
            <Icon name="external" size={18} /> View Website
          </a>
        </div>
      </section>

      {welcome && <div className="form-status ok">You&apos;re signed in. Welcome to the Tetnaz admin.</div>}
      {admin.role === "owner" && mpesaOff && (
        <div className="form-status info">
          Online M-Pesa payments aren&apos;t connected yet. Orders still come in: confirm them with the customer and record the payment on each order. You can{" "}
          <Link href="/admin/mpesa">connect M-Pesa</Link> later.
        </div>
      )}

      <div className="stat-tiles">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className={`stat-tile${s.alert ? " alert" : ""}`}>
            <span className="stat-icon">
              <Icon name={s.icon} size={22} />
            </span>
            <span className="stat-text">
              <b>{s.value}</b>
              <strong>{s.label}</strong>
              <small>{s.note}</small>
            </span>
          </Link>
        ))}
      </div>

      <h2 className="dash-subhead">Quick actions</h2>
      <div className="action-tiles">
        {actions.map((a) => (
          <Link key={a.href} href={a.href} className="action-tile">
            <Icon name={a.icon} size={22} />
            <span>
              <strong>{a.title}</strong>
              <small>{a.text}</small>
            </span>
          </Link>
        ))}
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>Next jobs</h2>
          <Link href="/admin/orders" className="small-link">
            All orders →
          </Link>
        </div>
        {jobs.length === 0 ? (
          <p className="muted">Nothing in production. Paid online orders appear here automatically.</p>
        ) : (
          <table className="admin-table compact">
            <tbody>
              {jobs.map((o) => (
                <tr key={o.id}>
                  <td>
                    <Link href={`/admin/orders/${o.id}`} className="row-title">
                      {o.number} · {o.customer_name}
                    </Link>
                    <small>{o.items.map((i) => `${i.qty} × ${i.name}`).join(", ")}</small>
                  </td>
                  <td>
                    <span className={`badge ${ORDER_STATUSES[o.status].tone}`}>{ORDER_STATUSES[o.status].label}</span>
                  </td>
                  <td className="muted small">{o.due_date ? `Due ${new Date(o.due_date + "T00:00:00").toLocaleDateString("en-KE", { day: "numeric", month: "short" })}` : ago(o.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
