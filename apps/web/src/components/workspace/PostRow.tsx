"use client";

import { MessageSquare } from "lucide-react";
import type { Post } from "@signalboard/core";
import { timeAgo } from "@/lib/format";
import { useApp } from "../AppContext";
import { StatusBadge } from "../ui";
import { VoteButton } from "./VoteButton";

export function PostRow({ post, boardName, onOpen, onVote }: { post: Post; boardName?: string; onOpen: () => void; onVote: () => void }) {
  const { d, t, locale } = useApp();
  return (
    <li className="group flex gap-4 px-4 py-4 transition hover:bg-slate-50 sm:px-5 dark:hover:bg-white/[0.03]">
      <VoteButton count={post.voteCount} voted={post.votedByMe} onVote={onVote} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 font-medium">
            <button
              type="button"
              onClick={onOpen}
              className="text-left hover:text-brand-600 focus-visible:outline-none focus-visible:underline dark:hover:text-brand-300"
            >
              {post.title}
            </button>
          </h3>
          <StatusBadge status={post.status} />
        </div>
        {post.body && <p className="mt-1 line-clamp-2 text-sm text-slate-600 dark:text-slate-400">{post.body}</p>}
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          {boardName && <span className="rounded-md bg-slate-100 px-1.5 py-0.5 dark:bg-white/10">{boardName}</span>}
          <span>{t(d.feedback.by, { name: post.authorName })}</span>
          <span>{timeAgo(post.createdAt, locale)}</span>
          <span className="inline-flex items-center gap-1">
            <MessageSquare className="size-3.5" />
            {post.commentCount}
          </span>
        </p>
      </div>
    </li>
  );
}
