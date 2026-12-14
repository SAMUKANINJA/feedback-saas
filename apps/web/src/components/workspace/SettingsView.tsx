"use client";

import clsx from "clsx";
import { useEffect, useState } from "react";
import { Check, Lock, Pencil, Trash2 } from "lucide-react";
import { LIMITS, PLAN_PRICES, PLANS, type Board, type FieldError, type LimitKey, type Plan } from "@signalboard/core";
import { useApp } from "../AppContext";
import { ConfirmButton, Field, inputClass, primaryButton, secondaryButton } from "../ui";
import { BoardDialog } from "./BoardDialog";
import { useWorkspace } from "./useWorkspace";

const USAGE_KEYS: LimitKey[] = ["boards", "members", "posts"];

export function SettingsView() {
  const { d, locale, backend, session, refreshSession, errorText, toast } = useApp();
  const { slug, details, boards, can, reload } = useWorkspace();
  const { organization, usage, limits } = details;
  const [name, setName] = useState(organization.name);
  const [nameError, setNameError] = useState<FieldError | undefined>();
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Board | undefined>();
  const [creating, setCreating] = useState(false);
  const money = new Intl.NumberFormat(locale, { style: "currency", currency: "USD", maximumFractionDigits: 0 });

  useEffect(() => setName(organization.name), [organization.name]);

  async function run(action: () => Promise<unknown>, success?: string) {
    setBusy(true);
    try {
      await action();
      await Promise.all([reload(), refreshSession()]);
      if (success) toast(success);
    } catch (err) {
      toast(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  function rename(e: React.FormEvent) {
    e.preventDefault();
    const n = name.trim();
    const error: FieldError | undefined = !n
      ? "required"
      : n.length < LIMITS.orgName.min
        ? "too_short"
        : n.length > LIMITS.orgName.max
          ? "too_long"
          : undefined;
    setNameError(error);
    if (!error) run(() => backend.renameOrg(slug, n), d.app.save);
  }

  const portalUrl = typeof window === "undefined" ? "" : `${window.location.origin}${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/portal/?org=${slug}`;

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold tracking-tight">{d.settings.title}</h1>

      <section className="card grid gap-5 p-5 md:grid-cols-2">
        <form onSubmit={rename} noValidate className="space-y-3">
          <Field label={d.settings.orgName} error={nameError}>
            {(p) => <input {...p} className={inputClass} value={name} disabled={!can("org:rename")} onChange={(e) => setName(e.target.value)} />}
          </Field>
          {can("org:rename") && (
            <button type="submit" className={secondaryButton} disabled={busy || name.trim() === organization.name}>
              {d.settings.rename}
            </button>
          )}
        </form>
        <div>
          <p className="mb-1 text-xs font-medium text-slate-600 dark:text-slate-300">{d.settings.slug}</p>
          <a
            href={portalUrl}
            className="block truncate rounded-xl bg-slate-50 px-3 py-2 font-mono text-xs text-brand-700 hover:underline dark:bg-white/5 dark:text-brand-300"
          >
            {portalUrl}
          </a>
        </div>
      </section>

      <section aria-labelledby="usage-title" className="space-y-3">
        <h2 id="usage-title" className="font-semibold">
          {d.settings.usage}
        </h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {USAGE_KEYS.map((key) => {
            const limit = limits[key];
            const share = limit === null ? 0 : Math.min(1, usage[key] / limit);
            return (
              <div key={key} className="card p-4">
                <p className="text-xs text-slate-500 capitalize dark:text-slate-400">{d.limits[key]}</p>
                <p className="tabular mt-1 text-lg font-semibold">
                  {usage[key]} <span className="text-sm font-normal text-slate-500">/ {limit === null ? d.settings.unlimited : limit}</span>
                </p>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10" role="presentation">
                  <div
                    className={clsx("h-full rounded-full", share >= 1 ? "bg-rose-500" : share >= 0.8 ? "bg-amber-500" : "bg-brand-500")}
                    style={{ width: `${limit === null ? 8 : Math.max(share * 100, 3)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="plan-title" className="space-y-3">
        <h2 id="plan-title" className="font-semibold">
          {d.settings.plan}
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          {PLANS.map((plan: Plan) => {
            const current = organization.plan === plan;
            return (
              <div key={plan} className={clsx("card flex flex-col p-5", current && "ring-2 ring-brand-500")}>
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-lg font-semibold">{plan === "PRO" ? "Pro" : "Free"}</h3>
                  {current && (
                    <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-medium text-brand-700 dark:bg-brand-500/20 dark:text-brand-300">
                      {d.settings.current}
                    </span>
                  )}
                </div>
                <p className="mt-2">
                  <span className="tabular text-3xl font-semibold">{money.format(PLAN_PRICES[plan])}</span>
                  <span className="text-sm text-slate-500">{d.settings.perMonth}</span>
                </p>
                <ul className="mt-4 flex-1 space-y-2 text-sm">
                  {d.settings.planFeatures[plan].map((f) => (
                    <li key={f} className="flex gap-2">
                      <Check className="mt-0.5 size-4 shrink-0 text-brand-500" /> {f}
                    </li>
                  ))}
                </ul>
                {!current && can("billing:manage") && (
                  <button
                    type="button"
                    className={clsx("mt-5", plan === "PRO" ? primaryButton : secondaryButton)}
                    disabled={busy}
                    onClick={() => run(() => backend.checkout(slug, plan), d.settings.current + ": " + (plan === "PRO" ? "Pro" : "Free"))}
                  >
                    {plan === "PRO" ? d.settings.upgrade : d.settings.downgrade}
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">{can("billing:manage") ? d.settings.simulated : d.settings.ownerOnly}</p>
      </section>

      <section aria-labelledby="boards-title" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="boards-title" className="font-semibold">
            {d.settings.boards}
          </h2>
          {can("board:manage") && (
            <button type="button" className={secondaryButton} onClick={() => setCreating(true)}>
              {d.settings.addBoard}
            </button>
          )}
        </div>
        <ul className="card divide-y divide-slate-100 dark:divide-white/[0.06]">
          {boards.map((b) => (
            <li key={b.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-sm font-medium">
                  {b.name}
                  {!b.isPublic && <Lock className="size-3.5 text-slate-400" aria-label={d.nav.privateBoard} />}
                </p>
                {b.description && <p className="truncate text-xs text-slate-500 dark:text-slate-400">{b.description}</p>}
              </div>
              <span className="tabular text-xs text-slate-500">{b.postCount}</span>
              {can("board:manage") && (
                <>
                  <button
                    type="button"
                    aria-label={`${d.app.edit}: ${b.name}`}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-white/5 dark:hover:text-white"
                    onClick={() => setEditing(b)}
                  >
                    <Pencil className="size-4" />
                  </button>
                  <ConfirmButton
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-400/10"
                    confirmText={d.app.confirmDelete}
                    onConfirm={() => run(() => backend.deleteBoard(slug, b.id))}
                  >
                    <Trash2 className="size-4" aria-label={`${d.app.delete}: ${b.name}`} />
                  </ConfirmButton>
                </>
              )}
            </li>
          ))}
        </ul>
      </section>

      {details.role !== "OWNER" && session && (
        <section className="flex justify-end">
          <ConfirmButton
            onConfirm={async () => {
              try {
                await backend.removeMember(slug, session.user.id);
                window.location.href = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/`;
              } catch (err) {
                toast(errorText(err));
              }
            }}
          >
            {d.members.leave}
          </ConfirmButton>
        </section>
      )}

      <BoardDialog open={creating} onClose={() => setCreating(false)} />
      <BoardDialog open={Boolean(editing)} board={editing} onClose={() => setEditing(undefined)} />
    </div>
  );
}
