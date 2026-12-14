"use client";

import { createContext, useContext } from "react";
import type { Action, Board } from "@signalboard/core";
import type { OrgDetails } from "@/lib/backend";

export type View = "feedback" | "roadmap" | "members" | "settings";
export const VIEWS: View[] = ["feedback", "roadmap", "members", "settings"];

export interface WorkspaceState {
  slug: string;
  details: OrgDetails;
  boards: Board[];
  boardId?: string;
  can: (action: Action) => boolean;
  /** Reloads plan, usage and boards after a change. */
  reload: () => Promise<void>;
  navigate: (params: { view?: View; board?: string | null; post?: string | null }) => void;
  openPost: (id: string) => void;
}

export const WorkspaceContext = createContext<WorkspaceState | null>(null);

export function useWorkspace(): WorkspaceState {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used inside the workspace");
  return ctx;
}
