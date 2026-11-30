import Image from "next/image";
import Link from "next/link";
import Icon from "@/components/Icon";
import { requireAdmin } from "@/lib/admin/auth";
import { dbConfigured, dbProblems } from "@/lib/pgrest";
import { logoutAction } from "../actions";
import AdminNav from "./AdminNav";

// Admin pages depend on who is signed in, so they are always rendered per request.
export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  if (!dbConfigured()) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <h1>Admin not configured</h1>
          <p className="muted">In Vercel → Settings → Environment Variables: {dbProblems().join(" ")} Then redeploy.</p>
        </div>
      </div>
    );
  }
  const admin = await requireAdmin();
  return (
    <div className="panel-shell">
      <aside className="panel-nav">
        <Link href="/admin" className="panel-logo">
          <Image src="/brand/logo.png" alt="Tetnaz Grafix" width={600} height={221} />
        </Link>
        <AdminNav isOwner={admin.role === "owner"} finance={admin.finance} inventory={admin.inventory} />
        <div className="panel-user">
          <span className="avatar" aria-hidden="true">
            {(admin.name || admin.email)
              .split(/[\s@.]+/)
              .filter(Boolean)
              .slice(0, 2)
              .map((w) => w[0]?.toUpperCase())
              .join("")}
          </span>
          <div className="who">
            <strong>{admin.name || admin.email}</strong>
            <small>{admin.role === "owner" ? "Owner" : ["Editor", admin.finance && "Finance", admin.inventory && "Inventory"].filter(Boolean).join(" · ")}</small>
          </div>
          <div className="user-actions">
            <Link href="/admin/account">
              <Icon name="key" size={16} /> Account
            </Link>
            <form action={logoutAction}>
              <button type="submit">
                <Icon name="logout" size={16} /> Sign out
              </button>
            </form>
          </div>
        </div>
      </aside>
      <div className="panel-content">{children}</div>
    </div>
  );
}
