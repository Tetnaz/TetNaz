"use client";

import { useFormStatus } from "react-dom";

/** Submit button for plain server-action forms; disabled while the action runs. */
export function SubmitOnce({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? pendingLabel : label}
    </button>
  );
}
