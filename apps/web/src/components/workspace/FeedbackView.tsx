"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Inbox, Plus, Search } from "lucide-react";
import { SORTS, STATUSES, summarize, type Post, type Sort, type Status } from "@signalboard/core";
import { useApp } from "../AppContext";
import { Spinner, inputClass, primaryButton } from "../ui";
import { NewPostDialog } from "./NewPostDialog";
import { PostRow } from "./PostRow";
import { useWorkspace } from "./useWorkspace";

export function FeedbackView({ version }: { version: number }) {
  const { d, t, backend, errorText, toast } = useApp();
  const { slug, boards, boardId, openPost } = useWorkspace();
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<Status | "">("");
  const [sort, setSort] = useState<Sort>("trending");
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [total, setTotal] = useState(0);
  const [all, setAll] = useState<Post[]>([]);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(q.trim()), 250);
    return () => clearTimeout(timer);
  }, [q]);

  const load = useCallback(async () => {
    try {
      const [page, everything] = await Promise.all([
        backend.posts(slug, { boardId, status: status || undefined, sort, q: query || undefined }),
        backend.posts(slug, { boardId, sort: "new" }),
      ]);
      setPosts(page.posts);
      setTotal(page.total);
      setAll(everything.posts);
    } catch (err) {
      toast(errorText(err));
      setPosts([]);
    }
  }, [backend, slug, boardId, status, sort, query, toast, errorText]);

  useEffect(() => {
    load();
  }, [load, version]);

  const stats = useMemo(() => summarize(all), [all]);
  const boardNames = useMemo(() => Object.fromEntries(boards.map((b) => [b.id, b.name])), [boards]);
  const board = boards.find((b) => b.id === boardId);

  async function vote(post: Post) {
    try {
      const res = await backend.vote(slug, post.id);
      setPosts((list) => list?.map((p) => (p.id === post.id ? { ...p, votedByMe: res.voted, voteCount: res.voteCount } : p)) ?? null);
    } catch (err) {
      toast(errorText(err));
    }
  }

  const cards: [string, number][] = [
    [d.feedback.stats.total, stats.total],
    [d.feedback.stats.open, stats.byStatus.OPEN],
    [d.feedback.stats.active, stats.byStatus.PLANNED + stats.byStatus.IN_PROGRESS],
    [d.feedback.stats.shipped, stats.byStatus.DONE],
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{board?.name ?? d.nav.allBoards}</h1>
          {board?.description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{board.description}</p>}
        </div>
        <button type="button" className={primaryButton} onClick={() => setCreating(true)} disabled={!boards.length}>
          <Plus className="size-4" /> {d.feedback.newPost}
        </button>
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(([label, value]) => (
          <div key={label} className="card px-4 py-3">
            <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
            <dd className="tabular mt-1 text-2xl font-semibold">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center dark:border-white/10">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              aria-label={d.feedback.search}
              placeholder={d.feedback.search}
              className={`${inputClass} pl-9`}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <select aria-label={d.feedback.status} className={inputClass} value={status} onChange={(e) => setStatus(e.target.value as Status | "")}>
              <option value="">{d.feedback.anyStatus}</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {d.status[s]}
                </option>
              ))}
            </select>
            <select aria-label={d.feedback.sort} className={inputClass} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              {SORTS.map((s) => (
                <option key={s} value={s}>
                  {d.sorts[s]}
                </option>
              ))}
            </select>
          </div>
        </div>
        {posts === null ? (
          <Spinner />
        ) : posts.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-16 text-center">
            <Inbox className="size-8 text-slate-300 dark:text-slate-600" />
            <p className="font-medium">{d.feedback.empty}</p>
            <p className="text-sm text-slate-500 dark:text-slate-400">{d.feedback.emptyHint}</p>
          </div>
        ) : (
          <>
            <ul className="divide-y divide-slate-100 dark:divide-white/[0.06]">
              {posts.map((p) => (
                <PostRow key={p.id} post={p} boardName={boardId ? undefined : boardNames[p.boardId]} onOpen={() => openPost(p.id)} onVote={() => vote(p)} />
              ))}
            </ul>
            <p className="tabular border-t border-slate-100 px-5 py-3 text-xs text-slate-500 dark:border-white/[0.06] dark:text-slate-400">
              {total === 1 ? d.feedback.totalOne : t(d.feedback.total, { count: total })}
            </p>
          </>
        )}
      </div>

      <NewPostDialog open={creating} onClose={() => setCreating(false)} onCreated={openPost} />
    </div>
  );
}
