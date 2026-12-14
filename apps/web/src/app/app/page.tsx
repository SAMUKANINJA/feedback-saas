"use client";

import clsx from "clsx";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Menu, X } from "lucide-react";
import { can as canDo, type Board } from "@signalboard/core";
import type { OrgDetails } from "@/lib/backend";
import { useApp } from "@/components/AppContext";
import { TopBar } from "@/components/TopBar";
import { Spinner } from "@/components/ui";
import { Sidebar } from "@/components/workspace/Sidebar";
import { FeedbackView } from "@/components/workspace/FeedbackView";
import { RoadmapView } from "@/components/workspace/RoadmapView";
import { MembersView } from "@/components/workspace/MembersView";
import { SettingsView } from "@/components/workspace/SettingsView";
import { PostDialog } from "@/components/workspace/PostDialog";
import { VIEWS, WorkspaceContext, type View, type WorkspaceState } from "@/components/workspace/useWorkspace";

function Workspace() {
  const { d, ready, session, backend, errorText, toast } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const slug = params.get("org") ?? "";
  const viewParam = params.get("view");
  const view: View = VIEWS.includes(viewParam as View) ? (viewParam as View) : "feedback";
  const boardParam = params.get("board") ?? undefined;
  const postId = params.get("post");
  const [details, setDetails] = useState<OrgDetails | null>(null);
  const [boards, setBoards] = useState<Board[]>([]);
  const [version, setVersion] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!ready) return;
    if (!session) router.replace("/");
    else if (!slug || !session.organizations.some((o) => o.slug === slug)) {
      const first = session.organizations[0];
      router.replace(first ? `/app/?org=${first.slug}` : "/");
    }
  }, [ready, session, slug, router]);

  const reload = useCallback(async () => {
    if (!slug) return;
    try {
      const [org, list] = await Promise.all([backend.org(slug), backend.boards(slug)]);
      setDetails(org);
      setBoards(list);
      setVersion((v) => v + 1);
    } catch (err) {
      toast(errorText(err));
    }
  }, [backend, slug, toast, errorText]);

  useEffect(() => {
    if (ready && session?.organizations.some((o) => o.slug === slug)) {
      setDetails(null);
      reload();
    }
  }, [ready, session, slug, reload]);

  const navigate = useCallback<WorkspaceState["navigate"]>(
    (next) => {
      const q = new URLSearchParams(params.toString());
      const set = (key: string, value: string | null | undefined) => {
        if (value === undefined) return;
        if (value === null) q.delete(key);
        else q.set(key, value);
      };
      set("view", next.view === "feedback" ? null : next.view);
      set("board", next.board);
      set("post", next.post);
      router.push(`/app/?${q.toString()}`, { scroll: false });
    },
    [params, router],
  );

  const boardId = boards.some((b) => b.id === boardParam) ? boardParam : undefined;
  const value = useMemo<WorkspaceState | null>(
    () =>
      details && {
        slug,
        details,
        boards,
        boardId,
        can: (action) => canDo(details.role, action),
        reload,
        navigate,
        openPost: (id) => navigate({ post: id }),
      },
    [details, slug, boards, boardId, reload, navigate],
  );

  const menuButton = (
    <button
      type="button"
      className="grid size-9 place-items-center rounded-xl text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-white/5"
      aria-label={d.nav.menu}
      aria-expanded={menuOpen}
      onClick={() => setMenuOpen((v) => !v)}
    >
      {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
    </button>
  );

  if (!value) {
    return (
      <>
        <TopBar left={menuButton} />
        <Spinner />
      </>
    );
  }

  return (
    <WorkspaceContext.Provider value={value}>
      <TopBar left={menuButton} />
      <div className="mx-auto flex max-w-[1400px]">
        <aside className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-64 shrink-0 overflow-y-auto border-r border-slate-200 lg:block dark:border-white/[0.07]">
          <Sidebar view={view} />
        </aside>
        {menuOpen && (
          <div className="fixed inset-0 top-14 z-20 lg:hidden">
            <button type="button" aria-label={d.app.close} className="absolute inset-0 bg-slate-950/40" onClick={() => setMenuOpen(false)} />
            <aside className="relative h-full w-72 max-w-[85vw] overflow-y-auto bg-white shadow-xl dark:bg-[#0f1117]">
              <Sidebar view={view} onNavigate={() => setMenuOpen(false)} />
            </aside>
          </div>
        )}
        <main className={clsx("min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8")}>
          {view === "feedback" && <FeedbackView version={version} />}
          {view === "roadmap" && <RoadmapView version={version} />}
          {view === "members" && <MembersView />}
          {view === "settings" && <SettingsView />}
        </main>
      </div>
      <PostDialog postId={postId} onClose={() => navigate({ post: null })} onChanged={() => setVersion((v) => v + 1)} />
    </WorkspaceContext.Provider>
  );
}

export default function WorkspacePage() {
  return (
    <Suspense fallback={<Spinner />}>
      <Workspace />
    </Suspense>
  );
}
