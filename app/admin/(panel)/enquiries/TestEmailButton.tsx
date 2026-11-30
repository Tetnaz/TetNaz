"use client";

import { FormMessage, SubmitButton, useAdminForm } from "@/components/admin/FormBits";
import { testEmailAction } from "../../actions";

export default function TestEmailButton() {
  const { state, pending, onSubmit } = useAdminForm(testEmailAction);
  return (
    <form onSubmit={onSubmit} className="test-email">
      <SubmitButton pending={pending} pendingLabel="Sending…" className="btn btn-outline btn-sm">
        Send test email
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
