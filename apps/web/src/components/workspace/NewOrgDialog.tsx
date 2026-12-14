"use client";

import { useEffect, useState } from "react";
import { LIMITS, type FieldError } from "@signalboard/core";
import { useRouter } from "next/navigation";
import { useApp } from "../AppContext";
import { Field, Modal, inputClass, primaryButton, secondaryButton } from "../ui";

export function NewOrgDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { d, backend, refreshSession, errorText, toast } = useApp();
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<FieldError | undefined>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setName("");
      setError(undefined);
    }
  }, [open]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return setError("required");
    if (trimmed.length < LIMITS.orgName.min) return setError("too_short");
    if (trimmed.length > LIMITS.orgName.max) return setError("too_long");
    setBusy(true);
    try {
      const org = await backend.createOrganization(trimmed);
      await refreshSession();
      onClose();
      router.push(`/app/?org=${org.slug}`);
    } catch (err) {
      toast(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={d.nav.newOrg}>
      <form className="space-y-4" onSubmit={submit} noValidate>
        <Field label={d.signup.organization} error={error}>
          {(p) => <input {...p} className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoFocus />}
        </Field>
        <div className="flex justify-end gap-2">
          <button type="button" className={secondaryButton} onClick={onClose}>
            {d.app.cancel}
          </button>
          <button type="submit" className={primaryButton} disabled={busy}>
            {d.app.save}
          </button>
        </div>
      </form>
    </Modal>
  );
}
