"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  createBackend,
  BackendError,
  LocalBackend,
  type Backend,
  type Session,
} from "@/lib/backend";
import {
  DICTIONARIES,
  interpolate,
  isLang,
  LANG_STORAGE_KEY,
  langFromTag,
  localeOf,
  type Dictionary,
  type Lang,
} from "@/lib/i18n";

interface AppState {
  ready: boolean;
  lang: Lang;
  locale: string;
  setLang: (lang: Lang) => void;
  d: Dictionary;
  t: (template: string, vars?: Record<string, string | number>) => string;
  dark: boolean;
  toggleTheme: () => void;
  backend: Backend;
  session: Session | null;
  refreshSession: () => Promise<Session | null>;
  signOut: () => void;
  /** Turns any error into a sentence in the current language. */
  errorText: (error: unknown) => string;
  toast: (message: string) => void;
}

const AppContext = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");
  const langRef = useRef<Lang>("en");
  const [dark, setDark] = useState(false);
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);
  const backend = useMemo(() => createBackend(() => langRef.current), []);

  const refreshSession = useCallback(async () => {
    const s = await backend.session().catch(() => null);
    setSession(s);
    return s;
  }, [backend]);

  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(LANG_STORAGE_KEY);
    } catch {}
    const initial = isLang(saved) ? saved : langFromTag(navigator.language);
    langRef.current = initial;
    setLangState(initial);
    setDark(document.documentElement.classList.contains("dark"));
    document.documentElement.removeAttribute("data-pending");
    const relocalized =
      backend instanceof LocalBackend
        ? backend.relocalize().catch(() => false)
        : Promise.resolve(false);
    relocalized.then(() => refreshSession()).finally(() => setReady(true));
  }, [backend, refreshSession]);

  useEffect(() => {
    document.documentElement.lang = localeOf(lang);
  }, [lang]);

  const setLang = useCallback(
    (next: Lang) => {
      langRef.current = next;
      setLangState(next);
      try {
        localStorage.setItem(LANG_STORAGE_KEY, next);
      } catch {}
      // In the browser demo, untouched sample data follows the language; reload to show it.
      if (backend instanceof LocalBackend) {
        backend.relocalize().then((changed) => {
          if (changed) window.location.reload();
        });
      }
    },
    [backend],
  );

  const toggleTheme = useCallback(() => {
    setDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle("dark", next);
      try {
        localStorage.setItem("theme", next ? "dark" : "light");
      } catch {}
      return next;
    });
  }, []);

  const signOut = useCallback(() => {
    backend.signOut();
    setSession(null);
  }, [backend]);

  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const toast = useCallback((message: string) => {
    setToastText(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastText(null), 3500);
  }, []);

  const d = DICTIONARIES[lang];
  const t = useCallback(
    (template: string, vars?: Record<string, string | number>) =>
      interpolate(template, vars),
    [],
  );

  const errorText = useCallback(
    (error: unknown) => {
      if (!(error instanceof BackendError)) return d.errors.internal;
      if (error.code === "plan_limit") {
        if (error.blockers.length)
          return interpolate(d.errors.plan_blockers, {
            limits: error.blockers.map((b) => d.limits[b]).join(", "),
          });
        return interpolate(d.errors.plan_limit, {
          limit: error.limit ? d.limits[error.limit] : "",
        });
      }
      return d.errors[error.code] ?? d.errors.internal;
    },
    [d],
  );

  const value: AppState = {
    ready,
    lang,
    locale: localeOf(lang),
    setLang,
    d,
    t,
    dark,
    toggleTheme,
    backend,
    session,
    refreshSession,
    signOut,
    errorText,
    toast,
  };

  return (
    <AppContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4"
      >
        {toastText && (
          <div className="pointer-events-auto rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-lg dark:bg-white dark:text-slate-900">
            {toastText}
          </div>
        )}
      </div>
    </AppContext.Provider>
  );
}

export function useApp(): AppState {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
