"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Mail, UserPlus } from "lucide-react";
import { canManageMember, isEmail, ROLES, type FieldError, type Invitation, type Member, type Role } from "@signalboard/core";
import { BackendError } from "@/lib/backend";
import { shortDate } from "@/lib/format";
import { useApp } from "../AppContext";
import { Avatar, ConfirmButton, Field, Spinner, inputClass, primaryButton } from "../ui";
import { useWorkspace } from "./useWorkspace";

function inviteUrl(token: string) {
  const base = `${window.location.origin}${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}`;
  return `${base}/invite/?token=${encodeURIComponent(token)}`;
}

function CopyLink({ token }: { token: string }) {
  const { d } = useApp();
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(inviteUrl(token));
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          window.prompt(d.members.inviteLink, inviteUrl(token));
        }
      }}
      className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-brand-600 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-500/10"
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      {copied ? d.app.copied : d.members.inviteLink}
    </button>
  );
}

export function MembersView() {
  const { d, t, locale, backend, session, errorText, toast } = useApp();
  const { slug, details, can, reload } = useWorkspace();
  const [data, setData] = useState<{ members: Member[]; invitations: Invitation[] } | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("MEMBER");
  const [emailError, setEmailError] = useState<FieldError | undefined>();
  const [busy, setBusy] = useState(false);
  const me = session?.user.id ?? "";
  const actor = { userId: me, role: details.role };

  const load = useCallback(async () => {
    try {
      setData(await backend.members(slug));
    } catch (err) {
      toast(errorText(err));
    }
  }, [backend, slug, toast, errorText]);

  useEffect(() => {
    load();
  }, [load]);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    try {
      await action();
      await Promise.all([load(), reload()]);
    } catch (err) {
      toast(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    if (!isEmail(email)) return setEmailError("invalid_email");
    setEmailError(undefined);
    setBusy(true);
    try {
      await backend.invite(slug, email, role);
      setEmail("");
      await Promise.all([load(), reload()]);
    } catch (err) {
      if (err instanceof BackendError && err.fields.email) setEmailError(err.fields.email);
      else toast(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <Spinner />;
  const limit = details.limits.members;
  const used = details.usage.members;
  const invitableRoles = ROLES.filter((r) => r !== "OWNER" && (r !== "ADMIN" || details.role === "OWNER"));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{d.members.title}</h1>
        <p className="tabular text-sm text-slate-600 dark:text-slate-400">
          {limit === null ? t(d.members.seatsUnlimited, { used }) : t(d.members.seats, { used, limit })}
        </p>
      </div>

      <ul className="card divide-y divide-slate-100 dark:divide-white/[0.06]">
        {data.members.map((m) => {
          const manageable = canManageMember(actor, m);
          return (
            <li key={m.userId} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
              <Avatar name={m.name} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {m.name} {m.userId === me && <span className="font-normal text-slate-500">({d.members.you})</span>}
                </p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {m.email} · {t(d.members.joined, { date: shortDate(m.joinedAt, locale) })}
                </p>
              </div>
              {can("member:set-role") && manageable ? (
                <select
                  aria-label={`${d.members.role}: ${m.name}`}
                  className={`${inputClass} w-auto py-1`}
                  value={m.role}
                  disabled={busy}
                  onChange={(e) => run(() => backend.setRole(slug, m.userId, e.target.value as Role))}
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {d.roles[r]}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium dark:bg-white/10" title={d.members.roleHelp[m.role]}>
                  {d.roles[m.role]}
                </span>
              )}
              {manageable && can("member:remove") && (
                <ConfirmButton
                  onConfirm={() => run(() => backend.removeMember(slug, m.userId))}
                  className="rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-400/10"
                >
                  {d.members.remove}
                </ConfirmButton>
              )}
            </li>
          );
        })}
      </ul>

      <dl className="grid gap-3 sm:grid-cols-3">
        {ROLES.map((r) => (
          <div key={r} className="rounded-2xl border border-dashed border-slate-200 px-4 py-3 dark:border-white/10">
            <dt className="text-sm font-medium">{d.roles[r]}</dt>
            <dd className="text-xs text-slate-500 dark:text-slate-400">{d.members.roleHelp[r]}</dd>
          </div>
        ))}
      </dl>

      {can("member:invite") && (
        <section className="card space-y-5 p-5" aria-labelledby="invite-title">
          <h2 id="invite-title" className="flex items-center gap-2 font-semibold">
            <UserPlus className="size-4" /> {d.members.invite}
          </h2>
          <form className="grid gap-3 sm:grid-cols-[1fr_10rem_auto] sm:items-end" onSubmit={invite} noValidate>
            <Field label={d.members.inviteEmail} error={emailError}>
              {(p) => <input {...p} type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} />}
            </Field>
            <Field label={d.members.inviteRole}>
              {(p) => (
                <select {...p} className={inputClass} value={role} onChange={(e) => setRole(e.target.value as Role)}>
                  {invitableRoles.map((r) => (
                    <option key={r} value={r}>
                      {d.roles[r]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <button type="submit" className={primaryButton} disabled={busy}>
              {d.members.sendInvite}
            </button>
          </form>
          <p className="text-xs text-slate-500 dark:text-slate-400">{d.members.inviteLinkHint}</p>

          <div>
            <h3 className="mb-2 text-sm font-medium">{d.members.pending}</h3>
            {data.invitations.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">{d.members.noPending}</p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-white/[0.06] dark:border-white/10">
                {data.invitations.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                    <Mail className="size-4 text-slate-400" />
                    <span className="min-w-0 flex-1 truncate text-sm">{i.email}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs dark:bg-white/10">{d.roles[i.role]}</span>
                    <CopyLink token={i.token} />
                    <ConfirmButton
                      onConfirm={() => run(() => backend.cancelInvitation(slug, i.id))}
                      className="rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-400/10"
                    >
                      {d.members.cancelInvite}
                    </ConfirmButton>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
