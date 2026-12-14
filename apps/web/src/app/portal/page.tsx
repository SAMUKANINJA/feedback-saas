"use client";

import clsx from "clsx";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Lightbulb, MessageSquare } from "lucide-react";
import { SORTS, validatePost, type FieldError, type Post, type Sort, type Status } from "@signalboard/core";
import { BackendError, type PostDetail, type PublicOrg } from "@/lib/backend";
import { timeAgo } from "@/lib/format";
import { useApp } from "@/components/AppContext";
import { LanguageSwitch } from "@/components/TopBar";
import { Avatar, Field, Logo, Modal, Spinner, StatusBadge, inputClass, primaryButton } from "@/components/ui";
import { VoteButton } from "@/components/workspace/VoteButton";
import { RoadmapBoard } from "@/components/workspace/RoadmapView";

function SuggestForm({ slug, org, onCreated }: { slug: string; org: PublicOrg; onCreated: () => void }) {
  const { d, t, backend, errorText, toast } = useApp();
  const [boardId, setBoardId] = useState(org.boards[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [authorName, setAuthorName] = useState("");
  const [errors, setErrors] = useState<{ title?: FieldError; body?: FieldError }>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const found = validatePost({ title, body });
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await backend.publicSubmit(slug, { boardId, title, body, authorName });
      setTitle("");
      setBody("");
      toast(d.portal.thanks);
      onCreated();
    } catch (err) {
      if (err instanceof BackendError && Object.keys(err.fields).length) setErrors(err.fields);
      else toast(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="card space-y-4 p-5">
      <div>
        <h2 className="flex items-center gap-2 font-semibold">
          <Lightbulb className="size-4 text-amber-500" /> {d.portal.suggest}
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t(d.portal.suggestLead, { org: org.organization.name })}</p>
      </div>
      {org.boards.length > 1 && (
        <Field label={d.feedback.board}>
          {(p) => (
            <select {...p} className={inputClass} value={boardId} onChange={(e) => setBoardId(e.target.value)}>
              {org.boards.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}
      <Field label={d.feedback.title} error={errors.title}>
        {(p) => <input {...p} className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} />}
      </Field>
      <Field label={`${d.feedback.details} (${d.app.optional})`} error={errors.body}>
        {(p) => <textarea {...p} rows={4} className={inputClass} value={body} onChange={(e) => setBody(e.target.value)} />}
      </Field>
      <Field label={`${d.portal.yourName} (${d.app.optional})`}>
        {(p) => <input {...p} className={inputClass} value={authorName} maxLength={80} onChange={(e) => setAuthorName(e.target.value)} />}
      </Field>
      <button type="submit" className={`${primaryButton} w-full`} disabled={busy || !boardId}>
        {d.portal.submit}
      </button>
    </form>
  );
}

function PublicPostDialog({
  slug,
  postId,
  onClose,
  onVote,
}: {
  slug: string;
  postId: string | null;
  onClose: () => void;
  onVote: (post: Post) => Promise<void>;
}) {
  const { d, locale, backend, errorText, toast } = useApp();
  const [detail, setDetail] = useState<PostDetail | null>(null);
  const load = useCallback(() => {
    if (!postId) return;
    backend.publicPost(slug, postId).then(setDetail, (err) => {
      toast(errorText(err));
      onClose();
    });
  }, [backend, slug, postId, toast, errorText, onClose]);
  useEffect(() => {
    setDetail(null);
    load();
  }, [load]);

  return (
    <Modal open={Boolean(postId)} onClose={onClose} title={detail?.post.title ?? d.app.loading} wide>
      {!detail ? (
        <Spinner />
      ) : (
        <div className="space-y-5">
          <div className="flex gap-4">
            <VoteButton count={detail.post.voteCount} voted={detail.post.votedByMe} onVote={() => onVote(detail.post).then(load)} />
            <div className="min-w-0 flex-1 space-y-2">
              <StatusBadge status={detail.post.status} />
              {detail.post.body && <p className="text-sm whitespace-pre-line text-slate-700 dark:text-slate-300">{detail.post.body}</p>}
              <p className="text-xs text-slate-500">
                {detail.post.authorName} · {timeAgo(detail.post.createdAt, locale)}
              </p>
            </div>
          </div>
          <section>
            <h3 className="mb-3 text-sm font-semibold">{d.post.comments}</h3>
            {detail.comments.length === 0 ? (
              <p className="text-sm text-slate-500">{d.post.noComments}</p>
            ) : (
              <ul className="space-y-3">
                {detail.comments.map((c) => (
                  <li key={c.id} className="flex gap-3 rounded-2xl bg-slate-50 p-3 dark:bg-white/[0.03]">
                    <Avatar name={c.authorName} size="sm" />
                    <div>
                      <p className="text-xs text-slate-500">
                        <span className="font-medium text-slate-800 dark:text-slate-200">{c.authorName}</span> · {timeAgo(c.createdAt, locale)}
                      </p>
                      <p className="mt-1 text-sm whitespace-pre-line">{c.body}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </Modal>
  );
}

function Portal() {
  const { d, locale, ready, session, backend, errorText, toast } = useApp();
  const slug = useSearchParams().get("org") ?? "";
  const [tab, setTab] = useState<"ideas" | "roadmap">("ideas");
  const [org, setOrg] = useState<PublicOrg | null | "missing">(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [sort, setSort] = useState<Sort>("trending");
  const [roadmap, setRoadmap] = useState<{ status: Status; posts: Post[] }[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!slug) return setOrg("missing");
    try {
      const [info, page, map] = await Promise.all([backend.publicOrg(slug), backend.publicPosts(slug, { sort }), backend.publicRoadmap(slug)]);
      setOrg(info);
      setPosts(page.posts);
      setRoadmap(map.columns);
    } catch (err) {
      if (err instanceof BackendError && err.code === "not_found") setOrg("missing");
      else toast(errorText(err));
    }
  }, [backend, slug, sort, toast, errorText]);

  useEffect(() => {
    if (ready) load();
  }, [ready, load]);

  async function vote(post: Post) {
    try {
      const res = await backend.publicVote(slug, post.id);
      setPosts((list) => list.map((p) => (p.id === post.id ? { ...p, votedByMe: res.voted, voteCount: res.voteCount } : p)));
    } catch (err) {
      toast(errorText(err));
    }
  }

  const isMember = session?.organizations.some((o) => o.slug === slug);

  if (org === null) return <Spinner />;
  if (org === "missing") {
    return (
      <main className="mx-auto max-w-md px-4 py-24 text-center">
        <p className="font-medium">{d.portal.notFound}</p>
        <Link href="/" className="mt-4 inline-block text-sm text-brand-600 hover:underline dark:text-brand-400">
          Signalboard
        </Link>
      </main>
    );
  }

  return (
    <>
      <header className="border-b border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#0f1117]">
        {isMember && (
          <div className="bg-brand-600 px-4 py-2 text-center text-xs text-white">
            {d.portal.preview}{" "}
            <Link href={`/app/?org=${slug}`} className="inline-flex items-center gap-1 font-semibold underline">
              <ArrowLeft className="size-3" /> {d.portal.back}
            </Link>
          </div>
        )}
        <div className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-5 sm:px-6">
          <div className="grid size-11 place-items-center rounded-2xl bg-slate-900 text-lg font-semibold text-white dark:bg-white dark:text-slate-900">
            {org.organization.name.charAt(0)}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-semibold">{org.organization.name}</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">{d.app.tagline}</p>
          </div>
          <LanguageSwitch />
        </div>
        <nav className="mx-auto flex max-w-5xl gap-1 px-4 sm:px-6" aria-label={org.organization.name}>
          {(["ideas", "roadmap"] as const).map((k) => (
            <button
              key={k}
              type="button"
              aria-current={tab === k ? "page" : undefined}
              onClick={() => setTab(k)}
              className={clsx(
                "border-b-2 px-3 py-2.5 text-sm font-medium transition",
                tab === k
                  ? "border-brand-500 text-brand-700 dark:text-brand-300"
                  : "border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white",
              )}
            >
              {d.portal[k]}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        {tab === "ideas" ? (
          <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
            <section className="card overflow-hidden">
              <div className="flex items-center justify-end border-b border-slate-200 p-3 dark:border-white/10">
                <select aria-label={d.feedback.sort} className={`${inputClass} w-auto`} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                  {SORTS.map((s) => (
                    <option key={s} value={s}>
                      {d.sorts[s]}
                    </option>
                  ))}
                </select>
              </div>
              {posts.length === 0 ? (
                <p className="px-4 py-16 text-center text-sm text-slate-500">{d.feedback.empty}</p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                  {posts.map((p) => (
                    <li key={p.id} className="flex gap-4 px-4 py-4 sm:px-5">
                      <VoteButton count={p.voteCount} voted={p.votedByMe} onVote={() => vote(p)} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <button
                            type="button"
                            className="text-left font-medium hover:text-brand-600 dark:hover:text-brand-300"
                            onClick={() => setOpenId(p.id)}
                          >
                            {p.title}
                          </button>
                          <StatusBadge status={p.status} />
                        </div>
                        {p.body && <p className="mt-1 line-clamp-2 text-sm text-slate-600 dark:text-slate-400">{p.body}</p>}
                        <p className="mt-2 flex items-center gap-3 text-xs text-slate-500">
                          <span>{timeAgo(p.createdAt, locale)}</span>
                          <span className="inline-flex items-center gap-1">
                            <MessageSquare className="size-3.5" /> {p.commentCount}
                          </span>
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <aside className="space-y-4">
              <SuggestForm slug={slug} org={org} onCreated={load} />
            </aside>
          </div>
        ) : (
          <RoadmapBoard columns={roadmap} onOpen={setOpenId} />
        )}
      </main>

      <footer className="pb-10 text-center text-xs text-slate-500">
        <Link href="/" className="inline-flex items-center gap-2 hover:text-slate-900 dark:hover:text-white">
          <Logo className="scale-75" /> · {d.portal.poweredBy}
        </Link>
      </footer>

      <PublicPostDialog slug={slug} postId={openId} onClose={() => setOpenId(null)} onVote={vote} />
    </>
  );
}

export default function PortalPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <Portal />
    </Suspense>
  );
}
