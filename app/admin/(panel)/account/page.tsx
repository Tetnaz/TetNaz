import { requireAdmin } from "@/lib/admin/auth";
import PasswordForm from "./PasswordForm";

export const metadata = { title: "Account" };

export default async function Account() {
  const admin = await requireAdmin();
  return (
    <>
      <header className="page-head">
        <div>
          <h1>Your Account</h1>
          <p>
            Signed in as <strong>{admin.email}</strong>. Login codes are sent to this address.
          </p>
        </div>
      </header>
      <div className="panel" style={{ maxWidth: 520 }}>
        <h2>Change password</h2>
        <PasswordForm />
      </div>
    </>
  );
}
