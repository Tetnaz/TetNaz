"use client";

import { startTransition, useActionState } from "react";
import type { FormState } from "@/app/admin/actions";

/**
 * Like useActionState, but submits through onSubmit so React does not clear the
 * form afterwards. Staff keep what they typed if a save fails.
 */
export function useAdminForm(action: (state: FormState, form: FormData) => Promise<FormState>) {
  const [state, run, pending] = useActionState(action, undefined);
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // Include the clicked button's name/value (e.g. "Save as draft" vs "Save").
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const data = new FormData(e.currentTarget, submitter?.name ? submitter : undefined);
    startTransition(() => run(data));
  };
  return { state, pending, onSubmit };
}

export function SubmitButton({
  children,
  pending,
  pendingLabel = "Saving…",
  className = "btn btn-primary",
  name,
  value,
}: {
  children: React.ReactNode;
  pending: boolean;
  pendingLabel?: string;
  className?: string;
  name?: string;
  value?: string;
}) {
  return (
    <button type="submit" className={className} disabled={pending} name={name} value={value}>
      {pending ? pendingLabel : children}
    </button>
  );
}

export function FormMessage({ state }: { state: FormState }) {
  if (!state) return null;
  if (state.error)
    return (
      <div className="form-status err" role="alert">
        {state.error}
      </div>
    );
  if (state.ok)
    return (
      <div className="form-status ok" role="status">
        {state.ok}
      </div>
    );
  return null;
}

export function ConfirmButton({ children, message, className = "btn btn-outline btn-sm danger" }: { children: React.ReactNode; message: string; className?: string }) {
  return (
    <button
      type="submit"
      className={className}
      onClick={(e) => {
        if (!confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
