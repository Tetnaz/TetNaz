import Link from "next/link";
import { ConfirmButton } from "@/components/admin/FormBits";
import { ContactForm } from "@/components/admin/FinanceForms";
import { balanceDue, formatKes, getContacts, getExpenses, getInvoices, isIssued } from "@/lib/finance";
import { deleteContactAction } from "../../../finance-actions";

export const metadata = { title: "Customers & Suppliers" };

type Props = { searchParams: Promise<{ type?: string; edit?: string; q?: string; saved?: string; deleted?: string; error?: string }> };

export default async function ContactsPage({ searchParams }: Props) {
  const p = await searchParams;
  const type = p.type === "supplier" ? "supplier" : "customer";
  const [contacts, invoices, expenses] = await Promise.all([getContacts(type), type === "customer" ? getInvoices("kind=eq.invoice") : Promise.resolve([]), type === "supplier" ? getExpenses() : Promise.resolve([])]);
  const term = (p.q ?? "").trim().toLowerCase();
  const list = contacts.filter((c) => !term || [c.name, c.contact_person, c.email, c.phone, c.kra_pin].some((v) => v.toLowerCase().includes(term)));
  const editing = p.edit ? contacts.find((c) => c.id === p.edit) : undefined;
  const owes = (id: string) => invoices.filter((i) => i.customer_id === id && isIssued(i)).reduce((n, i) => n + balanceDue(i), 0);
  const spent = (id: string) => expenses.filter((e) => e.supplier_id === id).reduce((n, e) => n + e.amount, 0);

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Customers &amp; Suppliers</h1>
          <p>{contacts.length} {type === "customer" ? "customers" : "suppliers"}</p>
        </div>
      </header>
      {p.saved && <div className="form-status ok">Saved.</div>}
      {p.deleted && <div className="form-status ok">Deleted.</div>}
      {p.error && <div className="form-status err">{p.error}</div>}
      <div className="list-tools">
        <nav className="tab-links" aria-label="Type">
          <Link href="/admin/finance/contacts?type=customer" aria-current={type === "customer" ? "page" : undefined}>
            Customers
          </Link>
          <Link href="/admin/finance/contacts?type=supplier" aria-current={type === "supplier" ? "page" : undefined}>
            Suppliers
          </Link>
        </nav>
        <form className="admin-search">
          <input type="hidden" name="type" value={type} />
          <input name="q" type="search" defaultValue={p.q} placeholder="Search name, phone, KRA PIN…" aria-label="Search" />
        </form>
      </div>
      <div className="admin-grid">
        <div className="admin-main">
          <div className="table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Contact</th>
                  <th>KRA PIN</th>
                  <th className="num">{type === "customer" ? "Owes" : "Spent"}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.length === 0 && (
                  <tr>
                    <td colSpan={5} className="muted">
                      None yet.
                    </td>
                  </tr>
                )}
                {list.map((c) => (
                  <tr key={c.id}>
                    <td>
                      {type === "customer" ? (
                        <Link href={`/admin/finance/contacts/${c.id}`} className="row-title">
                          {c.name}
                        </Link>
                      ) : (
                        <span className="row-title">{c.name}</span>
                      )}
                      {c.contact_person && <small>{c.contact_person}</small>}
                    </td>
                    <td>
                      {c.phone && <div>{c.phone}</div>}
                      {c.email && <small>{c.email}</small>}
                    </td>
                    <td>{c.kra_pin || "—"}</td>
                    <td className="num">{formatKes(type === "customer" ? owes(c.id) : spent(c.id), false)}</td>
                    <td className="row-actions">
                      <Link href={`/admin/finance/contacts?type=${type}&edit=${c.id}`} className="btn btn-outline btn-sm">
                        Edit
                      </Link>
                      <form action={deleteContactAction}>
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="type" value={type} />
                        <ConfirmButton message={`Delete ${c.name}?`}>Delete</ConfirmButton>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <aside className="admin-side">
          <div className="panel">
            <h2>{editing ? `Edit ${editing.name}` : `Add a ${type}`}</h2>
            <ContactForm key={editing?.id ?? "new"} type={type} contact={editing} />
            {editing && (
              <Link href={`/admin/finance/contacts?type=${type}`} className="small-link">
                Cancel editing
              </Link>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
