import "server-only";
import { createHmac, scrypt, timingSafeEqual, randomBytes } from "node:crypto";
import { promisify } from "node:util";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { site } from "@/lib/site";
import { emailConfigured, escapeHtml, sendMail } from "@/lib/mailer";
import { db, dbSecret, query } from "@/lib/pgrest";

// Admin login: email + password → a signed session cookie (valid for
// SESSION_HOURS). Passwords are hashed with scrypt. Accounts lock for
// LOCK_MINUTES after MAX_PASSWORD_ATTEMPTS wrong passwords.
//
// Roles: "owner" can also add, reset and remove admins; "editor" manages
// products, posts and enquiries. New accounts and owner resets get a
// temporary password that must be changed at the next login.

const SESSION_COOKIE = "tetnaz_admin";
const SESSION_HOURS = 8;
const MAX_PASSWORD_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

export type AdminUser = {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  session_version: number;
  failed_attempts: number;
  locked_until: string | null;
  role: AdminRole;
  must_change_password: boolean;
  can_finance: boolean;
  can_inventory?: boolean;
  last_login_at: string | null;
  created_at: string;
};

export type AdminRole = "owner" | "editor";
export type CurrentAdmin = { id: string; email: string; name: string; role: AdminRole; mustChangePassword: boolean; finance: boolean; inventory: boolean };

export const MIN_PASSWORD_LENGTH = 10;

const scryptAsync = promisify(scrypt) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>;

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, 64);
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

async function verifyPassword(password: string, stored: string) {
  const [scheme, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  const actual = await scryptAsync(password, Buffer.from(salt, "base64"), expected.length);
  return timingSafeEqual(actual, expected);
}

// --- signed tokens ------------------------------------------------------------

/** ADMIN_SESSION_SECRET if set, otherwise derived from the (already secret) database URL. */
function secret() {
  const s = process.env.ADMIN_SESSION_SECRET || dbSecret();
  if (!s || s.length < 32) throw new Error("DATABASE_URL (or ADMIN_SESSION_SECRET) must be set.");
  return s;
}

function sign(payload: object) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const mac = createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${mac}`;
}

function unsign<T extends { exp: number }>(token: string | undefined): T | null {
  if (!token) return null;
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const expected = createHmac("sha256", secret()).update(body).digest("base64url");
  if (mac.length !== expected.length || !timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString()) as T;
    return payload.exp > Date.now() ? payload : null;
  } catch {
    return null;
  }
}

/** Link token that lets a customer view one document without signing in (valid for 2 years). */
export const signDocToken = (id: string) => sign({ d: id, exp: Date.now() + 730 * 86_400_000 });

export const verifyDocToken = (token: string) => unsign<{ d: string; exp: number }>(token)?.d ?? null;

const hashToken = (token: string) => createHmac("sha256", secret()).update(token).digest("hex");

const cookieOptions = (maxAgeSeconds: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/admin",
  maxAge: maxAgeSeconds,
});

async function startSession(user: Pick<AdminUser, "id" | "session_version">) {
  (await cookies()).set(SESSION_COOKIE, sign({ uid: user.id, sv: user.session_version, exp: Date.now() + SESSION_HOURS * 3_600_000 }), cookieOptions(SESSION_HOURS * 3600));
}

// --- login ----------------------------------------------------------------------------

export type LoginResult = { ok: true } | { ok: false; error: string };

export async function login(emailInput: string, password: string): Promise<LoginResult> {
  const email = emailInput.trim().toLowerCase();
  const generic = { ok: false as const, error: "Incorrect email or password." };
  if (!email || !password) return generic;

  const [user] = await db<AdminUser[]>(`admin_users?email=eq.${encodeURIComponent(email)}&select=*`);
  if (!user) {
    // Spend similar time as a real check so response time does not reveal which emails exist.
    await hashPassword(password);
    return generic;
  }
  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    return { ok: false, error: `Too many attempts. Try again after ${new Date(user.locked_until).toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" })}.` };
  }
  if (!(await verifyPassword(password, user.password_hash))) {
    const failed = user.failed_attempts + 1;
    const lock = failed >= MAX_PASSWORD_ATTEMPTS;
    await db(`admin_users?id=eq.${user.id}`, {
      method: "PATCH",
      body: { failed_attempts: lock ? 0 : failed, locked_until: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString() : null },
    });
    return generic;
  }

  await db(`admin_users?id=eq.${user.id}`, { method: "PATCH", body: { failed_attempts: 0, locked_until: null, last_login_at: new Date().toISOString() } });
  await startSession(user);
  return { ok: true };
}

// --- sessions ------------------------------------------------------------------------

export async function currentAdmin(): Promise<CurrentAdmin | null> {
  const session = unsign<{ uid: string; sv: number; exp: number }>((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) return null;
  const [user] = await db<AdminUser[]>(`admin_users?id=eq.${session.uid}&select=*`);
  if (!user || user.session_version !== session.sv) return null;
  const role = user.role ?? "editor";
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role,
    mustChangePassword: Boolean(user.must_change_password),
    finance: role === "owner" || Boolean(user.can_finance),
    inventory: role === "owner" || Boolean(user.can_inventory),
  };
}

/**
 * Use at the top of every admin page and server action. Someone still on a
 * temporary password is sent to choose their own before anything else.
 */
export async function requireAdmin() {
  const admin = await currentAdmin();
  if (!admin) redirect("/admin/login");
  if (admin.mustChangePassword) redirect("/admin/change-password");
  return admin;
}

/** Like requireAdmin, but only for owners and admins with finance access. */
export async function requireFinance() {
  const admin = await requireAdmin();
  if (!admin.finance) redirect("/admin");
  return admin;
}

/** Like requireAdmin, but only for owners and admins with inventory access. */
export async function requireInventory() {
  const admin = await requireAdmin();
  if (!admin.inventory) redirect("/admin");
  return admin;
}

/** Like requireAdmin, but only for owners (managing other admins). */
export async function requireOwner() {
  const admin = await requireAdmin();
  if (admin.role !== "owner") redirect("/admin");
  return admin;
}

export async function logout() {
  (await cookies()).delete({ name: SESSION_COOKIE, path: "/admin" });
}

function passwordProblem(password: string) {
  if (password.length < MIN_PASSWORD_LENGTH) return `The new password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) return "Use both letters and numbers in the new password.";
  return null;
}

async function setPassword(user: AdminUser, next: string) {
  const sv = user.session_version + 1;
  await db(`admin_users?id=eq.${user.id}`, {
    method: "PATCH",
    body: { password_hash: await hashPassword(next), session_version: sv, must_change_password: false, failed_attempts: 0, locked_until: null },
  });
  // Keep this browser signed in; every other session is now invalid.
  await startSession({ id: user.id, session_version: sv });
}

export async function changePassword(userId: string, current: string, next: string): Promise<LoginResult> {
  const [user] = await db<AdminUser[]>(`admin_users?id=eq.${userId}&select=*`);
  if (!user || !(await verifyPassword(current, user.password_hash))) return { ok: false, error: "Your current password is incorrect." };
  const problem = passwordProblem(next);
  if (problem) return { ok: false, error: problem };
  if (await verifyPassword(next, user.password_hash)) return { ok: false, error: "Choose a password different from the current one." };
  await setPassword(user, next);
  return { ok: true };
}

/** First login with a temporary password: the person has just proved it, so only the new password is asked for. */
export async function replaceTemporaryPassword(next: string): Promise<LoginResult> {
  const admin = await currentAdmin();
  if (!admin) return { ok: false, error: "Your session has expired. Please log in again." };
  const [user] = await db<AdminUser[]>(`admin_users?id=eq.${admin.id}&select=*`);
  if (!user.must_change_password) return { ok: true };
  const problem = passwordProblem(next);
  if (problem) return { ok: false, error: problem };
  if (await verifyPassword(next, user.password_hash)) return { ok: false, error: "Choose a new password, not the temporary one." };
  await setPassword(user, next);
  return { ok: true };
}

// --- managing admins (owners only) -------------------------------------------------------

/** Readable random password, e.g. "Hk7m-Pq4r-Zt9w" (no 0/O, 1/l/I). */
export function temporaryPassword() {
  const letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
  const digits = "23456789";
  const pick = (set: string) => set[randomBytes(1)[0] % set.length];
  const group = () => pick(letters) + pick(letters) + pick(digits) + pick(letters);
  return `${group()}-${group()}-${group()}`;
}

/** Retries without can_inventory if the database hasn't been updated with setup.sql yet. */
async function withoutMissingInventoryColumn<T extends { can_inventory?: boolean }>(body: T, run: (b: Omit<T, "can_inventory"> | T) => Promise<unknown>) {
  try {
    await run(body);
  } catch (err) {
    if (!String(err).includes("can_inventory")) throw err;
    const { can_inventory: _skip, ...rest } = body;
    await run(rest);
  }
}

// --- first owner (Tetnaz) ------------------------------------------------------------

/** The key that allows creating the first owner account: ADMIN_SETUP_KEY, or ADMIN_PASSWORD from the first version of the site. */
const setupKey = () => (process.env.ADMIN_SETUP_KEY || process.env.ADMIN_PASSWORD || "").trim();

export const setupKeyConfigured = () => setupKey().length >= 8;

export async function hasAnyAdmin() {
  const rows = await db<{ id: string }[]>("admin_users?select=id&limit=1");
  return rows.length > 0;
}

/**
 * Creates the first owner account, only while no admin exists, and signs it in.
 * Needs the setup key from Vercel so a stranger can't claim a fresh site.
 */
export async function createFirstOwner(key: string, emailInput: string, name: string, password: string): Promise<LoginResult> {
  const expected = setupKey();
  if (expected.length < 8) return { ok: false, error: "Set ADMIN_SETUP_KEY (at least 8 characters) in Vercel and redeploy, then try again." };
  const a = createHmac("sha256", "setup").update(key).digest();
  const b = createHmac("sha256", "setup").update(expected).digest();
  if (!timingSafeEqual(a, b)) return { ok: false, error: "The setup key is not correct." };
  const email = emailInput.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, error: "Enter a valid email address." };
  const problem = passwordProblem(password);
  if (problem) return { ok: false, error: problem.replace("The new password", "The password").replace("the new password", "the password") };
  const rows = await query<{ id: string; session_version: number }>(
    `insert into admin_users (email, name, password_hash, role, can_finance, can_inventory, must_change_password)
     select $1, $2, $3, 'owner', true, true, false
     where not exists (select 1 from admin_users)
     returning id, session_version`,
    [email, name.trim().slice(0, 120), await hashPassword(password)],
  );
  if (!rows[0]) return { ok: false, error: "An owner account already exists. Sign in instead." };
  await startSession(rows[0]);
  return { ok: true };
}

export async function listAdmins() {
  const cols = "id,email,name,role,must_change_password,can_finance,locked_until,last_login_at,created_at";
  return db<AdminUser[]>(`admin_users?select=${cols},can_inventory&order=created_at.asc`).catch(() => db<AdminUser[]>(`admin_users?select=${cols}&order=created_at.asc`));
}

export async function createAdmin(emailInput: string, name: string, role: AdminRole, finance = false, inventory = false): Promise<{ ok: true; password: string } | { ok: false; error: string }> {
  const email = emailInput.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, error: "Enter a valid email address." };
  const [existing] = await db<{ id: string }[]>(`admin_users?email=eq.${encodeURIComponent(email)}&select=id`);
  if (existing) return { ok: false, error: "That email already has an admin account. Use “Reset password” instead." };
  const password = temporaryPassword();
  const body = { email, name: name.trim().slice(0, 120), role, can_finance: finance, can_inventory: inventory, password_hash: await hashPassword(password), must_change_password: true };
  await withoutMissingInventoryColumn(body, (b) => db("admin_users", { method: "POST", body: b }));
  return { ok: true, password };
}

/** Gives the account a new temporary password and signs it out everywhere. */
export async function resetAdminPassword(id: string) {
  const [user] = await db<AdminUser[]>(`admin_users?id=eq.${id}&select=*`);
  if (!user) return null;
  const password = temporaryPassword();
  await db(`admin_users?id=eq.${id}`, {
    method: "PATCH",
    body: { password_hash: await hashPassword(password), must_change_password: true, session_version: user.session_version + 1, failed_attempts: 0, locked_until: null },
  });
  return { email: user.email, password };
}

export async function removeAdmin(id: string, byId: string): Promise<LoginResult> {
  if (id === byId) return { ok: false, error: "You cannot remove your own account." };
  const all = await listAdmins();
  const target = all.find((a) => a.id === id);
  if (!target) return { ok: false, error: "That admin no longer exists." };
  if (target.role === "owner" && all.filter((a) => a.role === "owner").length <= 1) return { ok: false, error: "Keep at least one owner." };
  await db(`admin_users?id=eq.${id}`, { method: "DELETE" });
  return { ok: true };
}

export async function setAdminRole(id: string, role: AdminRole, finance: boolean, byId: string, inventory = false): Promise<LoginResult> {
  if (id === byId) return { ok: false, error: "You cannot change your own role." };
  await withoutMissingInventoryColumn({ role, can_finance: finance, can_inventory: inventory }, (b) => db(`admin_users?id=eq.${id}`, { method: "PATCH", body: b }));
  return { ok: true };
}

// --- forgotten passwords (optional) ----------------------------------------------------
// Only available when email is configured (see lib/mailer.ts). A single-use link,
// valid for RESET_MINUTES, is emailed; using it sets a new password and signs
// the account out everywhere.

const RESET_MINUTES = 30;
const MAX_RESETS_PER_HOUR = 3;

export const passwordResetEnabled = () => emailConfigured() || process.env.NODE_ENV !== "production";


/** Base URL for links in emails. Never taken from request headers in production. */
async function siteOrigin() {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  if (process.env.NODE_ENV === "production") return site.url;
  const h = await headers();
  return `http://${h.get("host") ?? "localhost:3000"}`;
}

async function sendResetEmail(user: AdminUser, link: string) {
  if (!emailConfigured()) {
    // Development only (passwordResetEnabled is false in production without email).
    console.warn(`[admin] Email not configured. Password reset link for ${user.email}: ${link}`);
    return;
  }
  await sendMail({
    to: [user.email],
    subject: "Reset your Tetnaz Grafix admin password",
    html: `<p>Hello ${escapeHtml(user.name)},</p>
      <p>Someone asked to reset the password for your ${site.shortName} website admin account.</p>
      <p><a href="${link}" style="display:inline-block;background:#00793e;color:#fff;padding:12px 22px;border-radius:4px;text-decoration:none;font-weight:700">Choose a new password</a></p>
      <p>This link works once and expires in ${RESET_MINUTES} minutes. If you didn't ask for this, you can ignore this email; your password will not change.</p>`,
  });
}

/** Always resolves the same way whether or not the email exists, so accounts can't be discovered. */
export async function requestPasswordReset(emailInput: string) {
  if (!passwordResetEnabled()) return;
  const email = emailInput.trim().toLowerCase();
  if (!email) return;
  const [user] = await db<AdminUser[]>(`admin_users?email=eq.${encodeURIComponent(email)}&select=*`);
  if (!user) return;

  const since = new Date(Date.now() - 3_600_000).toISOString();
  const recent = await db<{ id: string }[]>(`admin_password_resets?user_id=eq.${user.id}&created_at=gte.${encodeURIComponent(since)}&select=id`);
  if (recent.length >= MAX_RESETS_PER_HOUR) return;

  const token = randomBytes(32).toString("base64url");
  await db("admin_password_resets", {
    method: "POST",
    body: { user_id: user.id, token_hash: hashToken(token), expires_at: new Date(Date.now() + RESET_MINUTES * 60_000).toISOString() },
  });
  await sendResetEmail(user, `${await siteOrigin()}/admin/reset?token=${token}`);
}

type ResetRow = { id: string; user_id: string; expires_at: string; used_at: string | null };

async function findReset(token: string) {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
  const [row] = await db<ResetRow[]>(`admin_password_resets?token_hash=eq.${hashToken(token)}&select=id,user_id,expires_at,used_at`);
  if (!row || row.used_at || new Date(row.expires_at) < new Date()) return null;
  return row;
}

export const resetTokenIsValid = async (token: string) => Boolean(await findReset(token));

export async function resetPassword(token: string, password: string): Promise<LoginResult> {
  if (password.length < 10) return { ok: false, error: "The new password must be at least 10 characters." };
  const row = await findReset(token);
  if (!row) return { ok: false, error: "This reset link has expired or was already used. Request a new one." };
  const [user] = await db<AdminUser[]>(`admin_users?id=eq.${row.user_id}&select=*`);
  if (!user) return { ok: false, error: "This reset link is no longer valid." };

  await db(`admin_password_resets?user_id=eq.${user.id}&used_at=is.null`, { method: "PATCH", body: { used_at: new Date().toISOString() } });
  await db(`admin_users?id=eq.${user.id}`, {
    method: "PATCH",
    body: { password_hash: await hashPassword(password), session_version: user.session_version + 1, failed_attempts: 0, locked_until: null, must_change_password: false },
  });
  await logout();
  return { ok: true };
}
