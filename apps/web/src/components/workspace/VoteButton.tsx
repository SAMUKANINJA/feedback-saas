"use client";

import clsx from "clsx";
import { ChevronUp } from "lucide-react";
import { useApp } from "../AppContext";

export function VoteButton({ count, voted, onVote, disabled }: { count: number; voted: boolean; onVote: () => void; disabled?: boolean }) {
  const { d } = useApp();
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onVote();
      }}
      disabled={disabled}
      aria-pressed={voted}
      aria-label={`${voted ? d.feedback.unvote : d.feedback.vote} (${count})`}
      className={clsx(
        "flex w-12 shrink-0 flex-col items-center rounded-xl border py-1.5 text-sm font-semibold transition",
        voted
          ? "border-brand-500 bg-brand-50 text-brand-700 dark:border-brand-400 dark:bg-brand-500/15 dark:text-brand-300"
          : "border-slate-200 text-slate-700 hover:border-brand-400 hover:text-brand-600 dark:border-white/10 dark:text-slate-200 dark:hover:border-brand-400 dark:hover:text-brand-300",
      )}
    >
      <ChevronUp className="size-4" />
      <span className="tabular">{count}</span>
    </button>
  );
}
