import { browserStore } from "../storage";
import { HttpBackend } from "./http";
import { LocalBackend } from "./local";
import type { Backend } from "./types";
import type { Lang } from "../i18n";

/** Set NEXT_PUBLIC_API_URL to use the real API. Without it, the app runs as a browser-only demo. */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "");

export function createBackend(lang: () => Lang): Backend {
  const store = browserStore();
  return API_URL ? new HttpBackend(API_URL, store) : new LocalBackend(store, lang);
}

export * from "./types";
export { LocalBackend } from "./local";
