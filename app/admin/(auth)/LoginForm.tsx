"use client";

import Link from "next/link";
import { firstPasswordAction, forgotAction, loginAction, resetAction, setupOwnerAction } from "../actions";
import { FormMessage, SubmitButton, useAdminForm } from "@/components/admin/FormBits";

export function LoginForm({ canReset }: { canReset: boolean }) {
  const { state, pending, onSubmit } = useAdminForm(loginAction);
  return (
    <form onSubmit={onSubmit} className="auth-form">
      <div className="field">
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="username" required autoFocus />
      </div>
      <div className="field">
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required />
        {canReset ? (
          <Link href="/admin/forgot" className="forgot-link">
            Forgot password?
          </Link>
        ) : (
          <small className="forgot-link">Forgot your password? Ask your main administrator to reset it.</small>
        )}
      </div>
      <SubmitButton pending={pending} pendingLabel="Signing in…" className="btn btn-primary btn-block">
        Sign In
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function ForgotForm() {
  const { state, pending, onSubmit } = useAdminForm(forgotAction);
  if (state?.ok) return <FormMessage state={state} />;
  return (
    <form onSubmit={onSubmit} className="auth-form">
      <div className="field">
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="username" required autoFocus />
      </div>
      <SubmitButton pending={pending} pendingLabel="Sending…" className="btn btn-primary btn-block">
        Email Me a Reset Link
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const { state, pending, onSubmit } = useAdminForm(resetAction);
  return (
    <form onSubmit={onSubmit} className="auth-form">
      <input type="hidden" name="token" value={token} />
      <div className="field">
        <label htmlFor="password">New password (at least 10 characters)</label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required autoFocus />
      </div>
      <div className="field">
        <label htmlFor="confirm">Confirm new password</label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={10} required />
      </div>
      <SubmitButton pending={pending} pendingLabel="Saving…" className="btn btn-primary btn-block">
        Set New Password
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function FirstPasswordForm() {
  const { state, pending, onSubmit } = useAdminForm(firstPasswordAction);
  return (
    <form onSubmit={onSubmit} className="auth-form">
      <div className="field">
        <label htmlFor="password">New password (at least 10 characters, letters and numbers)</label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required autoFocus />
      </div>
      <div className="field">
        <label htmlFor="confirm">Confirm new password</label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={10} required />
      </div>
      <SubmitButton pending={pending} pendingLabel="Saving…" className="btn btn-primary btn-block">
        Save Password & Continue
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function SetupOwnerForm() {
  const { state, pending, onSubmit } = useAdminForm(setupOwnerAction);
  return (
    <form onSubmit={onSubmit} className="auth-form">
      <div className="field">
        <label htmlFor="key">Setup key</label>
        <input id="key" name="key" type="password" autoComplete="off" required autoFocus />
        <small className="forgot-link">The ADMIN_SETUP_KEY value you set in Vercel.</small>
      </div>
      <div className="field">
        <label htmlFor="name">Your name</label>
        <input id="name" name="name" autoComplete="name" required />
      </div>
      <div className="field">
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="username" required />
      </div>
      <div className="field">
        <label htmlFor="password">Password (at least 10 characters, letters and numbers)</label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required />
      </div>
      <SubmitButton pending={pending} pendingLabel="Creating…" className="btn btn-primary btn-block">
        Create Owner Account
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
