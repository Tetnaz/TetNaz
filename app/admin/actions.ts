"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  changePassword,
  createAdmin,
  createFirstOwner,
  login,
  logout,
  removeAdmin,
  replaceTemporaryPassword,
  requestPasswordReset,
  requireAdmin,
  requireOwner,
  resetAdminPassword,
  resetPassword,
  setAdminRole,
} from "@/lib/admin/auth";
import { escapeHtml, notifyAddresses, sendMail } from "@/lib/mailer";
import { db, dbConfigured, dbProblems } from "@/lib/pgrest";

export type FormState = { error?: string; ok?: string; email?: string; password?: string } | undefined;

function failure(err: unknown): FormState {
  console.error(err);
  const message = err instanceof Error ? err.message : String(err);
  if (/duplicate key|23505/.test(message)) return { error: "That is already in use. Choose another." };
  return { error: message.length < 200 ? message : "Something went wrong while saving. Please try again." };
}

const text = (form: FormData, key: string, max = 300) => String(form.get(key) ?? "").trim().slice(0, max);

// --- login ------------------------------------------------------------------------

export async function loginAction(_: FormState, form: FormData): Promise<FormState> {
  if (!dbConfigured()) return { error: `The admin portal is not connected to the database yet. In Vercel → Settings → Environment Variables: ${dbProblems().join(" ")} Then redeploy.` };
  let result;
  try {
    result = await login(text(form, "email", 160), String(form.get("password") ?? ""));
  } catch (err) {
    return failure(err);
  }
  if (!result.ok) return { error: result.error };
  redirect("/admin");
}

export async function setupOwnerAction(_: FormState, form: FormData): Promise<FormState> {
  if (!dbConfigured()) return { error: `The admin portal is not connected to the database yet. ${dbProblems().join(" ")}` };
  let result;
  try {
    result = await createFirstOwner(String(form.get("key") ?? ""), text(form, "email", 160), text(form, "name", 120), String(form.get("password") ?? ""));
  } catch (err) {
    return failure(err);
  }
  if (!result.ok) return { error: result.error };
  redirect("/admin?welcome=1");
}

export async function logoutAction() {
  await logout();
  redirect("/admin/login");
}

export async function forgotAction(_: FormState, form: FormData): Promise<FormState> {
  if (!dbConfigured()) return { error: `The admin portal is not connected to the database yet. In Vercel → Settings → Environment Variables: ${dbProblems().join(" ")} Then redeploy.` };
  try {
    await requestPasswordReset(text(form, "email", 160));
  } catch (err) {
    // Same answer either way, so the form never reveals which emails have accounts.
    console.error("Password reset email failed", err);
  }
  return { ok: "If that email belongs to an admin account, we have sent a link to reset the password. Check your inbox (and spam folder)." };
}

export async function resetAction(_: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get("password") ?? "");
  if (password !== String(form.get("confirm") ?? "")) return { error: "The passwords do not match." };
  let result;
  try {
    result = await resetPassword(text(form, "token", 100), password);
  } catch (err) {
    return failure(err);
  }
  if (!result.ok) return { error: result.error };
  redirect("/admin/login?reset=1");
}

export async function passwordAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const next = String(form.get("next") ?? "");
  if (next !== String(form.get("confirm") ?? "")) return { error: "The new passwords do not match." };
  const result = await changePassword(admin.id, String(form.get("current") ?? ""), next);
  return result.ok ? { ok: "Password changed. Other devices have been signed out." } : { error: result.error };
}

export async function firstPasswordAction(_: FormState, form: FormData): Promise<FormState> {
  const next = String(form.get("password") ?? "");
  if (next !== String(form.get("confirm") ?? "")) return { error: "The passwords do not match." };
  let result;
  try {
    result = await replaceTemporaryPassword(next);
  } catch (err) {
    return failure(err);
  }
  if (!result.ok) return { error: result.error };
  redirect("/admin?welcome=1");
}

// --- admins (owners only) ------------------------------------------------------------

const role = (form: FormData) => (form.get("role") === "owner" ? "owner" : "editor");

export async function addAdminAction(_: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  try {
    const result = await createAdmin(text(form, "email", 160), text(form, "name", 120), role(form), form.get("finance") === "on", form.get("inventory") === "on");
    if (!result.ok) return { error: result.error };
    revalidatePath("/admin/users");
    return { ok: "Admin added.", email: text(form, "email", 160).toLowerCase(), password: result.password };
  } catch (err) {
    return failure(err);
  }
}

export async function resetAdminAction(_: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  try {
    const result = await resetAdminPassword(text(form, "id", 60));
    if (!result) return { error: "That admin no longer exists." };
    return { ok: "Password reset.", email: result.email, password: result.password };
  } catch (err) {
    return failure(err);
  }
}

export async function removeAdminAction(form: FormData) {
  const owner = await requireOwner();
  const result = await removeAdmin(text(form, "id", 60), owner.id);
  revalidatePath("/admin/users");
  redirect(result.ok ? "/admin/users?removed=1" : `/admin/users?error=${encodeURIComponent(result.error)}`);
}

export async function roleAction(form: FormData) {
  const owner = await requireOwner();
  const result = await setAdminRole(text(form, "id", 60), role(form), form.get("finance") === "on", owner.id, form.get("inventory") === "on");
  revalidatePath("/admin/users");
  redirect(result.ok ? "/admin/users" : `/admin/users?error=${encodeURIComponent(result.error)}`);
}

// --- enquiries --------------------------------------------------------------------------

export async function enquiryStatusAction(form: FormData) {
  await requireAdmin();
  const id = text(form, "id", 60);
  const status = text(form, "status", 20);
  if (id && ["new", "in_progress", "quoted", "closed"].includes(status)) {
    await db(`inquiries?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", body: { status } });
  }
  redirect(`/admin/enquiries?show=${encodeURIComponent(text(form, "show", 20) || "open")}`);
}

export async function testEmailAction(_: FormState): Promise<FormState> {
  const admin = await requireAdmin();
  try {
    const to = notifyAddresses();
    await sendMail({
      to,
      subject: "Test email from the Tetnaz Grafix website",
      html: `<p>This is a test from the website admin, sent by ${escapeHtml(admin.email)}.</p><p>If you can read this, contact form messages and quote requests will arrive at this address.</p>`,
    });
    return { ok: `Test email sent to ${to.join(", ")}. Check that inbox (and its spam folder).` };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Sending failed." };
  }
}
