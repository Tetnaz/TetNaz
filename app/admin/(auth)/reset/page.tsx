import type { Metadata } from "next";
import Link from "next/link";
import { resetTokenIsValid } from "@/lib/admin/auth";
import { dbConfigured } from "@/lib/pgrest";
import { ResetForm } from "../LoginForm";

export const metadata: Metadata = { title: "Choose a New Password", referrer: "no-referrer" };
export const dynamic = "force-dynamic";

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const valid = dbConfigured() && (await resetTokenIsValid(token));
  if (!valid) {
    return (
      <>
        <h1>Link Expired</h1>
        <p className="muted">This password reset link has expired or was already used. Links work once and last 30 minutes.</p>
        <Link href="/admin/forgot" className="btn btn-primary btn-block">
          Request a New Link
        </Link>
      </>
    );
  }
  return (
    <>
      <h1>Choose a New Password</h1>
      <p className="muted">After saving, you will be signed out on all devices and can log in with your new password.</p>
      <ResetForm token={token} />
    </>
  );
}
