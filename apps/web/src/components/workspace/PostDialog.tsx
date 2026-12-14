"use client";

import clsx from "clsx";
import { useCallback, useEffect, useState } from "react";
import { Lock, Pencil, Trash2 } from "lucide-react";
import { STATUSES, validateComment, validatePost, type FieldError, type Status } from "@signalboard/core";
import { BackendError, type PostDetail } from "@/lib/backend";
import { shortDate, timeAgo } from "@/lib/format";
import { useApp } from "../AppContext";
import { Avatar, ConfirmButton, Field, Modal, Spinner, StatusBadge, inputClass, labelClass, primaryButton, secondaryButton } from "../ui";
import { VoteButton } from "./VoteButton";
import { useWorkspace } from "./useWorkspace";

export function PostDialog({ postId, onClose, onChanged }: { postId: string | null; onClose: () => void; onChanged: () => void }) {
  const { d, t, locale, backend, session, errorText, toast } = useApp();
  const { slug, boards, can, reload } = useWorkspace();
  const [detail, setDetail] = useState<PostDetail | null>(null);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [editErrors, setEditErrors] = useState<{ title?: FieldError; body?: FieldError }>({});
  const [comment, setComment] = useState("");
  const [internal, setInternal] = useState(false);
  const [commentError, setCommentError] = useState<FieldError | undefined>();
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!postId) return;
    try {
      setDetail(await backend.post(slug, postId));
    } catch (err) {
      toast(errorText(err));
      onClose();
    }
  }, [backend, slug, postId, toast, errorText, onClose]);

  useEffect(() => {
    setDetail(null);
    setEditing(false);
    setComment("");
    setInternal(false);
    setCommentError(undefined);
    load();
  }, [load]);

  const post = detail?.post;
  const userName = session?.user.name;
  const isAuthor = post?.authorName === userName;
  const canEdit = Boolean(post) && (isAuthor || can("post:edit-any"));
  const canDelete = Boolean(post) && (isAuthor || can("post:delete"));

  async function run(action: () => Promise<unknown>, after?: () => void) {
    setBusy(true);
    try {
      await action();
      await load();
      onChanged();
      after?.();
    } catch (err) {
      toast(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    const found = validatePost({ title, body });
    setEditErrors(found);
    if (Object.keys(found).length || !post) return;
    run(
      () => backend.updatePost(slug, post.id, { title, body }),
      () => setEditing(false),
    ).catch(() => {});
  }

  function sendComment(e: React.FormEvent) {
    e.preventDefault();
    if (!post) return;
    const found = validateComment({ body: comment });
    setCommentError(found.body);
    if (found.body) return;
    run(
      async () => {
        try {
          await backend.comment(slug, post.id, { body: comment, isInternal: internal });
        } catch (err) {
          if (err instanceof BackendError && err.fields.body) setCommentError(err.fields.body);
          throw err;
        }
      },
      () => {
        setComment("");
        setInternal(false);
      },
    );
  }

  return (
    <Modal open={Boolean(postId)} onClose={onClose} title={post ? post.title : d.app.loading} wide>
      {!post ? (
        <Spinner />
      ) : (
        <div className="space-y-6">
          {editing ? (
            <form className="space-y-3" onSubmit={saveEdit} noValidate>
              <Field label={d.feedback.title} error={editErrors.title}>
                {(p) => <input {...p} className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} />}
              </Field>
              <Field label={d.feedback.details} error={editErrors.body}>
                {(p) => <textarea {...p} rows={5} className={inputClass} value={body} onChange={(e) => setBody(e.target.value)} />}
              </Field>
              <div className="flex justify-end gap-2">
                <button type="button" className={secondaryButton} onClick={() => setEditing(false)}>
                  {d.app.cancel}
                </button>
                <button type="submit" className={primaryButton} disabled={busy}>
                  {d.post.saveChanges}
                </button>
              </div>
            </form>
          ) : (
            <div className="flex gap-4">
              <VoteButton count={post.voteCount} voted={post.votedByMe} disabled={busy} onVote={() => run(() => backend.vote(slug, post.id))} />
              <div className="min-w-0 flex-1">
                {post.body ? <p className="text-sm whitespace-pre-line text-slate-700 dark:text-slate-300">{post.body}</p> : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  {canEdit && (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5"
                      onClick={() => {
                        setTitle(post.title);
                        setBody(post.body);
                        setEditErrors({});
                        setEditing(true);
                      }}
                    >
                      <Pencil className="size-3.5" /> {d.post.editPost}
                    </button>
                  )}
                  {canDelete && (
                    <ConfirmButton
                      className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-400/10"
                      onConfirm={() =>
                        run(async () => {
                          await backend.deletePost(slug, post.id);
                          await reload();
                        }).then(onClose)
                      }
                    >
                      <Trash2 className="size-3.5" /> {d.post.deletePost}
                    </ConfirmButton>
                  )}
                </div>
              </div>
            </div>
          )}

          <dl className="grid grid-cols-2 gap-4 rounded-2xl bg-slate-50 p-4 text-sm sm:grid-cols-4 dark:bg-white/[0.03]">
            <div>
              <dt className={labelClass}>{d.post.status}</dt>
              <dd>
                {can("post:set-status") ? (
                  <select
                    aria-label={d.post.status}
                    className={clsx(inputClass, "py-1")}
                    value={post.status}
                    disabled={busy}
                    onChange={(e) => run(() => backend.updatePost(slug, post.id, { status: e.target.value as Status }))}
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {d.status[s]}
                      </option>
                    ))}
                  </select>
                ) : (
                  <StatusBadge status={post.status} />
                )}
              </dd>
            </div>
            <div>
              <dt className={labelClass}>{d.post.board}</dt>
              <dd>
                {can("post:set-status") ? (
                  <select
                    aria-label={d.post.board}
                    className={clsx(inputClass, "py-1")}
                    value={post.boardId}
                    disabled={busy}
                    onChange={(e) =>
                      run(async () => {
                        await backend.updatePost(slug, post.id, { boardId: e.target.value });
                        await reload();
                      })
                    }
                  >
                    {boards.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  boards.find((b) => b.id === post.boardId)?.name
                )}
              </dd>
            </div>
            <div>
              <dt className={labelClass}>{d.post.author}</dt>
              <dd className="truncate">{post.authorName}</dd>
            </div>
            <div>
              <dt className={labelClass}>{d.post.created}</dt>
              <dd>{shortDate(post.createdAt, locale)}</dd>
            </div>
          </dl>

          <section aria-labelledby="comments-title">
            <h3 id="comments-title" className="mb-3 text-sm font-semibold">
              {d.post.comments} <span className="tabular font-normal text-slate-500">({detail.comments.length})</span>
            </h3>
            {detail.comments.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">{d.post.noComments}</p>
            ) : (
              <ul className="space-y-3">
                {detail.comments.map((c) => (
                  <li
                    key={c.id}
                    className={clsx(
                      "flex gap-3 rounded-2xl p-3",
                      c.isInternal ? "bg-amber-50 ring-1 ring-amber-200 dark:bg-amber-400/5 dark:ring-amber-400/20" : "bg-slate-50 dark:bg-white/[0.03]",
                    )}
                  >
                    <Avatar name={c.authorName} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-slate-800 dark:text-slate-200">{c.authorName}</span>
                        <span>{timeAgo(c.createdAt, locale)}</span>
                        {c.isInternal && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-1.5 py-px font-medium text-amber-800 dark:bg-amber-400/15 dark:text-amber-300">
                            <Lock className="size-3" /> {d.post.internalBadge}
                          </span>
                        )}
                      </p>
                      <p className="mt-1 text-sm whitespace-pre-line">{c.body}</p>
                    </div>
                    {(c.authorName === userName || can("post:delete")) && (
                      <ConfirmButton
                        className="self-start rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-400/10"
                        confirmText="✓"
                        onConfirm={() => run(() => backend.deleteComment(slug, c.id))}
                      >
                        <Trash2 className="size-3.5" aria-label={d.app.delete} />
                      </ConfirmButton>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <form className="mt-4 space-y-3" onSubmit={sendComment} noValidate>
              <Field label={d.post.addComment} error={commentError}>
                {(p) => <textarea {...p} rows={3} className={inputClass} value={comment} onChange={(e) => setComment(e.target.value)} />}
              </Field>
              <div className="flex flex-wrap items-center justify-between gap-3">
                {can("comment:internal") ? (
                  <label className="flex items-center gap-2 text-sm" title={d.post.internalHint}>
                    <input type="checkbox" className="size-4 accent-amber-500" checked={internal} onChange={(e) => setInternal(e.target.checked)} />
                    {d.post.internal}
                    <span className="hidden text-xs text-slate-500 sm:inline dark:text-slate-400">· {d.post.internalHint}</span>
                  </label>
                ) : (
                  <span />
                )}
                <button type="submit" className={primaryButton} disabled={busy}>
                  {d.post.send}
                </button>
              </div>
            </form>
          </section>
          <p className="sr-only">{t(d.feedback.comments, { count: detail.comments.length })}</p>
        </div>
      )}
    </Modal>
  );
}
