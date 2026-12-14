"use client";

import { useEffect, useState } from "react";
import { validatePost, type FieldError } from "@signalboard/core";
import { BackendError } from "@/lib/backend";
import { useApp } from "../AppContext";
import { Field, Modal, inputClass, primaryButton, secondaryButton } from "../ui";
import { useWorkspace } from "./useWorkspace";

export function NewPostDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const { d, backend, errorText, toast } = useApp();
  const { slug, boards, boardId, reload } = useWorkspace();
  const [board, setBoard] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [errors, setErrors] = useState<{ title?: FieldError; body?: FieldError }>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setBoard(boardId ?? boards[0]?.id ?? "");
    setTitle("");
    setBody("");
    setErrors({});
  }, [open, boardId, boards]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const found = validatePost({ title, body });
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const post = await backend.createPost(slug, { boardId: board, title, body });
      await reload();
      onClose();
      onCreated(post.id);
    } catch (err) {
      if (err instanceof BackendError && Object.keys(err.fields).length) setErrors(err.fields);
      else toast(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={d.feedback.newPost}>
      <form className="space-y-4" onSubmit={submit} noValidate>
        <Field label={d.feedback.board}>
          {(p) => (
            <select {...p} className={inputClass} value={board} onChange={(e) => setBoard(e.target.value)}>
              {boards.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label={d.feedback.title} error={errors.title}>
          {(p) => <input {...p} className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />}
        </Field>
        <Field label={`${d.feedback.details} (${d.app.optional})`} error={errors.body}>
          {(p) => <textarea {...p} rows={5} className={inputClass} value={body} onChange={(e) => setBody(e.target.value)} />}
        </Field>
        <div className="flex justify-end gap-2">
          <button type="button" className={secondaryButton} onClick={onClose}>
            {d.app.cancel}
          </button>
          <button type="submit" className={primaryButton} disabled={busy || !board}>
            {d.feedback.create}
          </button>
        </div>
      </form>
    </Modal>
  );
}
