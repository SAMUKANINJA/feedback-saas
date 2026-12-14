"use client";

import clsx from "clsx";
import Link from "next/link";
import { useState } from "react";
import { ExternalLink, Lock, Map, MessageSquareText, Plus, Settings, Users } from "lucide-react";
import { useApp } from "../AppContext";
import { NewOrgDialog } from "./NewOrgDialog";
import { BoardDialog } from "./BoardDialog";
import { useWorkspace, type View } from "./useWorkspace";
import { labelClass } from "../ui";

const NAV: { view: View; icon: typeof Map }[] = [
  { view: "feedback", icon: MessageSquareText },
  { view: "roadmap", icon: Map },
  { view: "members", icon: Users },
  { view: "settings", icon: Settings },
];

export function Sidebar({ view, onNavigate }: { view: View; onNavigate?: () => void }) {
  const { d, session } = useApp();
  const { slug, details, boards, boardId, can, navigate } = useWorkspace();
  const [newOrg, setNewOrg] = useState(false);
  const [newBoard, setNewBoard] = useState(false);
  const go = (params: Parameters<typeof navigate>[0]) => {
    navigate(params);
    onNavigate?.();
  };

  const itemClass = (active: boolean) =>
    clsx(
      "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium transition",
      active
        ? "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300"
        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white",
    );

  return (
    <nav aria-label={d.nav.menu} className="flex h-full flex-col gap-6 p-4">
      <div>
        <label htmlFor="org-switch" className={labelClass}>
          {d.nav.switchOrg}
        </label>
        <div className="flex gap-2">
          <select
            id="org-switch"
            value={slug}
            onChange={(e) => {
              onNavigate?.();
              window.location.href = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/app/?org=${e.target.value}`;
            }}
            className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium dark:border-white/10 dark:bg-[#12151c]"
          >
            {session?.organizations.map((o) => (
              <option key={o.slug} value={o.slug}>
                {o.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setNewOrg(true)}
            aria-label={d.nav.newOrg}
            title={d.nav.newOrg}
            className="grid size-9 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-600 hover:text-slate-900 dark:border-white/10 dark:text-slate-300 dark:hover:text-white"
          >
            <Plus className="size-4" />
          </button>
        </div>
        <p className="mt-2 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span
            className={clsx(
              "rounded-full px-1.5 py-px font-semibold",
              details.organization.plan === "PRO"
                ? "bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300"
                : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300",
            )}
          >
            {details.organization.plan === "PRO" ? "Pro" : "Free"}
          </span>
          {d.roles[details.role]}
        </p>
      </div>

      <ul className="space-y-1">
        {NAV.map(({ view: v, icon: Icon }) => (
          <li key={v}>
            <button
              type="button"
              aria-current={view === v ? "page" : undefined}
              className={itemClass(view === v && !(v === "feedback" && boardId))}
              onClick={() => go({ view: v, board: null, post: null })}
            >
              <Icon className="size-4" />
              {v === "settings" ? d.nav.settings : d.nav[v]}
            </button>
          </li>
        ))}
        <li>
          <Link href={`/portal/?org=${slug}`} className={itemClass(false)} onClick={onNavigate}>
            <ExternalLink className="size-4" />
            {d.nav.portal}
          </Link>
        </li>
      </ul>

      <div>
        <div className="mb-2 flex items-center justify-between px-3">
          <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">{d.nav.boards}</p>
          {can("board:manage") && (
            <button
              type="button"
              onClick={() => setNewBoard(true)}
              aria-label={d.nav.newBoard}
              title={d.nav.newBoard}
              className="grid size-6 place-items-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-white/5 dark:hover:text-white"
            >
              <Plus className="size-3.5" />
            </button>
          )}
        </div>
        <ul className="space-y-0.5">
          {boards.map((b) => (
            <li key={b.id}>
              <button
                type="button"
                aria-current={view === "feedback" && boardId === b.id ? "page" : undefined}
                className={itemClass(view === "feedback" && boardId === b.id)}
                onClick={() => go({ view: "feedback", board: b.id, post: null })}
              >
                <span className="min-w-0 flex-1 truncate">{b.name}</span>
                {!b.isPublic && <Lock className="size-3.5 shrink-0 opacity-60" aria-label={d.nav.privateBoard} />}
                <span className="tabular text-xs text-slate-400">{b.postCount}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <NewOrgDialog open={newOrg} onClose={() => setNewOrg(false)} />
      <BoardDialog open={newBoard} onClose={() => setNewBoard(false)} />
    </nav>
  );
}
