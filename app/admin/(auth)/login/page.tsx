import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentAdmin, hasAnyAdmin, passwordResetEnabled, setupKeyConfigured } from "@/lib/admin/auth";
import { dbConfigured, dbProblems } from "@/lib/pgrest";
import { LoginForm, SetupOwnerForm } from "../LoginForm";

export const metadata: Metadata = { title: "Staff Login" };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  const { reset } = await searchParams;
  if (dbConfigured() && (await currentAdmin())) redirect("/admin");
  if (dbConfigured() && !(await hasAnyAdmin())) {
    return (
      <>
        <h1>Set up the admin</h1>
        <p className="muted">No admin account exists yet. Create the owner account: it can manage everything, including other staff accounts.</p>
        {!setupKeyConfigured() && (
          <div className="form-status err" role="alert">
            First add <code>ADMIN_SETUP_KEY</code> (any secret of at least 8 characters) in Vercel → Settings → Environment Variables, then redeploy.
          </div>
        )}
        <SetupOwnerForm />
      </>
    );
  }
  return (
    <>
      <h1>Staff Login</h1>
      <p className="muted">Sign in to manage orders, invoices, payments and enquiries.</p>
      {!dbConfigured() && <SetupProblems problems={dbProblems()} />}
      {reset && (
        <div className="form-status ok" role="status">
          Your password has been changed. Log in with your new password.
        </div>
      )}
      <LoginForm canReset={passwordResetEnabled()} />
    </>
  );
}

function SetupProblems({ problems }: { problems: string[] }) {
  return (
    <div className="form-status err" role="alert">
      <strong>Not connected to the database yet.</strong> In Vercel → Project → Settings → Environment Variables (for Production):
      <ul style={{ margin: "8px 0", paddingLeft: 18 }}>
        {problems.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      Then go to Deployments → ⋯ → Redeploy. Variables only take effect after a redeploy.
    </div>
  );
}
