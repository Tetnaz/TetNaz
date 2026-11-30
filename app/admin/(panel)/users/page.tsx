import { ConfirmButton } from "@/components/admin/FormBits";
import { listAdmins, requireOwner } from "@/lib/admin/auth";
import { formatDate } from "@/lib/catalog";
import { removeAdminAction, roleAction } from "../../actions";
import { AddAdminForm, ResetAdminButton } from "./AdminForms";

export const metadata = { title: "Admins" };

export default async function AdminsPage({ searchParams }: { searchParams: Promise<{ removed?: string; error?: string }> }) {
  const me = await requireOwner();
  const { removed, error } = await searchParams;
  const admins = await listAdmins();

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Admins</h1>
          <p>People who can sign in to this portal. Only owners see this page.</p>
        </div>
      </header>
      {removed && <div className="form-status ok">Admin removed.</div>}
      {error && <div className="form-status err">{error}</div>}

      <div className="admins-layout">
        <div className="table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Admin</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {admins.map((a) => {
                  const self = a.id === me.id;
                  const locked = a.locked_until && new Date(a.locked_until) > new Date();
                  return (
                    <tr key={a.id}>
                      <td>
                        <span className="row-title">
                          {a.name || a.email}
                          {self && " (you)"}
                        </span>
                        <small>{a.email}</small>
                      </td>
                      <td>
                        {self ? (
                          <span className="badge live">{a.role === "owner" ? "Owner" : ["Editor", a.can_finance && "Finance", a.can_inventory && "Inventory"].filter(Boolean).join(" + ")}</span>
                        ) : (
                          <form action={roleAction} className="role-form">
                            <input type="hidden" name="id" value={a.id} />
                            <select name="role" defaultValue={a.role} aria-label={`Role for ${a.email}`}>
                              <option value="editor">Editor</option>
                              <option value="owner">Owner</option>
                            </select>
                            <label className="check small" title="Owners always have finance access">
                              <input type="checkbox" name="finance" defaultChecked={a.can_finance} /> Finance
                            </label>
                            <label className="check small" title="Owners always have inventory access">
                              <input type="checkbox" name="inventory" defaultChecked={a.can_inventory} /> Inventory
                            </label>
                            <button type="submit" className="btn btn-outline btn-sm">
                              Save
                            </button>
                          </form>
                        )}
                      </td>
                      <td>
                        {locked ? (
                          <span className="badge">Locked (too many attempts)</span>
                        ) : a.must_change_password ? (
                          <span className="badge">Temporary password</span>
                        ) : (
                          <span className="badge live">Active</span>
                        )}
                        <small style={{ display: "block", marginTop: 4 }}>{a.last_login_at ? `Last login ${formatDate(a.last_login_at)}` : "Never logged in"}</small>
                      </td>
                      <td className="row-actions admin-actions">
                        {!self && (
                          <>
                            <ResetAdminButton id={a.id} email={a.email} />
                            <form action={removeAdminAction}>
                              <input type="hidden" name="id" value={a.id} />
                              <ConfirmButton message={`Remove ${a.email}? They will no longer be able to sign in.`}>Remove</ConfirmButton>
                            </form>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
        </div>
        <div className="admins-side">
          <div className="panel">
            <h2>Add an admin</h2>
            <p className="muted small">
              We create a temporary password for them. Give it to them in person; they must choose their own password when they first sign in.
            </p>
            <AddAdminForm />
          </div>
          <div className="panel small muted">
            <strong>Owner:</strong> everything, including this page.
            <br />
            <strong>Editor:</strong> products, blog posts and enquiries.
            <br />
            <strong>Finance:</strong> tick it to also give an editor invoicing and accounts.
            <br />
            <strong>Inventory:</strong> tick it to let an editor add and edit inventory items, prices and stock.
            <br />
            <br />
            If someone forgets their password, click <strong>Reset password</strong> to give them a new temporary one.
          </div>
        </div>
      </div>
    </>
  );
}
