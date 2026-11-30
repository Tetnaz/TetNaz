"use client";

import { passwordAction } from "../../actions";
import { FormMessage, SubmitButton, useAdminForm } from "@/components/admin/FormBits";

export default function PasswordForm() {
  const { state, pending, onSubmit } = useAdminForm(passwordAction);
  return (
    <form onSubmit={onSubmit} className="auth-form">
      <div className="field">
        <label htmlFor="current">Current password</label>
        <input id="current" name="current" type="password" autoComplete="current-password" required />
      </div>
      <div className="field">
        <label htmlFor="next">New password (at least 10 characters, letters and numbers)</label>
        <input id="next" name="next" type="password" autoComplete="new-password" minLength={10} required />
      </div>
      <div className="field">
        <label htmlFor="confirm">Confirm new password</label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={10} required />
      </div>
      <SubmitButton pending={pending}>Change Password</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
