import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/admin/auth";
import { FirstPasswordForm } from "../LoginForm";

export const metadata: Metadata = { title: "Choose Your Password" };
export const dynamic = "force-dynamic";

export default async function ChangePasswordPage() {
  const admin = await currentAdmin();
  if (!admin) redirect("/admin/login");
  if (!admin.mustChangePassword) redirect("/admin");
  return (
    <>
      <h1>Choose Your Password</h1>
      <p className="muted">
        You signed in with a temporary password. Choose your own password for <strong>{admin.email}</strong> to continue. Only you will know it.
      </p>
      <FirstPasswordForm />
    </>
  );
}
