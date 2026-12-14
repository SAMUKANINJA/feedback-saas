"use client";

import { useEffect, useState } from "react";
import type { FieldError } from "@signalboard/core";
import { BackendError } from "@/lib/backend";
import { useApp } from "./AppContext";
import { Field, inputClass, Modal, primaryButton, secondaryButton } from "./ui";

export function ProfileDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { d, session, backend, refreshSession, errorText, toast } = useApp();
  const [name, setName] = useState("");
  const [error, setError] = useState<FieldError>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setName(session?.user.name ?? "");
      setError(undefined);
    }
  }, [open, session]);

  return (
    <Modal open={open} onClose={onClose} title={d.user.profile}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await backend.updateProfile(name);
            await refreshSession();
            onClose();
          } catch (err) {
            if (err instanceof BackendError && err.fields.name) setError(err.fields.name);
            else toast(errorText(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label={d.user.name} error={error}>
          {(p) => <input {...p} className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />}
        </Field>
        <p className="text-sm text-slate-500 dark:text-slate-400">{session?.user.email}</p>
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
