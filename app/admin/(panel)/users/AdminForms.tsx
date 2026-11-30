"use client";

import { useState } from "react";
import { FormMessage, SubmitButton, useAdminForm } from "@/components/admin/FormBits";
import { addAdminAction, resetAdminAction, type FormState } from "../../actions";

/** Shows a newly generated temporary password once, with a copy button. */
function TemporaryPassword({ state }: { state: FormState }) {
  const [copied, setCopied] = useState(false);
  if (!state?.password) return null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(state.password!);
      setCopied(true);
    } catch {}
  };
  return (
    <div className="temp-password" role="status">
      <p>
        Temporary password for <strong>{state.email}</strong>:
      </p>
      <code>{state.password}</code>
      <button type="button" className="btn btn-outline btn-sm" onClick={copy}>
        {copied ? "Copied" : "Copy"}
      </button>
      <p className="small">Write it down or copy it now: it will not be shown again. They will be asked to choose their own password when they sign in.</p>
    </div>
  );
}

export function AddAdminForm() {
  const { state, pending, onSubmit } = useAdminForm(addAdminAction);
  return (
    <>
      <form onSubmit={onSubmit}>
        <div className="field">
          <label htmlFor="a-name">Name</label>
          <input id="a-name" name="name" maxLength={120} placeholder="e.g. Jane Wanjiku" />
        </div>
        <div className="field">
          <label htmlFor="a-email">Email *</label>
          <input id="a-email" name="email" type="email" required maxLength={160} />
        </div>
        <div className="field">
          <label htmlFor="a-role">Role</label>
          <select id="a-role" name="role" defaultValue="editor">
            <option value="editor">Editor (products, posts, enquiries)</option>
            <option value="owner">Owner (can also manage admins)</option>
          </select>
        </div>
        <label className="check">
          <input type="checkbox" name="finance" /> Finance access (invoicing &amp; accounts)
        </label>
        <label className="check" style={{ marginBottom: 14 }}>
          <input type="checkbox" name="inventory" /> Inventory access (items, prices &amp; stock)
        </label>
        <SubmitButton pending={pending} pendingLabel="Adding…">
          Add Admin
        </SubmitButton>
      </form>
      {state?.error && <FormMessage state={state} />}
      <TemporaryPassword state={state} />
    </>
  );
}

export function ResetAdminButton({ id, email }: { id: string; email: string }) {
  const { state, pending, onSubmit } = useAdminForm(resetAdminAction);
  return (
    <>
      <form
        onSubmit={(e) => {
          if (!confirm(`Give ${email} a new temporary password? Their current password will stop working.`)) return e.preventDefault();
          onSubmit(e);
        }}
      >
        <input type="hidden" name="id" value={id} />
        <button type="submit" className="btn btn-outline btn-sm" disabled={pending}>
          {pending ? "Resetting…" : "Reset password"}
        </button>
      </form>
      {state?.error && <FormMessage state={state} />}
      {state?.password && (
        <div className="temp-password inline">
          <TemporaryPassword state={state} />
        </div>
      )}
    </>
  );
}
