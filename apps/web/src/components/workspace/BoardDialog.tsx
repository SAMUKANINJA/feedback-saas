"use client";

import { useEffect, useState } from "react";
import { validateBoard, type Board, type FieldError } from "@signalboard/core";
import { BackendError } from "@/lib/backend";
import { useApp } from "../AppContext";
import { Field, Modal, inputClass, primaryButton, secondaryButton } from "../ui";
import { useWorkspace } from "./useWorkspace";

/** Creates a board, or edits one when `board` is given. */
export function BoardDialog({ open, onClose, board }: { open: boolean; onClose: () => void; board?: Board }) {
  const { d, backend, errorText, toast } = useApp();
  const { slug, reload, navigate } = useWorkspace();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [errors, setErrors] = useState<{ name?: FieldError; description?: FieldError }>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(board?.name ?? "");
    setDescription(board?.description ?? "");
    setIsPublic(board?.isPublic ?? true);
    setErrors({});
  }, [open, board]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const found = validateBoard({ name, description });
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      if (board) {
        await backend.updateBoard(slug, board.id, { name, description, isPublic });
        await reload();
      } else {
        const created = await backend.createBoard(slug, { name, description, isPublic });
        await reload();
        navigate({ view: "feedback", board: created.id, post: null });
      }
      onClose();
    } catch (err) {
      if (err instanceof BackendError && Object.keys(err.fields).length) setErrors(err.fields);
      else toast(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={board ? d.app.edit : d.nav.newBoard}>
      <form className="space-y-4" onSubmit={submit} noValidate>
        <Field label={d.settings.boardName} error={errors.name}>
          {(p) => <input {...p} className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoFocus />}
        </Field>
        <Field label={`${d.settings.boardDescription} (${d.app.optional})`} error={errors.description}>
          {(p) => <textarea {...p} rows={3} className={inputClass} value={description} onChange={(e) => setDescription(e.target.value)} />}
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-brand-500" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
          {d.settings.boardPublic}
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className={secondaryButton} onClick={onClose}>
            {d.app.cancel}
          </button>
          <button type="submit" className={primaryButton} disabled={busy}>
            {board ? d.app.save : d.settings.addBoard}
          </button>
        </div>
      </form>
    </Modal>
  );
}
