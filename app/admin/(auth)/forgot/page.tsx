import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { passwordResetEnabled } from "@/lib/admin/auth";
import { ForgotForm } from "../LoginForm";

export const metadata: Metadata = { title: "Forgot Password" };

export const dynamic = "force-dynamic";

export default function ForgotPage() {
  if (!passwordResetEnabled()) redirect("/admin/login");
  return (
    <>
      <h1>Forgot Password</h1>
      <p className="muted">Enter your admin email address and we will send you a link to choose a new password.</p>
      <ForgotForm />
      <p className="muted small">
        <Link href="/admin/login">← Back to login</Link>
      </p>
    </>
  );
}
