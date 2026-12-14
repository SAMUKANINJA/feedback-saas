"use client";

import clsx from "clsx";
import { useEffect, useId, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
import type { FieldError, Status } from "@signalboard/core";
import { useApp } from "./AppContext";

export const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 aria-[invalid=true]:border-rose-500 dark:border-white/10 dark:bg-[#0b0d12]";
export const labelClass = "mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300";
export const primaryButton =
  "inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-600 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500";
export const secondaryButton =
  "inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-white/10 dark:bg-transparent dark:text-slate-200 dark:hover:bg-white/5";
export const ghostButton =
  "inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white";
export const dangerButton =
  "inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-400/10";

/** Accessible modal on top of the native dialog element. */
export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { d } = useApp();
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-labelledby={titleId}
      className={clsx(
        "m-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm dark:border-white/10 dark:bg-[#12151c] dark:text-slate-100",
        wide ? "w-[min(100%-2rem,44rem)]" : "w-[min(100%-2rem,32rem)]",
      )}
    >
      {open && (
        <div className="flex max-h-[88vh] flex-col">
          <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-white/10">
            <h2 id={titleId} className="text-base font-semibold">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={d.app.close}
              className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-white/5 dark:hover:text-white"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="overflow-y-auto px-5 py-4">{children}</div>
        </div>
      )}
    </dialog>
  );
}

/** Label, control and the translated error under it. */
export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: FieldError;
  hint?: string;
  children: (props: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => React.ReactNode;
}) {
  const { d } = useApp();
  const id = useId();
  const describedBy = error || hint ? `${id}-note` : undefined;
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {children({ id, "aria-invalid": Boolean(error), "aria-describedby": describedBy })}
      {error ? (
        <p id={describedBy} className="mt-1 text-xs text-rose-600 dark:text-rose-400">
          {d.fieldErrors[error]}
        </p>
      ) : hint ? (
        <p id={describedBy} className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const STATUS_STYLES: Record<Status, string> = {
  OPEN: "bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200",
  PLANNED: "bg-sky-100 text-sky-800 dark:bg-sky-400/15 dark:text-sky-300",
  IN_PROGRESS: "bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300",
  DONE: "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300",
  CLOSED: "bg-rose-100 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300",
};

export const STATUS_DOT: Record<Status, string> = {
  OPEN: "bg-slate-400",
  PLANNED: "bg-sky-500",
  IN_PROGRESS: "bg-amber-500",
  DONE: "bg-emerald-500",
  CLOSED: "bg-rose-500",
};

export function StatusBadge({ status }: { status: Status }) {
  const { d } = useApp();
  return (
    <span className={clsx("inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", STATUS_STYLES[status])}>
      {d.status[status]}
    </span>
  );
}

export function Spinner({ label }: { label?: string }) {
  const { d } = useApp();
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
      <Loader2 className="size-4 animate-spin" />
      {label ?? d.app.loading}
    </div>
  );
}

/** A destructive button that asks for a second click instead of a browser dialog. */
export function ConfirmButton({
  onConfirm,
  children,
  confirmText,
  className,
}: {
  onConfirm: () => void;
  children: React.ReactNode;
  confirmText?: string;
  className?: string;
}) {
  const { d } = useApp();
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(timer);
  }, [armed]);
  return (
    <button
      type="button"
      className={className ?? dangerButton}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else setArmed(true);
      }}
    >
      {armed ? (confirmText ?? d.app.confirmDelete) : children}
    </button>
  );
}

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  const hue = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  return (
    <span
      aria-hidden
      className={clsx("grid shrink-0 place-items-center rounded-full font-semibold text-white", size === "sm" ? "size-6 text-[10px]" : "size-8 text-xs")}
      style={{ backgroundColor: `hsl(${hue} 55% 48%)` }}
    >
      {initials || "?"}
    </span>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={clsx("flex items-center gap-2 font-semibold tracking-tight", className)}>
      <svg viewBox="0 0 24 24" className="size-7" aria-hidden>
        <rect width="24" height="24" rx="7" className="fill-brand-500" />
        <path d="M6 15.5 9.5 12l3 3L18 9" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="18" cy="9" r="1.6" fill="white" />
      </svg>
      Signalboard
    </span>
  );
}
