import Link from "next/link";
import { requireAdmin } from "@/lib/admin/auth";
import { formatDate } from "@/lib/catalog";
import { mailProvider, notifyAddresses } from "@/lib/mailer";
import { db } from "@/lib/pgrest";
import { enquiryStatusAction } from "../../actions";
import TestEmailButton from "./TestEmailButton";

export const metadata = { title: "Enquiries" };

type Inquiry = {
  id: string;
  created_at: string;
  kind: "contact" | "quote";
  name: string;
  email: string;
  phone: string | null;
  organization: string | null;
  message: string | null;
  items: { slug: string; title: string; quantity: number }[];
  status: "new" | "in_progress" | "quoted" | "closed";
  service: string;
  quantity: string;
  needed_by: string | null;
};

const waLink = (phone: string, text: string) => `https://wa.me/${phone.replace(/\D/g, "").replace(/^0/, "254")}?text=${encodeURIComponent(text)}`;

const STATUSES = [
  { key: "new", label: "New" },
  { key: "in_progress", label: "In progress" },
  { key: "quoted", label: "Quoted" },
  { key: "closed", label: "Closed" },
] as const;

const TABS = [
  { key: "open", label: "Open", filter: "status=in.(new,in_progress,quoted)" },
  { key: "new", label: "New", filter: "status=eq.new" },
  { key: "closed", label: "Closed", filter: "status=eq.closed" },
  { key: "all", label: "All", filter: "" },
] as const;

export default async function Enquiries({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireAdmin();
  const { show = "open" } = await searchParams;
  const tab = TABS.find((t) => t.key === show) ?? TABS[0];
  const [list, counts] = await Promise.all([
    db<Inquiry[]>(`inquiries?select=*&order=created_at.desc&limit=200${tab.filter ? `&${tab.filter}` : ""}`).catch(() => [] as Inquiry[]),
    db<{ status: string }[]>("inquiries?select=status").catch(() => [] as { status: string }[]),
  ]);
  const count = (key: string) =>
    key === "all" ? counts.length : key === "open" ? counts.filter((c) => c.status !== "closed").length : counts.filter((c) => c.status === key).length;
  const provider = mailProvider();

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Enquiries</h1>
          <p>Contact messages and quote requests from the website.</p>
        </div>
      </header>

      <div className={`panel email-status ${provider ? "on" : "off"}`}>
        {provider ? (
          <>
            <div>
              <strong>Email notifications are on.</strong> Every new enquiry is also emailed to <strong>{notifyAddresses().join(", ")}</strong>. Replying to that email
              goes straight to the customer.
            </div>
            <TestEmailButton />
          </>
        ) : (
          <div>
            <strong>Email notifications are off.</strong> Enquiries are saved here, but nobody is emailed. To email them to {notifyAddresses().join(", ")}, add{" "}
            <code>SMTP_USER</code> and <code>SMTP_PASS</code> in Vercel (see the README) and redeploy.
          </div>
        )}
      </div>

      <nav className="tab-links" aria-label="Enquiry status">
        {TABS.map((t) => (
          <Link key={t.key} href={`/admin/enquiries?show=${t.key}`} aria-current={t.key === tab.key ? "page" : undefined}>
            {t.label} <span>{count(t.key)}</span>
          </Link>
        ))}
      </nav>

      {list.length === 0 && <div className="panel">No enquiries here.</div>}
      <div className="enquiry-list">
        {list.map((q) => (
          <article key={q.id} id={`e-${q.id}`} className="panel enquiry">
            <header>
              <span className={`badge ${q.kind === "quote" ? "live" : ""}`}>{q.kind === "quote" ? "Quote request" : "Message"}</span>
              <time>
                {formatDate(q.created_at)} · {new Date(q.created_at).toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" })}
              </time>
            </header>
            <h2>
              {q.name}
              {q.organization ? <small> · {q.organization}</small> : null}
            </h2>
            <p className="contact-line">
              {q.phone && <a href={`tel:${q.phone}`}>{q.phone}</a>}
              {q.phone && q.email && " · "}
              {q.email && <a href={`mailto:${q.email}`}>{q.email}</a>}
            </p>
            {(q.service || q.quantity || q.needed_by) && (
              <p className="muted">
                {[q.service, q.quantity && `Qty: ${q.quantity}`, q.needed_by && `Needed by ${formatDate(q.needed_by)}`].filter(Boolean).join(" · ")}
              </p>
            )}
            {q.items?.length > 0 && (
              <ul>
                {q.items.map((i) => (
                  <li key={i.slug}>
                    {i.quantity} × {i.title}
                  </li>
                ))}
              </ul>
            )}
            {q.message && <p className="message">{q.message}</p>}
            <form action={enquiryStatusAction} className="status-form">
              <input type="hidden" name="id" value={q.id} />
              <input type="hidden" name="show" value={tab.key} />
              <span>Status:</span>
              {STATUSES.map((s) => (
                <button key={s.key} type="submit" name="status" value={s.key} className={`chip-btn${q.status === s.key ? " current" : ""}`} aria-pressed={q.status === s.key}>
                  {s.label}
                </button>
              ))}
              {q.phone && (
                <a className="btn btn-primary btn-sm" href={waLink(q.phone, `Hi ${q.name.split(" ")[0]}, this is Tetnaz Grafix about your ${q.service ? `${q.service.toLowerCase()} ` : ""}quote request.`)} target="_blank" rel="noopener">
                  Reply on WhatsApp
                </a>
              )}
              {q.email && (
                <a className="btn btn-outline btn-sm" href={`mailto:${q.email}?subject=${encodeURIComponent(`Re: your ${q.kind === "quote" ? "quote request" : "enquiry"} – Tetnaz Grafix`)}`}>
                  Reply by email
                </a>
              )}
              <a className="btn btn-outline btn-sm" href={`/admin/finance/invoices/new?kind=quote`}>
                Create quotation
              </a>
            </form>
          </article>
        ))}
      </div>
    </>
  );
}
