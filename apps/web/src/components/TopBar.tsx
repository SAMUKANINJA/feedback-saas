"use client";

import clsx from "clsx";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Database, FlaskConical, LogOut, Moon, RotateCcw, Sun, UserRound } from "lucide-react";
import { LANGS } from "@/lib/i18n";
import { LocalBackend } from "@/lib/backend";
import { useApp } from "./AppContext";
import { Avatar, ConfirmButton, Logo } from "./ui";
import { ProfileDialog } from "./ProfileDialog";

function GithubIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 0 0 7.86 10.92c.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.37-3.87-1.37-.53-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

export const REPO_URL = "https://github.com/SAMUKANINJA/feedback-saas";

export function LanguageSwitch() {
  const { lang, setLang, d } = useApp();
  return (
    <div
      role="radiogroup"
      aria-label={d.app.language}
      className="flex h-9 items-center rounded-xl border border-slate-200 bg-white p-0.5 dark:border-white/10 dark:bg-[#12151c]"
    >
      {LANGS.map((l) => (
        <button
          key={l.code}
          type="button"
          role="radio"
          aria-checked={lang === l.code}
          aria-label={l.name}
          title={l.name}
          lang={l.locale}
          onClick={() => setLang(l.code)}
          className={clsx(
            "rounded-lg px-2 py-1 text-xs font-semibold transition-colors",
            lang === l.code
              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
              : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white",
          )}
        >
          {l.short}
        </button>
      ))}
    </div>
  );
}

function iconButton(extra?: string) {
  return clsx(
    "grid size-9 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:text-slate-900 dark:border-white/10 dark:bg-[#12151c] dark:text-slate-300 dark:hover:text-white",
    extra,
  );
}

function UserMenu() {
  const { session, d, signOut, backend, refreshSession, toast } = useApp();
  const [open, setOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!session) return null;
  const isLocal = backend instanceof LocalBackend;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={d.user.menu}
        onClick={() => setOpen((v) => !v)}
        className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
      >
        <Avatar name={session.user.name} />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-40 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-white/10 dark:bg-[#12151c]"
        >
          <div className="px-3 py-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">{d.user.signedInAs}</p>
            <p className="truncate text-sm font-medium">{session.user.name}</p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">{session.user.email}</p>
          </div>
          <div className="my-1 h-px bg-slate-100 dark:bg-white/10" />
          <button
            role="menuitem"
            type="button"
            onClick={() => {
              setOpen(false);
              setProfileOpen(true);
            }}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-white/5"
          >
            <UserRound className="size-4" /> {d.user.profile}
          </button>
          {isLocal && (
            <ConfirmButton
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-white/5"
              confirmText={d.app.resetConfirm}
              onConfirm={async () => {
                await (backend as LocalBackend).reset();
                await refreshSession();
                toast(d.app.resetDemo);
                window.location.href = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/`;
              }}
            >
              <RotateCcw className="size-4" /> {d.app.resetDemo}
            </ConfirmButton>
          )}
          <button
            role="menuitem"
            type="button"
            onClick={() => {
              signOut();
              window.location.href = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/`;
            }}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-white/5"
          >
            <LogOut className="size-4" /> {d.user.signOut}
          </button>
        </div>
      )}
      <ProfileDialog open={profileOpen} onClose={() => setProfileOpen(false)} />
    </div>
  );
}

export function TopBar({ left, showUser = true }: { left?: React.ReactNode; showUser?: boolean }) {
  const { d, dark, toggleTheme, backend } = useApp();
  const isLocal = backend.kind === "local";
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/80 backdrop-blur dark:border-white/[0.07] dark:bg-[#0b0d12]/80">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-3 px-4 sm:px-6">
        {left}
        <Link href="/" className="shrink-0">
          <Logo />
        </Link>
        <span
          title={isLocal ? d.app.demoHint : undefined}
          className={clsx(
            "hidden items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium sm:inline-flex",
            isLocal
              ? "bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300"
              : "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300",
          )}
        >
          {isLocal ? <FlaskConical className="size-3" /> : <Database className="size-3" />}
          {isLocal ? d.app.demoBadge : d.app.apiBadge}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <a href={REPO_URL} target="_blank" rel="noreferrer" aria-label={d.app.source} title={d.app.source} className={iconButton("hidden sm:grid")}>
            <GithubIcon className="size-4" />
          </a>
          <LanguageSwitch />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={dark ? d.app.themeLight : d.app.themeDark}
            title={dark ? d.app.themeLight : d.app.themeDark}
            className={iconButton()}
          >
            {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
          {showUser && <UserMenu />}
        </div>
      </div>
    </header>
  );
}
