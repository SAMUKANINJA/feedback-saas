"use client";

import clsx from "clsx";
import { useContext, useEffect, useState } from "react";
import { ChevronUp } from "lucide-react";
import { ROADMAP_COLUMNS, groupRoadmap, type Post, type Status } from "@signalboard/core";
import { useApp } from "../AppContext";
import { STATUS_DOT, Spinner } from "../ui";
import { WorkspaceContext } from "./useWorkspace";

/** Three columns: planned, in progress, done. Shared by the workspace and the public portal. */
export function RoadmapBoard({ columns, onOpen }: { columns: { status: Status; posts: Post[] }[]; onOpen?: (id: string) => void }) {
  const { d } = useApp();
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {columns.map((col) => (
        <section key={col.status} className="card flex flex-col p-3" aria-labelledby={`col-${col.status}`}>
          <h2 id={`col-${col.status}`} className="flex items-center gap-2 px-2 py-1.5 text-sm font-semibold">
            <span className={clsx("size-2 rounded-full", STATUS_DOT[col.status])} />
            {d.status[col.status]}
            <span className="tabular ml-auto text-xs font-normal text-slate-500">{col.posts.length}</span>
          </h2>
          {col.posts.length === 0 ? (
            <p className="px-2 py-6 text-center text-sm text-slate-500 dark:text-slate-400">{d.roadmap.empty}</p>
          ) : (
            <ul className="mt-1 space-y-2">
              {col.posts.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    disabled={!onOpen}
                    onClick={() => onOpen?.(p.id)}
                    className="flex w-full items-start gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left transition enabled:hover:border-brand-400 dark:border-white/10 dark:bg-white/[0.02] dark:enabled:hover:border-brand-400/60"
                  >
                    <span className="tabular flex w-9 shrink-0 flex-col items-center rounded-lg bg-slate-100 py-1 text-xs font-semibold dark:bg-white/10">
                      <ChevronUp className="size-3.5" />
                      {p.voteCount}
                    </span>
                    <span className="min-w-0 text-sm font-medium">{p.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

export function RoadmapView({ version }: { version: number }) {
  const { d, backend, errorText, toast } = useApp();
  const [columns, setColumns] = useState<{ status: Status; posts: Post[] }[] | null>(null);
  const ws = useContext(WorkspaceContext);

  useEffect(() => {
    if (!ws) return;
    backend
      .posts(ws.slug, { sort: "top" })
      .then(({ posts }) => {
        const groups = groupRoadmap(posts);
        setColumns(ROADMAP_COLUMNS.map((status) => ({ status, posts: groups[status] })));
      })
      .catch((err) => toast(errorText(err)));
  }, [backend, ws?.slug, version, toast, errorText]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{d.roadmap.title}</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{d.roadmap.lead}</p>
      </div>
      {columns ? <RoadmapBoard columns={columns} onOpen={ws?.openPost} /> : <Spinner />}
    </div>
  );
}
